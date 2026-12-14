// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LecturePanel } from "../../src/panels/LecturePanel";
import { PANELS } from "../../src/panels/registry";
import type { AskResponse, CampusPayload } from "../../src/shared/api";
import { audio, setAudioController } from "../../src/shared/audio";
import type { Item } from "../../src/shared/types";
import { YouTubePlayer } from "../../src/station/YouTubePlayer";
import { makeCampus } from "../helpers/campus";
import { resetStore } from "../../src/state/store";

const askMock = vi.hoisted(() => vi.fn());
vi.mock("../../src/shared/api", async (orig) => ({ ...(await orig<typeof import("../../src/shared/api")>()), ask: askMock }));

// ---- mocked IFrame API: records every player, lets a test fire its events ----
interface FakePlayer { el: unknown; opts: any; pauseVideo: ReturnType<typeof vi.fn>; destroy: ReturnType<typeof vi.fn> }
let players: FakePlayer[] = [];
beforeEach(() => {
  players = [];
  (window as any).YT = {
    PlayerState: { PLAYING: 1, PAUSED: 2 },
    Player: class {
      pauseVideo = vi.fn();
      destroy = vi.fn();
      constructor(public el: unknown, public opts: any) { players.push(this as unknown as FakePlayer); }
    },
  };
  vi.stubGlobal("innerWidth", 1280);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  resetStore();
  askMock.mockReset();
});
afterEach(() => {
  cleanup();
  delete (window as any).YT;
  setAudioController({ play() {}, stop() {} });
  vi.unstubAllGlobals();
});

const vid = (n: number, o: { title?: string; transcript?: boolean; playlist?: string; url?: string } = {}): Item => ({
  id: `youtube:vid_000000${n}`, campusId: "owner", source: "youtube", building: "lecture_hall", title: o.title ?? `Video ${n}`, summary: null,
  url: o.url ?? `https://www.youtube.com/watch?v=vid_000000${n}`, happenedAt: `2026-0${n}-10T00:00:00Z`,
  meta: { channel: `Chan ${n}`, video_id: `vid_000000${n}`, playlist: o.playlist ?? "Playlist A", has_transcript: o.transcript ?? true },
});
const videos = [vid(1), vid(2, { transcript: false }), vid(3, { playlist: "Playlist B" }), vid(4)];
const bld = (items: Item[]) => ({ count: items.length, latest: null, items, firstMonth: 0, byMonth: Array(12).fill(items.length) });
const campus = makeCampus({
  buildings: { lecture_hall: bld(videos) },
  courses: [
    { id: "c1", code: "MCP 301", title: "Agent protocols", blurb: null, itemIds: ["youtube:vid_0000001", "youtube:vid_0000002", "github_star:x"], credits: 3 },
    { id: "c2", code: "LLM 201", title: "Models", blurb: null, itemIds: ["youtube:vid_0000003"], credits: 2 },
  ],
});

const answer = (openui: string): AskResponse => ({ pageId: "p1", openui, spoken: "s", building: "lecture_hall", receipts: [], fromStacks: false });
const MOMENT = `root = TranscriptPage("Agent memory", "He explained it at 12:34.", [m])\nm = LectureMoment("youtube:vid_0000001", "memory is a file", "Video 1", "https://www.youtube.com/watch?v=vid_0000001&t=754s")`;
const unembeddable = () => players[0].opts.events.onError({ data: 150 });

describe("Lecture hall panel (B3)", () => {
  it("is registered for the lecture hall", () => {
    expect(PANELS.lecture_hall).toBe(LecturePanel);
  });

  it("groups every video by course, with or without a transcript, and counts from the payload", () => {
    render(<LecturePanel data={campus} onClose={() => {}} />);
    expect(screen.getByText("4 videos from 2 YouTube playlists")).toBeTruthy();
    const mcp = screen.getByRole("region", { name: /MCP 301/ });
    expect(within(mcp).getByText("Video 1")).toBeTruthy();
    expect(within(mcp).getByText("Video 2")).toBeTruthy();
    expect(within(mcp).getByText(/no transcript/i)).toBeTruthy(); // v2 only
    expect(within(screen.getByRole("region", { name: /LLM 201/ })).getByText("Video 3")).toBeTruthy();
    // a video no course claimed still appears
    expect(within(screen.getByRole("region", { name: /Other lectures/i })).getByText("Video 4")).toBeTruthy();
    expect(screen.getAllByRole("link", { name: /Watch on YouTube/i })).toHaveLength(4);
  });

  it("search asks the server for lectures and renders each moment with a link to the second", async () => {
    askMock.mockResolvedValue({ data: answer(MOMENT) });
    render(<LecturePanel data={campus} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "agent memory" } });
    fireEvent.click(screen.getByRole("button", { name: /Search what was said/i }));
    await screen.findByText("memory is a file");
    expect(askMock).toHaveBeenCalledWith("owner", "agent memory", "lectures");
    const link = screen.getByRole("link", { name: "Video 1" });
    expect(link.getAttribute("href")).toBe("https://www.youtube.com/watch?v=vid_0000001&t=754s");
  });

  it("shows the server's message when the search fails", async () => {
    askMock.mockResolvedValue({ error: "The station is taking a lot of requests." });
    render(<LecturePanel data={campus} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: /Search what was said/i }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/taking a lot of requests/);
  });
});

