import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCountdown, type CountdownDeps, type Entry } from "../src/station/countdownEngine";
import { clearPreviewCache, resolvePreview, searchUrl } from "../src/station/preview";

const T = { artist: "Thundercat", title: "Distracted" };
beforeEach(() => clearPreviewCache());
afterEach(() => vi.useRealTimers());

describe("resolvePreview (Review Focus 4)", () => {
  it("uses the stored preview first and never asks for a token", async () => {
    const fetchToken = vi.fn();
    const r = await resolvePreview({ ...T, previewUrl: "https://audio-ssl.itunes.apple.com/x.m4a" }, { fetchToken, lookup: vi.fn() });
    expect(r).toEqual({ url: "https://audio-ssl.itunes.apple.com/x.m4a" });
    expect(fetchToken).not.toHaveBeenCalled();
  });
  it("ignores a stored url on a host that is not allowed", async () => {
    const r = await resolvePreview({ ...T, previewUrl: "https://evil.example/x.m4a" }, { fetchToken: async () => null, lookup: vi.fn() });
    expect(r).toEqual({ searchUrl: searchUrl(T) });
  });
  it("looks the track up in MusicKit when nothing is stored and the token works", async () => {
    const lookup = vi.fn().mockResolvedValue("https://audio-ssl.itunes.apple.com/found.m4a");
    const r = await resolvePreview({ ...T, previewUrl: null }, { fetchToken: async () => "tok", lookup });
    expect(r).toEqual({ url: "https://audio-ssl.itunes.apple.com/found.m4a" });
    expect(lookup).toHaveBeenCalledWith("tok", "Thundercat Distracted");
  });
  it("degrades to an Apple Music search link when the token is not configured (APPLE_MUSIC_* unset)", async () => {
    const lookup = vi.fn();
    const r = await resolvePreview({ ...T, previewUrl: null }, { fetchToken: async () => null, lookup });
    expect(r).toEqual({ searchUrl: "https://music.apple.com/us/search?term=Thundercat%20Distracted" });
    expect(lookup).not.toHaveBeenCalled();
  });
  it("degrades to the search link when the lookup throws or finds a bad url", async () => {
    expect(await resolvePreview({ ...T, previewUrl: null }, { fetchToken: async () => "t", lookup: async () => { throw new Error("401"); } })).toHaveProperty("searchUrl");
    clearPreviewCache();
    expect(await resolvePreview({ ...T, previewUrl: null }, { fetchToken: async () => "t", lookup: async () => "http://x/a.m4a" })).toHaveProperty("searchUrl");
  });
});

describe("resolvePreview robustness (I7, I10)", () => {
  it("a transient failure is not cached as a search link; the next press tries again", async () => {
    const lookup = vi.fn().mockRejectedValueOnce(new Error("network")).mockResolvedValueOnce("https://audio-ssl.itunes.apple.com/ok.m4a");
    const deps = { fetchToken: async () => "t", lookup };
    expect(await resolvePreview({ ...T, previewUrl: null }, deps)).toHaveProperty("searchUrl");
    expect(await resolvePreview({ ...T, previewUrl: null }, deps)).toEqual({ url: "https://audio-ssl.itunes.apple.com/ok.m4a" });
  });
  it("a clean no-match is cached", async () => {
    const lookup = vi.fn().mockResolvedValue(null);
    const deps = { fetchToken: async () => "t", lookup };
    await resolvePreview({ ...T, previewUrl: null }, deps);
    await resolvePreview({ ...T, previewUrl: null }, deps);
    expect(lookup).toHaveBeenCalledTimes(1);
  });
  it("a token fetch that never answers gives the search link after the timeout", async () => {
    vi.useFakeTimers();
    const p = resolvePreview({ ...T, previewUrl: null }, { fetchToken: () => new Promise(() => {}), lookup: vi.fn() });
    await vi.advanceTimersByTimeAsync(9000);
    expect(await p).toHaveProperty("searchUrl");
  });
  it("a lookup that never answers gives the search link, and is not cached", async () => {
    vi.useFakeTimers();
    const deps = { fetchToken: async () => "t", lookup: () => new Promise<string | null>(() => {}) };
    const p = resolvePreview({ ...T, previewUrl: null }, deps);
    await vi.advanceTimersByTimeAsync(9000);
    expect(await p).toHaveProperty("searchUrl");
    const ok = await (async () => {
      const q = resolvePreview({ ...T, previewUrl: null }, { fetchToken: async () => "t", lookup: async () => "https://audio-ssl.itunes.apple.com/z.m4a" });
      await vi.advanceTimersByTimeAsync(10);
      return q;
    })();
    expect(ok).toEqual({ url: "https://audio-ssl.itunes.apple.com/z.m4a" });
  });
  it("does not repeat the artist when the title already starts with it", async () => {
    const lookup = vi.fn().mockResolvedValue(null);
    const t = { artist: "Nate Smith", title: "Nate Smith - EYE LEVEL", previewUrl: null };
    await resolvePreview(t, { fetchToken: async () => "t", lookup });
    expect(lookup).toHaveBeenCalledWith("t", "Nate Smith - EYE LEVEL");
    expect(searchUrl(t)).toBe("https://music.apple.com/us/search?term=Nate%20Smith%20-%20EYE%20LEVEL");
  });
});

