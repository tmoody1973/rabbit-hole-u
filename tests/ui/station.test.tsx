// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BuildingPanel, PANELS } from "../../src/panels/registry";
import { StationPanel } from "../../src/panels/StationPanel";
import type { AskResponse, CampusPayload } from "../../src/shared/api";
import type { BuildingId, Item, Source } from "../../src/shared/types";
import { resetStore, select, setCampus } from "../../src/state/store";
import { resetAudio } from "../../src/station/audio";
import { STARTERS } from "../../src/station/stationData";
import { getCountdownRequest } from "../../src/station/countdownSignal";

const api = vi.hoisted(() => ({ ask: vi.fn(), getCampus: vi.fn() }));
vi.mock("../../src/shared/api", async (orig) => ({ ...(await orig<typeof import("../../src/shared/api")>()), ask: api.ask, getCampus: api.getCampus }));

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

const item = (id: string, source: string, title: string, at: string, meta: Record<string, unknown> = {}, url = `https://example.com/${id}`): Item =>
  ({ id, campusId: "owner", source: source as Source, building: "station" as BuildingId, title, summary: null, url, happenedAt: at, meta });
const bld = (items: Item[]) => ({ count: items.length, latest: null, items, firstMonth: null, byMonth: new Array(12).fill(0) });

const ep1 = item("own_podcast:this_bites:a", "own_podcast", "Frugal dining", "2026-09-04T18:45:00Z", { show: "This Bites", duration: "27:41", audio_url: "https://dts.podtrac.com/redirect.mp3/x/a.mp3" });
const ep2 = item("own_podcast:this_bites:b", "own_podcast", "No audio one", "2026-08-04T18:45:00Z", { show: "This Bites" }, "https://play.prx.org/listen?ge=b");
const mix = item("mixcloud_episode:rlr-1", "mixcloud_episode", "Tinashe and more", "2026-10-02T00:00:00Z", { show_id: "RLR-20261002", audio_length_sec: 7150 }, "https://www.mixcloud.com/rhythmlab/rlr-1/");
const sp = [
  item("spotify_episode:0TV6AI6qKollaFOZIpjE9P", "spotify_episode", "AI news one", "2026-03-01T00:00:00Z", { show: "The AI Daily Brief" }),
  item("spotify_episode:1TV6AI6qKollaFOZIpjE9P", "spotify_episode", "AI news two", "2026-03-02T00:00:00Z", { show: "The AI Daily Brief" }),
  item("spotify_episode:2TV6AI6qKollaFOZIpjE9P", "spotify_episode", "Laws one", "2026-03-03T00:00:00Z", { show: "100 Laws" }),
];
const song = item("spotify_track:t1", "spotify_track", "Song One", "2026-04-01T00:00:00Z", { artist: "Artist One" });

const payload = (station: Item[], extra: Partial<CampusPayload> = {}) =>
  ({
    buildings: { workshop: bld([]), library: bld([]), lecture_hall: bld([]), station: bld(station), trophy_case: bld([]), registrar: bld([]), bookstore: bld([]) },
    courses: [], coursesByBuilding: {}, trails: {},
    paLines: [{ building: "station", text: "Station line one." }],
    countdown: Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, itemId: song.id, score: 90 - i, line: `Line ${i + 1}`, previewUrl: i === 0 ? "https://p.scdn.co/mp3-preview/x" : null })),
    requests: { top: [{ question: "what did i ship", n: 3 }], last5: [{ question: "what did i read", at: "2026-12-01T00:00:00.000Z" }] },
    ...extra,
  }) as unknown as CampusPayload;

const full = payload([ep1, ep2, mix, ...sp, song]);
const answer: AskResponse = { pageId: "p1", openui: 'root = TranscriptPage("T", "An answer.", [])', spoken: "Hi", building: null, fromStacks: false, receipts: [{ via: "Netlify AI Gateway", provider: "anthropic", model: "claude-sonnet-5-5", tokensIn: 10, tokensOut: 5, ms: 1200, costUsd: 0.004, purpose: "compose" }] };

