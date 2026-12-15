import type { BuildingId } from "../shared/types";

/**
 * Campus plan, inspired by the layout of Howard University's main campus (no names, marks or map artwork).
 * Ground plane coordinates: x runs east, z runs south, so north is -z. One unit is roughly one metre at toy scale.
 * A rotation `rot` is three.js rotation.y; a building's front (door) faces local +z.
 */
export type V2 = [number, number];
export interface Box { center: V2; size: V2; rot: number }

export interface BuildingSpot {
  pos: V2;
  rot: number;
  /** Width and depth at step 1. */
  footprint: V2;
  /** Front-centre of the step-2 footprint, where the walk meets the building. */
  door: V2;
  color: string;
  tint: string;
  label: string;
}

/** Growth steps (U7): whole-size steps, never continuous scaling. */
export const STEP_SCALE = [0.85, 1, 1.15] as const;
export type Step = 0 | 1 | 2;

/** Local (x, z) to world, matching three.js rotation.y. */
export function toWorld([cx, cz]: V2, rot: number, [lx, lz]: V2): V2 {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [cx + lx * c + lz * s, cz - lx * s + lz * c];
}

export function corners({ center, size: [w, d], rot }: Box): V2[] {
  return ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as V2[]).map((p) =>
    toWorld(center, rot, p));
}

const spot = (
  pos: V2, rot: number, footprint: V2, color: string, tint: string, label: string,
): BuildingSpot => ({
  pos, rot, footprint, color, tint, label,
  door: toWorld(pos, rot, [0, (footprint[1] * STEP_SCALE[2]) / 2]),
});

// Colours from docs/ux-pass.md; the bookstore takes the brick of the buildings themselves.
export const BUILDINGS: Record<BuildingId, BuildingSpot> = {
  library: spot([0, -19], 0, [13, 8.7], "#2F7F86", "#D6ECEE", "Library"),
  station: spot([21, -21], -0.15, [10.4, 8.7], "#D9452B", "#FFE2D9", "Radio station"),
  workshop: spot([26, -7], -0.5, [11.7, 6.6], "#C2552D", "#F6DDD3", "Workshop"),
  registrar: spot([21, 13], -0.45, [8.8, 8.8], "#2E6B4F", "#DDEFE4", "Registrar"),
  bookstore: spot([15.5, -1.8], 0, [6.2, 5.5], "#B9583F", "#F6DDD3", "Bookstore"),
  lecture_hall: spot([-1, 21.5], 0, [10, 10.4], "#6B5BB5", "#E4DFF6", "Lecture hall"),
  trophy_case: spot([-21, 4], 0.35, [9.1, 9.1], "#E0A12B", "#FFF3CF", "Trophy case"),
};

export function footprintBox(id: BuildingId, step: Step): Box {
  const b = BUILDINGS[id], k = STEP_SCALE[step];
  return { center: b.pos, size: [b.footprint[0] * k, b.footprint[1] * k], rot: b.rot };
}

/** The main gate: an arch across the entry road, east of the yard. */
export const GATE = { pos: [11.6, 4] as V2, rot: Math.PI / 2 };
/** Northwest edge of the scene. */
export const RESERVOIR = { pos: [-27, -21] as V2, radii: [11, 7.5] as V2 };
/** Behind the trophy case, southwest. */
export const STADIUM = { pos: [-24, 21] as V2, size: [16, 9] as V2 };
export const TOWER = { pos: [11.5, -24] as V2, height: 12 };
export const YARD = 10;

export interface Path { from: V2; to: V2; width: number }
const p = (from: V2, to: V2, width = 1.8): Path => ({ from, to, width });

/** A walk that leaves a door straight out, then joins the network at `join`. */
function doorWalk(id: BuildingId, join: V2, out = 2): Path[] {
  const b = BUILDINGS[id];
  const end = toWorld(b.door, b.rot, [0, out]);
  return [p(b.door, end, 1.6), p(end, join, 1.6)];
}

