import { useEffect, useMemo, useRef, useState } from "react";
import { safeUrl } from "../openui/safeUrl";
import type { CampusPayload } from "../shared/api";
import type { Item } from "../shared/types";
import { duck, getPreviewProgress, isDucked, playPreviewThen, primePreview, unduck } from "./audio";
import { createCountdown, type CountdownDeps, type CountdownState, type Entry } from "./countdownEngine";
import { getCountdownRequest, useCountdownRequest } from "./countdownSignal";
import { createRecordedSpeak, playHostClip } from "./hostClips";
import { HOST_RATE, pickHostVoice, whenVoices } from "./hostVoice";
import { resolvePreview } from "./preview";

// Held so Chrome cannot garbage-collect an utterance mid-speech and drop its onend.
let speaking: SpeechSynthesisUtterance | null = null;

/**
 * The host's voice. A voice session (Task 27) can replace this; without one the browser's speech reads the stored line.
 * This is the seam for a recorded studio voice: swap `speak` in the countdown deps for one that plays a clip.
 */
export function browserSpeak(text: string, done: () => void): () => void {
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  if (!synth || typeof SpeechSynthesisUtterance === "undefined") {
    const t = setTimeout(done, 0);
    return () => clearTimeout(t);
  }
  // A voice session owns the speakers (rule 6): hold the countdown where it is instead of talking over the host.
  if (isDucked("voice")) return () => {};
  let cancelled = false;
  let stopSpeech = () => {};
  // Chrome and Safari load their voice list late: wait for it (briefly) so the good voice is chosen, not the default.
  const stopWait = whenVoices(synth, (voices) => {
    if (!cancelled) stopSpeech = speakWith(synth, text, pickHostVoice(voices), done);
  });
  return () => {
    cancelled = true;
    stopWait();
    stopSpeech();
  };
}

function speakWith(synth: SpeechSynthesis, text: string, voice: SpeechSynthesisVoice | null, done: () => void): () => void {
  if (isDucked("voice")) return () => {};
  const u = new SpeechSynthesisUtterance(text);
  if (voice) {
    u.voice = voice;
    u.lang = voice.lang;
  }
  u.rate = HOST_RATE;
  speaking = u;
  let finished = false;
  // Some browsers never fire onend (iOS drops speech started outside a tap): never hang on "the host is reading".
  const watchdog = setTimeout(() => end(), 4000 + text.length * 90);
  const end = () => {
    clearTimeout(watchdog);
    if (speaking === u) speaking = null;
    if (isDucked("voice")) return; // cancelling speech for the host fires onend; that is not the line finishing
    if (!finished) {
      finished = true;
      done();
    }
  };
  u.onend = end;
  u.onerror = end;
  synth.speak(u);
  return () => {
    finished = true;
    clearTimeout(watchdog);
    if (speaking === u) speaking = null;
    synth.cancel();
  };
}

export const defaultDeps: CountdownDeps = {
  speak: createRecordedSpeak({ fallback: browserSpeak, play: playHostClip }),
  wait: (ms, done) => {
    const t = setTimeout(done, ms);
    return () => clearTimeout(t);
  },
  resolve: (e) => resolvePreview(e),
  preview: (url, done) => playPreviewThen(url, done),
};

let handled = 0; // the last countdown request this player acted on

const titleOf = (it: Item | undefined) => {
  const t = it?.title ?? "On the countdown";
  const a = typeof it?.meta.artist === "string" ? it.meta.artist : "";
  return a && t.startsWith(`${a} - `) ? t.slice(a.length + 3) : t;
};

/**
 * The countdown player (S4): ten entries from the payload, 10 down to 1. Each card shows its score; the host reads
 * the stored line, then the 30-second preview plays (through the audio controller, so lectures and episodes yield).
 * No animation, so reduced-motion needs nothing special.
 */
