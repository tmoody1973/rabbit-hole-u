import { Button } from "@heroui/react";
import { useEffect, useRef, useState } from "react";
import { safeUrl } from "../openui/safeUrl";
import { audio } from "../shared/audio";

// Minimal slice of the IFrame Player API we use (https://developers.google.com/youtube/iframe_api_reference).
interface YTPlayer { pauseVideo(): void; destroy(): void }
interface YTNamespace {
  PlayerState?: { PLAYING: number; PAUSED?: number; ENDED?: number };
  Player: new (el: HTMLElement, opts: {
    videoId: string;
    host: string;
    width: string;
    height: string;
    playerVars: Record<string, number | string>;
    events: { onReady?: () => void; onStateChange?: (e: { data: number }) => void; onError?: (e: { data: number }) => void };
  }) => YTPlayer;
}
declare global {
  interface Window { YT?: YTNamespace; onYouTubeIframeAPIReady?: () => void }
}

const API_SRC = "https://www.youtube.com/iframe_api";
const NOCOOKIE = "https://www.youtube-nocookie.com";
const PLAYING = 1;
const PAUSED = 2;
const ENDED = 0;
/** Embedding disabled by the owner (101) or blocked in embedded players (150). */
const UNEMBEDDABLE = new Set([101, 150]);

/** How long the API script gets before the player gives up and the row falls back to its link. */
export const API_TIMEOUT_MS = 8000;

let api: Promise<YTNamespace> | null = null;
/** Loads the IFrame API once per page. Rejects (and forgets the attempt) on a script error or after API_TIMEOUT_MS. */
function loadApi(): Promise<YTNamespace> {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  api ??= new Promise<YTNamespace>((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    const s = document.createElement("script");
    const fail = () => {
      clearTimeout(timer);
      s.remove();
      window.onYouTubeIframeAPIReady = prev;
      api = null; // a later press may try again
      reject(new Error("YouTube API did not load"));
    };
    const timer = setTimeout(fail, API_TIMEOUT_MS);
    window.onYouTubeIframeAPIReady = () => {
      clearTimeout(timer);
      prev?.();
      resolve(window.YT!);
    };
    s.src = API_SRC;
    s.async = true;
    s.onerror = fail;
    document.head.appendChild(s);
  });
  return api;
}

/**
 * The official embedded player, starting at `start` seconds. Mount it only after a user gesture (it autoplays).
 * Errors 101 and 150 call `onUnembeddable`; starting playback stops other audio, and other audio pauses it.
 */
export function YouTubePlayer({ videoId, start, onUnembeddable }: { videoId: string; start: number; onUnembeddable(): void }) {
  const host = useRef<HTMLDivElement>(null);
  const failed = useRef(onUnembeddable);
  failed.current = onUnembeddable;

  useEffect(() => {
    let dead = false;
    let player: YTPlayer | null = null;
    let release: (() => void) | null = null;
    loadApi().then((YT) => {
      if (dead || !host.current) return;
      // The API replaces its target element, so give it a throwaway child and keep React's div.
      const target = document.createElement("div");
      host.current.appendChild(target);
      player = new YT.Player(target, {
        videoId,
        host: NOCOOKIE,
        width: "100%",
        height: "100%",
        playerVars: { start: Math.max(0, Math.floor(start)), autoplay: 1, playsinline: 1, rel: 0, origin: window.location.origin },
        events: {
          onStateChange: (e) => {
            // Paused or finished: the episode may resume (M6).
            if (e.data === (YT.PlayerState?.PAUSED ?? PAUSED) || e.data === (YT.PlayerState?.ENDED ?? ENDED)) {
              release?.();
              release = null;
              return;
            }
            if (e.data !== (YT.PlayerState?.PLAYING ?? PLAYING) || !player) return;
            const p = player;
            release?.();
            release = audio.claim(() => p.pauseVideo());
          },
          onError: (e) => {
            if (UNEMBEDDABLE.has(e.data)) failed.current();
          },
        },
      });
    }, () => {
      if (!dead) failed.current(); // blocked, offline or timed out: show the "Watch on YouTube" link instead of a blank box
    });
    return () => {
      dead = true;
      release?.();
      player?.destroy();
    };
  }, [videoId, start]);

  return <div ref={host} data-testid="yt-player" className="aspect-video w-full overflow-hidden rounded-2xl bg-ink [&_iframe]:size-full" />;
}

/** A YouTube video id: exactly 11 URL-safe characters. */
export const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const HOSTS = ["www.youtube.com", "youtube.com", "m.youtube.com", "youtu.be"];

/** `{ videoId, start }` from a YouTube watch link, or null when it is not a safe YouTube URL. */
export function parseYouTube(u: unknown): { videoId: string; start: number } | null {
  const s = safeUrl(u);
  if (!s) return null;
  const url = new URL(s);
  if (!HOSTS.includes(url.hostname)) return null;
  const videoId = url.hostname === "youtu.be" ? url.pathname.slice(1) : url.searchParams.get("v");
  if (!videoId || !VIDEO_ID.test(videoId)) return null;
  const t = url.searchParams.get("t") ?? url.searchParams.get("start") ?? "0";
  const start = /^\d+$/.test(t) ? Number(t) : /^(\d+)s$/.test(t) ? Number(t.slice(0, -1)) : 0;
  return { videoId, start };
}

/** The watch link for a video at a second. */
export const watchUrl = (videoId: string, start: number) =>
  `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}${start > 0 ? `&t=${start}s` : ""}`;

/**
 * Poster with a Play button that swaps to the player on press, and to a "Watch on YouTube" link when the video
 * cannot be embedded (M2). `link` is the safe URL to open (the cited second when known).
 */
export function PlayOrWatch({ videoId, start, link }: { videoId: string; start: number; link: string }) {
  const [state, setState] = useState<"idle" | "playing" | "blocked">("idle");
  const mm = `${Math.floor(start / 60)}:${String(start % 60).padStart(2, "0")}`;
  if (state === "blocked")
    return (
      <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-full border-2 border-ink px-4 text-sm font-bold">
        Watch on YouTube
      </a>
    );
  if (state === "playing") return <YouTubePlayer videoId={videoId} start={start} onUnembeddable={() => setState("blocked")} />;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button className="rounded-full bg-violet px-5 font-bold text-paper" onPress={() => setState("playing")}>
        ▶ Play{start > 0 ? ` from ${mm}` : ""}
      </Button>
      <a href={link} target="_blank" rel="noreferrer" className="text-sm underline">
        Watch on YouTube
      </a>
    </div>
  );
}