const Y = YARD;
export const PATHS: Path[] = [
  // The yard: its four sides and the crossing diagonals.
  p([-Y, -Y], [Y, -Y]), p([-Y, Y], [Y, Y]), p([-Y, -Y], [-Y, Y]), p([Y, -Y], [Y, Y]),
  p([-Y, -Y], [Y, Y], 1.6), p([Y, -Y], [-Y, Y], 1.6),
  // Entry road through the gate, and the south street.
  p([Y, 4], [38, 4], 2.4),
  p([Y, Y], [Y, 30]), p([-34, 30], [34, 30], 2.2),
  p(BUILDINGS.library.door, [0, -Y], 1.6),
  ...doorWalk("station", [Y, -Y]),
  ...doorWalk("workshop", [22, 4]),
  ...doorWalk("registrar", [Y, 20]),
  ...doorWalk("bookstore", [15.5, 4], 0.6),
  ...doorWalk("lecture_hall", [-1, 30], 1),
  ...doorWalk("trophy_case", [-Y, Y]),
];

export function pathBox({ from: [x1, z1], to: [x2, z2], width }: Path): Box {
  return {
    center: [(x1 + x2) / 2, (z1 + z2) / 2],
    size: [Math.hypot(x2 - x1, z2 - z1), width],
    rot: Math.atan2(-(z2 - z1), x2 - x1),
  };
}

/** Plain stand-ins for the surrounding buildings: no interaction. */
export interface Block { pos: V2; size: [number, number, number]; rot: number }
const blk = (x: number, z: number, w: number, d: number, h: number, rot = 0): Block => ({ pos: [x, z], size: [w, d, h], rot });
export const BLOCKS: Block[] = [
  blk(-8, -36, 8, 5, 4), blk(5, -37, 7, 5, 5), blk(19, -36, 8, 6, 4),
  blk(34, -32, 6, 6, 5, 0.2),
  blk(41, -18, 5, 8, 4), blk(41, -6, 5, 7, 5), blk(41, 14, 5, 8, 4), blk(41, 23, 5, 5, 3),
  blk(-24, 39, 8, 5, 4), blk(-10, 40, 7, 5, 5), blk(6, 39, 8, 5, 4), blk(20, 40, 7, 6, 5),
  blk(-42, -2, 5, 7, 4), blk(-42, 10, 5, 8, 5), blk(-43, 22, 5, 7, 4),
];
export const blockBox = (b: Block): Box => ({ center: b.pos, size: [b.size[0], b.size[1]], rot: b.rot });

const SIX: BuildingId[] = ["workshop", "library", "lecture_hall", "trophy_case", "station", "registrar"];

/**
 * Size step from the count's rank among the six: bottom two 0, middle two 1, top two 2.
 * Rank is the number of buildings with a strictly smaller count, so ties (and empty buildings) share the lower step.
 */
export function growthStep(counts: Record<BuildingId, number>, b: BuildingId): Step {
  if (b === "bookstore") return 1; // ponytail: the shop holds no year data, so it never grows
  const rank = SIX.filter((o) => (counts[o] ?? 0) < (counts[b] ?? 0)).length;
  return rank < 2 ? 0 : rank < 4 ? 1 : 2;
}

/** The wings the spec dims on a visitor campus because they need the owner's accounts (C3): lecture hall, trophy case, studios. */
const NOT_ENROLLED: ReadonlySet<BuildingId> = new Set<BuildingId>(["lecture_hall", "trophy_case", "station"]);
/**
 * The line under a dim building. Only those wings say "not enrolled": a Library with no stars is just empty, and
 * saying a visitor isn't enrolled there would be wrong. A failed load labels everything "unavailable".
 */
export const dimLabelFor = (id: BuildingId, unavailable: boolean): string | undefined =>
  unavailable ? "unavailable" : NOT_ENROLLED.has(id) ? "not enrolled" : undefined;
