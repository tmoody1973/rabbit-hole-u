import { lookup, MIC_DENIED, openSession, TYPE_BELOW, type Session, type VoiceHandlers, type VoiceSession } from "./session";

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
  const listen = () => {
    if (session.done || busy) return;
    try {
      rec.start();
    } catch {
      /* already started */
    }
  };
  rec.addEventListener("result", (e) => {
    const ev = e as unknown as { results: ArrayLike<ArrayLike<{ transcript: string }>>; resultIndex?: number };
    const text = ev.results[ev.resultIndex ?? 0]?.[0]?.transcript?.trim();
    if (!text) return;
    busy = true;
    void lookup(h, text)
      .then((spoken) => {
        if (session.done) return;
        const u = new SpeechSynthesisUtterance(spoken);
        const resume = () => {
          busy = false;
          listen();
        };
        u.onend = resume;
        u.onerror = resume;
        window.speechSynthesis.speak(u);
      })
      .catch(() => {
        busy = false;
        listen();
      });
  });
  rec.addEventListener("end", listen);
  rec.addEventListener("error", (e) => {
    const code = (e as unknown as { error?: string }).error;
    if (code === "not-allowed" || code === "service-not-allowed") session.fail(MIC_DENIED);
  });
  session.onCleanup(() => {
    rec.abort();
    window.speechSynthesis.cancel();
  });
  listen();
  session.live();
  return { stop: session.stop };
}
