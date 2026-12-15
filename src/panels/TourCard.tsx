import { useEffect } from "react";
import { BUILDINGS, GATE } from "../scene/layout";
import { walk, walkTo } from "../scene/WalkControls";
import { select, setTouring, setView, useApp } from "../state/store";
import { TOUR_ORDER, nextStop, tourProgress } from "../state/tour";
import { safeStorage } from "../shared/safeStorage";

const CELEBRATED = "rhu.tour.celebrated";
const PIP_OFF = "#E7DEC9";

/** Tabs waves once, the first time the sixth building is visited. */
const celebrate = () => {
  if (safeStorage.get(CELEBRATED)) return;
  safeStorage.set(CELEBRATED, "1");
  walk.wave += 1;
};

/**
 * U4 and C4: "N of 6 buildings visited", six pips in building colours, the next stop (nearest to Tabs), a button that
 * walks Tabs there and opens it, and the 90-second guided tour. Six visited turns it into "Tour complete".
 * `compact` is the phone version, one row inside the home sheet.
 */
export function TourCard({ compact = false }: { compact?: boolean }) {
  const visited = useApp((s) => s.visited);
  const touring = useApp((s) => s.touring);
  const selected = useApp((s) => s.selected);
  const { n, complete, set } = tourProgress(visited);
  // Nearest unvisited to where the visitor last was (the open or last-visited building's door, else the gate), a value
  // the store changes, rather than the mutable `walk.pos` that never triggers a render.
  const here = selected ?? visited[visited.length - 1];
  const next = nextStop(here ? BUILDINGS[here].door : GATE.pos, set);

  useEffect(() => {
    if (complete) celebrate();
  }, [complete]);

  const play = (
    <button
      type="button"
      data-tour-toggle
      onClick={() => {
        if (touring) setTouring(false);
        else {
          setView("orbit");
          setTouring(true);
        }
      }}
      className={`rounded-full border-2 border-ink font-semibold text-ink hover:bg-ink/5 ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"}`}
    >
      {touring ? "Stop the tour" : "Play the 90-second tour"}
    </button>
  );

  return (
    <section
      aria-label="Campus tour"
      data-tour-card={complete ? "complete" : "open"}
      className={compact ? "grid gap-1.5" : "w-64 rounded-2xl border-2 border-ink bg-paper px-4 py-3 shadow-lg"}
    >
      {!compact && <p className="text-xs font-bold tracking-wide text-teal uppercase">Campus tour</p>}
      <p className={`font-heading font-bold ${compact ? "text-base" : "mt-1 text-xl"}`} aria-live="polite">
        {complete ? "Tour complete" : `${n} of ${TOUR_ORDER.length} ${compact ? "visited" : "buildings visited"}`}
      </p>
      <ol aria-label="Tour progress" className="m-0 flex list-none gap-1.5 p-0">
        {TOUR_ORDER.map((id) => (
          <li
            key={id}
            data-pip={id}
            data-visited={set.has(id)}
            title={`${BUILDINGS[id].label}${set.has(id) ? ", visited" : ""}`}
            style={{ background: set.has(id) ? BUILDINGS[id].color : PIP_OFF }}
            className="h-1.5 flex-1 rounded-full"
          >
            <span className="sr-only">{BUILDINGS[id].label}{set.has(id) ? ", visited" : ", not yet"}</span>
          </li>
        ))}
      </ol>
      {touring ? (
        <p className="text-xs text-slate md:text-sm">Touring the campus{selected ? `: ${BUILDINGS[selected].label}` : ""}. Any key, click or touch stops it.</p>
      ) : complete ? (
        <p className="text-sm text-slate">You have seen the whole year.</p>
      ) : (
        next && <p className="text-sm text-slate">Next stop: <span className="font-semibold text-ink">{BUILDINGS[next].label}</span></p>
      )}
      <div className={compact ? "flex gap-2" : "mt-1 grid gap-2"}>
        {complete ? (
          // Seam: the Registrar's panel issues the transcript (task 23).
          <button type="button" data-tour-transcript onClick={() => select("registrar")} className={`rounded-full bg-ink font-semibold text-paper ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"}`}>
            Get your transcript
          </button>
        ) : (
          <button
            type="button"
            data-tour-walk
            disabled={touring || !next}
            onClick={() => next && walkTo(next)}
            className={`rounded-full bg-ink font-semibold text-paper disabled:opacity-50 ${compact ? "px-3 py-1.5 text-xs" : "px-4 py-2 text-sm"}`}
          >
            Walk there with Tabs
          </button>
        )}
        {play}
      </div>
      {!compact && !complete && !touring && (
        <p className="text-xs text-slate">Visit all six and the Registrar hands over the transcript.</p>
      )}
    </section>
  );
}
