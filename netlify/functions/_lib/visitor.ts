// Visitor enrollment (E1-E6): validate, rate limit, reuse, the background pipeline, and expiry.
import { randomBytes } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { EnrollResponse, EnrollStatus } from "../../../src/shared/api";
import { buildCourses, readingLists, tagAll, type Item } from "../../../ingest/derive";
import { Cache, type CallFn } from "../../../ingest/lib/model";
import { gated } from "../../../ingest/lib/prose";
import { runCommittee } from "./committee";
import type { Db } from "./ctx";
import { campusSpend } from "./spend";

const NAME = /^[a-z\d](?:[a-z\d]|-(?=[a-z\d])){0,38}$/;
export const validUsername = (raw: string): string | null => {
  const u = String(raw ?? "").trim().toLowerCase();
  return NAME.test(u) ? u : null;
};

const PER_MINUTE = 5; // E6
const REUSE_HOURS = 24; // E4
const EXPIRE_DAYS = 7; // E5
const MAX_REPOS = 60;
const MAX_STARS = 300;
type Step = EnrollStatus["step"];
type Fail = "unknown_user" | "no_2026_activity";

class EnrollError extends Error {
  constructor(readonly code: Fail) { super(code); }
}

// ---------- request side (POST and GET /api/enroll) ----------

export interface EnrollDeps { db: Db; start: (campusId: string) => Promise<void> }

/** 0 when a slot is free, else seconds until one is. A global per-minute counter, not per IP (ruling in the task report). */
async function wait(db: Db): Promise<number> {
  const { rows } = await db.query(
    `select count(*)::int n, extract(epoch from (min(created_at) + interval '60 seconds' - now()))::float8 wait
       from (select created_at from enroll_log where created_at > now() - interval '60 seconds' order by created_at desc limit ${PER_MINUTE}) t`,
  );
  return rows[0].n < PER_MINUTE ? 0 : Math.max(1, Math.ceil(rows[0].wait));
}

// ponytail: count-then-insert is not atomic; two simultaneous requests can both take the fifth slot.
async function launch(db: Db, d: EnrollDeps, campusId: string, username: string) {
  await db.query("insert into enroll_log (username) values ($1)", [username]);
  await d.start(campusId);
}

export async function enrollRequest(raw: unknown, d: EnrollDeps): Promise<{ status: 200 | 400; body: EnrollResponse | { message: string } }> {
  const username = validUsername((raw as { username?: string } | null)?.username ?? "");
  if (!username) return { status: 400, body: { message: "That doesn't look like a GitHub username." } };
  const { db } = d;
  const { rows } = await db.query(
    `select id, status from campuses where username = $1
       and ((status = 'ready' and created_at > now() - interval '${REUSE_HOURS} hours')
         or (status in ('enrolling', 'queued') and created_at > now() - interval '30 minutes'))
     order by created_at desc limit 1`,
    [username],
  );
  if (rows[0]) return { status: 200, body: { campusId: rows[0].id, status: rows[0].status } };

  const campusId = `v_${randomBytes(6).toString("hex")}`;
  const queued = (await wait(db)) > 0;
  await db.query(
    `insert into campuses (id, username, status, expires_at) values ($1, $2, $3, now() + interval '${EXPIRE_DAYS} days')`,
    [campusId, username, queued ? "queued" : "enrolling"],
  );
  if (!queued) await launch(db, d, campusId, username);
  return { status: 200, body: { campusId, status: queued ? "queued" : "enrolling" } };
}

const STEPS: Step[] = ["repos", "stars", "courses", "transcript", "done"];

export async function enrollStatus(rawName: string, d: EnrollDeps): Promise<{ status: 200 | 400 | 404; body: EnrollStatus | { message: string } }> {
  const username = validUsername(rawName);
  if (!username) return { status: 400, body: { message: "That doesn't look like a GitHub username." } };
  const { db } = d;
  const { rows } = await db.query("select id, status, step, error from campuses where username = $1 order by created_at desc limit 1", [username]);
  let c = rows[0];
  if (!c) return { status: 404, body: { message: "Nobody by that name has enrolled yet." } };
  if (c.status === "queued") {
    const retryInSec = await wait(db);
    if (retryInSec > 0) return { status: 200, body: { status: "queued", step: "repos", error: "queued", retryInSec } };
    // A slot is free: the poll promotes the queued enrollment. Only one poller wins the update.
    const won = await db.query("update campuses set status = 'enrolling' where id = $1 and status = 'queued' returning id", [c.id]);
    if (won.rows[0]) await launch(db, d, c.id, username);
    c = { ...c, status: "enrolling" };
  }
  const step = (STEPS as string[]).includes(c.step) ? (c.step as Step) : "repos";
  if (c.status === "ready") return { status: 200, body: { status: "ready", step: "done" } };
  if (c.status === "error") return { status: 200, body: { status: "error", step, error: (c.error ?? "failed") as EnrollStatus["error"] } };
  return { status: 200, body: { status: "enrolling", step } };
}

