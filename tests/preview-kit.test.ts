// @vitest-environment jsdom
// The MusicKit loader and the token fetch (defaultDeps): timeouts, retry after failure, the 503 "not configured" case.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetMusicKitForTests, defaultDeps } from "../src/station/preview";

beforeEach(() => {
  resetMusicKitForTests();
  delete (window as { MusicKit?: unknown }).MusicKit;
  document.head.innerHTML = "";
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const catalog = (url: string | null) => ({ data: { results: { songs: { data: [{ attributes: { previews: url ? [{ url }] : [] } }] } } } });

describe("fetchToken", () => {
  it("returns the token on 200, null on 503 (not configured)", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ token: "a.b.c" }))).mockResolvedValueOnce(new Response("{}", { status: 503 })));
    expect(await defaultDeps.fetchToken()).toBe("a.b.c");
    expect(await defaultDeps.fetchToken()).toBeNull();
  });
  it("rejects when the request never answers (8 s)", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("fetch", (_u: string, init?: RequestInit) => new Promise((_r, rej) => init?.signal?.addEventListener("abort", () => rej(new Error("aborted")))));
    const p = defaultDeps.fetchToken();
    const out = p.then(() => "resolved", () => "rejected");
    await vi.advanceTimersByTimeAsync(9000);
    expect(await out).toBe("rejected");
  });
});

describe("lookup", () => {
  it("configures MusicKit with the token and the app, then returns the first preview url", async () => {
    const music = vi.fn().mockResolvedValue(catalog("https://audio-ssl.itunes.apple.com/p.m4a"));
    const configure = vi.fn().mockResolvedValue({ api: { music } });
    (window as { MusicKit?: unknown }).MusicKit = { configure };
    expect(await defaultDeps.lookup("tok", "Thundercat Distracted")).toBe("https://audio-ssl.itunes.apple.com/p.m4a");
    expect(configure).toHaveBeenCalledWith({ developerToken: "tok", app: { name: "Rabbit Hole U", build: "1" } });
    expect(music).toHaveBeenCalledWith("/v1/catalog/us/search", { term: "Thundercat Distracted", types: ["songs"], limit: 1 });
  });
  it("returns null when the first song has no preview", async () => {
    (window as { MusicKit?: unknown }).MusicKit = { configure: async () => ({ api: { music: async () => catalog(null) } }) };
    expect(await defaultDeps.lookup("tok", "x")).toBeNull();
  });
  it("loads musickit.js once, waits for musickitloaded, and gives up after 8 s when it never fires", async () => {
    vi.useFakeTimers();
    const out = defaultDeps.lookup("tok", "x").then(() => "resolved", () => "rejected");
    expect(document.head.querySelectorAll("script[src*='musickit.js']")).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(9000);
    expect(await out).toBe("rejected");
  });
  it("a failed load can be retried", async () => {
    vi.useFakeTimers();
    const first = defaultDeps.lookup("tok", "x").then(() => "resolved", () => "rejected");
    await vi.advanceTimersByTimeAsync(9000);
    expect(await first).toBe("rejected");
    (window as { MusicKit?: unknown }).MusicKit = { configure: async () => ({ api: { music: async () => catalog("https://audio-ssl.itunes.apple.com/r.m4a") } }) };
    expect(await defaultDeps.lookup("tok", "x")).toBe("https://audio-ssl.itunes.apple.com/r.m4a");
  });
});
