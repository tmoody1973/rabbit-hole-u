import { describe, expect, it } from "vitest";
import { checkCitations, extractItemIds } from "../netlify/functions/_lib/citations";
import { fixUrls, parsePage, serialize } from "../netlify/functions/_lib/page";
import { dropBlocks } from "../netlify/functions/_lib/examiner";

const page = `root = TranscriptPage("T", "A.", [c1, s, FlyTo("library")])
c1 = ItemCard("itm_a", "One", "youtube", "Mar 4")
s = Syllabus("Path", [ItemCard("itm_b", "Two", "youtube", "Mar 5"), LectureMoment("itm_c", "a quote", "Vid")])`;

describe("citations", () => {
  it("rejects itemId itm_fake that retrieval never returned", () => {
    const bad = `root = TranscriptPage("T", "A.", [ItemCard("itm_fake", "X", "youtube", "Mar 4")])`;
    expect(checkCitations(bad, new Set(["itm_a"]))).toEqual({ ok: false, unknown: ["itm_fake"] });
  });

  it("finds ids nested in syllabus items and passes when all are allowed", () => {
    expect(extractItemIds(page)).toEqual(["itm_a", "itm_b", "itm_c"]);
    expect(checkCitations(page, new Set(["itm_a", "itm_b", "itm_c"])).ok).toBe(true);
  });

  it("dropBlocks removes only the failing entries and the result still parses", () => {
    const out = dropBlocks(page, ["itm_b"]);
    expect(extractItemIds(out)).toEqual(["itm_a", "itm_c"]);
    expect(out).toContain('FlyTo("library")');
    expect(dropBlocks(page, ["itm_a"])).not.toContain("itm_a");
  });

  it("dropBlocks removes a block whose list would be left empty", () => {
    const one = `root = TranscriptPage("T", "A.", [TopList("Top", [{itemId: "itm_a", label: "L", reason: "R"}]), ItemCard("itm_b", "Two", "youtube", "Mar 5")])`;
    expect(extractItemIds(dropBlocks(one, ["itm_a"]))).toEqual(["itm_b"]);
  });

  it("fixUrls resets url/fullUrl to the stored item url and keeps only http(s) preview links", () => {
    const t = `root = TranscriptPage("T", "A.", [TrackPreview("itm_a", "Song", "Artist", "javascript:x", "data:audio/mp3;base64,AA", "javascript:y")])`;
    const fixed = serialize(fixUrls(parsePage(t).root, new Map([["itm_a", "https://music.example/a"]])));
    expect(fixed).toContain("https://music.example/a");
    expect(fixed).not.toMatch(/javascript:|data:/);
    expect(parsePage(fixed).problems).toEqual([]);
  });

  it("M9: previewUrl and artworkUrl are overwritten from the item's own media, dropped when the item has none", () => {
    const t = `root = TranscriptPage("T", "A.", [TrackPreview("itm_a", "Song", "Artist", "https://evil.example/a", "https://evil.example/b.mp3", "https://evil.example/c.jpg"), TrackPreview("itm_b", "Two", "Artist", "https://evil.example/a", "https://evil.example/b.mp3", "https://evil.example/c.jpg")])`;
    const media = new Map([["itm_a", { previewUrl: "https://p.scdn.co/own.m4a", artworkUrl: "https://is1.mzstatic.com/own.jpg" }]]);
    const fixed = serialize(fixUrls(parsePage(t).root, new Map(), media));
    expect(fixed).toContain("https://p.scdn.co/own.m4a");
    expect(fixed).toContain("https://is1.mzstatic.com/own.jpg");
    expect(fixed).not.toContain("evil.example/b.mp3");
    expect(fixed).not.toContain("evil.example/c.jpg");
  });
});
