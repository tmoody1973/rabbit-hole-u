import { describe, expect, it } from "vitest";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildCourses, tagAll, type Item } from "../ingest/derive";
import { Cache, makeSpend } from "../ingest/lib/model";

const item = (id: string, source: string): Item => ({ id, source, building: "x", title: id, summary: null, url: null, happened_at: "2026-03-01T00:00:00Z", meta: {} });
const rec = (o: any, cost = 0.001) => ({ via: "Netlify AI Gateway" as const, provider: o.provider, model: o.model, tokensIn: 1, tokensOut: 1, ms: 1, costUsd: cost, purpose: o.purpose });

function fixture() {
  const stars = Array.from({ length: 9 }, (_, i) => item(`github_star:s${i}`, "github_star"));
  const lone = [item("github_star:x1", "github_star"), item("github_star:x2", "github_star")];
  const tracks = "abcdefghi".split("").map((c) => item(`rhythm_lab:${c}`, "rhythm_lab"));
  const items = [...stars, ...lone, ...tracks];
  const tags = new Map<string, string[]>([...stars.map((s) => [s.id, ["dev"]] as [string, string[]]), ...lone.map((s) => [s.id, ["odd"]] as [string, string[]]), ...tracks.map((t) => [t.id, ["jazz"]] as [string, string[]])]);
  const play = (date: string, theme: string, c: string) => ({ date, theme, is_special: true, track_item_id: `rhythm_lab:${c}` });
  const airplays = [
    ...["a", "b", "c", "d"].map((c) => play("2026-02-14", "Valentine", c)),
    ...["a", "e", "f", "g", "h"].map((c) => play("2026-11-01", "Holiday", c)), // a aired in both
  ];
  return { items, tags, airplays, by: new Map(items.map((i) => [i.id, i])) };
}

describe("buildCourses", () => {
  it("puts a track in its earliest special only, merges small clusters, and credits min(5, ceil(n/4))", async () => {
    const f = fixture();
    const spend = makeSpend(join(mkdtempSync(join(tmpdir(), "c-")), "r.jsonl"), 5, async (o) => {
      const text = o.purpose === "derive:courses" ? JSON.stringify({ courses: [{ code: "DEV 101", title: "Dev", tags: ["dev"] }, { code: "ODD 101", title: "Odd", tags: ["odd"] }] })
        : o.purpose === "derive:blurbs" ? JSON.stringify({ blurbs: { "DEV 101": "Dev covers 9 stars." } }) : "";
      return { text, receipt: rec(o) };
    });
    const cache = new Cache(mkdtempSync(join(tmpdir(), "cc-")));
    const courses = await buildCourses(f.items, f.tags, f.airplays, f.by, spend, cache);
    const ids = courses.flatMap((c) => c.item_ids);
    expect(new Set(ids).size).toBe(ids.length);
    const find = (t: string) => courses.find((c) => c.title === t)!;
    expect(find("Valentine").item_ids).toContain("rhythm_lab:a");
    expect(find("Holiday").item_ids).not.toContain("rhythm_lab:a");
    expect(find("Holiday").item_ids).toHaveLength(4);
    expect(courses.find((c) => c.code === "ODD 101")).toBeUndefined(); // two items merged into independent study
    expect(courses.find((c) => c.kind === "independent")!.item_ids).toEqual(expect.arrayContaining(["github_star:x1", "github_star:x2", "rhythm_lab:i"]));
    expect(find("Dev").credits).toBe(3);
    for (const c of courses) { expect(c.credits).toBe(Math.min(5, Math.ceil(c.item_ids.length / 4))); expect(c.blurb.length).toBeGreaterThan(0); }
  });
});

describe("tagAll waves", () => {
  it("gives the same tags at concurrency 1 and 4, and 4 runs four batches at once", async () => {
    const items = Array.from({ length: 200 }, (_, i) => item(`github_star:z${i}`, "github_star"));
    const run = async (concurrency: number) => {
      let live = 0, peak = 0;
      const spend = makeSpend(join(mkdtempSync(join(tmpdir(), "t-")), "r.jsonl"), 5, async (o) => {
        live++; peak = Math.max(peak, live);
        await new Promise((r) => setTimeout(r, 5));
        live--;
        const n = (o.user.match(/^\d+\. /gm) ?? []).length;
        return { text: JSON.stringify({ tags: Object.fromEntries(Array.from({ length: n }, (_, k) => [String(k), [`t${k % 3}`]])) }), receipt: rec(o) };
      });
      const tags = await tagAll(items, spend, new Cache(mkdtempSync(join(tmpdir(), "tc-"))), concurrency);
      return { tags: [...tags], peak };
    };
    const seq = await run(1), par = await run(4);
    expect(par.tags).toEqual(seq.tags);
    expect(seq.peak).toBe(1);
    expect(par.peak).toBe(4);
  });
});
