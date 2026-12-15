import type { ReactNode } from "react";
import type { BuildingId } from "../shared/types";
import type { Course } from "../shared/types";
import { BUILDINGS } from "../scene/layout";
import { select, setView, useApp } from "../state/store";
import { STRIP, lensLine } from "../state/tour";
import { SEAL_ALT, SEAL_WEB } from "./seal";

type Counts = Partial<Record<BuildingId, number>>;

/**
 * U1: six stats, each with its building's colour dot and count. Choosing one opens that building (the camera
 * flies there, in the orbit view). Counts follow the active lens. On phones it is a horizontally scrolling row.
 */
export function StatusStrip({ counts, className = "" }: { counts: Counts; className?: string }) {
  const selected = useApp((s) => s.selected);
  return (
    <ul aria-label="Campus stats" className={`m-0 flex list-none items-center gap-2 p-0 ${className}`}>
      {STRIP.map(({ id, noun }) => {
        const n = counts[id];
        const b = BUILDINGS[id];
        return (
          <li key={id} className="shrink-0">
            <button
              type="button"
              data-stat={id}
              aria-label={n === undefined ? `${noun}, not loaded` : `${n} ${noun}`}
              aria-haspopup="dialog"
              aria-pressed={selected === id}
              onClick={() => {
                setView("orbit");
                select(id);
              }}
              className={`flex items-center gap-2 rounded-full border-2 px-3.5 py-1.5 text-sm text-slate hover:bg-ink/5 ${selected === id ? "border-ink bg-ink/10" : "border-ink/20 bg-paper"}`}
            >
              <span aria-hidden="true" style={{ background: b.color }} className="size-2.5 rounded-full" />
              <b aria-hidden="true" className="font-heading text-base text-ink">{n ?? "–"}</b>
              <span aria-hidden="true">{noun}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The top bar: readable title on paper (it used to sit on the trees), the line under it naming the lens, the
 * desktop strip, and `children` (About) on the right. On phones it shrinks to a title card, as on the phone board.
 */
export function CampusHeader({ counts, courses, children }: { counts: Counts; courses?: (Pick<Course, "id" | "title"> & { code?: string })[]; children?: ReactNode }) {
  const lens = useApp((s) => s.lens);
  const line = lensLine(lens, courses);
  return (
    <header className="pointer-events-auto fixed top-0 z-10 flex items-center gap-3 border-ink bg-paper px-4 py-2.5 max-md:gap-2 max-md:top-3 max-md:left-3 max-md:rounded-2xl max-md:border-2 md:inset-x-0 md:gap-4 md:border-b-2 md:px-6">
      <img src={SEAL_WEB} alt={SEAL_ALT} width={32} height={32} className="size-6 shrink-0 rounded-full md:size-10" />
      <div className="min-w-0">
        <h1 className="font-heading text-xl leading-tight font-bold md:text-2xl">Rabbit Hole U</h1>
        <p data-lens-line={line ? "on" : "off"} className={`text-xs leading-tight max-md:truncate ${line ? "font-semibold text-teal" : "text-slate"}`}>
          {line ?? "Tarik Moody’s 2026, as a campus"}
        </p>
      </div>
      <StatusStrip counts={counts} className="hidden overflow-x-auto md:flex" />
      <div className="max-md:shrink-0 max-md:whitespace-nowrap md:ml-auto">{children}</div>
    </header>
  );
}
