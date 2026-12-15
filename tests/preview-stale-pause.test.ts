import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getPreviewProgress, playPreviewThen, resetAudio } from "../src/station/audio";

// Like a browser: `pause` fires a task AFTER pause() is called.
class LateAudio extends EventTarget {
  src = "";
  paused = true;
  ended = false;
  duration = 30;
  currentTime = 7.5;
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    setTimeout(() => this.dispatchEvent(new Event("pause")), 0);
  }
}
const created: LateAudio[] = [];
class TrackedAudio extends LateAudio {
  constructor() {
    super();
    created.push(this);
  }
}
const U1 = "https://audio-ssl.itunes.apple.com/one.m4a";
const U2 = "https://audio-ssl.itunes.apple.com/two.m4a";
const tick = () => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  created.length = 0;
  vi.stubGlobal("Audio", TrackedAudio);
  resetAudio();
});
afterEach(() => vi.unstubAllGlobals());

describe("a late `pause` event from our own pause() does not end the next preview", () => {
  it("stop then play at once: the new preview is not reported stopped", async () => {
    const first = playPreviewThen(U1, () => {});
    first!.stop();
    const done2 = vi.fn();
    expect(playPreviewThen(U2, done2)).not.toBeNull();
    await tick();
    expect(done2).not.toHaveBeenCalled();
  });
  it("hold then release quickly keeps playing", async () => {
    const done = vi.fn();
    const h = playPreviewThen(U1, done)!;
    h.hold();
    h.release();
    await tick();
    expect(done).not.toHaveBeenCalled();
  });
  it("a pause we did not ask for (another app, a headset) still reports stopped", async () => {
    const done = vi.fn();
    playPreviewThen(U1, done);
    created[0]!.pause(); // the controller's element is the first one constructed
    await tick();
    expect(done).toHaveBeenCalledWith("stopped");
  });
  it("reports how far through the preview it is", () => {
    expect(getPreviewProgress()).toBe(0);
    playPreviewThen(U1, () => {});
    expect(getPreviewProgress()).toBeCloseTo(0.25);
  });
});

