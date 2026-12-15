import type { BuildingId } from "../shared/types";
import { BUILDINGS } from "../scene/layout";
import { select, setView, useApp } from "../state/store";
import { tourProgress } from "../state/tour";

type Counts = Partial<Record<BuildingId, number>>;
/** The phone board's order: the six tour buildings, then the bookstore. */
const ORDER: BuildingId[] = ["workshop", "library", "lecture_hall", "trophy_case", "station", "registrar", "bookstore"];

/**
 * M8: for anyone who finds the 3D targets small, every building is a button in the sheet. Shows what has been
 * visited (a check) and the count where there is one, and opens the same panel a tap on the building does.
 */
export function BuildingList({ counts }: { counts?: Counts }) {
  const visited = useApp((s) => s.visited);
  const { n } = tourProgress(visited);
  return (
    <nav aria-label="Pick a building" className="grid gap-2">
      <p className="flex items-baseline justify-between gap-2 font-heading text-base font-bold">
        <span>Tap a building, or pick one</span>
        <span className="text-sm font-normal text-slate">{n} of 6 visited</span>
      </p>
      <ul className="m-0 grid list-none grid-cols-3 gap-2 p-0">
        {ORDER.map((id) => {
          const b = BUILDINGS[id];
          const seen = visited.includes(id);
          return (
            <li key={id} className="contents">
              <button
                type="button"
                data-list={id}
                onClick={() => {
                  setView("orbit");
                  select(id);
                }}
                style={{ background: b.tint }}
                className="grid min-h-14 content-center justify-items-center gap-0.5 rounded-2xl px-1 py-1.5 text-center text-[13px] leading-tight font-bold text-ink focus-visible:outline-2 focus-visible:outline-offset-2"
              >
                <span>
                  {b.label}
                  {seen && <span aria-label=", visited"> ✓</span>}
                </span>
                {id !== "bookstore" && counts?.[id] !== undefined && <span className="text-xs font-normal text-slate">{counts[id]}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
