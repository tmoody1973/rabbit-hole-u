import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ENROLLS_PER_DAY, claimEnrollment, enrollRequest, enrollStatus, expireVisitors, runEnrollment, validUsername } from "../netlify/functions/_lib/visitor";
import { fakeModel } from "./helpers/fake-model";
import { freshDb } from "./helpers/pglite";

let db: PGlite;
let started: string[];
const deps = () => ({ db, start: async (id: string) => void started.push(id) });
beforeEach(async () => { db = await freshDb(); started = []; });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const repo = (n: number, over = {}) => ({ name: `r${n}`, full_name: `me/r${n}`, html_url: `https://github.com/me/r${n}`, description: `repo ${n} about devtools`, language: "TypeScript", fork: false, created_at: "2026-02-01T00:00:00Z", pushed_at: "2026-03-01T00:00:00Z", stargazers_count: 1, topics: ["devtools"], ...over });
const star = (n: number, at = "2026-04-01T00:00:00Z") => ({ starred_at: at, repo: { full_name: `x/s${n}`, html_url: `https://github.com/x/s${n}`, description: `star ${n} for devtools`, language: "Go", topics: [] } });
const gh = (repos: unknown[], stars: unknown[], status = 200) => (async (url: string) => (status !== 200 ? json({}, status) : json(String(url).includes("/starred") ? stars : repos))) as unknown as typeof fetch;

describe("validUsername", () => {
  it("trims and lowercases, rejects paths and long names", () => {
    expect(validUsername("  TarikMoody ")).toBe("tarikmoody");
    expect(validUsername("../etc")).toBeNull();
    expect(validUsername("a".repeat(40))).toBeNull();
    expect(validUsername("a".repeat(39))).not.toBeNull();
    expect(validUsername("-bad")).toBeNull();
    expect(validUsername("dou--ble")).toBeNull();
  });
});

