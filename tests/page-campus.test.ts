import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { page } from "../netlify/functions/page";
import { freshDb } from "./helpers/pglite";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
  await db.query("insert into campuses (id, username, status) values ('v_ada', 'ada-l', 'ready')");
  await db.query("insert into pages (id, campus_id, kind, question, openui) values ('pg_o', 'owner', 'answer', 'q', 'root = x'), ('pg_v', 'v_ada', 'transcript', 'q', 'root = x')");
}, 60_000);

describe("GET /api/page campus fields", () => {
  it("owner page names Tarik Moody", async () => {
    const r = await page("pg_o", { db });
    expect(r.status === 200 && r.body).toMatchObject({ id: "pg_o", kind: "answer", campusId: "owner", campusName: "Tarik Moody" });
  });
  it("visitor page carries the stored username as the campus name", async () => {
    const r = await page("pg_v", { db });
    expect(r.status === 200 && r.body).toMatchObject({ campusId: "v_ada", campusName: "ada-l" });
  });
});
