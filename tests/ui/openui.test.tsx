// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Page } from "../../src/openui/Page";
import { Receipt } from "../../src/openui/Receipt";
import { audio, setAudioController } from "../../src/shared/audio";
import { getState, resetStore } from "../../src/state/store";
import type { Receipt as ReceiptT } from "../../src/shared/types";

afterEach(cleanup);
beforeEach(() => resetStore());

const SAMPLE = `root = TranscriptPage("Voice agents", "Two sentences that answer.", [stats, card, fly])
stats = StatRow([{itemId: "itm_1", value: "12", label: "lectures"}, {itemId: "itm_2", value: "30", label: "repos starred"}])
card = ItemCard("itm_3", "owner/some-repo", "github_star", "Mar 4", "A voice agent toolkit", "https://github.com/owner/some-repo")
fly = FlyTo("library")`;

const receipt: ReceiptT = {
  via: "Netlify AI Gateway", provider: "anthropic", model: "claude-sonnet-4-6",
  tokensIn: 1000, tokensOut: 234, ms: 2450, costUsd: 0.0123, purpose: "compose",
};

describe("Page", () => {
  it("renders ItemCard and StatRow from OpenUI text, with item ids attached", () => {
    const { container } = render(<Page openui={SAMPLE} receipts={[]} />);
    expect(screen.getByText("owner/some-repo")).toBeTruthy();
    expect(screen.getByText("lectures")).toBeTruthy();
    expect(screen.getByText("12")).toBeTruthy();
    expect(container.querySelector('[data-item-id="itm_3"]')).toBeTruthy();
    expect(screen.getByRole("link", { name: /owner\/some-repo/ }).getAttribute("href")).toBe("https://github.com/owner/some-repo");
  });
  it("FlyTo moves the camera and renders nothing", () => {
    render(<Page openui={SAMPLE} receipts={[]} />);
    expect(getState().flight?.building).toBe("library");
  });
  it("TrackPreview plays through the audio controller and credits Apple Music", () => {
    const play = vi.fn();
    setAudioController({ play, stop: vi.fn() });
    render(<Page openui={`root = TranscriptPage("T", "a", [t])\nt = TrackPreview("itm_9", "Song", "Artist", "https://a/x.jpg", "https://a/p.m4a", "https://music.apple.com/x")`} receipts={[]} />);
    screen.getByRole("button", { name: /play preview/i }).click();
    expect(play).toHaveBeenCalledWith("https://a/p.m4a");
    expect(screen.getByText(/Apple Music/)).toBeTruthy();
    expect(screen.getByRole("link", { name: /full track/i }).getAttribute("href")).toBe("https://music.apple.com/x");
    setAudioController({ play: () => {}, stop: () => {} });
    expect(audio).toBeTruthy();
  });
  it("never renders blank when the page is empty", () => {
    render(<Page openui="" receipts={[]} />);
    expect(screen.getByText(/nothing on file/i)).toBeTruthy();
  });
  it("prints a receipt slip under the page", () => {
    render(<Page openui={SAMPLE} receipts={[receipt]} fromStacks />);
    expect(screen.getByText(/from the stacks/i)).toBeTruthy();
  });
});

describe("Receipt", () => {
  it("prints model, tokens, seconds and cost", () => {
    render(<Receipt receipt={receipt} />);
    expect(screen.getByText("via Netlify AI Gateway · claude-sonnet-4-6 · 1,234 tokens · 2.5 s · $0.0123")).toBeTruthy();
  });
  it("shows the second examiner and the stacks only when present", () => {
    const { rerender } = render(<Receipt receipt={receipt} />);
    expect(screen.queryByText(/second examiner/)).toBeNull();
    expect(screen.queryByText(/from the stacks/)).toBeNull();
    rerender(<Receipt receipt={{ ...receipt, checkedBy: "gemini-2.5-flash" }} fromStacks />);
    expect(screen.getByText("checked by a second examiner · gemini-2.5-flash")).toBeTruthy();
    expect(screen.getByText("from the stacks")).toBeTruthy();
  });
});
