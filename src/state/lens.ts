import type { BuildingId } from "../shared/types";
import type { CampusPayload } from "../shared/api";
import { BUILDINGS, growthStep, type Step } from "../scene/layout";
import { MONTHS } from "./tour";
import type { Lens } from "./store";

type Buildings = CampusPayload["buildings"];
type CoursesByBuilding = CampusPayload["coursesByBuilding"];
export type TrailStop = CampusPayload["trails"][string][number];

const IDS = Object.keys(BUILDINGS) as BuildingId[];
const zero = () => Object.fromEntries(IDS.map((id) => [id, 0])) as Record<BuildingId, number>;
/** U5/U6: a building off the lens or off the trail is drawn at about 35% opacity. */
export const DIM = 0.35;
/** Rows the Workshop panel lists per project; the map draws a marker for exactly these (U5: numbers agree). */
export const TRAIL_ROWS = 8;
/** U8: never more than one toast every 20 seconds. */
export const PA_GAP_MS = 20_000;

// ---- Course lens (U6) ----

/** The course's item count per building, from the campus payload (keyed by course code). */
export function courseBars(byBuilding: CoursesByBuilding | undefined, courseId: string): { id: BuildingId; n: number }[] {
  const row = byBuilding?.[courseId];
  return IDS.map((id) => ({ id, n: row?.[id] ?? 0 }));
}

/** Each building's share of the course's items, 0 to 1; the shares sum to 1 (all 0 for an empty course). */
export function courseGlow(byBuilding: CoursesByBuilding | undefined, courseId: string): Record<BuildingId, number> {
  const bars = courseBars(byBuilding, courseId);
  const total = bars.reduce((s, b) => s + b.n, 0);
  const out = zero();
  if (total > 0) for (const b of bars) out[b.id] = b.n / total;
  return out;
}

// ---- Time lens (U6) ----

export interface TimeBuilding { step: Step; ghost?: string; barShare: number }

/** The campus at the end of `month` (1..12). Counts are cumulative per the backend; December equals the plain campus. */
export function timeState(buildings: Buildings, month: number): Record<BuildingId, TimeBuilding> {
  const cum = Object.fromEntries(IDS.map((id) => [id, buildings[id]?.byMonth?.[month - 1] ?? 0])) as Record<BuildingId, number>;
  return Object.fromEntries(
    IDS.map((id) => {
      const b = buildings[id];
      const total = b?.count ?? 0;
      const state: TimeBuilding = { step: growthStep(cum, id), barShare: total > 0 ? cum[id] / total : 0 };
      // The shop holds merch, not the year: it has nothing to open.
      if (id !== "bookstore" && total > 0 && cum[id] === 0) {
        const first = b.firstMonth ?? b.byMonth.findIndex((n) => n > 0);
        state.ghost = `Opens in ${MONTHS[first] ?? "a later month"}`;
      }
      return [id, state];
    }),
  ) as Record<BuildingId, TimeBuilding>;
}

/** The building that gained the most items in `month` (1..12), for the Time card. */
export function biggestArrival(buildings: Buildings, month: number): { id: BuildingId; n: number } | null {
  let best: { id: BuildingId; n: number } | null = null;
  for (const id of IDS) {
    if (id === "bookstore") continue;
    const by = buildings[id]?.byMonth;
    const n = (by?.[month - 1] ?? 0) - (month > 1 ? (by?.[month - 2] ?? 0) : 0);
    if (n > (best?.n ?? 0)) best = { id, n };
  }
  return best;
}

// ---- WRHU PA (U8) ----

/** One line for the toast, or null while the 20 second gap since the last one has not passed. `turn` is how many of these `lines` were shown before (a per-building count), so each list rotates on its own. */
export function nextPa(lines: readonly string[], shownAt: readonly number[], now: number, turn = shownAt.length): string | null {
  if (lines.length === 0) return null;
  const last = shownAt.length ? Math.max(...shownAt) : -Infinity;
  if (now - last < PA_GAP_MS) return null;
  return lines[turn % lines.length];
}

// ---- Trails (U5, S9) ----

export interface TrailPlan {
  /** Where the dotted lines end: the Workshop, or the Station for a bought-then-aired pair. */
  target: BuildingId;
  segments: { from: BuildingId; to: BuildingId; color: string }[];
  /** One per panel row, in date order. */
  markers: { n: number; building: BuildingId; itemId: string; title: string }[];
  /** Buildings on the trail; everything else dims. */
  on: Set<BuildingId>;
}

/** The trail for a stop list: one dotted line per source building to the Workshop, or Bookstore to Station for a pair. */
export function trailPlan(stops: readonly TrailStop[], isPair: boolean): TrailPlan {
  const rows = isPair ? stops : stops.slice(0, TRAIL_ROWS);
  const target: BuildingId = isPair ? (rows[rows.length - 1]?.building ?? "station") : "workshop";
  const markers = rows.map((s) => ({ n: s.n, building: s.building, itemId: s.itemId, title: s.title }));
  const sources = isPair ? [rows[0]?.building] : rows.map((s) => s.building);
  const from = [...new Set(sources.filter((b): b is BuildingId => !!b && b !== target))];
  const segments = from.map((b) => ({ from: b, to: target, color: BUILDINGS[b].color }));
  const on = new Set<BuildingId>(rows.length ? [target, ...rows.map((s) => s.building)] : []);
  return { target, segments, markers, on };
}

// ---- What the scene draws ----

export interface SceneLens {
  /** Time lens: size steps at the chosen month. */
  steps?: Record<BuildingId, Step>;
  /** Course lens: 0 to 1, the top building is 1. */
  glow: Partial<Record<BuildingId, number>>;
  /** Only buildings drawn dimmer than full. */
  opacity: Partial<Record<BuildingId, number>>;
  ghost?: Partial<Record<BuildingId, string>>;
  /** Time lens: fraction of the year-end count that has arrived, for the bar under each name. */
  bars?: Partial<Record<BuildingId, number>>;
}

/** Lens (`lens.month` is 0-based, as in the store) and trail to per-building scene values. Pure; the scene only applies them. */
export function lensScene(buildings: Buildings, byBuilding: CoursesByBuilding | undefined, lens: Lens, plan: TrailPlan | null): SceneLens {
  const out: SceneLens = { glow: {}, opacity: {} };
  if (lens.kind === "course") {
    const share = courseGlow(byBuilding, lens.courseId);
    const top = Math.max(...Object.values(share));
    // An empty course says nothing about any building, so nothing glows and nothing dims.
    for (const id of IDS) if (top > 0) {
      if (share[id] > 0) out.glow[id] = share[id] / top;
      else out.opacity[id] = DIM;
    }
  } else if (lens.kind === "time") {
    const t = timeState(buildings, lens.month + 1);
    out.steps = Object.fromEntries(IDS.map((id) => [id, t[id].step])) as Record<BuildingId, Step>;
    out.ghost = {};
    out.bars = {};
    for (const id of IDS) {
      out.bars[id] = t[id].barShare;
      if (t[id].ghost) {
        out.ghost[id] = t[id].ghost;
        out.opacity[id] = DIM;
      }
    }
  }
  if (plan && plan.on.size > 0) for (const id of IDS) if (!plan.on.has(id)) out.opacity[id] = DIM;
  return out;
}
