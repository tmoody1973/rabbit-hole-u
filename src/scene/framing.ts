import type { BuildingId } from "../shared/types";
import { BUILDINGS, GATE, STEP_SCALE, TOWER, toWorld, type V2 } from "./layout";

export type V3 = [number, number, number];
export interface Panel { side: "right" | "bottom"; size: number }
export interface Viewport { w: number; h: number }

/** Tab order: the six buildings of the tour, then the bookstore (which is not on the tour). */
export const TOUR_ORDER: readonly BuildingId[] = [
  "library", "workshop", "lecture_hall", "trophy_case", "station", "registrar", "bookstore",
];

/** Height the camera aims at: roughly the middle of a building, so the roof and door both show. */
export const AIM_HEIGHT = 3;

/**
 * Where to aim, and how far to slide the picture so the target sits in the middle of the part
 * of the view the panel does not cover. A right panel of 420px moves it 210px left of center.
 * Negative x is left, negative y is up (screen pixels, y down).
 */
export function frameTarget(
  target: [number, number],
  panel: Panel,
  viewport: Viewport,
): { lookAt: V3; offsetPx: [number, number] } {
  const limit = panel.side === "right" ? viewport.w : viewport.h;
  const shift = -Math.min(panel.size, limit) / 2;
  return {
    lookAt: [target[0], AIM_HEIGHT, target[1]],
    offsetPx: panel.side === "right" ? [shift, 0] : [0, shift],
  };
}

/** Desktop panel: 34rem (544px) wide, 12px from the right edge. Phone sheet: 60% of the viewport height. */
export const PANEL_WIDTH_PX = 544;
export const PANEL_EDGE_PX = 12;
export const SHEET_HEIGHT = 0.6;
/** Below this width, or on a coarse pointer, panels are a bottom sheet instead of a right-hand aside. */
export const SHEET_MAX_WIDTH = 640;

export const isSheet = (viewportWidth: number, coarsePointer: boolean) => viewportWidth < SHEET_MAX_WIDTH || coarsePointer;

/** The panel's footprint; keep in step with PanelShell's two layouts. */
export function panelFor(viewport: Viewport, sheet: boolean): Panel {
  if (sheet) return { side: "bottom", size: Math.round(viewport.h * SHEET_HEIGHT) };
  return { side: "right", size: Math.min(PANEL_WIDTH_PX, viewport.w - 2 * PANEL_EDGE_PX) + PANEL_EDGE_PX };
}

const GAP = 14;
const MARGIN = 8;
export interface Rect { left: number; top: number; right: number; bottom: number }

const hit = (a: Rect, b: Rect) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;

/** Where a w-by-h card goes beside `target`: right, left, above, then below; never overlapping it. */
export function placeCard(target: Rect, w: number, h: number, vw: number, vh: number): { x: number; y: number } {
  const cy = (target.top + target.bottom) / 2 - h / 2;
  const cx = (target.left + target.right) / 2 - w / 2;
  const tries: [number, number][] = [
    [target.right + GAP, cy], [target.left - GAP - w, cy], [cx, target.top - GAP - h], [cx, target.bottom + GAP],
  ];
  const fits = ([x, y]: [number, number]) =>
    x >= MARGIN && y >= MARGIN && x + w <= vw - MARGIN && y + h <= vh - MARGIN &&
    !hit({ left: x, top: y, right: x + w, bottom: y + h }, target);
  const [x, y] = tries.find(fits) ?? tries[0];
  return { x: Math.round(Math.max(MARGIN, Math.min(x, vw - w - MARGIN))), y: Math.round(Math.max(MARGIN, Math.min(y, vh - h - MARGIN))) };
}



// ---- Default framing (item 7) -------------------------------------------------------------------------------
/** Orbit near plane: 3 when close in (the tower beside the camera), 6 out wide (ground decals). Switches at 30 and back at 34, so a camera hovering on the line does not flip every frame. */
export const nearFor = (distance: number, current: number) => (distance < 30 ? 3 : distance > 34 ? 6 : current);

/** X1 zoom limits, shared with CameraRig. */
export const DISTANCE: [number, number] = [20, 90];
const HOME_POLAR = (50 * Math.PI) / 180;
const FOV_LANDSCAPE = 36;
const FOV_PORTRAIT: [number, number] = [50, 62];
/** Fraction of half the screen the framed points may use; the rest is margin for the header and tilt-shift blur. */
const FILL = 0.9;

