import { audio as seam } from "../shared/audio";
import { duck, unduck } from "./audio";
import { stopHostClip } from "./hostClips";
import { ask, type AskResponse } from "../shared/api";
import { flyTo, getState, lightTower, setOnAir, showPage } from "../state/store";

export type VoiceState = "connecting" | "live" | "ended" | "error";
export interface VoiceHandlers {
  onPage(page: AskResponse): void;
  onState(state: VoiceState, message?: string): void;
}
export interface VoiceSession {
  stop(): void;
}

/** S5: a session lasts three minutes. The minted secret only lives 120 s, so the client enforces this itself. */
export const MAX_SESSION_MS = 180_000;
export const MIC_DENIED = "WRHU can't hear you. Allow the microphone or type below.";
export const TYPE_BELOW = "Voice isn't available in this browser. Type your question below.";
export const TIME_UP = "That's the end of this session. Press ON AIR to start another.";
const CONNECT_MS = 20_000;
const MIC_PROMPT_MS = 45_000;
const TOWER_MS = 8_000;
const ASK_MS = 15_000;
const ASK_SLOW = "The registrar is taking too long. Try again in a moment.";
/** The voice answers about the campus currently shown (the store's campusId, "owner" unless a visitor campus is open). */
export const getCampusId = (): string => getState().campus.id;

export interface Session extends VoiceSession {
  readonly done: boolean;
  /** Runs when the session ends, in reverse order; runs at once if it already has. */
  onCleanup(fn: () => void): void;
  /** Cancels in-flight fetches when the session ends. */
  readonly signal: AbortSignal;
  /** Starts the 20 s connect timeout; call once the microphone is granted (the prompt itself has a separate 45 s limit). */
  armConnect(): void;
  live(): void;
  fail(message: string): void;
}

/**
 * The one place a voice session starts and ends. It holds the episode down (M6) and always lets go, whatever the
 * exit: stop, error, three minutes, page hide, or an unmount that calls stop().
 */
export function openSession(h: VoiceHandlers): Session {
  let done = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const abort = new AbortController();
  const cleanups: (() => void)[] = [];

  const finish = (state: "ended" | "error", message?: string) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    abort.abort();
    window.removeEventListener("pagehide", hide);
    try {
      for (const c of cleanups.splice(0).reverse()) {
        try {
          c();
        } catch {
          /* one failed release must not strand the others */
        }
      }
    } finally {
      setOnAir(false);
      unduck("voice");
    }
    h.onState(state, message);
  };
  const hide = () => finish("ended", TIME_UP);

  // Rule 6: one source at a time. Silence previews, the countdown's speech and any claimed video before the host speaks.
  seam.stop();
  seam.pauseForeign();
  window.speechSynthesis?.cancel();
  stopHostClip();
  duck("voice");
  window.addEventListener("pagehide", hide);
  h.onState("connecting");
  // The microphone prompt can sit open for a while; give up on it eventually. armConnect() replaces this timer.
  timer = setTimeout(() => finish("error", "No answer from the mic prompt"), MIC_PROMPT_MS);

  return {
    signal: abort.signal,
    armConnect() {
      if (done) return;
      clearTimeout(timer);
      timer = setTimeout(() => finish("error", "WRHU could not connect. Type your question below."), CONNECT_MS);
    },
    get done() {
      return done;
    },
    onCleanup(fn) {
      if (done) fn();
      else cleanups.push(fn);
    },
    live() {
      if (done) return;
      clearTimeout(timer);
      timer = setTimeout(() => finish("ended", TIME_UP), MAX_SESSION_MS);
      setOnAir(true);
      h.onState("live");
    },
    fail: (message) => finish("error", message),
    stop: () => finish("ended", "Off the air."),
  };
}

/** S2, S3: the same /api/ask a typed question uses; shows the page, lights the tower, flies to its building. Returns the sentence to speak. */
export async function lookup(h: VoiceHandlers, question: string, s?: { readonly done: boolean }): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<"slow">((res) => (timer = setTimeout(() => res("slow"), ASK_MS)));
  const r = await Promise.race([ask(getCampusId(), question.slice(0, 500)), slow]);
  clearTimeout(timer);
  if (s?.done) return ""; // the session ended while asking: no page, flight or tower light
  if (r === "slow") return ASK_SLOW; // a late answer is dropped, not shown
  if ("error" in r) return r.error;
  showPage(r.data);
  lightTower(TOWER_MS);
  if (r.data.building) flyTo(r.data.building);
  h.onPage(r.data);
  return r.data.spoken;
}
