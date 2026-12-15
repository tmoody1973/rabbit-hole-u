import type { BuildingId } from "../shared/types";
import type { CampusPayload } from "../shared/api";
import type { Course } from "../shared/types";
import { BUILDINGS } from "../scene/layout";
import { TOUR_ORDER as TAB_ORDER } from "../scene/framing";
import type { Lens } from "./store";

/** The six buildings of the campus tour (U4). The bookstore holds merch, not the year, so it is not on it. */
export const TOUR_ORDER = TAB_ORDER.filter((id) => id !== "bookstore") as readonly BuildingId[];
/** C4: six stops at 15 s each is the 90 second tour. */
export const TOUR_STOP_MS = 15_000;

/** The nearest unvisited stop to Tabs (by its door), or null when all six are visited. */
export function nextStop(tabsPos: [number, number], visited: Set<BuildingId>): BuildingId | null {
  let best: BuildingId | null = null, bestD = Infinity;
  for (const id of TOUR_ORDER) {
    if (visited.has(id)) continue;
    const [x, z] = BUILDINGS[id].door;
    const d = Math.hypot(tabsPos[0] - x, tabsPos[1] - z);
    if (d < bestD) { best = id; bestD = d; }
  }
  return best;
}

export function tourProgress(visited: readonly BuildingId[]) {
  const set = new Set(TOUR_ORDER.filter((id) => visited.includes(id)));
  return { n: set.size, complete: set.size === TOUR_ORDER.length, set };
}

/** U1: the six stats in strip order, each tied to its building. */
export const STRIP: { id: BuildingId; noun: string }[] = [
  { id: "workshop", noun: "shipped" },
  { id: "library", noun: "starred" },
  { id: "lecture_hall", noun: "lectures" },
  { id: "station", noun: "episodes" },
  { id: "trophy_case", noun: "entries" },
  { id: "registrar", noun: "courses" },
];

type Counts = Partial<Record<BuildingId, number>>;

/**
 * Per-building count for the active lens: the plain count with no lens, the course's share under a course lens,
 * the cumulative count through that month under a time lens. Undefined until the campus has loaded.
 */
export function statusCounts(campus: Pick<CampusPayload, "buildings" | "coursesByBuilding"> | undefined, lens: Lens): Counts {
  const out: Counts = {};
  if (!campus) return out;
  for (const id of Object.keys(BUILDINGS) as BuildingId[]) {
    const b = campus.buildings?.[id];
    if (!b) continue;
    if (lens.kind === "course") out[id] = campus.coursesByBuilding?.[lens.courseId]?.[id] ?? 0;
    else if (lens.kind === "time") out[id] = b.byMonth?.[lens.month] ?? 0;
    else out[id] = b.count;
  }
  return out;
}

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The line under the title when a lens is on (U1). `lens.courseId` is the course code (the key of `coursesByBuilding`); the id is `owner:<code>`, so match either. */
export function lensLine(lens: Lens, courses: (Pick<Course, "id" | "title"> & { code?: string })[] | undefined): string | null {
  if (lens.kind === "course") return `Lens: ${courses?.find((c) => c.id === lens.courseId || c.code === lens.courseId)?.title ?? "one course"}`;
  if (lens.kind === "time") return `Lens: through ${MONTHS[lens.month] ?? "the year"}`;
  return null;
}