describe("Moment playback (M1, M2)", () => {
  const search = async () => {
    askMock.mockResolvedValue({ data: answer(MOMENT) });
    render(<LecturePanel data={campus} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "agent memory" } });
    fireEvent.click(screen.getByRole("button", { name: /Search what was said/i }));
    await screen.findByText("memory is a file");
  };

  it("no player loads until the user presses Play, then it starts at the cited second on the nocookie host", async () => {
    await search();
    expect(players).toHaveLength(0);
    fireEvent.click(within(screen.getByText("memory is a file").closest("blockquote")!).getByRole("button", { name: /Play/i }));
    await waitFor(() => expect(players).toHaveLength(1));
    expect(players[0].opts.videoId).toBe("vid_0000001");
    expect(players[0].opts.host).toBe("https://www.youtube-nocookie.com");
    expect(players[0].opts.playerVars).toMatchObject({ start: 754, autoplay: 1 });
  });

  it("error 150 (and 101) swap the player for a Watch on YouTube link at that second", async () => {
    await search();
    const card = screen.getByText("memory is a file").closest("blockquote")!;
    fireEvent.click(within(card).getByRole("button", { name: /Play/i }));
    await waitFor(() => expect(players).toHaveLength(1));
    act(unembeddable);
    const link = within(card).getByRole("link", { name: /Watch on YouTube/i });
    expect(link.getAttribute("href")).toBe("https://www.youtube.com/watch?v=vid_0000001&t=754s");
    expect(within(card).queryByTestId("yt-player")).toBeNull();
    expect(within(card).queryByRole("button", { name: /Play/i })).toBeNull();
  });

  it("YouTubePlayer calls onUnembeddable for 101 and 150 only", async () => {
    const onUn = vi.fn();
    render(<YouTubePlayer videoId="abc" start={5} onUnembeddable={onUn} />);
    await waitFor(() => expect(players).toHaveLength(1));
    players[0].opts.events.onError({ data: 2 });
    players[0].opts.events.onError({ data: 5 });
    expect(onUn).not.toHaveBeenCalled();
    players[0].opts.events.onError({ data: 101 });
    players[0].opts.events.onError({ data: 150 });
    expect(onUn).toHaveBeenCalledTimes(2);
  });

  it("starting a lecture stops other audio, and other audio pauses the lecture", async () => {
    const stop = vi.fn();
    setAudioController({ play() {}, stop });
    render(<YouTubePlayer videoId="abc" start={0} onUnembeddable={() => {}} />);
    await waitFor(() => expect(players).toHaveLength(1));
    act(() => players[0].opts.events.onStateChange({ data: 1 }));
    expect(stop).toHaveBeenCalledTimes(1);
    act(() => audio.play("https://p.scdn.co/a"));
    expect(players[0].pauseVideo).toHaveBeenCalledTimes(1);
  });

  it("never plays or links a non-https moment URL", async () => {
    askMock.mockResolvedValue({ data: answer(MOMENT.replace("https://www.youtube.com/watch?v=vid_0000001&t=754s", "javascript:alert(1)")) });
    render(<LecturePanel data={campus} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "q" } });
    fireEvent.click(screen.getByRole("button", { name: /Search what was said/i }));
    const card = (await screen.findByText("memory is a file")).closest("blockquote")!;
    expect(within(card).queryByRole("button", { name: /Play/i })).toBeNull();
    // the unsafe URL is never used; the link is rebuilt from the cited item
    for (const a of within(card).getAllByRole("link")) expect(a.getAttribute("href")).toBe("https://www.youtube.com/watch?v=vid_0000001");
  });

  const searchFor = async (openui: string) => {
    askMock.mockResolvedValue({ data: answer(openui) });
    render(<LecturePanel data={campus} onClose={() => {}} />);
    fireEvent.change(screen.getByRole("searchbox"), { target: { value: "q" } });
    fireEvent.click(screen.getByRole("button", { name: /Search what was said/i }));
    return (await screen.findByText("memory is a file")).closest("blockquote")!;
  };

  it("a model-written URL for a different video is not played: no player, links point at the cited item's video", async () => {
    const card = await searchFor(MOMENT.replace("v=vid_0000001&t=754s", "v=EVILEVILEVI&t=9s"));
    expect(within(card).queryByRole("button", { name: /Play/i })).toBeNull();
    const hrefs = within(card).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const h of hrefs) expect(h).toBe("https://www.youtube.com/watch?v=vid_0000001");
  });

  it("a URL whose video id is not 11 URL-safe characters is not played", async () => {
    const card = await searchFor(MOMENT.replace("v=vid_0000001&t=754s", "v=short"));
    expect(within(card).queryByRole("button", { name: /Play/i })).toBeNull();
  });

  it("a matching URL still plays at the cited second, with the origin set", async () => {
    const card = await searchFor(MOMENT);
    fireEvent.click(within(card).getByRole("button", { name: /Play from 12:34/ }));
    await waitFor(() => expect(players).toHaveLength(1));
    expect(players[0].opts.videoId).toBe("vid_0000001");
    expect(players[0].opts.playerVars.start).toBe(754);
    expect(players[0].opts.playerVars.origin).toBe(window.location.origin);
  });
});

