import { beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { runCommittee, tallyHonors } from "../netlify/functions/_lib/committee";
import { fakeModel } from "./helpers/fake-model";
import { freshDb } from "./helpers/pglite";

let db: PGlite;
beforeEach(async () => {
  db = await freshDb();
  await db.query<any>("insert into campuses (id, username, status) values ('v_t', 'tester', 'enrolling')");
  await db.query<any>("insert into items (id, campus_id, source, building, title, url, happened_at) values ('v_t:github_repo:a/b', 'v_t', 'github_repo', 'workshop', 'b', 'u', '2026-03-01')");
  await db.query<any>("insert into courses (id, campus_id, code, title, item_ids, credits) values ('v_t:DEV 101', 'v_t', 'DEV 101', 'Developer tools', '{v_t:github_repo:a/b}', 1)");
});

describe("runCommittee (visitor)", () => {
  it("seats four providers, stores votes and the degree, and the tally matches the votes", async () => {
    const seats = await runCommittee("v_t", { db, callFn: fakeModel() });
    expect(seats.map((s) => s.provider).sort()).toEqual(["anthropic", "gemini", "openai", "openrouter"]);
    const votes = seats.map((s) => s.vote);
    const { honors } = tallyHonors(votes as never);
    expect(honors).toBe("magna cum laude");
    const stored = await db.query<any>("select count(*)::int n from committee where campus_id = 'v_t'");
    expect(stored.rows[0].n).toBe(4);
    const degree = await db.query<any>("select ref, text from prose where campus_id = 'v_t' and kind = 'degree'");
    expect(Object.fromEntries(degree.rows.map((r: any) => [r.ref, r.text])).honors).toBe(honors);
  });

  it("with OpenRouter down seats three and the tally matches the three votes", async () => {
    const seats = await runCommittee("v_t", { db, callFn: fakeModel({ failProvider: "openrouter" }) });
    expect(seats.map((s) => s.seat)).toEqual(["chair", "craft", "curiosity"]);
    expect(new Set(seats.map((s) => s.provider)).size).toBe(3);
    // three votes: summa, magna, magna
    const honors = (await db.query<any>("select text from prose where id = 'v_t:degree:honors'")).rows[0].text;
    expect(honors).toBe(tallyHonors(seats.map((s) => s.vote) as never).honors);
    expect(honors).toBe("magna cum laude");
    expect((await db.query<any>("select count(*)::int n from committee where campus_id = 'v_t'")).rows[0].n).toBe(3);
  });

  it("a tie goes to the chair's vote", () => {
    expect(tallyHonors(["summa cum laude", "cum laude"]).honors).toBe("summa cum laude");
  });
});
