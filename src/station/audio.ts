// The persistent audio controller (M5, M6). One <audio> element lives here, outside React, so moving between
// buildings never restarts it. Anything else that makes sound (a lecture, a song preview, the voice) ducks it:
// pause, remember the second, resume when every duck is released.
import { useMemo, useSyncExternalStore } from "react";
import { safeEpisodeUrl, safeMediaUrl } from "../openui/safeUrl";
import { audio as seam, setAudioController } from "../shared/audio";

export const RATES = [0.75, 1, 1.25, 1.5, 2] as const;
export type Rate = (typeof RATES)[number];
export type DuckReason = "video" | "preview" | "voice" | "countdown";

export interface AudioSource {
  /** An https audio file on an allowlisted host (safeMediaUrl). */
  src: string;
  title: string;
  artist?: string;
}
export interface AudioState {
  source: AudioSource | null;
  playing: boolean;
  time: number;
  duration: number;
  rate: Rate;
  ducks: DuckReason[];
  /** A duck paused a playing episode and it will resume when the ducks are released. */
  held: boolean;
  error: string | null;
}

const SKIP = 15;
const idle: AudioState = { source: null, playing: false, time: 0, duration: 0, rate: 1, ducks: [], held: false, error: null };

let el: HTMLAudioElement | null = null; // the episode
let pv: HTMLAudioElement | null = null; // a song preview
let previewing = false;
let snap: AudioState = idle;
// Set when a duck paused a playing episode: the second to come back to. Cleared by any deliberate pause/play.
let resumeAt: number | null = null;
const ducks = new Set<DuckReason>();
const listeners = new Set<() => void>();

const emit = (patch: Partial<AudioState>): void => {
  snap = { ...snap, ...patch, ducks: [...ducks], held: ducks.size > 0 && resumeAt !== null };
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
export const getAudio = (): AudioState => snap;

const sync = (): void => {
  if (!el) return;
  emit({ playing: !el.paused, time: el.currentTime, duration: Number.isFinite(el.duration) ? el.duration : 0 });
};

const start = (a: HTMLAudioElement, onFail?: () => void): void => {
  // An AbortError means a pause or a new source arrived while play() was starting; that is not a refusal.
  void Promise.resolve(a.play()).catch((e: unknown) => {
    if ((e as { name?: string } | null)?.name !== "AbortError") onFail?.();
  });
};

/** Created on first use; preload stays "none" until a source is chosen (reduced data). */
function episodeEl(): HTMLAudioElement {
  if (el) return el;
  const a = new Audio();
  a.preload = "none";
  for (const ev of ["play", "pause", "timeupdate", "durationchange", "loadedmetadata", "seeked"]) a.addEventListener(ev, sync);
  a.addEventListener("ended", () => {
    resumeAt = null;
    sync();
  });
  a.addEventListener("error", () => emit({ playing: false, error: "This episode would not play." }));
  el = a;
  return a;
}

// ---- Media Session (lock screen / headset controls) ----
function mediaSession(source: AudioSource): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator) || typeof MediaMetadata === "undefined") return;
  const ms = navigator.mediaSession;
  ms.metadata = new MediaMetadata({ title: source.title, artist: source.artist ?? "" });
  const on = (action: MediaSessionAction, fn: MediaSessionActionHandler) => {
    try {
      ms.setActionHandler(action, fn);
    } catch {
      /* an action this browser does not support */
    }
  };
  on("play", () => resume());
  on("pause", () => pause());
  on("seekbackward", (d) => skip(-(d.seekOffset ?? SKIP)));
  on("seekforward", (d) => skip(d.seekOffset ?? SKIP));
  on("seekto", (d) => d.seekTime != null && seek(d.seekTime));
}

function clearMediaSession(): void {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
  const ms = navigator.mediaSession;
  ms.metadata = null;
  for (const action of ["play", "pause", "seekbackward", "seekforward", "seekto"] as MediaSessionAction[]) {
    try {
      ms.setActionHandler(action, null);
    } catch {
      /* an action this browser does not support */
    }
  }
}

// ---- transport ----
/** Start (or continue) an episode. False when the URL is not an https audio file on an allowed episode host. */
export function play(source: AudioSource): boolean {
  const src = safeEpisodeUrl(source.src);
  if (!src) {
    emit({ error: "That audio source isn't allowed." });
    return false;
  }
  resumeAt = null; // a deliberate play outranks a pending duck-resume
  stopPreview();
  seam.pauseForeign();
  const a = episodeEl();
  if (snap.source?.src !== src) {
    a.preload = "auto";
    a.src = src;
    emit({ source: { ...source, src }, time: 0, duration: 0, error: null });
  } else emit({ error: null });
  a.playbackRate = snap.rate;
  mediaSession(source);
  start(a, () => emit({ playing: false, error: "Press play to start." }));
  return true;
}
function resume(): void {
  if (snap.source) play(snap.source);
}
export function pause(): void {
  resumeAt = null;
  el?.pause();
}
export function seek(sec: number): void {
  if (!el) return;
  const max = Number.isFinite(el.duration) ? el.duration : Infinity;
  const to = Math.min(Math.max(0, sec), max);
  el.currentTime = to;
  if (resumeAt !== null) resumeAt = to; // a seek during a duck is where it comes back to
  sync();
}
export const skip = (delta: number): void => {
  if (el) seek(el.currentTime + delta);
};
export function setRate(rate: Rate): void {
  if (!el) return emit({ rate });
  el.playbackRate = rate;
  emit({ rate });
}
/** Stop and forget the episode (the mini-player's close button). */
export function close(): void {
  resumeAt = null;
  if (el) {
    el.pause();
    el.removeAttribute?.("src"); // not `src = ""`: that fires an error event
    el.load?.();
  }
  clearMediaSession();
  emit({ source: null, playing: false, time: 0, duration: 0, error: null });
}

