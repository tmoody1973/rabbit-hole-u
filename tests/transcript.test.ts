import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { ask } from "../netlify/functions/ask";
import { page } from "../netlify/functions/page";
import { checkCitations } from "../netlify/functions/_lib/citations";
import { parsePage } from "../netlify/functions/_lib/page";
import { freshDb } from "./helpers/pglite";
import { seed } from "./helpers/seed";

let db: PGlite;
let calls = 0;
const call = (async () => { calls++; throw new Error("transcripts must not call a model"); }) as never;

beforeAll(async () => {
  db = await freshDb();
  await seed(db);
  await db.query("insert into items (id, campus_id, source, building, title, url, happened_at, meta) values ('devpost:w', 'owner', 'devpost', 'trophy_case', 'Winning build', 'https://devpost.com/w', '2026-05-02', $1)", [JSON.stringify({ winner: true, prizes: ["Design Award"] })]);
  await db.query("insert into courses (id, campus_id, code, title, blurb, item_ids, credits) values ('owner:DEV 101', 'owner', 'DEV 101', 'Systems', 'Rust and Postgres', '{youtube:v1,youtube:v3,github_repo:r1}', 1), ('owner:EMPTY', 'owner', 'EMP 100', 'Ghost', 'no items', '{}', 0)");
  await db.query("insert into prose (id, campus_id, kind, ref, text) values ('owner:degree:title','owner','degree','title','Bachelor of Arts in Systems'), ('owner:degree:citation','owner','degree','citation','Granted magna cum laude.'), ('owner:transcript:owner','owner','transcript','owner','A year of building and reading.')");
  await db.query("insert into campuses (id, username, status) values ('v_k', 'kim', 'ready'), ('v_busy', 'busy', 'enrolling')");
  await db.query("insert into items (id, campus_id, source, building, title, url, happened_at) values ('v_k:github_repo:k/a', 'v_k', 'github_repo', 'workshop', 'a', 'https://github.com/k/a', '2026-03-01')");
  await db.query("insert into courses (id, campus_id, code, title, item_ids, credits) values ('v_k:DEV 101', 'v_k', 'DEV 101', 'Tools', '{v_k:github_repo:k/a}', 1)");
}, 60_000);

describe("POST /api/ask kind=transcript", () => {
  it("builds a valid TranscriptPage from the campus's own rows with no model call, citing only its items", async () => {
    const r = await ask({ campusId: "owner", kind: "transcript" }, { db, call });
    expect(r.status).toBe(200);
    if (r.status !== 200) return;
    const { root, problems } = parsePage(r.body.openui);
    expect(problems).toEqual([]);
    expect(root.props.title).toBe("Bachelor of Arts in Systems");
    expect(r.body).toMatchObject({ fromStacks: false, building: "registrar", receipts: [], spoken: "A year of building and reading." });
    const ids = (await db.query<any>("select id from items where campus_id = 'owner'")).rows.map((x: any) => x.id);
    expect(checkCitations(r.body.openui, new Set(ids)).ok).toBe(true);
    expect(r.body.openui).toContain("CourseCard");
    expect(r.body.openui).not.toContain("Ghost"); // a course with no items has nothing to cite
    expect(r.body.openui).toContain("Design Award");
    expect(calls).toBe(0);
    expect((await db.query<any>("select kind from pages where id = $1", [r.body.pageId])).rows[0].kind).toBe("transcript");
  });

  it("is cached per campus", async () => {
    const a = await ask({ campusId: "owner", kind: "transcript" }, { db, call });
    const b = await ask({ campusId: "owner", kind: "transcript", question: "ignored" }, { db, call });
    if (a.status !== 200 || b.status !== 200) throw new Error("expected 200");
    expect(b.body.pageId).toBe(a.body.pageId);
    expect(b.body.fromStacks).toBe(true);
    expect((await db.query<any>("select count(*)::int n from pages where campus_id = 'owner' and kind = 'transcript'")).rows[0].n).toBe(1);
  });

  it("serves a visitor campus its own page, readable at /api/page with the visitor's name", async () => {
    const r = await ask({ campusId: "v_k", kind: "transcript" }, { db, call });
    if (r.status !== 200) throw new Error("expected 200");
    expect(r.body.openui).toContain("v_k:github_repo:k/a");
    expect(r.body.openui).not.toContain("youtube:v1");
    const p = await page(r.body.pageId, { db });
    expect(p.status === 200 && p.body).toMatchObject({ kind: "transcript", campusId: "v_k", campusName: "kim" });
  });

  it("rejects an unknown kind and a campus that is still enrolling", async () => {
    expect((await ask({ campusId: "owner", kind: "syllabus" }, { db, call })).status).toBe(400);
    expect((await ask({ campusId: "v_busy", kind: "transcript" }, { db, call })).status).toBe(409);
    expect((await ask({ campusId: "owner" }, { db, call })).status).toBe(400); // no question, no kind
  });
});
