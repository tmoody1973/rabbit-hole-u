// @vitest-environment jsdom
// Smaller audio-controller behaviours from the batch E review.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as ctl from "../src/station/audio";

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  static failWith: { name: string } | null = null;
  src = "";
  preload = "";
  currentTime = 0;
  duration = 600;
  paused = true;
  playbackRate = 1;
  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  play() {
    this.paused = false;
    this.dispatchEvent(new Event("play"));
    return FakeAudio.failWith ? Promise.reject(Object.assign(new Error("x"), FakeAudio.failWith)) : Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  load() {}
  removeAttribute() {}
}
const EP = { src: "https://dts.podtrac.com/redirect.mp3/dovetail.prxu.org/1/a.mp3", title: "Episode", artist: "This Bites" };
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  FakeAudio.all = [];
  FakeAudio.failWith = null;
  vi.stubGlobal("Audio", FakeAudio);
  ctl.resetAudio();
});
afterEach(() => vi.unstubAllGlobals());

describe("seek while ducked", () => {
  it("a seek made during a duck survives the release", () => {
    ctl.play(EP);
    const ep = FakeAudio.all[0]!;
    ep.currentTime = 100;
    ctl.duck("voice");
    ctl.seek(250);
    ctl.unduck("voice");
    expect(ep.currentTime).toBe(250);
    expect(ep.paused).toBe(false);
  });
});

describe("play() rejections", () => {
  it("an AbortError (a pause right after play) does not say 'Press play to start'", async () => {
    FakeAudio.failWith = { name: "AbortError" };
    ctl.play(EP);
    await flush();
    expect(ctl.getAudio().error).toBeNull();
  });
  it("a refused play (NotAllowedError) does", async () => {
    FakeAudio.failWith = { name: "NotAllowedError" };
    ctl.play(EP);
    await flush();
    expect(ctl.getAudio().error).toBe("Press play to start.");
  });
});

describe("close", () => {
  it("clears the lock-screen metadata and does not set an error", () => {
    const ms = { metadata: null as unknown, setActionHandler: vi.fn() };
    vi.stubGlobal("navigator", { mediaSession: ms });
    vi.stubGlobal("MediaMetadata", class { constructor(public init: unknown) {} });
    ctl.play(EP);
    expect(ms.metadata).not.toBeNull();
    ctl.close();
    expect(ms.metadata).toBeNull();
    expect(ms.setActionHandler).toHaveBeenCalledWith("play", null);
    expect(ctl.getAudio().error).toBeNull();
  });
});

describe("held", () => {
  it("is true only when a duck actually paused a playing episode", () => {
    ctl.play(EP);
    expect(ctl.getAudio().held).toBe(false);
    ctl.duck("voice");
    expect(ctl.getAudio().held).toBe(true);
    ctl.unduck("voice");
    expect(ctl.getAudio().held).toBe(false);
  });
  it("is false for a duck over an episode the listener had paused", () => {
    ctl.play(EP);
    ctl.pause();
    ctl.duck("video");
    expect(ctl.getAudio().ducks).toEqual(["video"]);
    expect(ctl.getAudio().held).toBe(false);
  });
});

describe("clock", () => {
  it("formats m:ss and h:mm:ss, and survives junk", () => {
    expect(ctl.clock(0)).toBe("0:00");
    expect(ctl.clock(65)).toBe("1:05");
    expect(ctl.clock(3909)).toBe("1:05:09");
    expect(ctl.clock(NaN)).toBe("0:00");
    expect(ctl.clock(-4)).toBe("0:00");
    expect(ctl.clock(Infinity)).toBe("0:00");
  });
});

describe("error events", () => {
  it("an episode error event stops it with a message", () => {
    ctl.play(EP);
    FakeAudio.all[0]!.dispatchEvent(new Event("error"));
    expect(ctl.getAudio().error).toBe("This episode would not play.");
    expect(ctl.getAudio().playing).toBe(false);
  });
  it("a preview that errors counts as ended, so a countdown moves on, and unducks", () => {
    ctl.play(EP);
    const done = vi.fn();
    ctl.playPreviewThen("https://audio-ssl.itunes.apple.com/p.m4a", done);
    FakeAudio.all[1]!.dispatchEvent(new Event("error"));
    expect(done).toHaveBeenCalledWith("ended");
    expect(ctl.getAudio().ducks).toEqual([]);
  });
});
