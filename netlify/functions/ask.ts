import { randomUUID } from "node:crypto";
import type { Config } from "@netlify/functions";
import { z } from "zod";
import type { AskResponse } from "../../src/shared/api";
import type { BuildingId, Receipt } from "../../src/shared/types";
import { CitationRejected, composeChecked, gateAnswer, pageFacts } from "./_lib/compose";
import { hasControl, stripControl, type Call, type Db } from "./_lib/ctx";
import { callModel } from "./_lib/gateway";
import { issueTranscript } from "./_lib/transcript";
import { ASK_SCOPES, classify, rerank, search } from "./_lib/retrieve";

export const config: Config = { path: "/api/ask" };

const Input = z.object({
  campusId: z.string().trim().min(1).max(64).refine((s) => !hasControl(s)),
  question: z.string().transform(stripControl).pipe(z.string().trim().min(1).max(500)),
  scope: z.unknown().optional(),
  // "transcript" issues the campus's stored transcript page instead of answering a question.
  kind: z.literal("transcript").optional(),
});

// Control characters become spaces so user text can never contain the \u0001 scope delimiter used in cache keys.
export const normalize = (q: string) => q.toLowerCase().replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().replace(/[\s.?!,;:]+$/, "");

const NOTHING = `root = TranscriptPage("Nothing on file", "Nothing on file for that one.", [])`;

export interface AskDeps { db: Db; call?: Call }
export type AskResult =
  | { status: 200; body: AskResponse }
  | { status: 400 | 404 | 409 | 422 | 429 | 500 | 502; body: { message: string; retryInSec?: number } };

export const ASKS_PER_MINUTE = 20;
/** Daily spend ceiling (I2): uncached asks across ALL campuses today. Past it the station is closed until tomorrow. */
export const ASKS_PER_DAY = 3000;
export const BUSY_TODAY = "The station is busy today. Try again tomorrow.";

// A null cost (a model missing from the pricing table) leaves the key out, so the slip prints no price instead of $0.
// ponytail: cast, because Receipt.costUsd is required for the ingest spend cap (ingest/ is out of this wave); the client guards it.
export const toReceipt = (r: any): Receipt => ({
  via: "Netlify AI Gateway", provider: r.provider, model: r.model, tokensIn: r.tokens_in, tokensOut: r.tokens_out,
  ms: r.ms, ...(r.cost_usd == null ? {} : { costUsd: Number(r.cost_usd) }), purpose: r.purpose, ...(r.purpose === "examine" ? { checkedBy: r.model } : {}),
} as Receipt);

