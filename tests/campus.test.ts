import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { campus } from "../netlify/functions/campus";
import { page } from "../netlify/functions/page";
import type { CampusPayload } from "../src/shared/api";
import { freshDb } from "./helpers/pglite";

let db: PGlite;
let c: CampusPayload;

const SHOWS = 39;
const PLAYS = 1101; // 39 * 28 + 9: the first nine shows carry one extra play
const showId = (s: number) => `RLR-${s}`;
const showDate = (s: number) => new Date(Date.UTC(2026, 0, 9 + s * 8)).toISOString().slice(0, 10); // Jan 9 .. Nov 11
const SPECIAL = 5;

/** Synthetic Rhythm Lab: Thundercat on 9 slots across shows 0-6; every other slot a one-off track by one of 400 artists. */
function rhythmLab() {
  const tcSlots = new Set([0, 1, 2, 3, 4, 5, 6].flatMap((s) => (s < 2 ? [s, s + SHOWS] : [s])));
  const items = new Map<string, any>();
  const airplays: any[] = [];
  for (let i = 0; i < PLAYS; i++) {
    const s = i % SHOWS;
    const th = tcSlots.has(i);
    const tid = th ? `th${i % 5}` : `t${i}`;
    const artist = th ? "Thundercat" : `Artist ${i % 400}`;
    if (!items.has(tid)) {
      const confirmed = th ? tid === "th0" || tid === "th1" : i % 50 === 0; // Thundercat "Distracted" has two aired tracks
      items.set(tid, {
        id: `rhythm_lab:${tid}`, building: "station", source: "rhythm_lab", title: `${artist} - Song ${tid}`,
        happened_at: showDate(s),
        meta: {
          artist, label: confirmed ? (th ? "Brainfeeder" : `Label ${i % 3}`) : null, release: confirmed ? (th ? "Distracted" : `Album ${i}`) : null,
          new_in_2026: confirmed, new_to_show: th ? tid !== "th4" : i % 2 === 0, status: (th ? tid !== "th4" : i % 2 === 0) ? "unverified_first_aired_2026" : "returning_track", first_aired: th ? "2026-01-09" : "2026-02-01",
          ...(confirmed ? { release_date: "2026-04-03", release_type: "Album" } : {}),
          ...(tid === "t10" ? { music: { preview_url: "https://p.test/10.m4a", artwork_url: "a", apple_url: "b" } } : {}),
        },
      });
    }
    airplays.push({ show_id: showId(s), show_date: showDate(s), show_title: `Show ${s}`, theme: s === SPECIAL ? "Chicago Jazz" : null, is_special: s === SPECIAL, hour: 1, position: Math.floor(i / SHOWS), track_item_id: `rhythm_lab:${tid}` });
  }
  return { items: [...items.values()], airplays };
}

const other = (id: string, building: string, source: string, date: string, meta: object = {}) =>
  ({ id, building, source, title: id, happened_at: date, meta });

