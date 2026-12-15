import { isDucked } from "./audio";

/**
 * Studio recordings of the owner's countdown lines (public/audio/host/<fingerprint>.mp3). A clip is found by a
 * fingerprint of its exact line text, so a line that changed, or a visitor's own countdown, has no clip and the
 * browser voice reads it instead: a recording can never play the wrong words.
 */
export const HOST_CLIP_HASHES: ReadonlySet<string> = new Set(["e332c0d5","9d470116","d705f38f","4563c9d1","c3e38a51","c1587f8e","7ea74960","a4d117d6","210c1292","0073a37c","d9d8e7ad","9ea4fa35"]);

/** FNV-1a (32-bit) of the text, as 8 hex digits. The same function names the files (see tests/host-clips.test.ts). */
export function clipHash(text: string): string {
  let x = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) x = Math.imul(x ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return x.toString(16).padStart(8, "0");
}

export const clipUrl = (text: string): string => `/audio/host/${clipHash(text)}.mp3`;

export interface RecordedSpeakDeps {
  /** The browser voice, used for any line without a clip or whose clip fails. */
  fallback(text: string, done: () => void): () => void;
  /** Plays one clip; calls onEnd when it finishes or onFail when it cannot play. Returns a stop function. */
  play(url: string, onEnd: () => void, onFail: () => void): () => void;
}

export function createRecordedSpeak({ fallback, play }: RecordedSpeakDeps) {
  return (text: string, done: () => void): (() => void) => {
    if (!HOST_CLIP_HASHES.has(clipHash(text))) return fallback(text, done);
    let cancelled = false;
    let stopFallback = () => {};
    const stopClip = play(
      clipUrl(text),
      () => { if (!cancelled) done(); },
      () => { if (!cancelled) stopFallback = fallback(text, done); },
    );
    return () => {
      cancelled = true;
      stopClip();
      stopFallback();
    };
  };
}

// One element for every line: once a tap has let it play (iOS), later lines are still allowed to.
let host: HTMLAudioElement | null = null;

/** Plays a clip through the shared element. A voice session owns the speakers (rule 6), so it holds instead. */
export function playHostClip(url: string, onEnd: () => void, onFail: () => void): () => void {
  if (typeof Audio === "undefined") { const t = setTimeout(onFail, 0); return () => clearTimeout(t); }
  if (isDucked("voice")) return () => {};
  host ??= new Audio();
  const a = host;
  let over = false;
  const finish = (cb: () => void) => { if (!over) { over = true; cleanup(); cb(); } };
  const ended = () => finish(onEnd);
  const failed = () => finish(onFail);
  const cleanup = () => { clearTimeout(watchdog); a.removeEventListener("ended", ended); a.removeEventListener("error", failed); };
  const watchdog = setTimeout(failed, 30000); // never hang on "the host is reading"
  a.addEventListener("ended", ended);
  a.addEventListener("error", failed);
  a.src = url;
  a.play().catch(failed);
  return () => { over = true; cleanup(); a.pause(); };
}

/** A voice session silences the host clip like every other sound (rule 6). */
export function stopHostClip(): void {
  host?.pause();
}