async function saveReceipts(db: Db, campusId: string, pageId: string | null, receipts: Receipt[]) {
  for (const r of receipts) {
    await db.query(
      `insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd, page_id)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [campusId, r.purpose, r.provider, r.model, r.tokensIn, r.tokensOut, r.ms, r.costUsd, pageId],
    );
  }
}

export async function ask(raw: unknown, deps: AskDeps): Promise<AskResult> {
  const body = raw && typeof raw === "object" && (raw as any).kind === "transcript" ? { ...raw, question: "Issue transcript" } : raw; // a transcript has no question
  const parsed = Input.safeParse(body);
  if (!parsed.success) return { status: 400, body: { message: "Ask a question between 1 and 500 characters." } };
  const { campusId, question, scope, kind: pageKind } = parsed.data;
  if (scope !== undefined && !(typeof scope === "string" && scope.length <= 32 && Object.hasOwn(ASK_SCOPES, scope))) {
    return { status: 400, body: { message: `scope must be one of: ${Object.keys(ASK_SCOPES).join(", ")}.` } };
  }
  // Scoped and unscoped answers must never share a cache row, so scope is part of the stored key.
  const normalized = (scope ? `\u0001${scope}\u0001` : "") + normalize(question);
  const { db } = deps;

  if (campusId !== "owner") {
    const { rows } = await db.query("select status, coalesce(expires_at < now(), false) as dead from campuses where id = $1", [campusId]);
    const c = rows[0];
    if (!c || c.status === "expired" || c.dead) return { status: 404, body: { message: "That campus isn't on file." } };
    if (c.status === "error") return { status: 409, body: { message: "That campus couldn't finish enrolling. Enroll again to retry." } };
    if (c.status !== "ready") return { status: 409, body: { message: "That campus is still enrolling. Try again in a minute." } };
  }

  if (pageKind === "transcript") {
    try {
      const t = await issueTranscript(db, campusId);
      return { status: 200, body: { pageId: t.pageId, openui: t.openui, spoken: t.spoken, building: "registrar", receipts: [], fromStacks: t.fromStacks } };
    } catch (e) {
      console.error("transcript failed", e);
      return { status: 502, body: { message: "The registrar could not issue that transcript. Try again." } };
    }
  }

  // Asked before? Serve the stored page, no model call. "Nothing on file" is never served from cache: data may have arrived since.
  const { rows: hit } = await db.query(
    `select id, openui from pages where campus_id = $1 and normalized = $2 and kind = 'answer'
      order by created_at desc limit 1`,
    [campusId, normalized],
  );
  if (hit[0]) {
    const f = pageFacts(hit[0].openui);
    const { rows } = await db.query("select * from receipts where page_id = $1 order by id", [hit[0].id]);
    await db.query(
      "insert into requests (campus_id, question, normalized, page_id, served_from_stacks) values ($1,$2,$3,$4,true)",
      [campusId, question, normalized, hit[0].id],
    );
    return {
      status: 200,
      body: {
        pageId: hit[0].id, openui: hit[0].openui, spoken: f.answer ?? f.title,
        building: f.building, receipts: rows.map(toReceipt), fromStacks: true,
      },
    };
  }

  // Uncached asks per campus per minute. Each one books a classify receipt, so receipts are the counter.
  // ponytail: counted when a request finishes, so a simultaneous burst can overshoot a little; add a lock if that matters.
  const { rows: rate } = await db.query(
    `select count(*)::int n, ceil(extract(epoch from (min(created_at) + interval '60 seconds' - now())))::int wait
       from receipts where campus_id = $1 and purpose = 'classify' and created_at > now() - interval '60 seconds'`,
    [campusId],
  );
  if (rate[0].n >= ASKS_PER_MINUTE) {
    const retryInSec = Math.max(1, rate[0].wait ?? 60);
    return { status: 429, body: { message: "The station is taking a lot of requests. Try again shortly.", retryInSec } };
  }

  // Daily ceiling across every campus: the rate limit above is per campus, so a script could still drain the gateway credit.
  const { rows: day } = await db.query(
    "select count(*)::int n from receipts where purpose = 'classify' and created_at >= date_trunc('day', now())",
  );
  if (day[0].n >= ASKS_PER_DAY) return { status: 429, body: { message: BUSY_TODAY } };

  // Every model call lands here, so spend is recorded even when the request fails.
  const receipts: Receipt[] = [];
  const base: Call = deps.call ?? ((o) => callModel({ ...o, campusId }, { record: async () => {} }));
  const call: Call = async (o) => {
    const r = await base(o);
    // The examiner's slip is what the page prints as "checked by a second examiner".
    receipts.push(o.purpose === "examine" ? { ...r.receipt, checkedBy: r.receipt.model } : r.receipt);
    return r;
  };
  let pageId: string | null = null;
  try {
    const c = await classify(question, { call });
    if (scope) c.sources = [...ASK_SCOPES[scope]];
    const hits = await search(db, campusId, c);
    let openui: string;
    let spoken: string;
    let kind: "answer" | "empty";
    let building: BuildingId | null = null;
    let cited: string[] = [];
    if (hits.length === 0) {
      ({ openui, kind, spoken } = { openui: NOTHING, kind: "empty", spoken: "Nothing on file for that one." });
    } else {
      const top = await rerank(question, hits, { call });
      const checked = await composeChecked(question, top, call);
      if (checked === null) {
        // What survived the examiner no longer validates: a template page beats a broken one.
        ({ openui, kind, spoken } = { openui: NOTHING, kind: "empty", spoken: "Nothing on file for that one." });
      } else {
        const gated = await gateAnswer(checked, call);
        openui = gated.openui;
        spoken = gated.spoken;
        kind = "answer";
        const f = pageFacts(openui);
        cited = f.ids;
        building = f.building ?? mostCommonBuilding(top, cited);
      }
    }
    pageId = `pg_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await db.query(
      "insert into pages (id, campus_id, kind, question, normalized, openui, cited_item_ids) values ($1,$2,$3,$4,$5,$6,$7)",
      [pageId, campusId, kind, question, normalized, openui, cited],
    );
    await db.query(
      "insert into requests (campus_id, question, normalized, page_id, served_from_stacks) values ($1,$2,$3,$4,false)",
      [campusId, question, normalized, pageId],
    );
    return { status: 200, body: { pageId, openui, spoken, building, receipts, fromStacks: false } };
  } catch (e) {
    if (e instanceof CitationRejected) {
      return { status: 422, body: { message: "That page cited something I could not verify, so I held it back. Try asking another way." } };
    }
    console.error("ask failed", e);
    return { status: 502, body: { message: "The station could not put that page together. Try again." } };
  } finally {
    await saveReceipts(db, campusId, pageId, receipts).catch((e) => console.error("receipt save failed", e));
  }
}

function mostCommonBuilding(hits: Awaited<ReturnType<typeof search>>, ids: string[]): BuildingId | null {
  const counts = new Map<BuildingId, number>();
  for (const h of hits) if (ids.includes(h.itemId)) counts.set(h.item.building, (counts.get(h.item.building) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export default async (req: Request): Promise<Response> => {
  if (req.method !== "POST") return Response.json({ message: "POST only." }, { status: 405 });
  const body = await req.json().catch(() => null);
  // db.ts calls getDatabase() on import, which throws outside Netlify, so load it only when serving.
  const { getDatabase } = await import("@netlify/database");
  const result = await ask(body, { db: getDatabase().pool });
  const retry = "retryInSec" in result.body && result.body.retryInSec ? { "retry-after": String(result.body.retryInSec) } : undefined;
  return Response.json(result.body, { status: result.status, headers: retry });
};
