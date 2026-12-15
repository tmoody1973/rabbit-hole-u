// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audio as seam } from "../src/shared/audio";
import * as ctl from "../src/station/audio";
import { openSession } from "../src/station/session";

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  src = "";
  paused = true;
  currentTime = 0;
  duration = 30;
  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
}
const PREVIEW = "https://p.scdn.co/mp3-preview/abc";
const handlers = () => ({ onPage: vi.fn(), onState: vi.fn() });

beforeEach(() => {
  FakeAudio.all = [];
  vi.stubGlobal("Audio", FakeAudio);
  ctl.resetAudio();
});
afterEach(() => vi.unstubAllGlobals());

describe("C1: a voice session silences everything else (rule 6)", () => {
  it("stops a playing preview, the countdown speech and a claimed video when it opens", () => {
    const cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", { cancel, speak: vi.fn() });
    const pauseVideo = vi.fn();
    seam.claim(pauseVideo);
    seam.play(PREVIEW);
    expect(FakeAudio.all[0]!.paused).toBe(false);
    const s = openSession(handlers());
    expect(FakeAudio.all[0]!.paused).toBe(true);
    expect(cancel).toHaveBeenCalled();
    expect(pauseVideo).toHaveBeenCalled();
    s.stop();
  });

  it("refuses a preview while a voice session holds the duck, and allows it after", () => {
    const s = openSession(handlers());
    seam.play(PREVIEW);
    expect(FakeAudio.all.filter((a) => !a.paused)).toHaveLength(0);
    s.stop();
    seam.play(PREVIEW);
    expect(FakeAudio.all.some((a) => !a.paused)).toBe(true);
  });
});
