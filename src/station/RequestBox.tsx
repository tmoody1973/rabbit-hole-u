import { useEffect, useState } from "react";
import { Page } from "../openui/Page";
import { ask, type AskResponse, type AskScope } from "../shared/api";
import { flyTo, useApp } from "../state/store";
import { SCOPES } from "./stationData";

type Answer = { status: "idle" } | { status: "loading"; q: string } | { status: "error"; error: string } | { status: "data"; q: string; data: AskResponse };

/**
 * Studio A's request box. Typing is the whole flow: it never asks for the microphone (S1). `ask` is the shared
 * function the voice path will use too; `onAnswered` lets the room refresh its request lists (N4).
 */
export function RequestBox({ onAnswered, pending }: { onAnswered?: () => void; pending?: { q: string; n: number } | null }) {
  const [q, setQ] = useState("");
  const campusId = useApp((s) => s.campus.id); // the campus on screen (a visitor's, or "owner")
  const [scope, setScope] = useState<"" | AskScope>("");
  const [ans, setAns] = useState<Answer>({ status: "idle" });
  const run = async (text: string, withScope = true) => {
    const question = text.trim();
    if (!question) return;
    setAns({ status: "loading", q: question });
    const r = await ask(campusId, question, withScope && scope ? scope : undefined);
    if ("error" in r) return setAns({ status: "error", error: r.error });
    setAns({ status: "data", q: question, data: r.data });
    if (r.data.building && r.data.building !== "station") flyTo(r.data.building);
    onAnswered?.();
  };
  // A starter chip hands us a question to run (`n` makes repeats distinct).
  useEffect(() => {
    if (!pending) return;
    setQ(pending.q);
    setScope(""); // a starter is written to work across everything, whatever the picker was left on
    void run(pending.q, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.n]);
  const busy = ans.status === "loading";
  return (
    <div className="grid gap-3">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void run(q);
        }}
        className="flex flex-wrap items-center gap-2"
      >
        <div className="flex min-w-0 flex-1 basis-60 items-center gap-2 rounded-full border-2 border-ink bg-paper py-1.5 pr-1.5 pl-4">
          <input
            type="text"
            aria-label="Ask the year anything"
            placeholder="Ask the year anything"
            value={q}
            maxLength={500}
            onChange={(e) => setQ(e.target.value)}
            className="min-h-9 min-w-0 flex-1 bg-transparent outline-none"
          />
          <button type="submit" disabled={busy} className="min-h-11 rounded-full bg-ink px-5 text-sm font-bold text-paper disabled:opacity-60">
            Ask
          </button>
        </div>
        <label className="flex items-center gap-1.5 text-xs text-slate">
          Search within
          <select value={scope} onChange={(e) => setScope(e.target.value as "" | AskScope)} className="min-h-11 rounded-full border-2 border-ink bg-paper px-2 text-sm font-bold text-ink">
            {SCOPES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </form>
      <div aria-live="polite">
        {busy && <p className="text-slate">On the air in a moment…</p>}
        {ans.status === "error" && (
          <p role="alert" className="rounded-xl bg-red/10 px-3 py-2 text-sm text-red">
            {ans.error}
          </p>
        )}
      </div>
      {ans.status === "data" && (
        <div className="grid gap-2">
          <p className="text-xs font-bold tracking-wide text-slate uppercase">You asked: {ans.q}</p>
          <Page openui={ans.data.openui} receipts={ans.data.receipts} fromStacks={ans.data.fromStacks} />
        </div>
      )}
    </div>
  );
}
