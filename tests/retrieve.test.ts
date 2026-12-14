import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { classify, rerank, ruleClassify, search } from "../netlify/functions/_lib/retrieve";
import { freshDb } from "./helpers/pglite";
import { ITEMS, scripted, seed } from "./helpers/seed";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
  await seed(db);
});

describe("classify", () => {
  it("'Videos from March' is youtube, month 3, even when the model is useless", async () => {
    const m = scripted({ classify: () => "not json" });
    expect(await classify("Videos from March", m)).toMatchObject({ sources: ["youtube"], month: 3, query: "" });
  });

  it("takes topic tags from the model and keeps rule filters", async () => {
    const m = scripted({ classify: () => '{"tags":["Rust"],"query":"ownership","month":9}' });
    expect(await classify("What did I watch in march about rust", m)).toMatchObject({ sources: ["youtube"], month: 3, tags: ["rust"], query: "ownership" });
  });

  it("rules alone strip filter words from the query", () => {
    expect(ruleClassify("What did I learn about underwater welding").query).toBe("underwater welding");
  });
});

describe("search", () => {
  it("returns only March videos for a filter-only question", async () => {
    const hits = await search(db, "owner", { sources: ["youtube"], month: 3, tags: [], query: "" });
    expect(hits.map((h) => h.itemId).sort()).toEqual(["youtube:v1", "youtube:v3"]);
    expect(hits[0].item.title).toBeTruthy();
  });

  it("full text finds the passage; topic tags widen the net", async () => {
    expect((await search(db, "owner", { tags: [], query: "ownership" })).map((h) => h.itemId)).toEqual(["youtube:v1"]);
    const wide = await search(db, "owner", { tags: ["postgres"], query: "ownership" });
    expect(wide.map((h) => h.itemId).sort()).toEqual(["youtube:v1", "youtube:v3"]);
  });

  it("nothing matches nothing, and another campus is invisible", async () => {
    expect(await search(db, "owner", { tags: [], query: "underwater welding" })).toEqual([]);
    expect(await search(db, "someone-else", { tags: [], query: "ownership" })).toEqual([]);
  });

  it("falls back to the filter when the words match nothing", async () => {
    const hits = await search(db, "owner", { sources: ["youtube"], month: 4, tags: [], query: "zzz" });
    expect(hits.map((h) => h.itemId)).toEqual(["youtube:v2"]);
  });
});

describe("rerank", () => {
  const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: i, itemId: `x${i}`, position: 0, body: "b", topics: [], item: { ...ITEMS[0], id: `x${i}`, campusId: "owner" } as any }));

  it("skips the model for twelve or fewer", async () => {
    const m = scripted({});
    expect(await rerank("q", mk(12), m)).toHaveLength(12);
    expect(m.total()).toBe(0);
  });

  it("keeps the model's picks, ignoring bad indexes, and falls back on junk", async () => {
    const m = scripted({ rerank: () => '{"keep":[5,99,2,5]}' });
    expect((await rerank("q", mk(20), m)).map((h) => h.itemId)).toEqual(["x5", "x2"]);
    expect(await rerank("q", mk(20), scripted({ rerank: () => "nope" }))).toHaveLength(12);
  });
});