describe("rate limit and reuse", () => {
  it("queues the sixth enrollment inside a minute with retryInSec, then promotes it when a slot frees", async () => {
    for (let i = 1; i <= 5; i++) expect((await enrollRequest({ username: `user${i}` }, deps())).body).toMatchObject({ status: "enrolling" });
    expect(started).toHaveLength(5);
    const sixth = await enrollRequest({ username: "user6" }, deps());
    expect(sixth.body).toMatchObject({ status: "queued" });
    expect(started).toHaveLength(5);
    const s = await enrollStatus("user6", deps());
    expect(s.body).toMatchObject({ status: "queued", error: "queued" });
    const retry = (s.body as { retryInSec: number }).retryInSec;
    expect(retry).toBeGreaterThan(0);
    expect(retry).toBeLessThanOrEqual(60);
    await db.query<any>("update enroll_log set created_at = now() - interval '2 minutes'"); // a minute passes
    expect((await enrollStatus("user6", deps())).body).toMatchObject({ status: "enrolling" });
    expect(started).toHaveLength(6);
  });

  it("serves a campus enrolled in the last 24 hours without starting again, and re-enrolls after that", async () => {
    await db.query<any>("insert into campuses (id, username, status, step) values ('v_old', 'repeat', 'ready', 'done')");
    expect((await enrollRequest({ username: "Repeat" }, deps())).body).toEqual({ campusId: "v_old", status: "ready" });
    expect(started).toEqual([]);
    await db.query<any>("update campuses set created_at = now() - interval '25 hours'");
    const again = (await enrollRequest({ username: "repeat" }, deps())).body as { campusId: string };
    expect(again.campusId).not.toBe("v_old");
    expect(started).toEqual([again.campusId]);
  });

  it("I2: past today's enrollment ceiling a new username gets a friendly 429; an existing campus is still reused", async () => {
    await db.query<any>("insert into campuses (id, username, status, step) values ('v_have', 'havecampus', 'ready', 'done')");
    await db.query<any>(`insert into campuses (id, username, status, created_at, expires_at)
      select 'v_bulk' || g, 'bulk' || g, 'ready', date_trunc('day', now()), now() + interval '7 days' from generate_series(1, ${ENROLLS_PER_DAY}) g`);
    const r = await enrollRequest({ username: "newcomer" }, deps());
    expect(r.status).toBe(429);
    expect(r.body).toEqual({ message: "The station is busy today. Try again tomorrow." });
    expect(started).toEqual([]);
    expect((await enrollRequest({ username: "havecampus" }, deps())).body).toEqual({ campusId: "v_have", status: "ready" });
  });

  it("I6: a dead enrolling campus is reused for 10 minutes, not 30", async () => {
    await db.query<any>("insert into campuses (id, username, status, step, created_at) values ('v_dead', 'crashed', 'enrolling', 'stars', now() - interval '11 minutes')");
    const again = (await enrollRequest({ username: "crashed" }, deps())).body as { campusId: string };
    expect(again.campusId).not.toBe("v_dead");
    await db.query<any>("insert into campuses (id, username, status, step, created_at) values ('v_live', 'working', 'enrolling', 'stars', now() - interval '9 minutes')");
    expect((await enrollRequest({ username: "working" }, deps())).body).toMatchObject({ campusId: "v_live" });
  });

  it("8 parallel enrollments start at most 5 pipelines and queue the rest", async () => {
    const r = await Promise.all(Array.from({ length: 8 }, (_, i) => enrollRequest({ username: `par${i}` }, deps())));
    expect(started.length).toBeLessThanOrEqual(5);
    expect(r.filter((x) => (x.body as { status: string }).status === "queued").length).toBe(8 - started.length);
    expect((await db.query<any>("select count(*)::int n from enroll_log")).rows[0].n).toBe(started.length); // queued ones gave their slot back
  });

  it("counts itself and ties correctly with identical and microsecond timestamps", async () => {
    // five rows already in the window: three share one timestamp with microseconds, two share another
    await db.query<any>("insert into enroll_log (username, created_at) select 'x', now() - interval '10 seconds' + (case when g <= 3 then interval '123456 microseconds' else interval '654321 microseconds' end) from generate_series(1, 5) g");
    const sixth = await enrollRequest({ username: "sixth" }, deps());
    expect(sixth.body).toMatchObject({ status: "queued" });
    expect(started).toHaveLength(0);
    expect((await db.query<any>("select count(*)::int n from enroll_log")).rows[0].n).toBe(5);
  });

  it("two pollers on two queued campuses cannot exceed the cap", async () => {
    for (let i = 1; i <= 4; i++) await enrollRequest({ username: `fill${i}` }, deps()); // 4 of 5 slots used
    await db.query<any>("insert into campuses (id, username, status) values ('q1', 'qa', 'queued'), ('q2', 'qb', 'queued')");
    const before = started.length;
    await Promise.all([enrollStatus("qa", deps()), enrollStatus("qb", deps())]);
    expect(started.length - before).toBe(1); // only one slot was left
    const left = (await db.query<any>("select status from campuses where id in ('q1','q2') order by id")).rows.map((r: any) => r.status).sort();
    expect(left).toEqual(["enrolling", "queued"]);
  });

  it("marks the campus error (step null) when the background start fails, and it can be retried", async () => {
    const failing = { db, start: async () => { throw new Error("boom"); } };
    const r = await enrollRequest({ username: "flaky" }, failing);
    expect(r.body).toMatchObject({ status: "error" });
    const row = (await db.query<any>("select status, step, error from campuses where username = 'flaky'")).rows[0];
    expect(row).toEqual({ status: "error", step: null, error: "failed" });
    expect((await enrollStatus("flaky", failing)).body).toMatchObject({ status: "error", error: "failed" });
    const again = await enrollRequest({ username: "flaky" }, deps());
    expect(again.body).toMatchObject({ status: "enrolling" });
  });

  it("restarts created_at when a queued campus is promoted, so a long queue is not swept as stuck", async () => {
    await db.query<any>("insert into campuses (id, username, status, created_at, expires_at) values ('v_q', 'waiter', 'queued', now() - interval '45 minutes', now() + interval '7 days')");
    expect((await enrollStatus("waiter", deps())).body).toMatchObject({ status: "enrolling" });
    await expireVisitors(db);
    expect((await db.query<any>("select status from campuses where id = 'v_q'")).rows[0].status).toBe("enrolling");
  });

  it("reports a campus past expires_at as expired (404)", async () => {
    await db.query<any>("insert into campuses (id, username, status, expires_at) values ('v_x', 'gone', 'ready', now() - interval '1 hour')");
    const r = await enrollStatus("gone", deps());
    expect(r.status).toBe(404);
    expect(r.body).toMatchObject({ message: expect.stringContaining("expired") });
  });

  it("rejects a bad username with 400", async () => {
    expect((await enrollRequest({ username: "../etc" }, deps())).status).toBe(400);
  });
});

