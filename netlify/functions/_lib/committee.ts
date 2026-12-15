// Visitor Thesis Committee (N6): same seats, prompts and tally as the owner's (ingest/lib/committee.ts),
// run against a visitor campus stored in the database.
import type { CommitteeSeat, Receipt } from "../../../src/shared/types";
import { BASE, SEATS, tallyHonors, toHonors } from "../../../ingest/lib/committee";
import { parseJson, type CallFn } from "../../../ingest/lib/model";
import { gated, numsIn } from "../../../ingest/lib/prose";
import type { Db } from "./ctx";
import { campusSpend } from "./spend";

export { tallyHonors };

const NOTE = " This is a visitor campus: it holds only GitHub repos and starred repos, so judge those alone.";

export async function runCommittee(campusId: string, deps: { db?: Db; callFn?: CallFn } = {}): Promise<CommitteeSeat[]> {
  const db = deps.db ?? ((await import("@netlify/database")).getDatabase().pool as Db);
  const spend = campusSpend(db, campusId, deps.callFn);
  const all = async (sql: string) => (await db.query(sql, [campusId])).rows;

  const [counts, courses, recent] = await Promise.all([
    all("select source, count(*)::int n from items where campus_id = $1 group by source"),
    all("select code, title, credits, coalesce(array_length(item_ids, 1), 0)::int n from courses where campus_id = $1 order by code"),
    all("select title from items where campus_id = $1 and source = 'github_repo' order by happened_at desc limit 8"),
  ]);
  const n = (s: string) => counts.find((c) => c.source === s)?.n ?? 0;
  const totals = {
    items: n("github_repo") + n("github_star"), repos_shipped: n("github_repo"), starred_repos: n("github_star"),
    courses: courses.length, credits: courses.reduce((t, c) => t + c.credits, 0),
  };
  const record = { totals, courses: courses.map((c) => ({ code: c.code, title: c.title, items: c.n, credits: c.credits })), recent_repos: recent.map((r) => r.title) };
  const allowed = [...Object.values(totals), ...record.courses.flatMap((c) => [c.items, c.credits, ...numsIn(c.code + c.title)]), ...numsIn(JSON.stringify(record.recent_repos))];

  const reports = await Promise.all(SEATS.map(async (s) => {
    const template = `${s.role}: the record shows ${totals.repos_shipped} repos and ${totals.starred_repos} starred repos.`;
    try {
      const r = await spend.call({
        provider: s.provider, model: s.model, json: true, maxTokens: 2500, purpose: `visitor:committee:${s.seat}`,
        system: BASE + s.brief + NOTE + ' Return JSON {"report":"two short sentences","vote":"cum laude" | "magna cum laude" | "summa cum laude"}. Use only numbers from the record.',
        user: JSON.stringify(record),
      });
      const j = parseJson<{ report: string; vote: string }>(r.text);
      if (!j.report || !j.vote) throw new Error("seat reply missing report or vote");
      const g = await gated(spend, String(j.report).trim() || template, allowed, template, `visitor:committee:${s.seat}`);
      return { seat: s, report: g.text, vote: toHonors(j.vote), receipt: r.receipt as Receipt };
    } catch (e) {
      if (String((e as Error).message).startsWith("Spend cap")) throw e;
      console.error(`committee seat ${s.seat} failed for ${campusId}`, e);
      return { seat: s, report: null, vote: null, receipt: null };
    }
  }));
  const seated = reports.filter((r) => r.vote);
  if (seated.length === 0) throw new Error("no committee seat answered");
  const { tally, honors } = tallyHonors(reports.map((r) => r.vote)); // chair is first in SEATS

  const top = courses.filter((c) => c.code !== "IND 199").slice(0, 2).map((c) => c.title);
  const dTemplate = { title: `Bachelor of Arts in ${top.join(" and ") || "Independent Study"}`, citation: `Granted ${honors}, with ${totals.courses} courses and ${totals.credits} credits earned from ${totals.items} items.` };
  let { title, citation } = dTemplate;
  try {
    const r = await spend.call({
      provider: SEATS[0].provider, model: SEATS[0].model, json: true, maxTokens: 700, purpose: "visitor:committee:degree",
      system: BASE + `You are the chair. The committee voted ${JSON.stringify(tally)}; the degree is granted ${honors}. Write the degree title (for example "Bachelor of Arts in X and Y", drawn from the courses) and a citation of two or three sentences. Return JSON {"title":"...","citation":"..."}. Use only numbers from the record.` + NOTE,
      user: JSON.stringify({ record, reports: seated.map((v) => ({ seat: v.seat.role, report: v.report, vote: v.vote })) }),
    });
    const j = parseJson<{ title: string; citation: string }>(r.text);
    title = (await gated(spend, String(j.title ?? "").trim() || dTemplate.title, allowed, dTemplate.title, "visitor:committee:degree-title")).text;
    citation = (await gated(spend, String(j.citation ?? "").trim() || dTemplate.citation, allowed, dTemplate.citation, "visitor:committee:citation")).text;
  } catch (e) {
    if (String((e as Error).message).startsWith("Spend cap")) throw e;
    console.error(`chair degree call failed for ${campusId}, using template`, e);
  }

  // Persist: rerunning replaces the old committee.
  await db.query("delete from committee where campus_id = $1", [campusId]);
  const out: CommitteeSeat[] = [];
  for (const r of seated) {
    const { rows } = await db.query("select id from receipts where campus_id = $1 and purpose = $2 order by id desc limit 1", [campusId, `visitor:committee:${r.seat.seat}`]);
    await db.query(
      "insert into committee (campus_id, seat, provider, model, report, vote, receipt_id) values ($1,$2,$3,$4,$5,$6,$7)",
      [campusId, r.seat.seat, r.seat.provider, r.seat.model, r.report, r.vote, rows[0]?.id ?? null],
    );
    out.push({ seat: r.seat.seat, provider: r.seat.provider, model: r.seat.model, report: r.report!, vote: r.vote! });
  }
  for (const [k, text] of [["title", title.slice(0, 120)], ["citation", citation.slice(0, 400)], ["honors", honors]] as const) {
    await db.query(
      `insert into prose (id, campus_id, kind, ref, text) values ($1,$2,'degree',$3,$4)
       on conflict (id) do update set text = excluded.text`,
      [`${campusId}:degree:${k}`, campusId, k, text],
    );
  }
  return out;
}
