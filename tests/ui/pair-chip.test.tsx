// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PairChip } from "../../src/scene/Trails";
import type { CampusPayload } from "../../src/shared/api";
import { setTrail } from "../../src/state/store";
import { resetAudio } from "../../src/station/audio";

class FakeAudio extends EventTarget {
  static played: string[] = [];
  src = "";
  paused = true;
  ended = false;
  play() {
    this.paused = false;
    FakeAudio.played.push(this.src);
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}

const mk = (music: Record<string, unknown> | undefined): CampusPayload["pairs"] =>
  [
    {
      purchase: { id: "apple_purchase:1", title: "Help Africa", meta: {} },
      track: { id: "rhythm_lab:9", title: "Ebo Taylor - Help Africa", meta: { artist: "Ebo Taylor", ...(music ? { music } : {}) } },
      days: 12,
    },
  ] as never;

beforeEach(() => {
  FakeAudio.played = [];
  vi.stubGlobal("Audio", FakeAudio);
  resetAudio();
});
afterEach(() => {
  cleanup();
  setTrail(null);
  vi.unstubAllGlobals();
});

describe("PairChip: hear the track that aired", () => {
  it("plays the stored preview and links the full track to Apple Music", async () => {
    setTrail("apple_purchase:1");
    render(<PairChip pairs={mk({ preview_url: "https://audio-ssl.itunes.apple.com/p.m4a", apple_url: "https://music.apple.com/us/song/1" })} />);
    expect(screen.getByText(/aired 12 days after it was bought/)).toBeTruthy();
    const play = screen.getByRole("button", { name: "Play 30-second preview of Help Africa" });
    expect(play.className).toContain("min-h-11");
    await act(async () => fireEvent.click(play));
    expect(FakeAudio.played).toContain("https://audio-ssl.itunes.apple.com/p.m4a");
    expect(screen.getByRole("link", { name: "Full track" }).getAttribute("href")).toBe("https://music.apple.com/us/song/1");
  });

  it("without a stored preview it offers a lookup on press (lazy), still next to Next and Hide trail", () => {
    setTrail("apple_purchase:1");
    render(<PairChip pairs={mk({ apple_url: "https://music.apple.com/us/song/1" })} />);
    expect(screen.getByRole("button", { name: "Look up preview of Help Africa" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Hide trail" })).toBeTruthy();
  });

  it("the inline (phone) chip wraps and carries the preview too", () => {
    setTrail("apple_purchase:1");
    const { container } = render(<PairChip pairs={mk(undefined)} inline />);
    expect((container.firstElementChild as HTMLElement).className).toContain("flex-wrap");
    expect(screen.getByRole("button", { name: /preview of Help Africa/ })).toBeTruthy();
  });
});
