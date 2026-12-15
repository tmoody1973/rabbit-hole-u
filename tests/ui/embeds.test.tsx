// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { audio } from "../../src/shared/audio";
import { getAudio, resetAudio } from "../../src/station/audio";
import { MixcloudEmbed, mixcloudFeed } from "../../src/station/MixcloudEmbed";
import { SpotifyEmbed } from "../../src/station/SpotifyEmbed";

class FakeAudio extends EventTarget {
  src = "";
  paused = true;
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
}
beforeEach(() => {
  vi.stubGlobal("Audio", FakeAudio);
  resetAudio();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const SPOTIFY = { id: "0TV6AI6qKollaFOZIpjE9P", title: "AI news one" };
const MIX = { url: "https://www.mixcloud.com/rhythmlab/rlr-1/", title: "Rhythm Lab Radio 1" };

describe.each([
  ["Spotify", () => <SpotifyEmbed {...SPOTIFY} />, /Play AI news one on Spotify/, "https://open.spotify.com/embed/episode/0TV6AI6qKollaFOZIpjE9P"],
  ["Mixcloud", () => <MixcloudEmbed {...MIX} />, /Play Rhythm Lab Radio 1 on Mixcloud/, "https://www.mixcloud.com/widget/iframe/?hide_cover=1&feed=%2Frhythmlab%2Frlr-1%2F"],
] as const)("%s embed", (_name, make, openName, src) => {
  it("loads only on press, sandboxed, with a referrer policy and no autoplay permission", () => {
    render(make());
    expect(document.querySelector("iframe")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: openName }));
    const f = document.querySelector("iframe")!;
    expect(f.getAttribute("src")).toBe(src);
    expect(f.getAttribute("sandbox")).toBe("allow-scripts allow-same-origin allow-presentation allow-popups");
    expect(f.getAttribute("referrerpolicy")).toBe("strict-origin-when-cross-origin");
    expect(f.getAttribute("allow") ?? "").not.toContain("autoplay");
  });

  it("holds the episode down while open, and a close button releases it", () => {
    render(make());
    fireEvent.click(screen.getByRole("button", { name: openName }));
    expect(getAudio().ducks).toContain("video");
    fireEvent.click(screen.getByRole("button", { name: /Close player/ }));
    expect(document.querySelector("iframe")).toBeNull();
    expect(getAudio().ducks).toEqual([]);
  });

  it("removes itself when something else starts playing", () => {
    render(make());
    fireEvent.click(screen.getByRole("button", { name: openName }));
    act(() => audio.play("https://audio-ssl.itunes.apple.com/p.m4a"));
    expect(document.querySelector("iframe")).toBeNull();
  });

  it("unmounting while open releases the claim", () => {
    const { unmount } = render(make());
    fireEvent.click(screen.getByRole("button", { name: openName }));
    expect(getAudio().ducks).toContain("video");
    unmount();
    expect(getAudio().ducks).toEqual([]);
  });
});

describe("mixcloudFeed", () => {
  it("takes a mixcloud show path from an https url and nothing else", () => {
    expect(mixcloudFeed("https://www.mixcloud.com/rhythmlab/rlr-1/")).toBe("/rhythmlab/rlr-1/");
    expect(mixcloudFeed("https://www.mixcloud.com/rhythmlab/rlr-1")).toBe("/rhythmlab/rlr-1/");
    expect(mixcloudFeed("https://evil.example/rhythmlab/rlr-1/")).toBeUndefined();
    expect(mixcloudFeed("https://www.mixcloud.com.evil.example/a/b/")).toBeUndefined();
    expect(mixcloudFeed("http://www.mixcloud.com/a/b/")).toBeUndefined();
    expect(mixcloudFeed("https://www.mixcloud.com/a/")).toBeUndefined();
    expect(mixcloudFeed("https://www.mixcloud.com/a/b/?x=1&y=<script>")).toBe("/a/b/");
    expect(mixcloudFeed(undefined)).toBeUndefined();
  });
  it("without a usable url it renders nothing (the Listen on link stays)", () => {
    const { container } = render(<MixcloudEmbed url="https://evil.example/a/b/" title="x" />);
    expect(container.textContent).toBe("");
  });
});