beforeEach(() => {
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("innerWidth", 1280);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  resetStore();
  resetAudio();
  api.ask.mockReset();
  api.getCampus.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const room = (name: RegExp | string) => screen.getByRole("region", { name });
const open = (name: RegExp | string) => fireEvent.click(screen.getByRole("button", { name }));

describe("Station rooms (B6)", () => {
  it("is registered for the station building", () => {
    expect(PANELS.station).toBe(StationPanel);
  });

  it("lists the six rooms", () => {
    render(<StationPanel data={full} onClose={() => {}} />);
    const tiles = within(screen.getByRole("group", { name: "Station rooms" })).getAllByRole("button");
    expect(tiles).toHaveLength(6);
    for (const n of [/Studio A/, /Year-end special/, /Studio B/, /The stacks/, /record wall/i, /program log/i]) expect(screen.getByRole("button", { name: n })).toBeTruthy();
    // only the open room has a region; a tile says whether its room is open
    expect(screen.getByRole("region", { name: /Studio A/ })).toBeTruthy();
    expect(screen.queryByRole("region", { name: /Studio B/ })).toBeNull();
    expect(tiles.filter((t) => t.getAttribute("aria-expanded") === "true")).toHaveLength(1);
  });

  it("every room opens to content or an off the air label", () => {
    render(<StationPanel data={payload([], { countdown: [], paLines: [] })} onClose={() => {}} />);
    for (const [tile, name] of [[/Year-end special/, /Year-end countdown/], [/Studio B/, /Studio B/], [/The stacks/, /The stacks/], [/record wall/i, /record wall/i], [/program log/i, /program log/i]] as const) {
      open(tile);
      expect(within(room(name)).getByText(/off the air/i)).toBeTruthy();
    }
  });

  it("Studio B plays This Bites episodes and links out the rest; mixcloud shows its Rhythm Lab date", () => {
    render(<StationPanel data={full} onClose={() => {}} />);
    open(/Studio B/);
    const b = room(/Studio B/);
    expect(within(b).getByRole("button", { name: "Play Frugal dining" })).toBeTruthy();
    expect(within(b).getByRole("link", { name: "Listen on PRX" }).getAttribute("href")).toBe(ep2.url);
    expect(within(b).getByRole("link", { name: "Listen on Mixcloud" })).toBeTruthy();
    expect(within(b).getByText(/Rhythm Lab show of Oct 2, 2026/)).toBeTruthy();
    // M3: Rhythm Lab Radio plays in the page through Mixcloud's widget
    fireEvent.click(within(b).getByRole("button", { name: /Play Tinashe and more on Mixcloud/ }));
    expect(b.querySelector("iframe")!.getAttribute("src")).toBe("https://www.mixcloud.com/widget/iframe/?hide_cover=1&feed=%2Frhythmlab%2Frlr-1%2F");
  });

  it("episode chips use the station tint (U10)", () => {
    render(<StationPanel data={full} onClose={() => {}} />);
    open(/Studio B/);
    const chip = within(room(/Studio B/)).getAllByText("Episode")[0]!;
    expect(chip.getAttribute("style")).toMatch(/#FFE2D9|rgb\(255, 226, 217\)/i);
  });

  it("the stacks group saved episodes by show, labeled saved, never played", () => {
    render(<StationPanel data={full} onClose={() => {}} />);
    open(/The stacks/);
    const s = room(/The stacks/);
    expect(within(s).getAllByText("The AI Daily Brief").length).toBeGreaterThan(0);
    expect(within(s).getByText("2 saved")).toBeTruthy();
    expect(within(s).getByText("1 saved")).toBeTruthy();
    expect(s.textContent).not.toMatch(/played/i);
  });

  it("a saved Spotify episode loads Spotify's embedded player on press (M4)", () => {
    render(<StationPanel data={full} onClose={() => {}} />);
    open(/The stacks/);
    fireEvent.click(screen.getByRole("button", { name: "Play AI news one on Spotify" }));
    const f = document.querySelector("iframe")!;
    expect(f.getAttribute("src")).toBe("https://open.spotify.com/embed/episode/0TV6AI6qKollaFOZIpjE9P");
    expect(f.getAttribute("title")).toMatch(/AI news one/);
  });

  it("the countdown room shows the player and its ten-entry order; its button starts it", () => {
    render(<StationPanel data={full} onClose={() => {}} />);
    open(/Year-end special/);
    const c = room(/Year-end countdown/);
    expect(within(c).getAllByRole("listitem")).toHaveLength(10);
    fireEvent.click(within(c).getByRole("button", { name: /Play the countdown/ }));
    expect(within(c).getByTestId("countdown-rank").textContent).toBe("10");
  });

  it("a running countdown survives the panel re-rendering (byId is memoized)", () => {
    const { rerender } = render(<StationPanel data={full} onClose={() => {}} />);
    open(/Year-end special/);
    fireEvent.click(within(room(/Year-end countdown/)).getByRole("button", { name: /Play the countdown/ }));
    rerender(<StationPanel data={full} onClose={() => {}} />);
    expect(within(room(/Year-end countdown/)).getByTestId("countdown-rank").textContent).toBe("10");
  });
});

describe("Studio A request line (S1, N4, U9)", () => {
  it("submits typed text with no microphone and renders the page plus its receipt", async () => {
    api.ask.mockResolvedValue({ data: answer });
    api.getCampus.mockResolvedValue({ data: full });
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia: () => Promise.reject(new DOMException("denied", "NotAllowedError")) }, configurable: true });
    render(<StationPanel data={full} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: /ask/i }), { target: { value: "What did I ship?" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(screen.getByText(/An answer\./)).toBeTruthy());
    expect(api.ask).toHaveBeenCalledWith("owner", "What did I ship?", undefined);
    expect(screen.getByText(/via Netlify AI Gateway/)).toBeTruthy();
  });

  it("scope picker narrows the question", async () => {
    api.ask.mockResolvedValue({ data: answer });
    api.getCampus.mockResolvedValue({ data: full });
    render(<StationPanel data={full} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("combobox", { name: /within/i }), { target: { value: "lectures" } });
    fireEvent.change(screen.getByRole("textbox", { name: /ask/i }), { target: { value: "voice agents" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(api.ask).toHaveBeenCalledWith("owner", "voice agents", "lectures"));
  });

  it("shows top requests and the last five, and refreshes them after one question", async () => {
    api.ask.mockResolvedValue({ data: answer });
    const next = payload([], { requests: { top: [{ question: "new top", n: 9 }], last5: [{ question: "brand new q", at: "2026-12-14T00:00:00.000Z" }] } });
    api.getCampus.mockResolvedValue({ data: next });
    render(<StationPanel data={full} onClose={() => {}} />);
    expect(screen.getByText("Top requests this week")).toBeTruthy();
    expect(screen.getByText("Last 5 on air")).toBeTruthy();
    expect(screen.getByText("what did i ship")).toBeTruthy();
    fireEvent.change(screen.getByRole("textbox", { name: /ask/i }), { target: { value: "hello there" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(screen.getByText("brand new q")).toBeTruthy());
    expect(screen.getByText("new top")).toBeTruthy();
  });

  it("M6: moving to another campus resets the station's request lists even when the panel stays mounted", async () => {
    const a = payload([], { requests: { top: [{ question: "owner top", n: 3 }], last5: [] } });
    const b = payload([], { requests: { top: [{ question: "visitor top", n: 1 }], last5: [] } });
    api.getCampus.mockResolvedValue({ data: a });
    act(() => select("station"));
    const { rerender } = render(<BuildingPanel state={{ status: "data", data: a }} />);
    expect(screen.getByText("owner top")).toBeTruthy();
    act(() => {
      setCampus("v_abc", "abc"); // closes the panel...
      select("station"); // ...and the same batch reopens it, so React keeps the instance
      rerender(<BuildingPanel state={{ status: "data", data: b }} />);
    });
    expect(screen.getByText("visitor top")).toBeTruthy();
    expect(screen.queryByText("owner top")).toBeNull();
  });

  it("a repeated question is tagged from the stacks", async () => {
    api.ask.mockResolvedValue({ data: { ...answer, fromStacks: true } });
    api.getCampus.mockResolvedValue({ data: full });
    render(<StationPanel data={full} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: /ask/i }), { target: { value: "again" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(screen.getByText(/from the stacks/i)).toBeTruthy());
  });

  it("an error from ask is shown and the box stays usable", async () => {
    api.ask.mockResolvedValue({ error: "The registrar's office can't be reached right now." });
    render(<StationPanel data={full} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("textbox", { name: /ask/i }), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/can't be reached/));
  });

  it("a starter chip always asks without the picked scope, and the picker shows Everything (I6)", async () => {
    api.ask.mockResolvedValue({ data: answer });
    api.getCampus.mockResolvedValue({ data: full });
    render(<StationPanel data={full} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("combobox", { name: /within/i }), { target: { value: "lectures" } });
    fireEvent.click(within(screen.getByRole("region", { name: "Try asking" })).getAllByRole("button")[0]!);
    await waitFor(() => expect(api.ask).toHaveBeenCalledWith("owner", STARTERS[0], undefined));
    expect((screen.getByRole("combobox", { name: /within/i }) as HTMLSelectElement).value).toBe("");
  });

  it("Try asking shows three starters: two ask, one starts the countdown; hidden under 640px", async () => {
    api.ask.mockResolvedValue({ data: answer });
    api.getCampus.mockResolvedValue({ data: full });
    render(<StationPanel data={full} onClose={() => {}} />);
    const box = screen.getByRole("region", { name: "Try asking" });
    expect(box.className).toMatch(/max-sm:hidden|hidden sm:block/);
    const starters = within(box).getAllByRole("button");
    expect(starters).toHaveLength(3);
    const before = getCountdownRequest();
    fireEvent.click(starters[0]!);
    await waitFor(() => expect(api.ask).toHaveBeenCalledTimes(1));
    fireEvent.click(starters[1]!);
    await waitFor(() => expect(api.ask).toHaveBeenCalledTimes(2));
    expect(getCountdownRequest()).toBe(before);
    fireEvent.click(starters[2]!);
    expect(getCountdownRequest()).toBe(before + 1);
    expect(api.ask).toHaveBeenCalledTimes(2);
  });
});