// ---- ducking (M6) ----
/** True while something (the voice session, a lecture) holds this duck. */
export function isDucked(reason: DuckReason): boolean {
  return ducks.has(reason);
}

export function duck(reason: DuckReason): void {
  if (!ducks.size && el && !el.paused) {
    resumeAt = el.currentTime;
    el.pause();
  }
  ducks.add(reason);
  emit({});
}
export function unduck(reason: DuckReason): void {
  if (!ducks.delete(reason)) return;
  emit({});
  if (ducks.size || resumeAt === null || !el) return;
  const at = resumeAt;
  resumeAt = null;
  if (Math.abs(el.currentTime - at) > 0.5) el.currentTime = at;
  start(el);
}
/** Duck while `fn` runs; released on success, failure or a denied microphone alike. */
export async function duckDuring<T>(reason: DuckReason, fn: () => Promise<T>): Promise<T> {
  duck(reason);
  try {
    return await fn();
  } finally {
    unduck(reason);
  }
}

// ---- song previews (the audio seam) ----
/** "ended": played out. "stopped": something else cut it off. "failed": the browser refused to start it. */
export type PreviewEnd = "ended" | "stopped" | "failed";
let previewDone: ((why: PreviewEnd) => void) | null = null;
let previewHeld = false;
// Pauses we asked for. Browsers fire `pause` a task later, so by then a new preview may be playing and the stale
// event would end it ("stopped"), which the countdown shows as a paused card. Our own pauses are not interruptions.
let ownPauses = 0;
const quietPause = (a: HTMLAudioElement | null): void => {
  if (!a) return;
  if (!a.paused) ownPauses++;
  a.pause();
};

/** 0 to 1 through the preview that is playing now (0 when none or the length is unknown). */
export function getPreviewProgress(): number {
  if (!previewing || !pv || !Number.isFinite(pv.duration) || pv.duration <= 0) return 0;
  return Math.min(1, Math.max(0, pv.currentTime / pv.duration));
}

/** `keepDuck` leaves the episode paused while one preview replaces another (no resume-then-pause blip). */
function stopPreview(why: PreviewEnd = "stopped", keepDuck = false): void {
  if (!previewing) return;
  previewing = false;
  previewHeld = false;
  quietPause(pv);
  const done = previewDone;
  previewDone = null;
  if (!keepDuck) unduck("preview");
  done?.(why);
}
function previewEl(): HTMLAudioElement {
  if (pv) return pv;
  const a = new Audio();
  a.addEventListener("ended", () => stopPreview("ended"));
  a.addEventListener("error", () => stopPreview("ended"));
  a.addEventListener("pause", () => {
    if (ownPauses > 0) {
      ownPauses--;
      return;
    }
    // A natural end fires `pause` and then `ended`: leave it to the `ended` listener.
    if (!previewHeld && !a.ended) stopPreview();
  });
  pv = a;
  return a;
}
function playPreview(url: string): void {
  const src = safeMediaUrl(url);
  if (!src || ducks.has("voice")) return; // nothing plays over the host on air
  stopPreview("stopped", true);
  const a = previewEl();
  a.src = src;
  previewing = true;
  duck("preview");
  start(a, () => stopPreview("failed"));
}

// A silent clip. iOS Safari only lets an element play later (after an async lookup) if play() ran inside a tap.
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
/** Call inside a click handler before any await: unlocks the preview element for a later play(). */
export function primePreview(): void {
  if (previewing) return;
  const a = previewEl();
  a.src = SILENCE;
  start(a);
  quietPause(a);
}

/**
 * Play a preview through the seam (so a lecture is paused) and call `done` when it ends ("ended") or something
 * else cut it off ("stopped"). `hold`/`release` pause and resume it in place without ending it.
 */
export function playPreviewThen(url: string, done: (why: PreviewEnd) => void) {
  seam.play(url);
  if (!previewing) return null; // refused (not an allowed host) or failed at once
  previewDone = done;
  return {
    stop: () => {
      previewDone = null;
      stopPreview();
    },
    hold: () => {
      previewHeld = true;
      quietPause(pv);
    },
    release: () => {
      previewHeld = false;
      if (pv) start(pv, () => stopPreview("failed"));
    },
  };
}

/** Make this controller the one the seam drives. Called once at load; tests may call it again. */
export function installAudioController(): void {
  setAudioController({
    play: playPreview,
    stop: () => stopPreview(),
    duck: (r) => duck(r),
    unduck: (r) => unduck(r),
  });
}
installAudioController();

/** Test hook: a clean slate. */
export function resetAudio(): void {
  el = null;
  pv = null;
  previewing = false;
  previewDone = null;
  previewHeld = false;
  ownPauses = 0;
  resumeAt = null;
  ducks.clear();
  snap = idle;
  listeners.forEach((l) => l());
}

export function useAudio() {
  const s = useSyncExternalStore(subscribe, getAudio, getAudio);
  return useMemo(() => ({ ...s, play, pause, resume, seek, skip, setRate, duck, unduck, close }), [s]);
}

/** "1:05:09" or "5:09". */
export function clock(sec: number): string {
  const s = Math.max(0, Math.floor(Number.isFinite(sec) ? sec : 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
