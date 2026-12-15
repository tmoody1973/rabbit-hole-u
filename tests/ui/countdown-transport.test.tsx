// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Item } from "../../src/shared/types";
import { Countdown, statusText } from "../../src/station/Countdown";
import type { CountdownDeps, PreviewHandle } from "../../src/station/countdownEngine";
import type { PreviewEnd } from "../../src/station/audio";
import { requestCountdown } from "../../src/station/countdownSignal";

const prime = vi.hoisted(() => vi.fn());
vi.mock("../../src/station/audio", async (orig) => ({ ...(await orig<typeof import("../../src/station/audio")>()), primePreview: prime, getPreviewProgress: () => 0.5 }));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  prime.mockClear();
});

const countdown = [{ rank: 1, itemId: "a", line: "Number one.", previewUrl: null, score: 4 }] as never;
const byId = new Map<string, Item>();

function deps(onPreview: (done: (why: PreviewEnd) => void) => PreviewHandle | null): CountdownDeps {
  return { speak: (_t, done) => (queueMicrotask(done), () => {}), wait: () => () => {}, resolve: async () => ({ url: "https://audio-ssl.itunes.apple.com/x.m4a" }), preview: (_u, done) => onPreview(done) };
}
const handle = (): PreviewHandle => ({ stop: vi.fn(), hold: vi.fn(), release: vi.fn() });
async function startPlaying(d: CountdownDeps) {
  render(<Countdown countdown={countdown} byId={byId} deps={d} />);
  await act(async () => {
    fireEvent.click(screen.getByText(/Play the countdown/));
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe("countdown transport", () => {
  it("shows one persistent control: Pause with an icon while playing, Resume while paused, with labels and 44px targets", async () => {
    await startPlaying(deps(() => handle()));
    const pause = screen.getByRole("button", { name: "Pause the countdown" });
    expect(pause.textContent).toContain("⏸");
    expect(pause.textContent).toContain("Pause");
    expect(pause.className).toContain("min-h-11");
    expect(screen.getByRole("button", { name: "Skip to the next entry" }).className).toContain("min-h-11");
    expect(screen.getByRole("status").textContent).toContain("Now playing: Apple Music preview");
    fireEvent.click(pause);
    const resume = screen.getByRole("button", { name: "Resume the countdown" });
    expect(resume.textContent).toContain("▶");
    expect(screen.getByRole("status").textContent).toContain("Paused. Press Resume");
    fireEvent.click(resume);
    expect(prime).toHaveBeenCalled(); // Resume is a tap: it unlocks the preview element
    expect(screen.getByRole("button", { name: "Pause the countdown" })).toBeTruthy();
  });

  it("has a progress bar that follows the preview", async () => {
    vi.useFakeTimers();
    render(<Countdown countdown={countdown} byId={byId} deps={deps(() => handle())} />);
    await act(async () => {
      fireEvent.click(screen.getByText(/Play the countdown/));
      await vi.advanceTimersByTimeAsync(10);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const bar = screen.getByRole("progressbar", { name: "Preview progress" });
    expect(bar.getAttribute("aria-valuenow")).toBe("50");
    expect((screen.getByTestId("countdown-progress") as HTMLElement).style.width).toBe("50%");
  });

  it("says why it paused when the browser refused to start the preview, and Resume offers to play it", async () => {
    let end: (why: PreviewEnd) => void = () => {};
    await startPlaying(deps((done) => ((end = done), handle())));
    await act(async () => end("failed"));
    expect(screen.getByRole("status").textContent).toContain("the browser blocked the preview");
    expect(screen.getByRole("button", { name: "Resume the countdown" })).toBeTruthy();
  });

  it("statusText covers every state", () => {
    const base = { pos: 0, phase: "line", paused: false, cutOff: null, searchUrl: null } as const;
    expect(statusText(base)).toBe("Now playing: the host is reading");
    expect(statusText({ ...base, paused: true, cutOff: "stopped" })).toContain("another sound took over");
  });

  it("the Try asking starter primes the preview inside the tap", () => {
    requestCountdown();
    expect(prime).toHaveBeenCalledTimes(1);
  });

  it("leaves room under the chips so the fixed ON AIR button cannot cover them", () => {
    render(<Countdown countdown={countdown} byId={byId} deps={deps(() => handle())} />);
    expect(screen.getByLabelText("Countdown order").parentElement!.className).toContain("md:mb-16");
  });
});