describe("pipeline", () => {
  async function enroll(name: string, fetchFn: typeof fetch) {
    const { campusId } = (await enrollRequest({ username: name }, deps())).body as { campusId: string };
    expect(await claimEnrollment(db, campusId)).toBe(name);
    expect(await claimEnrollment(db, campusId)).toBeNull(); // a retried invocation runs nothing
    await runEnrollment(campusId, name, { db, fetchFn, callFn: fakeModel() });
    return campusId;
  }

  it("a GitHub 404 sets unknown_user", async () => {
    await enroll("ghost", gh([], [], 404));
    expect((await enrollStatus("ghost", deps())).body).toMatchObject({ status: "error", error: "unknown_user" });
  });

  it("no 2026 repos or stars sets no_2026_activity", async () => {
    await enroll("quiet", gh([repo(1, { created_at: "2025-01-01T00:00:00Z", pushed_at: "2025-02-01T00:00:00Z" }), repo(2, { fork: true })], [star(1, "2025-05-01T00:00:00Z")]));
    expect((await enrollStatus("quiet", deps())).body).toMatchObject({ status: "error", error: "no_2026_activity" });
  });

  it("builds items, courses, reading lists, a committee, a degree and a transcript, then reads as ready", async () => {
    const id = await enroll("busy", gh([1, 2, 3, 4].map((n) => repo(n)), [1, 2, 3, 4].map((n) => star(n))));
    expect((await enrollStatus("busy", deps())).body).toEqual({ status: "ready", step: "done" });
    const n = async (t: string) => (await db.query<any>(`select count(*)::int n from ${t} where campus_id = $1`, [id])).rows[0].n;
    expect(await n("items")).toBe(8);
    expect(await n("courses")).toBeGreaterThan(0);
    expect(await n("committee")).toBe(4);
    expect(await n("passages")).toBe(8);
    expect(await n("receipts")).toBeGreaterThan(5);
    const prose = (await db.query<any>("select kind from prose where campus_id = $1", [id])).rows.map((r: any) => r.kind);
    expect(prose).toContain("transcript");
    expect((await db.query<any>("select count(*)::int n from pages where campus_id = $1 and kind = 'transcript'", [id])).rows[0].n).toBe(1);
    expect(prose.filter((k: string) => k === "degree")).toHaveLength(3);
  });
});

describe("expireVisitors", () => {
  // one row per table that carries campus_id, so a new table without a delete here fails this test
  const ROWS: Record<string, (id: string) => [string, unknown[]]> = {
    items: (id) => ["insert into items (id, campus_id, source, building, title, url, happened_at) values ($1,$1,'github_repo','workshop','t','u','2026-01-01')", [id]],
    passages: (id) => ["insert into items (id, campus_id, source, building, title, url, happened_at) values ($1||'p',$1,'github_repo','workshop','t','u','2026-01-01')", [id]],
    courses: (id) => ["insert into courses (id, campus_id, code) values ($1,$1,'X 1')", [id]],
    reading_lists: (id) => ["insert into reading_lists (project_item_id, source_item_id, campus_id) values ($1||'a','b',$1)", [id]],
    pages: (id) => ["insert into pages (id, campus_id, openui) values ($1,$1,'x')", [id]],
    requests: (id) => ["insert into requests (campus_id) values ($1)", [id]],
    pa_lines: (id) => ["insert into pa_lines (id, campus_id) values ($1,$1)", [id]],
    prose: (id) => ["insert into prose (id, campus_id) values ($1,$1)", [id]],
    committee: (id) => ["insert into committee (campus_id, seat) values ($1,'chair')", [id]],
    receipts: (id) => ["insert into receipts (campus_id) values ($1)", [id]],
    campus_migrations: (id) => ["insert into campus_migrations (name, campus_id) values ($1,$1)", [id]],
  };

  it("empties every campus_id table for an 8-day-old visitor and leaves a 6-day-old one whole", async () => {
    const tables = (await db.query<any>("select distinct table_name from information_schema.columns where column_name = 'campus_id' and table_schema = 'public'")).rows.map((r: any) => r.table_name).sort();
    expect(tables).toEqual([...Object.keys(ROWS), "campuses"].filter((t) => t !== "campuses").sort()); // campuses has no campus_id column
    for (const [id, days] of [["v_8", 8], ["v_6", 6]] as const) {
      await db.query<any>("insert into campuses (id, username, status, created_at, expires_at) values ($1, $1, 'ready', now() - $2 * interval '1 day', now() - $2 * interval '1 day' + interval '7 days')", [id, days]);
      for (const t of Object.keys(ROWS)) {
        if (t === "passages") continue;
        const [sql, p] = ROWS[t](id);
        await db.query<any>(sql, p);
      }
      await db.query<any>("insert into passages (item_id, campus_id, position, body) values ($1, $1, 0, 'b')", [id]);
    }
    expect(await expireVisitors(db)).toBe(1);
    for (const t of tables) {
      const ids = (await db.query<any>(`select distinct campus_id from ${t} order by 1`)).rows.map((x: any) => x.campus_id);
      expect(ids, t).toEqual(["v_6"]);
    }
    expect((await db.query<any>("select id from campuses")).rows).toEqual([{ id: "v_6" }]);
  });

  it("sweeps campuses stuck enrolling for 30 minutes to error, leaving fresh ones alone", async () => {
    await db.query<any>("insert into campuses (id, username, status, step, created_at, expires_at) values ('v_stuck','s','enrolling','stars', now() - interval '40 minutes', now() + interval '7 days'), ('v_fresh','f','enrolling','repos', now(), now() + interval '7 days')");
    await expireVisitors(db);
    const rows = (await db.query<any>("select id, status, step, error from campuses order by id")).rows;
    expect(rows).toEqual([{ id: "v_fresh", status: "enrolling", step: "repos", error: null }, { id: "v_stuck", status: "error", step: null, error: "failed" }]);
  });
});