export function Countdown({ countdown, byId, deps = defaultDeps }: { countdown: CampusPayload["countdown"]; byId: Map<string, Item>; deps?: CountdownDeps }) {
  const entries = useMemo<Entry[]>(
    () => countdown.map((c) => ({ rank: c.rank, line: c.line, previewUrl: c.previewUrl, artist: (byId.get(c.itemId)?.meta.artist as string) ?? "", title: titleOf(byId.get(c.itemId)) })),
    [countdown, byId],
  );
  const engine = useMemo(() => createCountdown(entries, deps), [entries, deps]);
  const [s, setS] = useState<CountdownState>(engine.state);
  const started = useRef(false);
  useEffect(() => {
    setS(engine.state);
    const off = engine.subscribe(setS);
    return () => {
      off();
      engine.stop();
    };
  }, [engine]);
  const request = useCountdownRequest();
  useEffect(() => {
    if (request > handled && !started.current && s.phase === "idle") {
      handled = request;
      started.current = true;
      engine.start();
    }
  }, [request, engine, s.phase]);
  useEffect(() => {
    if (s.phase === "idle") started.current = false;
  }, [s.phase]);

  // One duck for the whole countdown, so a playing episode stays paused through every line and preview.
  const running = s.phase === "line" || s.phase === "preview";
  useEffect(() => {
    if (!running) return;
    duck("countdown");
    return () => unduck("countdown");
  }, [running]);

  const start = () => {
    primePreview(); // inside the tap, before any await: iOS only lets the preview element play later if it was unlocked here
    handled = getCountdownRequest();
    started.current = true;
    engine.start();
  };
  const entry = s.pos >= 0 ? engine.order[s.pos] : undefined;
  const pct = useProgress(s, entry?.line.length ?? 0);
  const score = (rank: number) => countdown.find((c) => c.rank === rank)?.score;
  const search = safeUrl(s.searchUrl ?? "");
  const live = s.phase === "line" || s.phase === "preview";
  const toggle = () => {
    if (s.paused) {
      primePreview();
      engine.resume();
    } else engine.pause();
  };
  return (
    <div className="mb-2 grid gap-3 rounded-2xl bg-ink p-4 text-paper md:mb-16">
      <p className="m-0 text-xs font-bold tracking-wide text-gold uppercase">● WRHU on air: the 2026 countdown</p>
      {s.phase === "idle" && (
        <button type="button" onClick={start} className="min-h-11 w-fit rounded-full bg-red px-5 font-bold text-paper">
          ▶ Play the countdown
        </button>
      )}
      {s.phase === "done" && (
        <div className="grid gap-2">
          <p className="m-0 font-heading text-xl font-bold">That was the countdown.</p>
          <button type="button" onClick={start} className="min-h-11 w-fit rounded-full border-2 border-paper px-5 font-bold">Play it again</button>
        </div>
      )}
      {entry && live && (
        <div className="grid gap-2">
          <div className="flex items-end gap-3">
            <span data-testid="countdown-rank" className="font-heading text-6xl leading-none font-bold text-gold">{entry.rank}</span>
            <div className="min-w-0">
              <p className="m-0 truncate font-heading text-lg font-bold">{entry.title}</p>
              <p className="m-0 truncate text-sm opacity-80">{entry.artist}</p>
            </div>
          </div>
          <p className="m-0 rounded-xl bg-paper/10 px-3 py-2 text-sm">{entry.line || "Up next."}</p>
          <div
            role="progressbar"
            aria-label={s.phase === "line" ? "Host line progress" : "Preview progress"}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(pct)}
            className="h-1 overflow-hidden rounded-full bg-paper/20"
          >
            <div data-testid="countdown-progress" className="h-full bg-gold" style={{ width: `${pct}%` }} />
          </div>
          <p role="status" className="m-0 text-xs text-gold">
            score {score(entry.rank)} · {statusText(s)}
          </p>
          {search && <a href={search} target="_blank" rel="noreferrer" className="text-xs underline">No preview for this one: find it on Apple Music</a>}
          <div className="flex gap-2">
            <button
              type="button"
              aria-label={s.paused ? "Resume the countdown" : "Pause the countdown"}
              className={`inline-flex min-h-11 min-w-28 items-center justify-center gap-2 rounded-full px-4 font-bold ${s.paused ? "bg-gold text-ink" : "border-2 border-paper"}`}
              onClick={toggle}
            >
              <span aria-hidden="true">{s.paused ? "▶" : "⏸"}</span>
              {s.paused ? "Resume" : "Pause"}
            </button>
            <button type="button" aria-label="Skip to the next entry" className="inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-paper px-4 font-bold" onClick={() => engine.skip()}>
              <span aria-hidden="true">⏭</span>
              Skip
            </button>
          </div>
        </div>
      )}
      <ol aria-label="Countdown order" className="m-0 flex list-none flex-wrap gap-1 p-0">
        {[...engine.order].map((e, i) => (
          <li key={e.rank} className={`grid size-8 place-items-center rounded-md text-sm font-bold ${i === s.pos ? "bg-red text-paper" : i < s.pos || s.phase === "done" ? "bg-gold text-ink" : "bg-paper/15"}`}>{e.rank}</li>
        ))}
      </ol>
    </div>
  );
}

/** What the card says it is doing, in words: a paused card must say why and what to press. */
export function statusText(s: CountdownState): string {
  if (s.paused) {
    if (s.cutOff === "failed") return "Paused: the browser blocked the preview. Press Resume to play it.";
    if (s.cutOff === "stopped") return "Paused: another sound took over. Press Resume to carry on.";
    return "Paused. Press Resume to carry on.";
  }
  return s.phase === "line" ? "Now playing: the host is reading" : "Now playing: Apple Music preview";
}

/** 0 to 100 through the host's line (an estimate from its length) or the preview (the real position). Holds while paused. */
function useProgress(s: CountdownState, lineChars: number): number {
  const [pct, setPct] = useState(0);
  const elapsed = useRef(0);
  useEffect(() => {
    elapsed.current = 0;
    setPct(0);
  }, [s.pos, s.phase]);
  useEffect(() => {
    if (s.paused || (s.phase !== "line" && s.phase !== "preview")) return;
    const TICK = 250;
    const t = setInterval(() => {
      elapsed.current += TICK;
      setPct(s.phase === "preview" ? getPreviewProgress() * 100 : Math.min(95, (elapsed.current / (1500 + lineChars * 65)) * 100));
    }, TICK);
    return () => clearInterval(t);
  }, [s.paused, s.phase, s.pos, lineChars]);
  return pct;
}
