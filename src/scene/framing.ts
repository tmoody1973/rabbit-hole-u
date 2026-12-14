import type { BuildingId } from "../shared/types";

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

/** The panel's footprint: PanelShell is 34rem wide with a 12px gap on desktop; a bottom sheet on phones. */
export function panelFor(viewport: Viewport, phone: boolean): Panel {
  if (phone) return { side: "bottom", size: Math.round(viewport.h * 0.6) };
  return { side: "right", size: Math.min(544, viewport.w - 24) + 12 };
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

