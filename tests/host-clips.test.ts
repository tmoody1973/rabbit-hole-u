import { afterEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import { HOST_CLIP_HASHES, clipHash, clipUrl, createRecordedSpeak } from "../src/station/hostClips";

const INTRO = "Welcome to the top ten new releases of 2026 on Rhythm Lab Radio. Across 39 shows and 1101 plays, we aired 356 new releases, and these ten rose to the top.";

describe("recorded host clips", () => {
  it("names a clip by a fingerprint of its exact text, and every indexed clip exists as a file", () => {
    expect(clipHash(INTRO)).toBe("e332c0d5");
    expect(HOST_CLIP_HASHES.has(clipHash(INTRO))).toBe(true);
    expect(clipUrl(INTRO)).toBe("/audio/host/e332c0d5.mp3");
    for (const h of HOST_CLIP_HASHES) expect(existsSync(`public/audio/host/${h}.mp3`)).toBe(true);
  });

  it("a line with no recording is spoken by the browser voice, so a visitor's own countdown still works", () => {
    const fallback = vi.fn(() => () => {});
    const play = vi.fn();
    const speak = createRecordedSpeak({ fallback, play });
    speak("A line nobody recorded.", () => {});
    expect(fallback).toHaveBeenCalledOnce();
    expect(play).not.toHaveBeenCalled();
  });

  it("a recorded line plays its clip and reports done when it ends", () => {
    const fallback = vi.fn(() => () => {});
    const play = vi.fn((_url: string, onEnd: () => void, _onFail: () => void) => { onEnd(); return () => {}; });
    const done = vi.fn();
    createRecordedSpeak({ fallback, play })(INTRO, done);
    expect(play).toHaveBeenCalledWith("/audio/host/e332c0d5.mp3", expect.any(Function), expect.any(Function));
    expect(done).toHaveBeenCalledOnce();
    expect(fallback).not.toHaveBeenCalled();
  });

  it("when the clip cannot play (autoplay refused, file missing), the browser voice reads the line instead", () => {
    const fallback = vi.fn(() => () => {});
    const play = vi.fn((_u: string, _e: () => void, onFail: () => void) => { onFail(); return () => {}; });
    createRecordedSpeak({ fallback, play })(INTRO, () => {});
    expect(fallback).toHaveBeenCalledWith(INTRO, expect.any(Function));
  });

  it("cancelling stops the clip and never speaks afterwards", () => {
    const stop = vi.fn();
    const fallback = vi.fn(() => () => {});
    const play = vi.fn(() => stop);
    const cancel = createRecordedSpeak({ fallback, play })(INTRO, () => {});
    cancel();
    expect(stop).toHaveBeenCalled();
    expect(fallback).not.toHaveBeenCalled();
  });
});

afterEach(() => vi.restoreAllMocks());
