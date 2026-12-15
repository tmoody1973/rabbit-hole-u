// The countdown's state machine: for each entry (10 down to 1) the host reads the stored line, then a 30-second
// preview plays; pause, resume and skip work at any point and it ends after entry 1. All I/O is injected.
import type { PreviewEnd } from "./audio";
import type { Resolved } from "./preview";

export interface Entry {
  rank: number;
  line: string;
  previewUrl: string | null;
  artist: string;
  title: string;
}
export interface PreviewHandle {
  stop(): void;
  hold(): void;
  release(): void;
}
export interface CountdownDeps {
  /** Speak `text`, then call `done`. Returns a cancel function. */
  speak(text: string, done: () => void): () => void;
  /** Call `done` after `ms` (how long a card with no preview shows its search link). Returns a cancel function. */
  wait(ms: number, done: () => void): () => void;
  resolve(e: Entry): Promise<Resolved>;
  /** Play a preview; `done("ended")` when it finishes, `done("stopped")` when something else cut it off. */
  preview(url: string, done: (why: PreviewEnd) => void): PreviewHandle | null;
}
export type Phase = "idle" | "line" | "preview" | "done";
export interface CountdownState {
  /** Index into the 10-to-1 order; -1 before the start. */
  pos: number;
  phase: Phase;
  paused: boolean;
  /** Why the preview stopped on its own: "failed" the browser refused autoplay, "stopped" another sound took over. */
  cutOff: "failed" | "stopped" | null;
  /** The current entry has no playable preview: a search link stands in. */
  searchUrl: string | null;
}

/** How long an entry without a preview stays up, so its "Find on Apple Music" link can be read and used. */
export const NO_PREVIEW_MS = 5000;

export function createCountdown(entries: Entry[], deps: CountdownDeps) {
  const order = [...entries].sort((a, b) => b.rank - a.rank);
  let s: CountdownState = { pos: -1, phase: "idle", paused: false, cutOff: null, searchUrl: null };
  const subs = new Set<(s: CountdownState) => void>();
  let cancelSpeech: (() => void) | null = null;
  let handle: PreviewHandle | null = null;
  let token = 0; // bumped on every move so stale callbacks do nothing

  const set = (p: Partial<CountdownState>) => {
    s = { ...s, ...p };
    subs.forEach((f) => f(s));
  };
  const clear = () => {
    token++;
    cancelSpeech?.();
    cancelSpeech = null;
    const h = handle;
    handle = null;
    h?.stop();
  };

  const toPreview = (pos: number, my: number) => {
    if (my !== token) return;
    set({ phase: "preview" });
    void deps.resolve(order[pos]!).then((r) => {
      if (my !== token) return;
      if ("searchUrl" in r) {
        set({ searchUrl: r.searchUrl });
        cancelSpeech = deps.wait(NO_PREVIEW_MS, () => my === token && enter(pos + 1));
        return;
      }
      handle = deps.preview(r.url, (why) => {
        if (my !== token) return;
        handle = null;
        if (why === "ended") enter(pos + 1);
        else set({ paused: true, cutOff: why }); // refused or cut off by another sound: wait for the listener
      });
      if (!handle) return enter(pos + 1);
      if (s.paused) handle.hold();
    });
  };
  const enter = (pos: number) => {
    clear();
    if (pos >= order.length) return set({ phase: "done", paused: false, cutOff: null, searchUrl: null });
    const my = token;
    set({ pos, phase: "line", paused: false, cutOff: null, searchUrl: null });
    const line = order[pos]!.line;
    if (line) cancelSpeech = deps.speak(line, () => toPreview(pos, my));
    else toPreview(pos, my);
  };

  return {
    order,
    get state() {
      return s;
    },
    subscribe(f: (s: CountdownState) => void) {
      subs.add(f);
      return () => void subs.delete(f);
    },
    start: () => enter(0),
    skip() {
      if (s.phase === "line" || s.phase === "preview") enter(s.pos + 1);
    },
    pause() {
      if (s.paused || (s.phase !== "line" && s.phase !== "preview")) return;
      set({ paused: true });
      if (s.phase === "line") {
        token++; // the line restarts on resume
        cancelSpeech?.();
        cancelSpeech = null;
      } else if (handle) handle.hold();
      else {
        token++; // waiting on a no-preview card: the entry restarts on resume
        cancelSpeech?.();
        cancelSpeech = null;
      }
    },
    resume() {
      if (!s.paused) return;
      set({ paused: false, cutOff: null });
      if (s.phase === "preview" && handle) handle.release();
      else if (s.phase === "preview") toPreview(s.pos, token); // a cut-off preview replays without re-reading the line
      else enter(s.pos); // a spoken line starts over
    },
    stop() {
      clear();
      set({ phase: "idle", pos: -1, paused: false, cutOff: null, searchUrl: null });
    },
  };
}
