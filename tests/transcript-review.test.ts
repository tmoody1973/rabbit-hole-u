import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ask } from "../netlify/functions/ask";
import { page } from "../netlify/functions/page";
import { campus } from "../netlify/functions/campus";
import { placementsOf } from "../netlify/functions/_lib/campus-queries";
import { parsePage } from "../netlify/functions/_lib/page";
import { issueTranscript } from "../netlify/functions/_lib/transcript";
import { freshDb } from "./helpers/pglite";
import { seed } from "./helpers/seed";

const NASTY = 'Q "quoted" \\ back\nline ] ) ( [ `tick` // not a comment /* x */     $1 ${x} 🎓';
const call = (async () => { throw new Error("no model"); }) as never;
let db: PGlite;

beforeEach(async () => {
  db = await freshDb();
  await seed(db);
  await db.query("insert into courses (id, campus_id, code, title, blurb, item_ids, credits) values ('owner:A', 'owner', 'A 1', $1, $1, '{youtube:v1}', 1)", [NASTY]);
}, 60_000);

const win = (id: string, title: string, url: string | null, prizes = ["Design Award"]) =>
  db.query("insert into items (id, campus_id, source, building, title, url, happened_at, meta) values ($1,'owner','devpost','trophy_case',$2,$3,'2026-05-02',$4)", [id, title, url, JSON.stringify({ winner: true, prizes })]);

describe("transcript content safety", () => {
  it("round-trips quotes, newlines, brackets, backticks, comment markers and U+2028 through the parser unchanged", async () => {
    await win("devpost:n", NASTY, "https://devpost.com/n", [NASTY]);
    const r = await ask({ campusId: "owner", kind: "transcript" }, { db, call });
    if (r.status !== 200) throw new Error(JSON.stringify(r));
    const { root, problems } = parsePage(r.body.openui);
    expect(problems).toEqual([]);
    const blocks = root.props.blocks.map((b: any) => b.props);
    expect(blocks.find((b: any) => b.code === "A 1")).toMatchObject({ title: NASTY, blurb: NASTY });
    expect(blocks.find((b: any) => b.itemId === "devpost:n")).toMatchObject({ title: NASTY, excerpt: NASTY });
  });

  it("drops a non-http(s) item url", async () => {
    await win("devpost:js", "JS", "javascript:alert(1)");
    await win("devpost:data", "Data", "data:text/html,hi");
    await win("devpost:ok", "Ok", "https://devpost.com/ok");
    const r = await ask({ campusId: "owner", kind: "transcript" }, { db, call });
    if (r.status !== 200) throw new Error("expected 200");
    expect(r.body.openui).not.toMatch(/javascript:|data:text/);
    expect(r.body.openui).toContain("https://devpost.com/ok");
  });
});

describe("transcript cache", () => {
  it("concurrent first calls issue one page with one id", async () => {
    const [a, b, c] = await Promise.all([1, 2, 3].map(() => issueTranscript(db, "owner")));
    expect(new Set([a.pageId, b.pageId, c.pageId]).size).toBe(1);
    expect((await db.query<any>("select count(*)::int n from pages where kind = 'transcript'")).rows[0].n).toBe(1);
  });

  it("rebuilds in place, keeping the page id, when items or the degree rows change", async () => {
    const first = await issueTranscript(db, "owner");
    expect((await issueTranscript(db, "owner")).fromStacks).toBe(true);
    await win("devpost:late", "A late win", "https://devpost.com/late");
    const second = await issueTranscript(db, "owner");
    expect(second.fromStacks).toBe(false);
    expect(second.pageId).toBe(first.pageId);
    expect(second.openui).toContain("A late win");
    expect((await issueTranscript(db, "owner")).fromStacks).toBe(true);
    await db.query("insert into prose (id, campus_id, kind, ref, text) values ('owner:degree:title','owner','degree','title','Bachelor of Late Arrivals')");
    const third = await issueTranscript(db, "owner");
    expect(third.fromStacks).toBe(false);
    expect(third.openui).toContain("Bachelor of Late Arrivals");
    expect((await db.query<any>("select count(*)::int n from pages where kind = 'transcript'")).rows[0].n).toBe(1);
  });

  it("question '' with kind transcript is not a 400", async () => {
    expect((await ask({ campusId: "owner", kind: "transcript", question: "" }, { db, call })).status).toBe(200);
  });
});

describe("campus status handling", () => {
  beforeEach(async () => {
    await db.query("insert into campuses (id, username, status, expires_at) values ('v_old', 'old', 'ready', now() - interval '1 hour'), ('v_exp', 'exp', 'expired', null), ('v_err', 'err', 'error', null), ('v_ok', 'okay', 'ready', now() + interval '1 day')");
    await db.query("insert into pages (id, campus_id, kind, question, openui) values ('pg_old','v_old','transcript','q','x'), ('pg_exp','v_exp','transcript','q','x'), ('pg_gone','v_gone','transcript','q','x'), ('pg_ok','v_ok','transcript','q','x')");
  });
  it("ask: unknown and expired campuses 404, an errored one is not served", async () => {
    for (const id of ["v_nope", "v_old", "v_exp"]) expect((await ask({ campusId: id, kind: "transcript" }, { db, call })).status).toBe(404);
    expect((await ask({ campusId: "v_err", kind: "transcript" }, { db, call })).status).not.toBe(200);
  });
  it("page: expired and deleted campuses 404, a live one names the username", async () => {
    for (const id of ["pg_old", "pg_exp", "pg_gone"]) expect((await page(id, { db })).status).toBe(404);
    const ok = await page("pg_ok", { db });
    expect(ok.status === 200 && ok.body.campusName).toBe("okay");
  });
});

describe("campus payload", () => {
  it("hides the visitor's recent questions but keeps the owner's", async () => {
    await db.query("insert into campuses (id, username, status) values ('v_q','q','ready')");
    for (const id of ["owner", "v_q"]) {
      await db.query("insert into pages (id, campus_id, kind, question, openui) values ($1,$2,'answer','What did I ship?','root = X()')", [`pg_${id}`, id]); // I5: a request shows only once it produced a stored answer page
      await db.query("insert into requests (campus_id, question, normalized, page_id) values ($1,'What did I ship?','what did i ship',$2)", [id, `pg_${id}`]);
    }
    expect((await campus("v_q", { db }))!.requests).toMatchObject({ last5: [], top: [{ question: "What did I ship?", n: 1 }] });
    expect((await campus("owner", { db }))!.requests.last5).toHaveLength(1);
  });
  it("a seat receipt with null cost omits costUsd", async () => {
    const { rows } = await db.query<any>("insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd) values ('owner','x','openai','g',1,2,3,null) returning id");
    await db.query("insert into committee values ('owner','craft','openai','g','r','cum laude',$1)", [rows[0].id]);
    const seat = (await campus("owner", { db }))!.committee[0] as any;
    expect(seat.receipt).toEqual({ provider: "openai", model: "g", tokensIn: 1, tokensOut: 2 });
  });
});

describe("placementsOf edge strings", () => {
  const m = (...prizes: unknown[]) => ({ source: "devpost", meta: { winner: true, prizes } }) as never;
  it("ignores blank and non-string elements, reads 'honourable', keeps unknown strings as wins", () => {
    expect(placementsOf([m(""), m("  "), m({}), m(null, 7), m(), m("Honourable Mention"), m("Some Odd Prize"), m("Fourth Place"), m("", "Top 10 Honorable Mention Projects")]))
      .toEqual({ winner: 2, finalist: 0, honorable: 2 });
  });
});
