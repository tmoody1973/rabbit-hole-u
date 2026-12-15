// @vitest-environment jsdom
// Real browsers fire `pause` and then `ended` when media reaches its natural end (C1). The countdown must advance.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as ctl from "../src/station/audio";
import { createCountdown, type CountdownDeps } from "../src/station/countdownEngine";

class RealisticAudio extends EventTarget {
  static all: RealisticAudio[] = [];
  src = "";
  preload = "";
  currentTime = 0;
  duration = 30;
  paused = true;
  ended = false;
  playbackRate = 1;
  constructor() {
    super();
    RealisticAudio.all.push(this);
  }
  play() {
    this.paused = false;
    this.ended = false;
    this.dispatchEvent(new Event("play"));
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  load() {}
  /** What Chrome and Firefox do: ended is true, `pause` fires, then `ended`. */
  finish() {
    this.currentTime = this.duration;
    this.ended = true;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
    this.dispatchEvent(new Event("ended"));
  }
}
const URL1 = "https://audio-ssl.itunes.apple.com/a.m4a";

beforeEach(() => {
  RealisticAudio.all = [];
  vi.stubGlobal("Audio", RealisticAudio);
  ctl.resetAudio();
});
afterEach(() => vi.unstubAllGlobals());

describe("playPreviewThen at a natural end", () => {
  it("reports ended (not stopped) when pause fires before ended", () => {
    const done = vi.fn();
    expect(ctl.playPreviewThen(URL1, done)).not.toBeNull();
    RealisticAudio.all[0]!.finish();
    expect(done).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledWith("ended");
  });

  it("still reports stopped when something else pauses it mid-way", () => {
    const done = vi.fn();
    ctl.playPreviewThen(URL1, done);
    RealisticAudio.all[0]!.pause();
    expect(done).toHaveBeenCalledWith("stopped");
  });

  it("advances the countdown to the next entry through the real controller", async () => {
    const spoken: string[] = [];
    const deps: CountdownDeps = {
      speak: (t, d) => {
        spoken.push(t);
        d();
        return () => {};
      },
      wait: () => () => {},
      resolve: async () => ({ url: URL1 }),
      preview: (u, d) => ctl.playPreviewThen(u, d),
    };
    const cd = createCountdown(
      [
        { rank: 2, line: "two", previewUrl: URL1, artist: "A", title: "B" },
        { rank: 1, line: "one", previewUrl: URL1, artist: "C", title: "D" },
      ],
      deps,
    );
    cd.start();
    await Promise.resolve();
    await Promise.resolve();
    RealisticAudio.all[0]!.finish();
    expect(cd.state.pos).toBe(1);
    expect(cd.state.paused).toBe(false);
    expect(spoken).toEqual(["two", "one"]);
  });
});