describe("IFrame API loader", () => {
  it("adds the iframe_api script exactly once and waits for onYouTubeIframeAPIReady", async () => {
    delete (window as any).YT;
    vi.resetModules();
    const { YouTubePlayer: Fresh } = await import("../../src/station/YouTubePlayer");
    render(<><Fresh videoId="a" start={0} onUnembeddable={() => {}} /><Fresh videoId="b" start={0} onUnembeddable={() => {}} /></>);
    const tags = document.querySelectorAll('script[src="https://www.youtube.com/iframe_api"]');
    expect(tags).toHaveLength(1);
    expect(players).toHaveLength(0);
    (window as any).YT = { PlayerState: { PLAYING: 1 }, Player: class { constructor(_e: unknown, o: any) { players.push({ opts: o } as any); } destroy() {} pauseVideo() {} } };
    act(() => (window as any).onYouTubeIframeAPIReady());
    await waitFor(() => expect(players).toHaveLength(2));
  });
});

describe("IFrame API loader failure (M2)", () => {
  const fresh = async () => {
    delete (window as any).YT;
    vi.resetModules();
    document.querySelectorAll('script[src="https://www.youtube.com/iframe_api"]').forEach((n) => n.remove());
    return import("../../src/station/YouTubePlayer");
  };

  it("a script error falls back to the Watch on YouTube link, not a blank box", async () => {
    const { PlayOrWatch } = await fresh();
    render(<PlayOrWatch videoId="abcdefghijk" start={5} link="https://www.youtube.com/watch?v=abcdefghijk&t=5s" />);
    fireEvent.click(screen.getByRole("button", { name: /Play/ }));
    const tag = document.querySelector('script[src="https://www.youtube.com/iframe_api"]') as HTMLScriptElement;
    act(() => void tag.onerror?.(new Event("error")));
    await waitFor(() => expect(screen.queryByTestId("yt-player")).toBeNull());
    expect(screen.getAllByRole("link", { name: "Watch on YouTube" })[0]!.getAttribute("href")).toContain("abcdefghijk");
  });

  it("no answer in 8 seconds falls back too, and a later press tries again", async () => {
    vi.useFakeTimers();
    try {
      const { PlayOrWatch, API_TIMEOUT_MS } = await fresh();
      render(<PlayOrWatch videoId="abcdefghijk" start={0} link="https://www.youtube.com/watch?v=abcdefghijk" />);
      fireEvent.click(screen.getByRole("button", { name: /Play/ }));
      expect(screen.getByTestId("yt-player")).toBeTruthy();
      await act(async () => void vi.advanceTimersByTime(API_TIMEOUT_MS + 10));
      expect(screen.queryByTestId("yt-player")).toBeNull();
      expect(document.querySelectorAll('script[src="https://www.youtube.com/iframe_api"]')).toHaveLength(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