// ---------- pipeline (enroll-background) ----------

export interface PipelineDeps { db: Db; fetchFn?: typeof fetch; callFn?: CallFn; token?: string }

/** Starts a pending enrollment exactly once; a second invocation finds nothing to claim. */
export async function claimEnrollment(db: Db, campusId: string): Promise<string | null> {
  const { rows } = await db.query("update campuses set step = 'repos' where id = $1 and status = 'enrolling' and step is null returning username", [campusId]);
  return rows[0]?.username ?? null;
}

async function github(url: string, d: PipelineDeps, accept = "application/vnd.github+json"): Promise<any[]> {
  const res = await (d.fetchFn ?? fetch)(url, {
    headers: { Accept: accept, "User-Agent": "rabbit-hole-u", ...(d.token ? { Authorization: `Bearer ${d.token}` } : {}) },
  });
  if (res.status === 404) throw new EnrollError("unknown_user");
  if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
  return (await res.json()) as any[];
}

const in2026 = (iso: string | null | undefined) => !!iso && iso.startsWith("2026");

async function fetchRepos(u: string, campusId: string, d: PipelineDeps): Promise<Item[]> {
  const out: Item[] = [];
  for (let page = 1; page <= 3; page++) {
    const rows = await github(`https://api.github.com/users/${u}/repos?type=owner&sort=pushed&per_page=100&page=${page}`, d);
    for (const r of rows) {
      if (r.fork || !(in2026(r.created_at) || in2026(r.pushed_at))) continue;
      out.push({
        id: `${campusId}:github_repo:${r.full_name}`, source: "github_repo", building: "workshop", title: r.name, summary: r.description ?? null,
        url: r.html_url, happened_at: in2026(r.created_at) ? r.created_at : r.pushed_at,
        meta: { language: r.language ?? null, stars: r.stargazers_count ?? 0, topics: r.topics ?? [] },
      });
    }
    if (rows.length < 100) break;
  }
  return out.slice(0, MAX_REPOS);
}

async function fetchStars(u: string, campusId: string, d: PipelineDeps): Promise<Item[]> {
  const out: Item[] = [];
  for (let page = 1; page <= 5 && out.length < MAX_STARS; page++) {
    const rows = await github(`https://api.github.com/users/${u}/starred?per_page=100&page=${page}`, d, "application/vnd.github.star+json");
    for (const s of rows) {
      if (!in2026(s.starred_at)) return out; // newest first: the first older star ends the list
      out.push({
        id: `${campusId}:github_star:${s.repo.full_name}`, source: "github_star", building: "library", title: s.repo.full_name, summary: s.repo.description ?? null,
        url: s.repo.html_url, happened_at: s.starred_at, meta: { language: s.repo.language ?? null, topics: s.repo.topics ?? [] },
      });
    }
    if (rows.length < 100) break;
  }
  return out.slice(0, MAX_STARS);
}

const setStep = (db: Db, id: string, step: Step) => db.query("update campuses set step = $2 where id = $1", [id, step]);

async function insertItems(db: Db, campusId: string, items: Item[]) {
  if (!items.length) return;
  await db.query(
    `insert into items (id, campus_id, source, building, title, summary, url, happened_at, meta)
     select a, $1, b, c, d, e, f, g::timestamptz, h::jsonb from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::text[], $9::text[]) as t(a, b, c, d, e, f, g, h)`,
    [campusId, items.map((i) => i.id), items.map((i) => i.source), items.map((i) => i.building), items.map((i) => i.title), items.map((i) => i.summary), items.map((i) => i.url), items.map((i) => i.happened_at), items.map((i) => JSON.stringify(i.meta))],
  );
}

async function insertPassages(db: Db, campusId: string, items: Item[], tags: Map<string, string[]>) {
  await db.query(
    `insert into passages (item_id, campus_id, position, body, topics)
     select a, $1, 0, b, string_to_array(c, ',') from unnest($2::text[], $3::text[], $4::text[]) as t(a, b, c)`,
    [campusId, items.map((i) => i.id), items.map((i) => `${i.title}: ${i.summary ?? ""} ${(i.meta.topics ?? []).join(" ")}`.trim()), items.map((i) => (tags.get(i.id) ?? []).join(","))],
  );
}

