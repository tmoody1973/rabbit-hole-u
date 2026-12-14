import { useEffect, useRef, useState } from "react";
import { Page } from "../openui/Page";
import { clearPage, useApp } from "../state/store";
import { clock } from "./audio";
import { MAX_SESSION_MS, startVoice, type VoiceSession, type VoiceState } from "./voice";

type Status = { state: "idle" | VoiceState; message?: string };

export interface OnAirButtonProps {
  /** "fixed" (default) pins it bottom-right (desktop and phone); "inline" lets a host such as the Station panel place it. */
  placement?: "fixed" | "inline";
  className?: string;
}

const PLACE = "pointer-events-auto fixed right-4 bottom-6 z-30 md:bottom-4";

/**
 * ON AIR toggle (S2, M11). A click starts a voice session; a second click, or three minutes, ends it. The click
 * is the only thing that ever starts the microphone. Status text is a live region so the states are announced.
 */
export function OnAirButton({ placement = "fixed", className = "" }: OnAirButtonProps) {
  const [status, setStatus] = useState<Status>({ state: "idle" });
  const [left, setLeft] = useState(MAX_SESSION_MS / 1000);
  const session = useRef<VoiceSession | null>(null);
  const cancelled = useRef(false);
  const busy = status.state === "connecting" || status.state === "live";

  useEffect(() => {
    if (status.state !== "live") return;
    const end = Date.now() + MAX_SESSION_MS;
    setLeft(MAX_SESSION_MS / 1000);
    const t = setInterval(() => setLeft(Math.max(0, Math.round((end - Date.now()) / 1000))), 1000);
    return () => clearInterval(t);
  }, [status.state]);
  useEffect(() => () => session.current?.stop(), []);

  const toggle = () => {
    if (busy) {
      cancelled.current = true;
      session.current?.stop();
      return;
    }
    cancelled.current = false;
    setStatus({ state: "connecting" });
    void startVoice({
      onPage: () => {},
      onState: (state, message) => setStatus({ state, message }),
    }).then((s) => {
      session.current = s;
      if (cancelled.current) s.stop();
    });
  };

  const label = status.state === "live" ? `Live, ${clock(left)} left` : status.state === "connecting" ? "Connecting" : "ON AIR";
  const text =
    status.state === "connecting" ? "Connecting to the station…"
    : status.state === "live" ? `On air. ${clock(left)} left. Ask about the year.`
    : status.message ?? "";
  return (
    <div className={`${placement === "fixed" ? PLACE : ""} flex flex-col items-end gap-1.5 ${className}`}>
      <button
        type="button"
        aria-pressed={status.state === "live"}
        aria-label={busy ? "Go off air" : "Go on air"}
        onClick={toggle}
        className={`inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-ink px-4 text-sm font-bold shadow-lg focus-visible:outline-2 focus-visible:outline-offset-2 ${busy ? "bg-red text-paper" : "bg-paper text-ink hover:bg-ink/5"}`}
      >
        <span aria-hidden className={`h-2.5 w-2.5 rounded-full ${busy ? "animate-pulse bg-paper" : "bg-red"}`} />
        <span className="tabular-nums">{label}</span>
      </button>
      <p
        role={status.state === "error" ? "alert" : "status"}
        className={`max-w-64 rounded-xl bg-paper/95 px-3 py-1.5 text-right text-xs text-ink shadow ${text ? "" : "sr-only"}`}
      >
        {text}
      </p>
    </div>
  );
}

/** The page the voice agent pulled up (S2: same page as the typed question), with its receipts (N5). */
export function VoicePageCard() {
  const page = useApp((s) => s.page);
  if (!page) return null;
  return (
    <section
      aria-label="WRHU answer"
      className="pointer-events-auto fixed right-4 bottom-24 z-30 max-h-[55vh] w-[min(26rem,calc(100vw-2rem))] overflow-auto rounded-2xl border-2 border-ink bg-[#faf3e6] p-4 shadow-xl md:bottom-20"
    >
      <button type="button" onClick={clearPage} className="float-right min-h-9 rounded-full border-2 border-ink px-3 text-xs font-bold hover:bg-ink/5">
        Close
      </button>
      <Page openui={page.openui} receipts={page.receipts} fromStacks={page.fromStacks} />
    </section>
  );
}
