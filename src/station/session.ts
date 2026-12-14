import { duck, unduck } from "./audio";
import { ask, type AskResponse } from "../shared/api";
import { flyTo, lightTower, setOnAir, showPage } from "../state/store";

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
const TOWER_MS = 8_000;
// Visitor campuses have no store entry yet; every spoken question is about the owner's year.
const CAMPUS = "owner";

export interface Session extends VoiceSession {
  readonly done: boolean;
  /** Runs when the session ends, in reverse order; runs at once if it already has. */
  onCleanup(fn: () => void): void;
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
  const cleanups: (() => void)[] = [];

  const finish = (state: "ended" | "error", message?: string) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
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

  duck("voice");
  window.addEventListener("pagehide", hide);
  h.onState("connecting");
  timer = setTimeout(() => finish("error", "WRHU could not connect. Type your question below."), CONNECT_MS);

  return {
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
export async function lookup(h: VoiceHandlers, question: string): Promise<string> {
  const r = await ask(CAMPUS, question.slice(0, 500));
  if ("error" in r) return r.error;
  showPage(r.data);
  lightTower(TOWER_MS);
  if (r.data.building) flyTo(r.data.building);
  h.onPage(r.data);
  return r.data.spoken;
}