beforeAll(async () => {
  db = await freshDb();
  const rl = rhythmLab();
  const items = [
    ...rl.items,
    other("github_repo:r1", "workshop", "github_repo", "2026-03-12"),
    other("youtube:v1", "lecture_hall", "youtube", "2026-03-05"),
    other("youtube:v2", "lecture_hall", "youtube", "2026-12-01"),
    other("apple_purchase:p1", "registrar", "apple_purchase", "2026-04-01", { pair: { track_id: "rhythm_lab:t10", days: 9, first_aired: "2026-04-10" } }),
    other("rhythm_lab:t2", "station", "rhythm_lab", "2026-04-02", { artist: "x" }),
  ].filter((i, n, a) => a.findIndex((j) => j.id === i.id) === n);
  items.find((i) => i.id === "rhythm_lab:t10")!.meta.countdown = { rank: 1, score: 5 };
  await db.query(
    `insert into items (id, campus_id, source, building, title, url, happened_at, meta)
     select id, 'owner', source, building, title, 'https://example.test/' || id, happened_at::timestamptz, meta from jsonb_to_recordset($1::jsonb)
     as x(id text, source text, building text, title text, happened_at text, meta jsonb)`,
    [JSON.stringify(items)],
  );
  await db.query(
    `insert into airplays select * from jsonb_to_recordset($1::jsonb)
     as x(show_id text, show_date date, show_title text, theme text, is_special boolean, hour int, position int, track_item_id text)`,
    [JSON.stringify(rl.airplays)],
  );
  await db.query("insert into courses values ('owner:SOU 301','owner','SOU 301','Soul','blurb','{youtube:v1,rhythm_lab:t10,rhythm_lab:t12}',3)");
  await db.query("insert into reading_lists values ('github_repo:r1','youtube:v1','owner',1.0)");
  await db.query("insert into pa_lines values ('owner:workshop:1','owner','workshop','Line two','[]',1),('owner:workshop:10','owner','workshop','Line eleven','[]',1),('owner:library:1','owner','library','Quiet','[]',1)");
  await db.query("insert into prose values ('owner:countdown:rank-1','owner','countdown','rhythm_lab:t10','Number one.',1),('owner:degree:title','owner','degree','title','Bachelor of Rabbit Holes',null),('owner:degree:citation','owner','degree','citation','For services.',null),('owner:audible:stats','owner','audible','stats','{\"totalHours\":23.5,\"byMonth\":[0,0,0.012,0,10.137,0.178,6.372,5.428,0,0,0,1.387]}',null)");
  await db.query("insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd) values ('owner','a','anthropic','m',1,1,1,0.25),('owner','b','gemini','m',1,1,1,0.5),('owner','c','anthropic','m',1,1,1,0.125),('visitor1','z','openai','m',1,1,1,9)");
  await db.query("insert into campus_migrations (name, campus_id, items_added) values ('m1','owner',10),('m2','owner',5),('other','visitor1',1)");
  await db.query("insert into committee values ('owner','chair','anthropic','claude','report','yes',null)");
  await db.query("insert into campuses (id, username, status) values ('visitor1','v','enrolling')");
  await db.query("insert into pages (id, campus_id, kind, question, openui) values ('pg_1','owner','answer','What?','root = X()')");
  await db.query("insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd, page_id) values ('owner','compose','anthropic','m',3,4,5,0.1,'pg_1')");
  c = (await campus("owner", { db }))!;
}, 120_000);

