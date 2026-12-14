import { describe, expect, it } from "vitest";
import { pairPurchases, scoreCountdown, splitShelves } from "../ingest/lib/score";

describe("splitShelves", () => {
  it("keeps every shelf at or under the cap when 56 of 100 stars share a tag", () => {
    const stars = Array.from({ length: 100 }, (_, i) => ({ id: `s${i}`, tags: i < 56 ? ["ai", i % 2 ? "agents" : "rag"] : [`t${i % 7}`] }));
    const shelves = splitShelves(stars);
    for (const s of shelves) expect(s.ids.length).toBeLessThanOrEqual(25);
    expect(shelves.flatMap((s) => s.ids).sort()).toEqual(stars.map((s) => s.id).sort());
  });
  it("chunks an oversized shelf that has no second tag", () => {
    const stars = Array.from({ length: 60 }, (_, i) => ({ id: `s${i}`, tags: ["ai"] }));
    const shelves = splitShelves(stars, 0.25);
    expect(Math.max(...shelves.map((s) => s.ids.length))).toBeLessThanOrEqual(15);
    expect(new Set(shelves.flatMap((s) => s.ids)).size).toBe(60);
  });
});

describe("scoreCountdown", () => {
  it("ranks a bought 2-play track above an unbought 3-play track and returns the top 10", () => {
    const tracks = Array.from({ length: 14 }, (_, i) => ({ id: `t${i}`, plays: 1, bought: false }));
    tracks.push({ id: "bought2", plays: 2, bought: true }, { id: "plain3", plays: 3, bought: false });
    const out = scoreCountdown(tracks);
    expect(out).toHaveLength(10);
    expect(out[0]).toEqual({ id: "bought2", score: 4 });
    expect(out[1]).toEqual({ id: "plain3", score: 3 });
  });
  it("breaks ties by earlier first-aired", () => {
    const out = scoreCountdown([
      { id: "late", plays: 2, bought: false, firstAired: "2026-09-01" },
      { id: "early", plays: 2, bought: false, firstAired: "2026-02-01" },
    ]);
    expect(out.map((o) => o.id)).toEqual(["early", "late"]);
  });
});

describe("pairPurchases", () => {
  const purchases = [
    { id: "p1", artist: "Ezra Collective", title: "Most High (feat. Libianca)", date: "2026-06-01", precision: "month" as const },
    { id: "p2", artist: "Someone Else", title: "Radio Song (Radio Edit)", date: "2026-03-01" },
  ];
  const tracks = [
    { id: "t1", artist: "Ezra Collective", title: "Most High", firstAired: "2026-06-11" },
    { id: "t2", artist: "Other Band", title: "Most High", firstAired: "2026-06-11" },
    { id: "t3", artist: "Someone Else", title: "Radio Song", firstAired: "2026-02-20" },
  ];
  it("matches on normalized artist and title, not title alone", () => {
    const out = pairPurchases(purchases, tracks);
    expect(out.map((o) => [o.purchaseId, o.trackId])).toEqual([["p1", "t1"], ["p2", "t3"]]);
  });
  it("days is firstAired minus purchase date and carries month precision", () => {
    const out = pairPurchases(purchases, tracks);
    expect(out[0]).toMatchObject({ days: 10, datePrecision: "month" });
    expect(out[1]).toMatchObject({ days: -9, datePrecision: "day" });
  });
});
