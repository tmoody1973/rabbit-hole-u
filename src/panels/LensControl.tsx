import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { BuildingId } from "../shared/types";
import type { CampusPayload } from "../shared/api";
import { BUILDINGS } from "../scene/layout";
import { MONTHS } from "../state/tour";
import { biggestArrival, courseBars } from "../state/lens";
import { setLens, useApp, type Lens } from "../state/store";
import { useSheet } from "./useSheet";

/** U6: advance one month about every 1.5 seconds. */
export const PLAY_MS = 1500;
/** A screen reader hears at most one lens announcement per this long. */
export const SAY_GAP_MS = 5000;
const KINDS = [
  { kind: "off", label: "Off" },
  { kind: "course", label: "Course" },
  { kind: "time", label: "Time" },
] as const;
const NOUN: Partial<Record<BuildingId, string>> = {
  library: "readings",
  lecture_hall: "lectures",
  workshop: "projects",
  station: "episodes",
  trophy_case: "entries",
  registrar: "courses",
  bookstore: "purchases",
};
const card = "pointer-events-auto rounded-2xl border-2 border-ink bg-paper p-4 shadow-lg";
const btn = "min-h-11 rounded-full px-4 text-sm font-semibold";

const choose = (kind: Lens["kind"], courses: CampusPayload["courses"]) =>
  setLens(kind === "off" ? { kind } : kind === "time" ? { kind, month: 0 } : { kind, courseId: courses[0]?.code ?? "" });

/** The sentence a screen reader hears when the lens changes. */
function announce(lens: Lens, data: CampusPayload): string {
  if (lens.kind === "off") return "Lens off";
  if (lens.kind === "time") return `Time lens: the campus at the end of ${MONTHS[lens.month]}`;
  const title = data.courses.find((c) => c.code === lens.courseId)?.title ?? "no course";
  const parts = courseBars(data.coursesByBuilding, lens.courseId).filter((b) => b.n > 0 && b.id !== "bookstore");
  return `Course lens: ${title}. ${parts.map((b) => `${BUILDINGS[b.id].label} ${b.n}`).join(", ") || "No items"}`;
}

/** Lens: Off, Course, Time (U6), with the Course and Time cards and a polite announcement of each change. */
export function LensControl({ data, slot }: { data: CampusPayload | undefined; slot?: HTMLElement | null }) {
  const lens = useApp((s) => s.lens);
  const phone = useSheet();
  const [said, setSaid] = useState("");
  const first = useRef(true);
  const lastSaid = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    // Not on load: the lens starts off and nobody changed it.
    if (first.current) return void (first.current = false);
    if (!data) return;
    // Play the year changes the month every 1.5 s; a polite region would queue speech behind itself. At most one
    // announcement per SAY_GAP_MS: the latest change goes out when the gap has passed.
    clearTimeout(timer.current);
    const wait = Math.max(0, lastSaid.current + SAY_GAP_MS - Date.now());
    timer.current = setTimeout(() => {
      lastSaid.current = Date.now();
      setSaid(announce(lens, data));
    }, wait);
  }, [lens.kind, lens.kind === "course" ? lens.courseId : lens.kind === "time" ? lens.month : 0, data]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(timer.current), []);
  if (!data) return null;
  const groupEl = (
    <div role="group" aria-label="Lens" className={`pointer-events-auto flex items-center gap-1 rounded-full border-2 border-ink bg-paper px-2 py-1 ${slot !== undefined ? "w-fit" : "fixed z-10 md:top-24 md:right-6"}`}>
        <span aria-hidden="true" className="px-2 text-xs font-bold tracking-wide text-slate uppercase max-md:hidden">Lens</span>
        {KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            aria-pressed={lens.kind === k.kind}
            disabled={k.kind === "course" && (data.courses?.length ?? 0) === 0}
            onClick={() => choose(k.kind, data.courses)}
            className={`${btn} ${lens.kind === k.kind ? "bg-ink text-paper" : "hover:bg-ink/5"} max-md:px-3 disabled:opacity-40`}
          >
            {k.label}
          </button>
        ))}
      </div>
  );
  return (
    <>
      {slot !== undefined ? (slot ? createPortal(groupEl, slot) : null) : groupEl}
      {lens.kind === "course" && <CourseCard data={data} courseId={lens.courseId} phone={phone} />}
      {lens.kind === "time" && <TimeCard data={data} month={lens.month} phone={phone} />}
      <p role="status" aria-live="polite" className="sr-only">{said}</p>
    </>
  );
}

const pos = (phone: boolean) => (phone ? "fixed inset-x-3 top-16 z-10 max-h-[38vh] overflow-y-auto" : "fixed top-36 left-6 z-10 w-80 max-h-[calc(100vh-14rem)] overflow-y-auto");