describe("GET /api/campus", () => {
  it("S10: Wrapped counts shows, plays and Thundercat's lead from SQL", () => {
    expect(c.wrapped.shows).toBe(39);
    expect(c.wrapped.plays).toBe(1101);
    expect(c.wrapped.topArtists[0]).toEqual({ artist: "Thundercat", plays: 9, shows: 7 });
    expect(c.wrapped.firstDate).toBe("2026-01-09");
    expect(c.wrapped.newByMonth).toHaveLength(12);
    expect(c.wrapped.newByMonth.reduce((a, b) => a + b, 0)).toBe(c.wrapped.newRegular);
    expect(c.wrapped.newToShow + c.wrapped.returning).toBe(c.wrapped.tracks);
    expect(c.wrapped.specials).toHaveLength(1);
    expect(c.wrapped.specials[0]).toMatchObject({ theme: "Chicago Jazz", tracks: 29 });
    expect(c.wrapped.releases[0]).toMatchObject({ artist: "Thundercat", release: "Distracted", tracks: 2 });
    expect(c.wrapped.labels.length).toBeGreaterThan(0);
  });

  it("N2: colophon cost is the sum of that campus's receipts only", () => {
    expect(c.colophon.costUsd).toBeCloseTo(0.975, 6);
    expect(c.colophon.calls).toBe(4);
    expect(c.colophon.providers).toBe(2);
  });

  it("N3: migrations.count equals rows in campus_migrations for the campus", () => {
    expect(c.migrations.count).toBe(2);
    expect(c.migrations.list.map((m) => m.name)).toEqual(["m1", "m2"]);
  });

  it("U6: December cumulative equals each building's count; first month is set", () => {
    for (const b of Object.values(c.buildings)) {
      expect(b.byMonth).toHaveLength(12);
      expect(b.byMonth[11]).toBe(b.count);
    }
    expect(c.buildings.lecture_hall.byMonth[1]).toBe(0);
    expect(c.buildings.lecture_hall.byMonth[2]).toBe(1);
    expect(c.buildings.lecture_hall.firstMonth).toBe(2);
    expect(c.buildings.bookstore).toMatchObject({ count: 0, latest: null, firstMonth: null });
    expect(c.buildings.lecture_hall.latest?.title).toBe("youtube:v2");
  });

  it("joins courses, trails, PA lines, pairs, countdown, committee and the degree", () => {
    expect(c.courses[0]).toMatchObject({ code: "SOU 301", itemIds: ["youtube:v1", "rhythm_lab:t10", "rhythm_lab:t12"] });
    expect(c.coursesByBuilding["SOU 301"]).toMatchObject({ lecture_hall: 1, station: 2 });
    expect(c.trails["github_repo:r1"]).toEqual([{ n: 1, itemId: "youtube:v1", building: "lecture_hall", title: "youtube:v1", date: "2026-03-05" }]);
    expect(c.paLines.filter((p) => p.building === "workshop").map((p) => p.text)).toEqual(["Line two", "Line eleven"]);
    expect(c.pairs).toHaveLength(1);
    expect(c.pairs[0]).toMatchObject({ days: 9 });
    expect(c.pairs[0].purchase.id).toBe("apple_purchase:p1");
    expect(c.pairs[0].track.id).toBe("rhythm_lab:t10");
    expect(c.countdown).toEqual([{ rank: 1, itemId: "rhythm_lab:t10", score: 5, line: "Number one.", previewUrl: "https://p.test/10.m4a" }]);
    expect(c.committee).toEqual([{ seat: "chair", provider: "anthropic", model: "claude", report: "report", vote: "yes" }]);
    expect(c.degree).toEqual({ title: "Bachelor of Rabbit Holes", citation: "For services." });
    expect(c.crate).toHaveLength(c.buildings.station.count);
    expect(c.crate.find((t) => t.itemId === "rhythm_lab:t10")?.previewUrl).toBe("https://p.test/10.m4a");
    expect(c.status).toBe("ready");
  });

  it("B7: audible listening stats come from the stats prose row; visitor campuses get none", async () => {
    const a = (c as CampusPayload & { audible?: { totalHours: number; byMonth: number[] } }).audible;
    expect(a?.totalHours).toBe(23.5);
    expect(a?.byMonth).toHaveLength(12);
    expect(a?.byMonth[4]).toBe(10.137);
    expect("audible" in (await campus("visitor1", { db }))!).toBe(false);
  });

  // I5: only requests that produced a stored answer page are shown, so a typed insult that got "nothing on file" never reaches the landing campus.
  const asked = async (q: string, normalized: string, kind: string | null = "answer") => {
    const id = `pg_${Math.random().toString(36).slice(2)}`;
    if (kind) await db.query("insert into pages (id, campus_id, kind, question, normalized, openui) values ($1,'owner',$2,$3,$4,'root = x')", [id, kind, q, normalized]);
    await db.query("insert into requests (campus_id, question, normalized, page_id) values ('owner',$1,$2,$3)", [q, normalized, kind ? id : null]);
  };

  it("N4: requests.last5 and top update after a request is stored", async () => {
    await asked("Why jazz?", "why jazz");
    await asked("why  JAZZ?", "why jazz");
    const r = (await campus("owner", { db }))!.requests;
    expect(r.last5[0].question).toBe("why  JAZZ?");
    expect(r.top[0]).toMatchObject({ n: 2 });
  });

  it("I5: a request with no stored page, or only a 'nothing on file' page, is left out of top and last5", async () => {
    await asked("a good question", "a good question");
    await asked("rude words", "rude words", null);
    await asked("buy my pills", "buy my pills", "empty");
    const r = (await campus("owner", { db }))!.requests;
    const all = [...r.top.map((t) => t.question), ...r.last5.map((t) => t.question)];
    expect(all).toContain("a good question");
    expect(all).not.toContain("rude words");
    expect(all).not.toContain("buy my pills");
  });

  it("top groups a scoped ask with the same unscoped question and shows the raw question text", async () => {
    await asked("Scoped Q", "why scoped");
    await asked("Scoped Q", "\u0001lectures\u0001why scoped");
    const t = (await campus("owner", { db }))!.requests.top.find((x) => x.question === "Scoped Q");
    expect(t).toMatchObject({ n: 2 });
  });

  describe("audible stats resilience", () => {
    const good = '{"totalHours":23.5,"byMonth":[0,0,0.012,0,10.137,0.178,6.372,5.428,0,0,0,1.387]}';
    const bad: [string, string][] = [
      ["malformed JSON", "{not json"],
      ["wrong shape", '{"hours":3}'],
      ["wrong length", '{"totalHours":1,"byMonth":[1,2,3]}'],
      ["non-numeric month", '{"totalHours":1,"byMonth":[0,0,0,0,0,0,0,0,0,0,0,"x"]}'],
      ["negative total", '{"totalHours":-1,"byMonth":[0,0,0,0,0,0,0,0,0,0,0,0]}'],
      ["negative month", '{"totalHours":1,"byMonth":[0,0,0,0,0,0,0,0,0,0,0,-2]}'],
      ["null", "null"],
    ];
    for (const [name, text] of bad) {
      it(`${name}: a normal payload without audible`, async () => {
        await db.query("update prose set text = $1 where id = 'owner:audible:stats'", [text]);
        try {
          const p = await campus("owner", { db });
          expect(p?.status).toBe("ready");
          expect(p && "audible" in p).toBe(false);
        } finally {
          await db.query("update prose set text = $1 where id = 'owner:audible:stats'", [good]);
        }
      });
    }
  });

  it("an unknown visitor id has no campus; an enrolling one reports its status with empty buildings", async () => {
    expect(await campus("nobody", { db })).toBeNull();
    const v = await campus("visitor1", { db });
    expect(v?.status).toBe("enrolling");
    expect(v?.wrapped.shows).toBe(0);
    expect(v?.colophon.costUsd).toBe(9);
  });

  it("T10-1: an expired campus is a 404; an unknown status is an error, not enrolling", async () => {
    await db.query("insert into campuses (id, username, status) values ('gone','g','expired')");
    await db.query("insert into campuses (id, username, status, expires_at) values ('lapsed','l','ready', now() - interval '1 day')");
    await db.query("insert into campuses (id, username, status) values ('weird','w','bogus')");
    await db.query("insert into campuses (id, username, status, expires_at) values ('fresh','f','ready', now() + interval '1 day')");
    expect(await campus("gone", { db })).toBeNull();
    expect(await campus("lapsed", { db })).toBeNull();
    expect((await campus("weird", { db }))?.status).toBe("error");
    expect((await campus("fresh", { db }))?.status).toBe("ready");
  });
});

describe("GET /api/page", () => {
  it("returns the stored page with its receipts", async () => {
    const r = await page("pg_1", { db });
    expect(r.status).toBe(200);
    expect(r.body).toMatchObject({ id: "pg_1", kind: "answer", question: "What?", openui: "root = X()" });
    expect((r.body as any).receipts).toHaveLength(1);
  });
  it("404s for an unknown id", async () => {
    expect((await page("pg_nope", { db })).status).toBe(404);
    expect((await page("", { db })).status).toBe(404);
  });
});

describe("I4: campus response caching", () => {
  it("a ready payload carries a short public cache header; an enrolling one does not", async () => {
    const { campusResponse, CACHE_CONTROL } = await import("../netlify/functions/campus");
    const ready = (await campus("owner", { db }))!;
    expect(campusResponse(ready).headers.get("cache-control")).toBe(CACHE_CONTROL);
    expect(CACHE_CONTROL).toBe("public, max-age=30, s-maxage=60");
    expect(campusResponse({ ...ready, status: "enrolling" }).headers.get("cache-control")).toBeNull();
  });
});
