import { lookup, MIC_DENIED, openSession, TYPE_BELOW, type Session, type VoiceHandlers, type VoiceSession } from "./session";

const BUSY_MAX_MS = 30_000;
const MAX_ERRORS = 3;

// SpeechRecognition is not in TypeScript's DOM lib everywhere, and Safari/Chrome ship it prefixed.
interface Recognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  abort(): void;
}
type RecognitionCtor = new () => Recognition;
const recognitionCtor = (): RecognitionCtor | undefined => {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

/**
 * S7: with no OpenAI key, ON AIR still answers using the browser's own speech recognition and synthesis. Same
 * interface as startVoice. Firefox has no SpeechRecognition, so it gets the type-below message. Takes the caller's
 * session when voice.ts hands over, so the episode stays held down across the switch.
 */
export async function startSpeechFallback(h: VoiceHandlers, session: Session = openSession(h)): Promise<VoiceSession> {
  const Rec = recognitionCtor();
  if (!Rec || !window.speechSynthesis || typeof SpeechSynthesisUtterance === "undefined") {
    session.fail(TYPE_BELOW);
    return { stop: session.stop };
  }
  const rec = new Rec();
  rec.lang = "en-US";
  rec.continuous = false;
  rec.interimResults = false;
  let busy = false;
  let errors = 0; // consecutive non-fatal recognition errors (three end the session)
  let quiet = 0; // consecutive silences; they slow the restarts but never end the session
  const timers = new Set<ReturnType<typeof setTimeout>>();
  const later = (fn: () => void, ms: number) => {
    const t = setTimeout(() => {
      timers.delete(t);
      fn();
    }, ms);
    timers.add(t);
    return t;
  };
  const listen = () => {
    if (session.done || busy) return;
    try {
      rec.start();
    } catch {
      /* already started */
    }
  };
  // Restart after a pause that grows with each consecutive error, so a failing recognizer cannot spin.
  const relisten = () => later(listen, errors + quiet ? Math.min(250 * 2 ** (errors + quiet), 2_000) : 0);
  let heal: ReturnType<typeof setTimeout> | undefined;
  const armHeal = () => {
    clearTimeout(heal);
    heal = setTimeout(() => {
      // Still speaking a long answer: not stuck, check again later.
      if (window.speechSynthesis.speaking) armHeal();
      else resume();
    }, BUSY_MAX_MS);
  };
  const resume = () => {
    clearTimeout(heal);
    busy = false;
    listen();
  };
  rec.addEventListener("result", (e) => {
    const ev = e as unknown as { results: ArrayLike<ArrayLike<{ transcript: string }>>; resultIndex?: number };
    const text = ev.results[ev.resultIndex ?? 0]?.[0]?.transcript?.trim();
    if (!text) return;
    errors = 0;
    quiet = 0;
    busy = true;
    // onend can fail to fire after speak() (a Chrome quirk); do not stay deaf forever.
    armHeal();
    void lookup(h, text)
      .then((spoken) => {
        if (session.done) return;
        const u = new SpeechSynthesisUtterance(spoken);
        u.onend = resume;
        u.onerror = resume;
        window.speechSynthesis.speak(u);
        armHeal();
      })
      .catch(resume);
  });
  rec.addEventListener("end", relisten);
  rec.addEventListener("error", (e) => {
    const code = (e as unknown as { error?: string }).error;
    if (code === "not-allowed" || code === "service-not-allowed") return session.fail(MIC_DENIED);
    if (code === "aborted") return;
    if (code === "no-speech") {
      quiet++; // silence is normal
      return;
    }
    if (++errors >= MAX_ERRORS) session.fail("WRHU can't hear you. Type your question below.");
  });
  session.onCleanup(() => {
    clearTimeout(heal);
    timers.forEach(clearTimeout);
    rec.abort();
    window.speechSynthesis.cancel();
  });
  listen();
  session.live();
  return { stop: session.stop };
}
