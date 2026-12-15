// U9: each starter must return something on the real data. Loads ingest/out/norm into PGlite and runs the repo's own
// retrieval (rules-only classification, the worst case: a useless model). Skipped when the ingest output is absent;
// point RABBIT_NORM at a norm folder (the main checkout's ingest/out/norm) to run it.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { classify, search } from "../netlify/functions/_lib/retrieve";
import { STARTERS } from "../src/station/stationData";
import { freshDb } from "./helpers/pglite";
import { scripted } from "./helpers/seed";

const NORM = process.env.RABBIT_NORM ?? join(process.cwd(), "ingest/out/norm");
const jsonl = (f: string) => readFileSync(join(NORM, f), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));

describe.skipIf(!existsSync(NORM))("starters on the real data (U9)", () => {
  let db: PGlite;
  beforeAll(async () => {
    db = await freshDb();
    for (const f of readdirSync(NORM).filter((n) => n.endsWith(".jsonl") && n !== "airplays.jsonl" && !n.endsWith(".passages.jsonl"))) {
      for (const r of jsonl(f)) {
        await db.query("insert into items (id, campus_id, source, building, title, summary, url, happened_at, meta) values ($1,'owner',$2,$3,$4,$5,$6,$7,$8) on conflict do nothing", [r.id, r.source, r.building, r.title, r.summary, r.url, r.happened_at, JSON.stringify(r.meta ?? {})]);
      }
    }
    for (const f of readdirSync(NORM).filter((n) => n.endsWith(".passages.jsonl"))) {
      for (const p of jsonl(f)) await db.query("insert into passages (item_id, campus_id, position, body) select $1,'owner',$2,$3 where exists (select 1 from items where id = $1)", [p.item_id, p.position, p.body]);
    }
  }, 120_000);

  for (const q of STARTERS) {
    it(`"${q}" finds real items with rules alone`, async () => {
      const c = await classify(q, scripted({ classify: () => "not json" }));
      const hits = await search(db, "owner", c);
      console.log(`starter "${q}" -> ${JSON.stringify(c)} -> ${hits.length} hits, ${new Set(hits.map((h) => h.itemId)).size} items`);
      expect(hits.length).toBeGreaterThan(0);
    });
  }

  it("the second starter carries a source cue and a month, so it never depends on the model", async () => {
    const c = await classify(STARTERS[1], scripted({ classify: () => "not json" }));
    expect(c.sources).toEqual(["github_repo"]);
    expect(c.month).toBe(10);
  });
});
