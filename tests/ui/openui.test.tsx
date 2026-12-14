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
    render(<Page openui={`root = TranscriptPage("T", "a", [t])\nt = TrackPreview("itm_9", "Song", "Artist", "https://is1-ssl.mzstatic.com/x.jpg", "https://audio-ssl.itunes.apple.com/p.m4a", "https://music.apple.com/x")`} receipts={[]} />);
    screen.getByRole("button", { name: /play preview/i }).click();
    expect(play).toHaveBeenCalledWith("https://audio-ssl.itunes.apple.com/p.m4a");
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

const page = (body: string, blocks: string) => `root = TranscriptPage("T", "a", [${blocks}])\n${body}`;

describe("model-written URLs (item 3)", () => {
  it("renders text only for javascript:, data: and http: links", () => {
    for (const bad of ["javascript:alert(1)", "data:text/html,x", "http://evil.com/x"]) {
      const { container, unmount } = render(<Page openui={page(`c = ItemCard("itm_1", "Plain title", "github_star", "Mar 4", "e", "${bad}")`, "c")} receipts={[]} />);
      expect(screen.getByText("Plain title")).toBeTruthy();
      expect(container.querySelector("a")).toBeNull();
      unmount();
    }
  });
  it("drops artwork, preview and full-track links that are off the allowlist", () => {
    const { container } = render(<Page openui={page(`t = TrackPreview("itm_9", "Song", "Artist", "https://i.scdn.co@evil.com/a.jpg", "https://evil.com/p.m4a", "javascript:alert(1)")`, "t")} receipts={[]} />);
    expect(screen.getByText("Song")).toBeTruthy();
    expect(container.querySelector("img")).toBeNull();
    expect(screen.queryByRole("button", { name: /play preview/i })).toBeNull();
    expect(container.querySelector("a")).toBeNull();
  });
});

describe("facts need an itemId (item 4)", () => {
  it("draws nothing for components with an empty itemId, and never crashes", () => {
    const body = [
      `a = ItemCard("", "No id card", "github_star", "Mar 4")`,
      `b = StatRow([{itemId: "", value: "9", label: "nope"}, {itemId: " ", value: "8", label: "nada"}])`,
      `c = LectureMoment("", "A quote", "Video")`,
      `d = CourseCard("", "CS1", "Course", "blurb", [])`,
      `e = ProjectBench("", "Bench", "blurb", [])`,
      `f = TrackPreview("", "Orphan song", "Artist", "https://i.scdn.co/a.jpg", "https://p.scdn.co/a", "https://music.apple.com/x")`,
      `g = TopList("Top", [{itemId: "", label: "Ghost", reason: "r"}])`,
      `h = TimelineStrip([{itemId: "", month: 3, label: "Ghost month"}])`,
    ].join("\n");
    render(<Page openui={page(body, "a, b, c, d, e, f, g, h")} receipts={[]} />);
    for (const t of ["No id card", "nope", "nada", "A quote", "CS1", "Bench", "Orphan song", "Ghost", "Ghost month"]) {
      expect(screen.queryByText(t)).toBeNull();
    }
  });
  it("repeated ids in TopList and TimelineStrip do not collide React keys", () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const body = [
      `g = TopList("Top", [{itemId: "itm_1", label: "First", reason: "r"}, {itemId: "itm_1", label: "Second", reason: "r"}])`,
      `h = TimelineStrip([{itemId: "itm_2", month: 3, label: "One"}, {itemId: "itm_2", month: 3, label: "Two"}])`,
    ].join("\n");
    render(<Page openui={page(body, "g, h")} receipts={[]} />);
    expect(screen.getByText("First")).toBeTruthy();
    expect(screen.getByText("Second")).toBeTruthy();
    expect(screen.getByText("Two")).toBeTruthy();
    expect(err.mock.calls.some((c) => String(c[0]).includes("same key"))).toBe(false);
    err.mockRestore();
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