function CourseCard({ data, courseId, phone }: { data: CampusPayload; courseId: string; phone: boolean }) {
  const bars = courseBars(data.coursesByBuilding, courseId).filter((b) => b.id !== "bookstore" || b.n > 0);
  const top = Math.max(1, ...bars.map((b) => b.n));
  return (
    <section aria-label="Course lens" className={`${card} ${pos(phone)} grid gap-3`}>
      <h2 className="text-xs font-bold tracking-wide text-teal uppercase">Course lens</h2>
      {data.courses.length === 0 ? (
        <p className="text-sm text-slate">No courses on file.</p>
      ) : (
        <div role="group" aria-label="Courses" className="grid gap-2">
          {data.courses.map((c) => (
            <button
              key={c.id}
              type="button"
              aria-pressed={c.code === courseId}
              onClick={() => setLens({ kind: "course", courseId: c.code })}
              className={`flex min-h-11 items-center justify-between gap-3 rounded-xl border-2 px-3 py-2 text-left text-sm font-semibold ${c.code === courseId ? "border-ink bg-ink text-paper" : "border-ink/20 bg-white"}`}
            >
              <span>{c.code} {c.title}</span>
              <span className="shrink-0 text-xs font-normal">{c.credits} credits</span>
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-2 border-t border-ink/15 pt-3">
        <h3 className="font-heading text-base font-bold">Where this course lives</h3>
        {bars.map((b) => (
          <div key={b.id} data-bar={b.id} className="grid grid-cols-[6.5rem_1fr_5.5rem] items-center gap-2 text-xs">
            <span className="font-semibold">{BUILDINGS[b.id].label}</span>
            <span className="h-2 rounded-full bg-ink/10">
              <span className="block h-2 rounded-full" style={{ width: `${(b.n / top) * 100}%`, background: BUILDINGS[b.id].color }} />
            </span>
            <span className="text-right text-slate">{b.n ? `${b.n} ${NOUN[b.id]}` : "none"}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

function TimeCard({ data, month, phone }: { data: CampusPayload; month: number; phone: boolean }) {
  const big = biggestArrival(data.buildings, month + 1);
  return (
    <section aria-label="Time lens" className={`${card} ${pos(phone)} grid gap-2`}>
      <h2 className="text-xs font-bold tracking-wide text-teal uppercase">Time lens</h2>
      <p className="font-heading text-xl leading-tight font-bold">The campus at the end of {MONTHS[month]}</p>
      <p className="text-sm">Buildings grow as the year fills in. The bar under each name shows how much of its year had arrived by this month.</p>
      {big && (
        <p className="text-sm text-slate">
          Most arrivals in {MONTHS[month]}: the {BUILDINGS[big.id].label}, {big.n} {big.n === 1 ? "item" : "items"}.
        </p>
      )}
    </section>
  );
}

/** Month scrubber with "Play the year" (U6). Plays one month per 1.5 s and stops at December. */
export function TimeScrubber({ inline = false }: { inline?: boolean }) {
  const lens = useApp((s) => s.lens);
  const [playing, setPlaying] = useState(false);
  const month = lens.kind === "time" ? lens.month : -1;
  useEffect(() => {
    if (!playing) return;
    if (month >= 11) return void setPlaying(false);
    // No camera flights here, so there is nothing for reduced motion to cut: each month simply appears.
    const t = setTimeout(() => setLens({ kind: "time", month: month + 1 }), PLAY_MS);
    return () => clearTimeout(t);
  }, [playing, month]);
  useEffect(() => {
    if (lens.kind !== "time") setPlaying(false);
  }, [lens.kind]);
  if (lens.kind !== "time") return null;
  const play = () => {
    if (playing) return setPlaying(false);
    if (month >= 11) setLens({ kind: "time", month: 0 });
    setPlaying(true);
  };
  return (
    <div
      role="group"
      aria-label="Month"
      className={`pointer-events-auto flex items-center gap-1.5 overflow-x-auto rounded-full border-2 border-ink bg-paper p-1.5 ${inline ? "" : "fixed bottom-24 left-1/2 z-10 max-w-[calc(100vw-2rem)] -translate-x-1/2"}`}
    >
      <button type="button" onClick={play} className={`${btn} shrink-0 bg-red text-white`} style={{ background: "#CF3F26" }}>
        {playing ? "Pause" : "Play the year"}
      </button>
      {MONTHS.map((name, i) => (
        <button
          key={name}
          type="button"
          aria-label={name}
          aria-pressed={i === month}
          onClick={() => {
            setPlaying(false);
            setLens({ kind: "time", month: i });
          }}
          className={`${btn} min-w-11 shrink-0 px-2 ${i === month ? "bg-ink text-paper" : i < month ? "bg-teal text-white" : "border border-ink/20 bg-white"}`}
        >
          {name.slice(0, 3)}
        </button>
      ))}
    </div>
  );
}

