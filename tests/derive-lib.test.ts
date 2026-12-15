import { describe, expect, it } from "vitest";
import { numbersOk, makeSpend, parseJson } from "../ingest/lib/model";
import { pickLooseHit, pickSearchHit, toMatch } from "../ingest/lib/apple";
import { gated } from "../ingest/lib/prose";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const fakeReceipt = (cost: number) => ({ via: "Netlify AI Gateway" as const, provider: "anthropic" as const, model: "claude-sonnet-5-5", tokensIn: 1, tokensOut: 1, ms: 1, costUsd: cost, purpose: "t" });

describe("derive helpers", () => {
  it("numbersOk rejects an invented count and accepts commas", () => {
    expect(numbersOk("1,031 stars in 2026", [1031])).toBe(true);
    expect(numbersOk("Ninety, no: 99 stars", [1031])).toBe(false);
  });
  it("parseJson strips fences", () => {
    expect(parseJson('```json\n{"a":1}\n```')).toEqual({ a: 1 });
  });
  it("spend aborts past the cap and writes receipts", async () => {
    const dir = mkdtempSync(join(tmpdir(), "spend-"));
    const file = join(dir, "r.jsonl");
    const spend = makeSpend(file, 0.05, async (o, d) => { await d.record({ ...fakeReceipt(0.03), campusId: o.campusId }); return { text: "{}", receipt: fakeReceipt(0.03) }; });
    const o = { provider: "anthropic" as const, model: "claude-sonnet-5-5", system: "", user: "", maxTokens: 1, purpose: "t" };
    await spend.call(o);
    await expect(spend.call(o)).rejects.toThrow(/Spend cap/);
    expect(readFileSync(file, "utf8").trim().split("\n")).toHaveLength(2);
  });
  it("gated falls back to the template when the model invents a number", async () => {
    const spend = makeSpend(join(mkdtempSync(join(tmpdir(), "g-")), "r.jsonl"), 5, async () => { throw new Error("no calls expected"); });
    const out = await gated(spend, "We shipped 999 repos.", [114], "114 repos shipped in 2026.", "t");
    expect(out).toMatchObject({ text: "114 repos shipped in 2026.", path: "template" });
  });
  it("gated uses the template when a rewrite comes back empty", async () => {
    const spend = makeSpend(join(mkdtempSync(join(tmpdir(), "e-")), "r.jsonl"), 5, async () => ({ text: "  ", receipt: fakeReceipt(0.001) }));
    const out = await gated(spend, "We leverage a robust tapestry of 5 repos \u2014 truly.", [5], "5 repos shipped.", "t");
    expect(out).toMatchObject({ text: "5 repos shipped.", path: "template" });
  });
  it("search hit needs the same title and a matching artist", () => {
    const song = (name: string, artistName: string) => ({ id: "1", attributes: { name, artistName, previews: [{ url: "u" }], artwork: { url: "a/{w}x{h}.jpg" } } });
    const t = { id: "x", artist: "Ezra Collective", title: "Most High" };
    expect(pickSearchHit(t, [song("Most High", "Other Band"), song("Most High (feat. Libianca)", "Ezra Collective")])?.artworkUrl).toBe("a/300x300.jpg");
    expect(pickSearchHit(t, [song("Most High", "Other Band")])).toBeNull();
    expect(toMatch({ id: "2", attributes: { name: "n" } })).toBeNull();
    const t2 = { id: "y", artist: "Thundercat", title: "Satellite" };
    expect(pickLooseHit(t2, [song("Satellite Space Age Edition (feat. X) [from Y]", "Thundercat")])).not.toBeNull();
    expect(pickLooseHit(t2, [song("Satellite", "Someone Else")])).toBeNull();
    expect(pickLooseHit({ ...t2, title: "Satellite (Remix)" }, [song("Satellite", "Thundercat")])).toBeNull();
  });
});

describe("spend backoff budget", () => {
  it("is per call: four concurrent calls each hit 429 once and none exhausts another's 45 s", async () => {
    const slept: number[] = [];
    const seen = new Set<string>();
    const spend = makeSpend(join(mkdtempSync(join(tmpdir(), "b-")), "r.jsonl"), 5, async (o) => {
      if (!seen.has(o.user)) { seen.add(o.user); throw new Error("429 rate limited"); } // each call's first attempt fails
      return { text: "{}", receipt: fakeReceipt(0.001) };
    }, async (ms) => void slept.push(ms), 45_000);
    const base = { provider: "anthropic" as const, model: "claude-sonnet-5-5", system: "s", maxTokens: 10, purpose: "t" };
    await Promise.all(["a", "b", "c", "d"].map((u) => spend.call({ ...base, user: u })));
    expect(slept).toEqual([15_000, 15_000, 15_000, 15_000]); // a shared counter would stop the 4th at 60 s > 45 s
  });
  it("one call that keeps failing gives up once its own budget is spent", async () => {
    const slept: number[] = [];
    const spend = makeSpend(join(mkdtempSync(join(tmpdir(), "b-")), "r.jsonl"), 5, async () => { throw new Error("429"); }, async (ms) => void slept.push(ms), 45_000);
    await expect(spend.call({ provider: "anthropic", model: "claude-sonnet-5-5", system: "s", user: "u", maxTokens: 10, purpose: "t" })).rejects.toThrow("429");
    expect(slept).toEqual([15_000, 30_000]);
  });
});
