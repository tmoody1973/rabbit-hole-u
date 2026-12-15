// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audio as seam } from "../src/shared/audio";
import * as ctl from "../src/station/audio";

// A fake HTMLAudioElement: jsdom does not implement playback.
class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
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
    return Promise.resolve();
  }
  pause() {
    if (this.paused) return;
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
  load() {}
  end() {
    this.paused = true;
    this.dispatchEvent(new Event("ended"));
  }
}
const episodeEl = () => FakeAudio.all[0]!;
const previewEl = () => FakeAudio.all[1]!;

const EP = { src: "https://dts.podtrac.com/redirect.mp3/dovetail.prxu.org/13397/x/a.mp3", title: "Episode", artist: "This Bites" };
const PREVIEW = "https://p.scdn.co/mp3-preview/abc";

beforeEach(() => {
  FakeAudio.all = [];
  vi.stubGlobal("Audio", FakeAudio);
  ctl.resetAudio();
});
afterEach(() => vi.unstubAllGlobals());

describe("episode controller", () => {
  it("plays an allowed https episode, one element, preload only on play", () => {
    expect(ctl.play(EP)).toBe(true);
    expect(FakeAudio.all).toHaveLength(1);
    expect(episodeEl().src).toBe(EP.src);
    expect(episodeEl().paused).toBe(false);
    expect(ctl.getAudio().playing).toBe(true);
    expect(ctl.getAudio().source?.title).toBe("Episode");
  });

  it("is created lazily with preload none", () => {
    expect(FakeAudio.all).toHaveLength(0);
    ctl.seek(5); // nothing loaded: must not create or throw
    expect(FakeAudio.all).toHaveLength(0);
  });

  it("refuses a host that is not allowlisted and an http url", () => {
    expect(ctl.play({ ...EP, src: "https://evil.example/a.mp3" })).toBe(false);
    expect(ctl.play({ ...EP, src: "http://dts.podtrac.com/a.mp3" })).toBe(false);
    expect(ctl.getAudio().source).toBeNull();
  });

  it("seeks, skips 15 s either way (clamped), and applies rate", () => {
    ctl.play(EP);
    episodeEl().currentTime = 100;
    ctl.skip(15);
    expect(episodeEl().currentTime).toBe(115);
    ctl.skip(-15);
    expect(episodeEl().currentTime).toBe(100);
    ctl.seek(5);
    ctl.skip(-15);
    expect(episodeEl().currentTime).toBe(0);
    episodeEl().currentTime = 595;
    ctl.skip(15);
    expect(episodeEl().currentTime).toBe(600);
    ctl.setRate(1.5);
    expect(episodeEl().playbackRate).toBe(1.5);
    expect(ctl.getAudio().rate).toBe(1.5);
  });

  it("keeps the chosen rate when the next episode loads", () => {
    ctl.play(EP);
    ctl.setRate(2);
    ctl.play({ ...EP, src: "https://dovetail.prxu.org/b.mp3" });
    expect(episodeEl().playbackRate).toBe(2);
  });

  it("pause then play resumes the same source without reloading", () => {
    ctl.play(EP);
    episodeEl().currentTime = 42;
    ctl.pause();
    expect(episodeEl().paused).toBe(true);
    ctl.play(EP);
    expect(episodeEl().currentTime).toBe(42);
  });
});

describe("one thing plays at a time (M6)", () => {
  it("a song preview pauses the episode; its end resumes at the same second", () => {
    ctl.play(EP);
    episodeEl().currentTime = 73;
    ctl.installAudioController();
    seam.play(PREVIEW);
    expect(episodeEl().paused).toBe(true);
    expect(previewEl().paused).toBe(false);
    previewEl().end();
    expect(episodeEl().paused).toBe(false);
    expect(episodeEl().currentTime).toBe(73);
  });

  it("stopping the preview also resumes the episode", () => {
    ctl.play(EP);
    ctl.installAudioController();
    seam.play(PREVIEW);
    seam.stop();
    expect(episodeEl().paused).toBe(false);
  });

  it("does not resume an episode the listener had paused", () => {
    ctl.play(EP);
    ctl.pause();
    ctl.installAudioController();
    seam.play(PREVIEW);
    previewEl().end();
    expect(episodeEl().paused).toBe(true);
  });

  it("voice duck then a mic-denied error still unducks and resumes", async () => {
    ctl.play(EP);
    episodeEl().currentTime = 31;
    const denied = new DOMException("denied", "NotAllowedError");
    await expect(ctl.duckDuring("voice", () => Promise.reject(denied))).rejects.toBe(denied);
    expect(ctl.getAudio().ducks).toEqual([]);
    expect(episodeEl().paused).toBe(false);
    expect(episodeEl().currentTime).toBe(31);
  });

  it("overlapping ducks resume only when all are released", () => {
    ctl.play(EP);
    ctl.duck("voice");
    ctl.duck("preview");
    expect(episodeEl().paused).toBe(true);
    ctl.unduck("voice");
    expect(episodeEl().paused).toBe(true);
    ctl.unduck("preview");
    expect(episodeEl().paused).toBe(false);
  });

  it("a duplicate unduck is harmless", () => {
    ctl.play(EP);
    ctl.unduck("voice");
    expect(episodeEl().paused).toBe(false);
  });

  it("a lecture claiming the seam pauses the episode; releasing resumes it", () => {
    ctl.play(EP);
    ctl.installAudioController();
    const pauseVideo = vi.fn();
    const release = seam.claim(pauseVideo);
    expect(episodeEl().paused).toBe(true);
    release();
    expect(episodeEl().paused).toBe(false);
  });

  it("starting an episode pauses a playing lecture", () => {
    ctl.installAudioController();
    const pauseVideo = vi.fn();
    seam.claim(pauseVideo);
    ctl.play(EP);
    expect(pauseVideo).toHaveBeenCalledTimes(1);
  });

  it("replacing one preview with another never resumes the episode in between", () => {
    ctl.play(EP);
    const ep = episodeEl();
    const plays = vi.spyOn(ep, "play");
    seam.play(PREVIEW);
    seam.play("https://p.scdn.co/mp3-preview/def");
    expect(plays).not.toHaveBeenCalled();
    expect(ep.paused).toBe(true);
    seam.stop();
    expect(plays).toHaveBeenCalledTimes(1);
  });

  it("starting an episode ends a playing preview", () => {
    ctl.installAudioController();
    seam.play(PREVIEW);
    ctl.play(EP);
    const [preview, episode] = FakeAudio.all; // created in that order here
    expect(preview!.paused).toBe(true);
    expect(episode!.paused).toBe(false);
  });

  it("a preview that fails to start unducks", async () => {
    ctl.play(EP);
    ctl.installAudioController();
    vi.spyOn(FakeAudio.prototype, "play").mockImplementationOnce(function (this: FakeAudio) {
      return Promise.reject(new Error("blocked"));
    });
    seam.play(PREVIEW);
    await Promise.resolve();
    await Promise.resolve();
    expect(ctl.getAudio().ducks).toEqual([]);
  });
});

describe("close", () => {
  it("clears the source and pauses", () => {
    ctl.play(EP);
    ctl.close();
    expect(episodeEl().paused).toBe(true);
    expect(ctl.getAudio().source).toBeNull();
  });
});