const TOWER_TOP = TOWER.height + 2.6;
const ROOF = 11;

/** Ground corners of a building at its largest growth step, at foot and roof height. */
function buildingPoints(id: BuildingId): V3[] {
  const b = BUILDINGS[id], k = STEP_SCALE[2];
  const [w, d] = [b.footprint[0] * k, b.footprint[1] * k];
  return ([[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]] as V2[]).flatMap((c) => {
    const [x, z] = toWorld(b.pos, b.rot, c);
    return [[x, 0, z], [x, ROOF, z]] as V3[];
  });
}
const SIX: BuildingId[] = ["workshop", "library", "lecture_hall", "trophy_case", "station", "registrar"];
const gatePoints = (): V3[] => [[GATE.pos[0], 0, GATE.pos[1] - 3], [GATE.pos[0], 0, GATE.pos[1] + 3], [GATE.pos[0], 6, GATE.pos[1]]];

/** What must be in frame: all six buildings, the bookstore, the gate, and on wide screens the tower beacon too. On a phone: the Library and the gate. */
export function framePoints(portrait: boolean): V3[] {
  // A phone frames the Library and the plaza, as on the phone board. Fitting every building took an 84 degree lens, and
  // they read as specks at 390 px; the rest is a drag away and in the building list.
  const pts = portrait ? buildingPoints("library").concat(gatePoints()) : [...SIX, "bookstore" as BuildingId].flatMap(buildingPoints).concat(gatePoints());
  if (!portrait) pts.push([TOWER.pos[0], TOWER_TOP, TOWER.pos[1]]);
  return pts;
}

const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.hypot(...a); return [a[0] / l, a[1] / l, a[2] / l]; };

/** Largest |NDC| of `pts` for a camera `dist` away from `target`, looking down the home direction. */
export function maxNdc(pts: V3[], target: V3, dist: number, fovDeg: number, aspect: number): number {
  const dir: V3 = [0, Math.cos(HOME_POLAR), Math.sin(HOME_POLAR)];
  const eye: V3 = [target[0] + dist * dir[0], target[1] + dist * dir[1], target[2] + dist * dir[2]];
  const f = unit(sub(target, eye));
  const r = unit(cross(f, [0, 1, 0]));
  const u = cross(r, f);
  const t = Math.tan((fovDeg * Math.PI) / 360);
  let worst = 0;
  for (const p of pts) {
    const v = sub(p, eye), z = dot(v, f);
    if (z <= 0.01) return Infinity;
    worst = Math.max(worst, Math.abs(dot(v, r) / (z * t * aspect)), Math.abs(dot(v, u) / (z * t)));
  }
  return worst;
}

export interface Home { target: V3; position: V3; fov: number; distance: number; fits: boolean }

/** Nearest distance (clamped to X1) at which `pts` fill at most FILL of the screen. */
function nearest(pts: V3[], target: V3, fov: number, aspect: number): number {
  let lo = DISTANCE[0], hi = 400;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (maxNdc(pts, target, mid, fov, aspect) > FILL) lo = mid;
    else hi = mid;
  }
  return hi;
}

/**
 * Default orbit pose for a viewport aspect (width / height): the nearest camera that frames `framePoints`.
 * Landscape keeps the 36-degree lens and backs off; portrait widens the lens just enough to fit within X1's max distance.
 */
export function homeFor(aspect: number): Home {
  const portrait = aspect < 1;
  const pts = framePoints(portrait);
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]);
  const target: V3 = [(Math.min(...xs) + Math.max(...xs)) / 2, 0, (Math.min(...zs) + Math.max(...zs)) / 2];
  let fov = FOV_LANDSCAPE;
  if (portrait) {
    fov = FOV_PORTRAIT[0];
    while (fov < FOV_PORTRAIT[1] && nearest(pts, target, fov, aspect) > DISTANCE[1]) fov += 1;
  }
  const distance = Math.min(DISTANCE[1], nearest(pts, target, fov, aspect));
  return {
    target,
    position: [target[0], target[1] + distance * Math.cos(HOME_POLAR), target[2] + distance * Math.sin(HOME_POLAR)],
    fov,
    distance,
    fits: maxNdc(pts, target, distance, fov, aspect) <= 1,
  };
}
