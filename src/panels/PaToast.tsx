import { useEffect, useRef, useState } from "react";
import type { BuildingId } from "../shared/types";
import type { CampusPayload } from "../shared/api";
import { nextPa } from "../state/lens";
import { statusCounts, STRIP } from "../state/tour";
import { useApp } from "../state/store";

const SHOW_MS = 8000;
const ANNOUNCE_DELAY_MS = 2500;

/**
 * U8: one WRHU PA line when a visitor enters a building or changes lens. Lines come from the campus payload (written at
 * ingest; the owner campus only, so a visitor campus has none and shows none). At most one toast, never within 20 s of
 * the last, dismissible, announced politely. Top centre, shifted off the panel: never over the Ask bar at the bottom.
 */
export function PaToast({ data }: { data: CampusPayload | undefined }) {
  const selected = useApp((s) => s.selected);
  const lens = useApp((s) => s.lens);
  const shown = useRef<number[]>([]);
  const turns = useRef(new Map<BuildingId, number>());
  const [msg, setMsg] = useState<string | null>(null);
  const lines = data?.paLines;
  const wait = useRef<ReturnType<typeof setTimeout>>(undefined);
  // Held back a moment so it does not talk over the lens announcement or the tour card's count.
  const source = useRef<"panel" | "lens">("panel");
  const say = (b: BuildingId | null, from: "panel" | "lens") => {
    clearTimeout(wait.current);
    source.current = from;
    wait.current = setTimeout(() => speak(b), ANNOUNCE_DELAY_MS);
  };
  useEffect(() => () => clearTimeout(wait.current), []);
  const speak = (b: BuildingId | null) => {
    const own = lines?.filter((l) => l.building === b).map((l) => l.text) ?? [];
    const now = Date.now();
    const line = nextPa(own, shown.current, now, b ? (turns.current.get(b) ?? 0) : 0);
    if (line) {
      shown.current = [...shown.current, now];
      if (b) turns.current.set(b, (turns.current.get(b) ?? 0) + 1);
      setMsg(line);
    }
  };
  const first = useRef(true);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    if (selected) say(selected, "panel");
    else if (source.current === "panel") clearTimeout(wait.current); // the panel closed before the line was due
  }, [selected]); // eslint-disable-line react-hooks/exhaustive-deps
  const lensKey = lens.kind === "course" ? `c:${lens.courseId}` : lens.kind;
  const firstLens = useRef(true);
  useEffect(() => {
    if (firstLens.current) return void (firstLens.current = false);
    if (lens.kind === "off") {
      if (source.current === "lens") clearTimeout(wait.current);
      return;
    }
    if (!data) return;
    // The building the lens makes most of.
    const counts = statusCounts(data, lens);
    const top = STRIP.map((s) => s.id).sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0))[0];
    say(top ?? null, "lens");
  }, [lensKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), SHOW_MS);
    return () => clearTimeout(t);
  }, [msg]);
  return (
    <div role="status" aria-live="polite" className={`pointer-events-none fixed top-[4.5rem] z-30 w-[min(20rem,calc(100vw-2rem))] -translate-x-1/2 max-md:left-1/2 max-md:top-20 ${selected ? "md:left-[calc(50%-17rem)]" : "md:left-1/2"}`}>
      {msg && (
        <div data-pa className="pointer-events-auto flex items-start gap-2 rounded-2xl border-2 border-ink bg-paper px-4 py-2 text-sm shadow-lg">
          <p className="flex-1"><b className="mr-1 text-red">WRHU</b>{msg}</p>
          <button type="button" aria-label="Dismiss announcement" onClick={() => setMsg(null)} className="grid size-11 shrink-0 -my-2 -mr-3 place-items-center rounded-full text-lg hover:bg-ink/5">×</button>
        </div>
      )}
    </div>
  );
}
