// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Item } from "../../src/shared/types";
import { resetAudio } from "../../src/station/audio";
import { RecordWall, splitTrack } from "../../src/station/RecordWall";
import * as preview from "../../src/station/preview";

vi.mock("../../src/station/preview", async (orig) => ({ ...(await orig<typeof import("../../src/station/preview")>()), resolvePreview: vi.fn() }));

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

// Real rows from ingest/out/norm/spotify_track.jsonl (long-term ranks 2 to 6)
const row = (id: string, source: string, rank: number, title: string, artist?: string): Item =>
  ({ id, campusId: "owner", source: source as Item["source"], building: "station", title, summary: null, url: `https://open.spotify.com/x/${id}`, happenedAt: "2026-12-14T00:00:00Z", meta: { top_ranges: { long_term: rank }, ...(artist ? { artist } : {}) } });
const REAL = [
  row("t2", "spotify_track", 2, "Sudan Archives - DEAD", "Sudan Archives"),
  row("t4", "spotify_track", 4, "Nate Smith - EYE LEVEL", "Nate Smith, Kiefer, CARRTOONS, Kenny Beats"),
  row("t5", "spotify_track", 5, "Erykah Badu - Southern Girl", "Erykah Badu, Rahzel"),
  row("t6", "spotify_track", 6, "Monjola - ON MY MIND", "Monjola, MOIO"),
  row("a1", "spotify_artist", 1, "Isaac Hayes"),
];

describe("splitTrack", () => {
  it("splits 'Artist - Title' and keeps only the first artist", () => {
    expect(splitTrack(REAL[1]!)).toEqual({ artist: "Nate Smith", title: "EYE LEVEL" });
    expect(splitTrack(REAL[2]!)).toEqual({ artist: "Erykah Badu", title: "Southern Girl" });
    expect(splitTrack(REAL[3]!)).toEqual({ artist: "Monjola", title: "ON MY MIND" });
    expect(splitTrack(REAL[0]!)).toEqual({ artist: "Sudan Archives", title: "DEAD" });
  });
  it("a title with no 'Artist - ' prefix uses the first listed artist", () => {
    expect(splitTrack(row("x", "spotify_track", 1, "Fantasy", "Azymuth, Someone"))).toEqual({ artist: "Azymuth", title: "Fantasy" });
  });
  it("a dash inside the song title survives", () => {
    expect(splitTrack(row("x", "spotify_track", 1, "Azymuth - Fantasy - Live '82", "Azymuth"))).toEqual({ artist: "Azymuth", title: "Fantasy - Live '82" });
  });
});

describe("RecordWall", () => {
  it("lists the top tracks in rank order, one artist and one title each, and the top artists", () => {
    render(<RecordWall items={[...REAL].reverse()} />);
    const lis = screen.getAllByRole("listitem");
    expect(lis).toHaveLength(4);
    expect(within(lis[1]!).getByText("EYE LEVEL")).toBeTruthy();
    expect(within(lis[1]!).getByText("Nate Smith")).toBeTruthy();
    expect(lis[1]!.textContent).not.toContain("Kiefer");
    expect(screen.getByText(/Top artists:/).closest("p")!.textContent).toContain("Isaac Hayes");
  });
  it("looks a preview up with a clean artist and title", async () => {
    const resolve = vi.mocked(preview.resolvePreview);
    resolve.mockResolvedValue({ searchUrl: "https://music.apple.com/us/search?term=x" });
    render(<RecordWall items={REAL} />);
    fireEvent.click(screen.getByRole("button", { name: /Look up preview of EYE LEVEL/ }));
    expect(resolve).toHaveBeenCalledWith({ artist: "Nate Smith", title: "EYE LEVEL", previewUrl: null });
  });
  it("is off the air without ranked rows", () => {
    render(<RecordWall items={[]} />);
    expect(screen.getByText(/off the air/i)).toBeTruthy();
  });
});
