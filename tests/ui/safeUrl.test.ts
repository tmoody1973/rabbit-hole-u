import { describe, expect, it } from "vitest";
import { safeMediaUrl, safeUrl } from "../../src/openui/safeUrl";

const ORIGIN = "https://rabbit.example";

describe("safeUrl (links)", () => {
  it("accepts https and normalizes", () => {
    expect(safeUrl("https://github.com/owner/repo")).toBe("https://github.com/owner/repo");
    expect(safeUrl("HTTPS://GitHub.com/x")).toBe("https://github.com/x");
  });
  it.each([
    "javascript:alert(1)", "JaVaScRiPt:alert(1)", " javascript:alert(1)", "java\nscript:alert(1)",
    "data:text/html,<script>1</script>", "http://github.com/x", "ftp://x.com/a", "//evil.com/x",
    "/relative", "", "https://", "https://user:pw@github.com/x", "https://github.com@evil.com/x",
  ])("rejects %j", (u) => expect(safeUrl(u, undefined, ORIGIN)).toBeUndefined());
  it("rejects non-strings", () => {
    expect(safeUrl(undefined)).toBeUndefined();
    expect(safeUrl(42)).toBeUndefined();
  });
});

describe("safeMediaUrl (artwork and preview)", () => {
  it.each([
    "https://is1-ssl.mzstatic.com/image/thumb/a.jpg",
    "https://audio-ssl.itunes.apple.com/p.m4a",
    "https://i.scdn.co/image/abc",
    "https://p.scdn.co/mp3-preview/abc",
    "https://mosaic.scdn.co/640/x",
  ])("allows %s", (u) => expect(safeMediaUrl(u)).toBe(u));
  it.each([
    "https://evil.com/a.jpg",
    "https://i.scdn.co@evil.com/a.jpg",
    "https://i.scdn.co:pw@i.scdn.co/a.jpg",
    "https://i.scdn.co.evil.com/a.jpg",
    "https://evil.com/i.scdn.co",
    "https://mzstatic.com/a.jpg", // wildcard needs a subdomain
    "https://notmzstatic.com/a.jpg",
    "http://i.scdn.co/a.jpg",
    "data:image/png;base64,AAAA",
    "javascript:alert(1)",
    "https://і.scdn.co/a.jpg", // Cyrillic i punycodes to another host
    "https://i.scdn.cо/a.jpg", // Cyrillic o
    "https://i․scdn.co/a.jpg", // one dot leader
  ])("rejects %j", (u) => expect(safeMediaUrl(u)).toBeUndefined());
  it("allows the page's own origin, https only", () => {
    expect(safeUrl("https://rabbit.example/art/a.png", ["i.scdn.co"], ORIGIN)).toBe("https://rabbit.example/art/a.png");
    expect(safeUrl("/art/a.png", ["i.scdn.co"], ORIGIN)).toBe("https://rabbit.example/art/a.png");
    expect(safeUrl("//evil.com/a.png", ["i.scdn.co"], ORIGIN)).toBeUndefined();
    expect(safeUrl("http://rabbit.example/a.png", ["i.scdn.co"], "http://rabbit.example")).toBeUndefined();
  });
});
