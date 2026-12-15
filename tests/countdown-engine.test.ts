import { describe, expect, it, vi } from "vitest";
import type { PreviewEnd } from "../src/station/audio";
import { createCountdown, type CountdownDeps, type Entry } from "../src/station/countdownEngine";

const entries: Entry[] = [
  { rank: 2, line: "two", previewUrl: null, artist: "A", title: "T2" },
  { rank: 1, line: "one", previewUrl: null, artist: "B", title: "T1" },
];
const flush = () => new Promise((r) => setTimeout(r, 0));

function rig() {
  const ends: ((why: PreviewEnd) => void)[] = [];
  const spoken: string[] = [];
  const release = vi.fn();
  const hold = vi.fn();
  const deps: CountdownDeps = {
    speak: (t, done) => (spoken.push(t), queueMicrotask(done), () => {}),
    wait: () => () => {},
    resolve: async () => ({ url: "https://audio-ssl.itunes.apple.com/x.m4a" }),
    preview: (_u, done) => (ends.push(done), { stop: vi.fn(), hold, release }),
  };
  return { deps, ends, spoken, release, hold };
}

describe("countdown engine: a preview that stops on its own", () => {
  it("records why (browser refused vs another sound), and Resume replays the preview without re-reading the line", async () => {
    const r = rig();
    const c = createCountdown(entries, r.deps);
    c.start();
    await flush();
    expect(c.state.phase).toBe("preview");
    r.ends[0]!("failed");
    expect(c.state).toMatchObject({ paused: true, cutOff: "failed", phase: "preview" });
    c.resume();
    await flush();
    expect(r.ends).toHaveLength(2); // a second preview() call: the same entry again
    expect(r.spoken).toEqual(["two"]); // the line was not read twice
    expect(c.state).toMatchObject({ paused: false, cutOff: null, pos: 0 });
    r.ends[1]!("stopped");
    expect(c.state.cutOff).toBe("stopped");
  });
  it("moves on when a preview ends normally and clears the reason on skip", async () => {
    const r = rig();
    const c = createCountdown(entries, r.deps);
    c.start();
    await flush();
    r.ends[0]!("stopped");
    c.skip();
    expect(c.state).toMatchObject({ pos: 1, paused: false, cutOff: null, phase: "line" });
  });
  it("a user pause holds the preview in place (cutOff stays null)", async () => {
    const r = rig();
    const c = createCountdown(entries, r.deps);
    c.start();
    await flush();
    c.pause();
    expect(r.hold).toHaveBeenCalled();
    expect(c.state).toMatchObject({ paused: true, cutOff: null });
    c.resume();
    expect(r.release).toHaveBeenCalled();
  });
});