async function enrich(db: Db, campusId: string, items: Item[], d: PipelineDeps) {
  const spend = campusSpend(db, campusId, d.callFn);
  const cache = new Cache(mkdtempSync(join(tmpdir(), "visitor-")));
  const by = new Map(items.map((i) => [i.id, i]));
  const tags = await tagAll(items, spend, cache);
  const courses = await buildCourses(items, tags, [], by, spend, cache);
  const reading = await readingLists(items, tags, by, spend, cache);
  await insertPassages(db, campusId, items, tags);
  for (const c of courses) {
    await db.query(
      "insert into courses (id, campus_id, code, title, blurb, item_ids, credits) values ($1,$2,$3,$4,$5,$6,$7)",
      [`${campusId}:${c.code}`, campusId, c.code, c.title, c.blurb, c.item_ids, c.credits],
    );
  }
  const links = reading.flatMap((r) => r.item_ids.map((src, i) => ({ repo: r.repo_id, src, score: (r.item_ids.length - i) / r.item_ids.length })));
  if (links.length) {
    await db.query(
      `insert into reading_lists (project_item_id, source_item_id, campus_id, score)
       select a, b, $1, c::real from unnest($2::text[], $3::text[], $4::text[]) as t(a, b, c)`,
      [campusId, links.map((l) => l.repo), links.map((l) => l.src), links.map((l) => String(l.score))],
    );
  }
  return { spend, courses };
}

async function transcript(db: Db, campusId: string, repos: number, stars: number, courses: { credits: number }[], spend: ReturnType<typeof campusSpend>) {
  const credits = courses.reduce((n, c) => n + c.credits, 0);
  const template = `${repos} repos shipped and ${stars} repos starred in 2026, earning ${credits} credits across ${courses.length} courses.`;
  let text = template;
  try {
    const r = await spend.call({
      provider: "anthropic", model: "claude-sonnet-5-5", maxTokens: 300, purpose: "visitor:transcript",
      system: "You write the two-sentence opening of a student's transcript at a small university built from their 2026 GitHub activity. Plain, specific, no dashes, no hype. Use only the numbers given.",
      user: JSON.stringify({ repos, starred_repos: stars, courses: courses.length, credits }),
    });
    text = (await gated(spend, r.text.trim() || template, [repos, stars, credits, courses.length], template, "visitor:transcript")).text;
  } catch (e) {
    if (String((e as Error).message).startsWith("Spend cap")) throw e;
    console.error(`transcript prose failed for ${campusId}, using template`, e);
  }
  await db.query("insert into prose (id, campus_id, kind, ref, text) values ($1,$2,'transcript','summary',$3)", [`${campusId}:transcript:summary`, campusId, text]);
}

/** repos, stars, courses and reading lists, committee, transcript; campuses.step names the stage in progress. */
export async function runEnrollment(campusId: string, username: string, d: PipelineDeps): Promise<void> {
  const { db } = d;
  try {
    const repos = await fetchRepos(username, campusId, d);
    await setStep(db, campusId, "stars");
    const stars = await fetchStars(username, campusId, d);
    if (repos.length + stars.length === 0) throw new EnrollError("no_2026_activity");
    const items = [...repos, ...stars];
    await insertItems(db, campusId, items);
    await setStep(db, campusId, "courses");
    const { spend, courses } = await enrich(db, campusId, items, d);
    await setStep(db, campusId, "transcript");
    await runCommittee(campusId, { db, callFn: d.callFn });
    await transcript(db, campusId, repos.length, stars.length, courses, spend);
    await db.query("update campuses set status = 'ready', step = 'done' where id = $1", [campusId]);
  } catch (e) {
    const code = e instanceof EnrollError ? e.code : "failed";
    if (code === "failed") console.error(`enrollment of ${username} failed`, e);
    await db.query("update campuses set status = 'error', error = $2 where id = $1", [campusId, code]);
  }
}

// ---------- expiry (E5) ----------

const OWNED = ["items", "courses", "reading_lists", "pa_lines", "prose", "committee", "receipts", "pages", "requests"]; // passages go with items (cascade)

/** Deletes visitor campuses past seven days, every row under them, and old rate-limit log rows. */
export async function expireVisitors(db: Db): Promise<number> {
  const { rows } = await db.query(`select id from campuses where expires_at < now() or created_at < now() - interval '${EXPIRE_DAYS} days'`);
  const ids = rows.map((r) => r.id as string);
  if (ids.length) {
    await db.query("delete from passages where campus_id = any($1)", [ids]);
    for (const t of OWNED) await db.query(`delete from ${t} where campus_id = any($1)`, [ids]);
    await db.query("delete from campuses where id = any($1)", [ids]);
  }
  await db.query("delete from enroll_log where created_at < now() - interval '1 day'");
  return ids.length;
}
