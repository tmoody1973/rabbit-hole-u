// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { StationPanel } from "../../src/panels/StationPanel";
import type { CampusPayload } from "../../src/shared/api";
import type { Item } from "../../src/shared/types";
import { getState, resetStore } from "../../src/state/store";
import { getAudio, resetAudio } from "../../src/station/audio";
import { BoughtOnAir } from "../../src/station/BoughtOnAir";
import { Countdown } from "../../src/station/Countdown";
import { Crate } from "../../src/station/Crate";
import { requestCountdown } from "../../src/station/countdownSignal";
import type { CountdownDeps } from "../../src/station/countdownEngine";
import { clearPreviewCache } from "../../src/station/preview";
import { WrappedCard } from "../../src/station/WrappedCard";

class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  src = "";
  paused = true;
  constructor() {
    super();
    FakeAudio.all.push(this);
  }
  play() {
    this.paused = false;
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
    this.dispatchEvent(new Event("pause"));
  }
}

beforeEach(() => {
  FakeAudio.all = [];
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("innerWidth", 1280);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  resetStore();
  resetAudio();
  clearPreviewCache();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const P = (n: number) => `https://audio-ssl.itunes.apple.com/p${n}.m4a`;
const crate = [
  { itemId: "rhythm_lab:1", artist: "Thundercat", title: "Distracted", firstAired: "2026-04-03", newIn2026: true, previewUrl: P(1), artworkUrl: null, appleUrl: "https://music.apple.com/us/album/x/1?i=1", url: "https://example.com/1" },
  { itemId: "rhythm_lab:2", artist: "Roy Ayers", title: "Everybody Loves", firstAired: "2026-04-10", newIn2026: false, previewUrl: null, artworkUrl: null, appleUrl: null, url: "https://music.apple.com/us/search?term=Roy%20Ayers" },
  { itemId: "rhythm_lab:3", artist: "Sault", title: "Free", firstAired: "2026-05-01", newIn2026: false, previewUrl: P(3), artworkUrl: null, appleUrl: null, url: "https://example.com/3" },
];

describe("Crate (S8, S6)", () => {
  it("shows every track grouped by first-aired month with artist, title, date and a tag", () => {
    render(<Crate crate={crate} />);
    expect(screen.getByText("3 tracks aired in 2026")).toBeTruthy();
    for (const m of [/April/, /May/]) fireEvent.click(screen.getByRole("button", { name: m }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    const first = screen.getByText("Distracted").closest("li")!;
    expect(within(first).getByText("Thundercat")).toBeTruthy();
    expect(within(first).getByText("Apr 3, 2026")).toBeTruthy();
    expect(within(first).getByText("New in 2026")).toBeTruthy();
    expect(within(screen.getByText("Free").closest("li")!).getByText("From the crate")).toBeTruthy();
  });
  it("a matched track plays through the audio controller, with attribution and a full-track link", () => {
    render(<Crate crate={crate} />);
    fireEvent.click(screen.getByRole("button", { name: /April/ }));
    const li = screen.getByText("Distracted").closest("li")!;
    expect(within(li).getByText(/Preview from Apple Music/)).toBeTruthy();
    expect(within(li).getByRole("link", { name: /Full track/ }).getAttribute("href")).toBe(crate[0]!.appleUrl);
    fireEvent.click(within(li).getByRole("button", { name: /Play 30-second preview of Distracted/ }));
    expect(FakeAudio.all[0]!.src).toBe(P(1));
    expect(FakeAudio.all[0]!.paused).toBe(false);
  });
  it("an unmatched track is a search link, not a player", () => {
    render(<Crate crate={crate} />);
    fireEvent.click(screen.getByRole("button", { name: /April/ }));
    const li = screen.getByText("Everybody Loves").closest("li")!;
    expect(within(li).queryByRole("button", { name: /Play/ })).toBeNull();
    // I4: it still offers a MusicKit lookup, so the chain can raise coverage past the stored 89.5%
    expect(within(li).getByRole("button", { name: /Look up preview of Everybody Loves/ })).toBeTruthy();
    expect(within(li).getByRole("link", { name: /Find on Apple Music/ }).getAttribute("href")).toBe("https://music.apple.com/us/search?term=Roy%20Ayers%20Everybody%20Loves");
  });
});

const item = (id: string, source: string, title: string, at: string, meta: Record<string, unknown> = {}): Item =>
  ({ id, campusId: "owner", source: source as Item["source"], building: "station", title, summary: null, url: `https://example.com/${id}`, happenedAt: at, meta });

describe("Bought → on air (S9)", () => {
  const pairs = [
    { purchase: item("apple_purchase:1", "apple_purchase", "Help Africa", "2026-06-01T00:00:00Z", { artist: "Ebo Taylor", purchase_date: "2026-06-01" }), track: item("rhythm_lab:9", "rhythm_lab", "Ebo Taylor - Help Africa", "2026-06-13T00:00:00Z", { artist: "Ebo Taylor" }), days: 12 },
    { purchase: item("apple_purchase:2", "apple_purchase", "Waves", "2026-02-01T00:00:00Z", { artist: "Moonchild", purchase_date: "2026-02-01" }), track: item("rhythm_lab:8", "rhythm_lab", "Moonchild - Waves", "2026-02-20T00:00:00Z", { artist: "Moonchild" }), days: 19 },
  ];
  it("one row per pair: purchase date, first-aired date, days between; pressing a row lights its trail", () => {
    render(<BoughtOnAir pairs={pairs as unknown as CampusPayload["pairs"]} />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    const row = screen.getByText("Help Africa").closest("li")!;
    expect(within(row).getByText(/Bought Jun 1, 2026/)).toBeTruthy();
    expect(within(row).getByText(/First aired Jun 13, 2026/)).toBeTruthy();
    expect(within(row).getByText("12 days")).toBeTruthy();
    fireEvent.click(within(row).getByRole("button"));
    expect(getState().trail).toBe("apple_purchase:1");
  });
  it("pressing the same row again turns its trail off; leaving clears it; a missing days count never says NaN (I3)", () => {
    const { unmount } = render(<BoughtOnAir pairs={pairs as unknown as CampusPayload["pairs"]} />);
    const btn = () => within(screen.getByText("Help Africa").closest("li")!).getByRole("button");
    fireEvent.click(btn());
    expect(getState().trail).toBe("apple_purchase:1");
    expect(btn().getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(btn());
    expect(getState().trail).toBeNull();
    fireEvent.click(btn());
    unmount();
    expect(getState().trail).toBeNull();
    const bad = [{ ...pairs[0]!, days: undefined }];
    const r = render(<BoughtOnAir pairs={bad as unknown as CampusPayload["pairs"]} />);
    expect(r.container.textContent).not.toContain("NaN");
  });
  it("says so when there are no pairs", () => {
    render(<BoughtOnAir pairs={[]} />);
    expect(screen.getByText(/off the air/i)).toBeTruthy();
  });
});

describe("Wrapped card (S10)", () => {
  const w = {
    shows: 39, plays: 1101, tracks: 1038, artistBillings: 770, firstDate: "2026-01-09", lastDate: "2026-12-04", newToShow: 642, returning: 396, newRegular: 469,
    topArtists: [{ artist: "Thundercat", plays: 9, shows: 7 }], debutCount: 80, debuts: [{ artist: "IZCO", plays: 5 }],
    releases: [{ artist: "Thundercat", release: "Distracted", releaseDate: "2026-04-03", releaseType: null, tracks: 6 }], releaseCount: 24, releaseTracks: 76,
    labels: [{ label: "Brainfeeder", tracks: 8, artists: ["Thundercat"] }], newByMonth: [49, 35, 53, 23, 95, 41, 21, 39, 29, 51, 33, 0],
    specials: [{ showId: "RLR-20260417", date: "2026-04-17", title: "Jazz is Dead", theme: "Jazz", tracks: 20, artists: 15, artistNames: [] }],
  };
  it("prints the payload's numbers and nothing else", () => {
    const { container } = render(<WrappedCard wrapped={w as never} />);
    const t = container.textContent!;
    // each number sits against its own label, not just somewhere on the card
    const tile = (label: string) => [...container.querySelectorAll("dt")].find((d) => d.textContent === label)!.nextElementSibling!.textContent;
    expect(tile("shows aired")).toBe("39");
    expect(tile("songs played")).toBe("1,101");
    expect(tile("different tracks")).toBe("1,038");
    expect(tile("artist billings")).toBe("770");
    expect(t).toContain("62% had never been on the show: 642 tracks aired on Rhythm Lab for the first time, 396 came back from earlier years");
    expect(t).toContain("469 came from regular new-music shows");
    expect(t).toContain("24 so far, covering 76 tracks"); // releaseCount, releaseTracks
    expect(t).toContain("Thundercat: Distracted");
    const months = [...container.querySelectorAll('ul[aria-label="New music by month"] li')].map((li) => li.textContent);
    expect(months[0]).toBe("49JAN");
    expect(months[4]).toBe("95MAY");
    expect(screen.getByText("Thundercat led the year")).toBeTruthy();
    expect(t).toContain("Brainfeeder");
    expect(t).toContain("Jazz is Dead");
  });
  it("is off the air without a wrapped payload", () => {
    render(<WrappedCard wrapped={undefined} />);
    expect(screen.getByText(/off the air/i)).toBeTruthy();
  });
});

describe("Countdown player (S4)", () => {
  const entries = Array.from({ length: 10 }, (_, i) => ({ rank: i + 1, itemId: `t${i + 1}`, score: 21 + i, line: `Line ${i + 1}`, previewUrl: P(i + 1) }));
  const byId = new Map(entries.map((e) => [e.itemId, item(e.itemId, "rhythm_lab", `Artist ${e.rank} - Song ${e.rank}`, "2026-01-01T00:00:00Z", { artist: `Artist ${e.rank}` })]));
  const deps = (): CountdownDeps => ({ wait: () => () => {}, speak: (_t, done) => { setTimeout(done, 0); return () => {}; }, resolve: async (e) => ({ url: e.previewUrl! }), preview: () => ({ stop() {}, hold() {}, release() {} }) });

  it("starts from the countdown request, shows each card's score, skip advances, and it ends after entry 1", async () => {
    const d = deps();
    render(<Countdown countdown={entries} byId={byId} deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: /Play the countdown/ }));
    expect(screen.getByTestId("countdown-rank").textContent).toBe("10");
    expect(screen.getByText(/score 30/)).toBeTruthy(); // rank 10
    fireEvent.click(screen.getByRole("button", { name: /^Skip/ }));
    expect(screen.getByTestId("countdown-rank").textContent).toBe("9");
    expect(screen.getByText(/score 29/)).toBeTruthy();
    for (let i = 0; i < 8; i++) fireEvent.click(screen.getByRole("button", { name: /^Skip/ }));
    expect(screen.getByTestId("countdown-rank").textContent).toBe("1");
    fireEvent.click(screen.getByRole("button", { name: /^Skip/ }));
    expect(screen.getByText(/That was the countdown/)).toBeTruthy();
  });
  it("a countdown request from elsewhere starts it", () => {
    const d = deps();
    render(<Countdown countdown={entries} byId={byId} deps={d} />);
    act(() => requestCountdown());
    expect(screen.getByTestId("countdown-rank").textContent).toBe("10");
  });
  it("holds one duck from start to the end, so an episode is not resumed between entries (I9)", async () => {
    const d = deps();
    render(<Countdown countdown={entries} byId={byId} deps={d} />);
    expect(getAudio().ducks).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: /Play the countdown/ }));
    expect(getAudio().ducks).toContain("countdown");
    fireEvent.click(screen.getByRole("button", { name: /^Skip/ }));
    expect(getAudio().ducks).toContain("countdown");
    for (let i = 0; i < 9; i++) fireEvent.click(screen.getByRole("button", { name: /^Skip/ }));
    expect(screen.getByText(/That was the countdown/)).toBeTruthy();
    expect(getAudio().ducks).toEqual([]);
  });
  it("releases the duck when the player goes away mid-countdown", () => {
    const { unmount } = render(<Countdown countdown={entries} byId={byId} deps={deps()} />);
    fireEvent.click(screen.getByRole("button", { name: /Play the countdown/ }));
    unmount();
    expect(getAudio().ducks).toEqual([]);
  });
  it("an entry with no preview shows its Find on Apple Music link (I9c)", async () => {
    const d = { ...deps(), resolve: async () => ({ searchUrl: "https://music.apple.com/us/search?term=x" }) };
    render(<Countdown countdown={entries} byId={byId} deps={d} />);
    fireEvent.click(screen.getByRole("button", { name: /Play the countdown/ }));
    await waitFor(() => expect(screen.getByRole("link", { name: /Apple Music/ }).getAttribute("href")).toBe("https://music.apple.com/us/search?term=x"));
    expect(screen.getByTestId("countdown-rank").textContent).toBe("10");
  });
  it("pause then resume", () => {
    render(<Countdown countdown={entries} byId={byId} deps={deps()} />);
    fireEvent.click(screen.getByRole("button", { name: /Play the countdown/ }));
    fireEvent.click(screen.getByRole("button", { name: /^Pause/ }));
    expect(screen.getByRole("button", { name: /^Resume/ })).toBeTruthy();
  });
});

describe("Station panel music rooms", () => {
  it("the record wall room holds the Wrapped card, the crate and bought → on air", () => {
    const st = item("rhythm_lab:1", "rhythm_lab", "x", "2026-04-03T00:00:00Z");
    const data = {
      buildings: { station: { count: 1, latest: null, items: [st], firstMonth: null, byMonth: new Array(12).fill(0) } },
      paLines: [], countdown: [], requests: { top: [], last5: [] }, crate, pairs: [],
      wrapped: { shows: 39, plays: 1, tracks: 1, artistBillings: 1, firstDate: null, lastDate: null, newToShow: 1, returning: 0, newRegular: 1, topArtists: [], debutCount: 0, debuts: [], releases: [], releaseCount: 0, releaseTracks: 0, labels: [], newByMonth: new Array(12).fill(0), specials: [] },
    } as unknown as CampusPayload;
    render(<StationPanel data={data} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /record wall/i }));
    const room = screen.getByRole("region", { name: /record wall/i });
    expect(within(room).getByRole("button", { name: /Rhythm Lab 2026 Wrapped/ })).toBeTruthy();
    expect(within(room).getByRole("button", { name: /The crate/ })).toBeTruthy();
    expect(within(room).getByRole("button", { name: /Bought → on air/ })).toBeTruthy();
  });
  it("a countdown request opens the countdown room", async () => {
    const data = { buildings: { station: { count: 0, latest: null, items: [], firstMonth: null, byMonth: new Array(12).fill(0) } }, paLines: [], countdown: [], requests: { top: [], last5: [] } } as unknown as CampusPayload;
    render(<StationPanel data={data} onClose={() => {}} />);
    act(() => requestCountdown());
    await waitFor(() => expect(screen.getByRole("region", { name: /Year-end countdown/ })).toBeTruthy());
  });
});
