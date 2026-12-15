import { Button } from "@heroui/react";
import { useEffect, useState } from "react";
import { enrollStatus, type EnrollStatus } from "../shared/api";
import { STEPS, failureMessage, stepStates } from "../shared/enroll";

const POLL_MS = 2000;
/** A healthy run takes about a minute (E1); past this the dialog stops asking and lets the user leave. */
export const POLL_CEILING_MS = 3 * 60 * 1000;
const STILL_WORKING = "Still working — you can close this and come back.";
type View =
  | { kind: "running"; step: EnrollStatus["step"]; queuedUntil?: number }
  | { kind: "stopped"; message: string; retry: boolean; close?: boolean };

/**
 * Polls GET /api/enroll?u= and shows the four steps as the server finishes them (E2). A queued campus says when it
 * starts and asks again then. Fails clearly: unknown user and no 2026 activity (E3) each get their own words.
 * `retry` enrolls the same name again (a stopped run), `again` goes back to the box.
 */
export function EnrollProgress({ username, campusId, onReady, onRetry, onBack, onClose }: {
  username: string;
  campusId: string;
  onReady: (campusId: string) => void;
  onRetry: () => void;
  onBack: () => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>({ kind: "running", step: "repos" });
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    let live = true;
    const t0 = Date.now();
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      const r = await enrollStatus(username);
      if (!live) return;
      if ("error" in r) return setView({ kind: "stopped", message: r.error, retry: true });
      const s = r.data;
      if (s.status === "ready") return onReady(campusId);
      if (s.status === "error") return setView({ kind: "stopped", message: failureMessage(s.error, username), retry: s.error !== "unknown_user" && s.error !== "no_2026_activity" });
      if (Date.now() - t0 >= POLL_CEILING_MS) return setView({ kind: "stopped", message: STILL_WORKING, retry: true, close: true });
      const wait = s.status === "queued" ? Math.max(1, s.retryInSec ?? 5) * 1000 : POLL_MS;
      setNow(Date.now());
      setView({ kind: "running", step: s.step, queuedUntil: s.status === "queued" ? Date.now() + wait : undefined });
      timer = setTimeout(poll, wait);
    };
    void poll();
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- onReady is the parent's one-shot hand-off; re-polling on its identity would restart the run
  }, [username, campusId]);

  const queued = view.kind === "running" ? view.queuedUntil : undefined;
  useEffect(() => {
    if (!queued) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [queued]);

  if (view.kind === "stopped") {
    return (
      <div className="grid gap-3">
        <p role="alert" className="font-bold text-red">{view.message}</p>
        <div className="flex gap-3">
          <Button onPress={view.retry ? onRetry : onBack} className="min-h-12 rounded-2xl bg-ink font-bold text-paper">
            {view.retry ? "Try again" : "Try another name"}
          </Button>
          {view.close && <Button variant="secondary" onPress={onClose} className="min-h-12 rounded-2xl font-bold">Close</Button>}
        </div>
      </div>
    );
  }
  const states = queued ? STEPS.map(() => "pending" as const) : stepStates(view.step);
  return (
    <div className="grid gap-3">
      {queued && <p role="status" className="font-bold">In line, starting in {Math.max(0, Math.ceil((queued - now) / 1000))} s</p>}
      <ol aria-label="Enrollment progress" className="grid overflow-hidden rounded-2xl border border-[#D9CBAA] bg-white">
        {STEPS.map((s, i) => (
          <li key={s.step} data-state={states[i]} className={`flex items-center gap-3 px-4 py-3 ${states[i] === "active" ? "bg-[#FFF3CF]" : ""} ${i ? "border-t border-[#D9CBAA]" : ""}`}>
            <span aria-hidden="true" className={`grid size-6 place-items-center rounded-full text-xs font-bold text-paper ${states[i] === "done" ? "bg-green" : states[i] === "active" ? "animate-pulse bg-gold" : "bg-slate/40"}`}>
              {states[i] === "done" ? "✓" : ""}
            </span>
            <span className={states[i] === "pending" ? "text-slate" : "font-bold"}>{s.label}</span>
            <span className="sr-only">{states[i] === "done" ? "done" : states[i] === "active" ? "in progress" : "waiting"}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
