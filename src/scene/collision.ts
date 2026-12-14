import type { BuildingId } from "../shared/types";
import { BLOCKS, BUILDINGS, GATE, RESERVOIR, STEP_SCALE, TOWER, blockBox, footprintBox, toWorld, type Box, type Step, type V2 } from "./layout";

/** How close to a door counts as "at the door" (X4). */
export const DOOR_REACH = 1.5;

type Local = { c: number; s: number };
const frame = (rot: number): Local => ({ c: Math.cos(rot), s: Math.sin(rot) });
/** World offset from a box centre to that box's local (x, z); the inverse of layout's `toWorld`. */
const toLocal = ({ c, s }: Local, dx: number, dz: number): V2 => [dx * c - dz * s, dx * s + dz * c];
const toWorldOffset = ({ c, s }: Local, lx: number, lz: number): V2 => [lx * c + lz * s, -lx * s + lz * c];

/** Push a circle at `p` out of one box; returns `p` itself when it is clear. */
function pushOut(p: V2, { center, size, rot }: Box, r: number): V2 {
  const f = frame(rot);
  const [lx, lz] = toLocal(f, p[0] - center[0], p[1] - center[1]);
  const hx = size[0] / 2, hz = size[1] / 2;
  const cx = Math.max(-hx, Math.min(hx, lx)), cz = Math.max(-hz, Math.min(hz, lz));
  const dx = lx - cx, dz = lz - cz, d = Math.hypot(dx, dz);
  if (d >= r) return p;
  let nx: number, nz: number;
  if (d > 1e-9) {
    nx = cx + (dx / d) * r;
    nz = cz + (dz / d) * r;
  } else if (hx - Math.abs(lx) < hz - Math.abs(lz)) {
    // Centre inside the box: leave by the nearest face.
    nx = Math.sign(lx || 1) * (hx + r);
    nz = lz;
  } else {
    nx = lx;
    nz = Math.sign(lz || 1) * (hz + r);
  }
  const [wx, wz] = toWorldOffset(f, nx, nz);
  return [center[0] + wx, center[1] + wz];
}

/** Keep a circle's centre inside `bounds`, inset by r. */
function clampTo(p: V2, { center, size, rot }: Box, r: number): V2 {
  const f = frame(rot);
  const [lx, lz] = toLocal(f, p[0] - center[0], p[1] - center[1]);
  const mx = Math.max(0, size[0] / 2 - r), mz = Math.max(0, size[1] / 2 - r);
  const [wx, wz] = toWorldOffset(f, Math.max(-mx, Math.min(mx, lx)), Math.max(-mz, Math.min(mz, lz)));
  return [center[0] + wx, center[1] + wz];
}

/**
 * Move a circle of radius `radius` from `from` to `to` on the ground plane. It slides along walls, never ends
 * inside a box and never leaves `bounds`. Long moves are cut into steps shorter than the radius, so a
 * frame hitch cannot carry the mover through a thin wall.
 */
export function resolveMove(from: V2, to: V2, boxes: Box[], bounds: Box, radius = 0.4): V2 {
  const steps = Math.max(1, Math.ceil(Math.hypot(to[0] - from[0], to[1] - from[1]) / (radius * 0.5)));
  let p = from;
  const dx = (to[0] - from[0]) / steps, dz = (to[1] - from[1]) / steps;
  for (let i = 0; i < steps; i++) {
    p = [p[0] + dx, p[1] + dz];
    // A few passes, because leaving one box can push into a neighbour.
    for (let pass = 0; pass < 3; pass++) {
      for (const b of boxes) p = pushOut(p, b, radius);
      p = clampTo(p, bounds, radius);
    }
  }
  return p;
}

/**
 * The building whose door is within `reach` of `pos`, nearest first, or null.
 * Slice by position only, so it works the same in both walking views.
 */
export function doorAt(pos: V2, doors: Partial<Record<BuildingId, V2>>, reach = DOOR_REACH): BuildingId | null {
  let best: BuildingId | null = null, bestD = reach;
  for (const [id, d] of Object.entries(doors) as [BuildingId, V2][]) {
    const dist = Math.hypot(pos[0] - d[0], pos[1] - d[1]);
    if (dist <= bestD) {
      best = id;
      bestD = dist;
    }
  }
  return best;
}

/** Where Tabs may walk: the campus plus its trees (x east, z south). */
export const WALK_BOUNDS: Box = { center: [0, 1], size: [74, 66], rot: 0 };

const BUILDING_IDS = Object.keys(BUILDINGS) as BuildingId[];

/** Everything solid: buildings at their current size step, stand-in blocks, tower, gate pillars and walls, the water. */
export function obstacles(steps: Record<BuildingId, Step>): Box[] {
  const gate = (lx: number, w: number, d: number): Box => ({ center: toWorld(GATE.pos, GATE.rot, [lx, 0]), size: [w, d], rot: GATE.rot });
  const [rx, rz] = RESERVOIR.radii;
  return [
    ...BUILDING_IDS.map((id) => footprintBox(id, steps[id])),
    ...BLOCKS.map(blockBox),
    { center: TOWER.pos, size: [3, 3], rot: 0 },
    // The arch stays open: walls and pillars only (see gateGeometry in Props.tsx).
    gate(-2.1, 0.9, 0.9), gate(2.1, 0.9, 0.9), gate(-3.15, 1.2, 0.4), gate(3.15, 1.2, 0.4),
    // ponytail: the pond's bounding rectangle, a little inside its ellipse; trees are not solid.
    { center: RESERVOIR.pos, size: [rx * 1.8, rz * 1.8], rot: 0 },
  ];
}

/** Front-centre of each building at its current size step: the spot its walk meets (X4). */
export function doorsFor(steps: Record<BuildingId, Step>): Record<BuildingId, V2> {
  return Object.fromEntries(BUILDING_IDS.map((id) => {
    const b = BUILDINGS[id];
    return [id, toWorld(b.pos, b.rot, [0, (b.footprint[1] * STEP_SCALE[steps[id]]) / 2])];
  })) as Record<BuildingId, V2>;
}