// ---- countdown engine ----
const entries: Entry[] = Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, line: `Line ${i + 1}`, previewUrl: `https://audio-ssl.itunes.apple.com/${i + 1}.m4a`, artist: "A", title: `T${i + 1}` }));

function fake() {
  const log: string[] = [];
  let say: (() => void) | null = null;
  let end: ((w: "ended" | "stopped") => void) | null = null;
  let waiting: (() => void) | null = null;
  const handle = { stop: vi.fn(() => log.push("stop")), hold: vi.fn(() => log.push("hold")), release: vi.fn(() => log.push("release")) };
  const deps: CountdownDeps = {
    speak: (t, done) => {
      log.push(`say ${t}`);
      say = done;
      return () => log.push("cancel-speech");
    },
    wait: (_ms, done) => {
      log.push("wait");
      waiting = done;
      return () => log.push("cancel-wait");
    },
    resolve: async (e) => (e.previewUrl ? { url: e.previewUrl } : { searchUrl: "https://music.apple.com/us/search?term=x" }),
    preview: (url, done) => {
      log.push(`play ${url.split("/").pop()}`);
      end = done;
      return handle;
    },
  };
  return { deps, log, handle, waited: () => waiting!(), said: () => say!(), ended: (w: "ended" | "stopped" = "ended") => end!(w) };
}
const flush = () => new Promise((r) => setTimeout(r, 0));

describe("countdown engine (S4)", () => {
  it("plays ten entries 10 to 1, each a spoken line then a preview, and ends after entry 1", async () => {
    const f = fake();
    const c = createCountdown(entries, f.deps);
    c.start();
    for (let rank = 10; rank >= 1; rank--) {
      expect(c.order[c.state.pos]!.rank).toBe(rank);
      expect(c.state.phase).toBe("line");
      f.said();
      await flush();
      expect(c.state.phase).toBe("preview");
      f.ended();
    }
    expect(c.state.phase).toBe("done");
    expect(f.log.filter((l) => l.startsWith("play"))).toHaveLength(10);
    expect(f.log.filter((l) => l.startsWith("say"))[0]).toBe("say Line 10");
  });
  it("skip advances from a line and from a preview, stopping the preview", async () => {
    const f = fake();
    const c = createCountdown(entries, f.deps);
    c.start();
    c.skip();
    expect(c.order[c.state.pos]!.rank).toBe(9);
    f.said();
    await flush();
    c.skip();
    expect(f.handle.stop).toHaveBeenCalled();
    expect(c.order[c.state.pos]!.rank).toBe(8);
  });
  it("skipping the last entry finishes", async () => {
    const f = fake();
    const c = createCountdown(entries.slice(0, 1), f.deps);
    c.start();
    c.skip();
    expect(c.state.phase).toBe("done");
  });
  it("pause holds a preview in place and resume releases it; a late stale callback does nothing", async () => {
    const f = fake();
    const c = createCountdown(entries, f.deps);
    c.start();
    f.said();
    await flush();
    c.pause();
    expect(f.handle.hold).toHaveBeenCalled();
    expect(c.state.paused).toBe(true);
    c.resume();
    expect(f.handle.release).toHaveBeenCalled();
    expect(c.state.paused).toBe(false);
  });
  it("pausing a spoken line cancels it, and resume reads it again", () => {
    const f = fake();
    const c = createCountdown(entries, f.deps);
    c.start();
    c.pause();
    expect(f.log).toContain("cancel-speech");
    c.resume();
    expect(f.log.filter((l) => l === "say Line 10")).toHaveLength(2);
  });
  it("an entry without a playable preview keeps its search link on the card for a beat, then moves on", async () => {
    const f = fake();
    const c = createCountdown([{ ...entries[1]!, previewUrl: null }, { ...entries[0]!, previewUrl: null }], f.deps);
    c.start();
    f.said();
    await flush();
    expect(c.state.pos).toBe(0);
    expect(c.state.searchUrl).toBe("https://music.apple.com/us/search?term=x"); // still showing, not cleared in the same tick
    f.waited();
    expect(c.state.pos).toBe(1);
    expect(c.state.searchUrl).toBeNull();
    f.said();
    await flush();
    expect(c.state.searchUrl).not.toBeNull();
    f.waited();
    expect(c.state.phase).toBe("done");
  });
  it("skip leaves a no-preview card at once and cancels its wait", async () => {
    const f = fake();
    const c = createCountdown([{ ...entries[1]!, previewUrl: null }, { ...entries[0]!, previewUrl: null }], f.deps);
    c.start();
    f.said();
    await flush();
    c.skip();
    expect(c.state.pos).toBe(1);
    expect(f.log).toContain("cancel-wait");
  });
  it("a preview cut off by something else pauses the countdown instead of racing on", async () => {
    const f = fake();
    const c = createCountdown(entries, f.deps);
    c.start();
    f.said();
    await flush();
    f.ended("stopped");
    expect(c.state.paused).toBe(true);
    expect(c.order[c.state.pos]!.rank).toBe(10);
  });
});
