import { afterEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb } from "./helpers/pglite";

let db: PGlite;
afterEach(async () => {
  await db.close();
});

describe("schema", () => {
  it("full-text search finds an inserted passage", async () => {
    db = await freshDb();
    await db.query(
      `insert into items (id, campus_id, source, building, title, url, happened_at)
       values ('github_repo:1', 'owner', 'github_repo', 'workshop', 'mcp server', 'https://x', now())`,
    );
    await db.query(
      `insert into passages (item_id, campus_id, position, body, topics)
       values ('github_repo:1', 'owner', 0, 'A server for the Model Context Protocol', array['mcp'])`,
    );
    const hit = await db.query(
      `select id from passages where tsv @@ websearch_to_tsquery('english','model context protocol')`,
    );
    expect(hit.rows).toHaveLength(1);
    const topic = await db.query(`select id from passages where topics @> array['mcp']`);
    expect(topic.rows).toHaveLength(1);
  });

  it("has campus_migrations", async () => {
    db = await freshDb();
    const r = await db.query<{ count: string }>(`select count(*) from campus_migrations`);
    expect(Number(r.rows[0].count)).toBe(0);
  });

  it("cascades passage deletes from items", async () => {
    db = await freshDb();
    await db.query(
      `insert into items (id, campus_id, source, building, title, url, happened_at)
       values ('a:1','owner','youtube','lecture_hall','t','u',now())`,
    );
    await db.query(`insert into passages (item_id, campus_id, position, body) values ('a:1','owner',0,'x')`);
    await db.query(`delete from items where id='a:1'`);
    const r = await db.query(`select 1 from passages`);
    expect(r.rows).toHaveLength(0);
  });
});
