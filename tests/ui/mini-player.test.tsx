// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { safeEpisodeUrl, safeMediaUrl } from "../../src/openui/safeUrl";
import { duck, resetAudio, unduck } from "../../src/station/audio";
import { EpisodePlayer } from "../../src/station/EpisodePlayer";
import { MiniPlayer } from "../../src/station/MiniPlayer";

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  src = "";
  preload = "";
  currentTime = 0;
  duration = 1661;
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
  removeAttribute() {}
}

const withAudio = { title: "Frugal dining", url: "https://play.prx.org/listen?ge=1", meta: { show: "This Bites", duration: "27:41", audio_url: "https://dts.podtrac.com/redirect.mp3/dovetail.prxu.org/13397/a.mp3" } };
const noAudio = { title: "Rlr 10226", url: "https://www.mixcloud.com/rhythmlab/rlr-10226/", meta: { show_id: "RLR-20261002" } };

beforeEach(() => {
  FakeAudio.all = [];
  vi.stubGlobal("Audio", FakeAudio);
  resetAudio();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("EpisodePlayer + MiniPlayer", () => {
  it("podcast hosts are playable only as episodes; model-written media urls on them are rejected (I2)", () => {
    expect(safeEpisodeUrl(withAudio.meta.audio_url)).toBeTruthy();
    expect(safeEpisodeUrl("https://dovetail-cdn.prxu.org/x.mp3")).toBeTruthy();
    expect(safeEpisodeUrl("https://prxu.org.evil.example/x.mp3")).toBeUndefined();
    expect(safeEpisodeUrl("https://audio-ssl.itunes.apple.com/x.m4a")).toBeUndefined();
    // the open redirector must not be reachable by a model-written img or preview url
    expect(safeMediaUrl("https://dts.podtrac.com/redirect.mp3/example.com/x.mp3")).toBeUndefined();
    expect(safeMediaUrl("https://dovetail-cdn.prxu.org/x.png")).toBeUndefined();
  });

  it("an episode on a host that is not allowlisted falls back to Listen on, not a dead Play (I1)", () => {
    render(<EpisodePlayer item={{ title: "Odd", url: "https://play.prx.org/listen?ge=1", meta: { audio_url: "https://cdn.example.org/a.mp3" } }} />);
    expect(screen.queryByRole("button", { name: /Play/ })).toBeNull();
    expect(screen.getByRole("link", { name: /Listen on/ })).toBeTruthy();
  });

  it("an episode without a direct audio file is a Listen on link, not a player", () => {
    render(<EpisodePlayer item={noAudio} />);
    const link = screen.getByRole("link", { name: "Listen on Mixcloud" });
    expect(link.getAttribute("href")).toBe(noAudio.url);
    expect(screen.queryByRole("button", { name: /play/i })).toBeNull();
  });

  it("plays from the card, shows the mini-player, which outlives the card", () => {
    const { unmount } = render(
      <>
        <EpisodePlayer item={withAudio} />
        <MiniPlayer />
      </>,
    );
    expect(screen.queryByRole("region", { name: "Now playing" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Play Frugal dining" }));
    expect(FakeAudio.all).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Now playing" })).toBeTruthy();
    unmount(); // leaving the building
    render(<MiniPlayer />);
    expect(screen.getByRole("region", { name: "Now playing" })).toBeTruthy();
    expect(FakeAudio.all).toHaveLength(1);
    expect(FakeAudio.all[0]!.paused).toBe(false); // never restarted or paused
  });

  it("the mini-player says 'Paused while something else plays' only when a duck really paused it; the seek bar steps 1 s", () => {
    render(
      <>
        <EpisodePlayer item={withAudio} />
        <MiniPlayer />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Play Frugal dining" }));
    expect(screen.getByLabelText("Seek").getAttribute("step")).toBe("1");
    const bar = screen.getByRole("region", { name: "Now playing" });
    act(() => duck("video"));
    expect(bar.textContent).toContain("Paused while something else plays");
    act(() => unduck("video"));
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    act(() => duck("video")); // an embed opens over an episode the listener already paused
    expect(bar.textContent).not.toContain("Paused while something else plays");
  });

  it("mini-player skips, changes speed, pauses and closes", () => {
    render(
      <>
        <EpisodePlayer item={withAudio} />
        <MiniPlayer />
      </>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Play Frugal dining" }));
    const el = FakeAudio.all[0]!;
    const bar = screen.getByRole("region", { name: "Now playing" });
    el.currentTime = 60;
    fireEvent.click(bar.querySelector('button[aria-label="Forward 15 seconds"]')!);
    expect(el.currentTime).toBe(75);
    fireEvent.change(bar.querySelector("select")!, { target: { value: "1.5" } });
    expect(el.playbackRate).toBe(1.5);
    fireEvent.click(bar.querySelector('button[aria-label="Pause"]')!);
    expect(el.paused).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Close player" }));
    expect(screen.queryByRole("region", { name: "Now playing" })).toBeNull();
  });

  it("the seek slider moves the playhead", () => {
    render(<EpisodePlayer item={withAudio} />);
    fireEvent.click(screen.getByRole("button", { name: "Play Frugal dining" }));
    act(() => FakeAudio.all[0]!.dispatchEvent(new Event("durationchange")));
    fireEvent.change(screen.getByRole("slider", { name: "Seek" }), { target: { value: "900" } });
    expect(FakeAudio.all[0]!.currentTime).toBe(900);
  });
});

describe("episode failure text", () => {
  it("the card shows the error and a Listen on link when the file will not play", () => {
    render(<EpisodePlayer item={withAudio} />);
    fireEvent.click(screen.getByRole("button", { name: "Play Frugal dining" }));
    act(() => {
      FakeAudio.all[0]!.dispatchEvent(new Event("error"));
    });
    expect(screen.getByRole("alert").textContent).toContain("This episode would not play.");
    expect(screen.getByRole("link", { name: /Listen on PRX/ })).toBeTruthy();
  });
});
