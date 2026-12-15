// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Item } from "../../src/shared/types";
import { Countdown, browserSpeak } from "../../src/station/Countdown";
import type { CountdownDeps } from "../../src/station/countdownEngine";

const prime = vi.hoisted(() => vi.fn());
vi.mock("../../src/station/audio", async (orig) => ({ ...(await orig<typeof import("../../src/station/audio")>()), primePreview: prime }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  prime.mockClear();
});

const countdown = [{ rank: 1, itemId: "a", line: "Number one.", previewUrl: null, score: 9 }] as never;
// A host that never finishes, so the card stays on "line" and shows Pause/Resume.
const deps: CountdownDeps = { speak: () => () => {}, wait: () => () => {}, resolve: async () => ({ searchUrl: "https://music.apple.com/x" }), preview: () => null };

describe("C2: iOS needs the preview element unlocked inside a tap", () => {
  it("calls primePreview from Play and from Resume", () => {
    render(<Countdown countdown={countdown} byId={new Map<string, Item>()} deps={deps} />);
    fireEvent.click(screen.getByText(/Play the countdown/));
    expect(prime).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByText("Pause"));
    fireEvent.click(screen.getByText("Resume"));
    expect(prime).toHaveBeenCalledTimes(2);
  });
});

describe("I1: the spoken line cannot hang the countdown", () => {
  it("ends the line by watchdog when onend never fires, once, and a late onend is ignored", () => {
    vi.useFakeTimers();
    const utterances: any[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) { utterances.push(this); } });
    vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn() });
    const done = vi.fn();
    browserSpeak("hello", done);
    vi.advanceTimersByTime(4000 + 5 * 90 - 1);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(2);
    expect(done).toHaveBeenCalledTimes(1);
    utterances[0].onend();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("clears the watchdog when the line ends normally", () => {
    vi.useFakeTimers();
    const utterances: any[] = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(public text: string) { utterances.push(this); } });
    vi.stubGlobal("speechSynthesis", { speak: vi.fn(), cancel: vi.fn() });
    const done = vi.fn();
    browserSpeak("hello", done);
    utterances[0].onend();
    vi.advanceTimersByTime(60_000);
    expect(done).toHaveBeenCalledTimes(1);
  });
});
