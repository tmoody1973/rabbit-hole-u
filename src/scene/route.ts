import type { BuildingId } from "../shared/types";
import { BUILDINGS, toWorld, type Box, type V2 } from "./layout";
import { resolveMove } from "./collision";

const CELL = 0.5;
/** A little more than Tabs's body radius (0.4), so a route never grazes a corner. */
const CLEARANCE = 0.55;

/** Where Tabs stands to "go in": just outside the door, inside the door's reach. */
export const approachPoint = (id: BuildingId, door: V2): V2 => toWorld(door, BUILDINGS[id].rot, [0, 1]);

/** Counted so a test can see the cache working without timing anything. */
export const routeStats = { gridBuilds: 0 };
const grids = new WeakMap<Box[], { bounds: Box; grid: Uint8Array }>();

/**
 * A walkable route from `from` to `to`: A* over a grid of the campus, then pulled straight wherever the way is clear.
 * Returns the waypoints after `from`, ending at `to`; empty when `to` cannot be reached.
 * The blocked grid is cached per box list; each request then costs one A* search.
 */
export function routeTo(from: V2, to: V2, boxes: Box[], bounds: Box): V2[] {
  const [bw, bh] = bounds.size;
  const nx = Math.ceil(bw / CELL), nz = Math.ceil(bh / CELL);
  const x0 = bounds.center[0] - bw / 2, z0 = bounds.center[1] - bh / 2;
  const cellOf = (p: V2): [number, number] => [
    Math.max(0, Math.min(nx - 1, Math.floor((p[0] - x0) / CELL))),
    Math.max(0, Math.min(nz - 1, Math.floor((p[1] - z0) / CELL))),
  ];
  const centre = (i: number, j: number): V2 => [x0 + (i + 0.5) * CELL, z0 + (j + 0.5) * CELL];
  const blockedAt = (p: V2) => {
    const q = resolveMove(p, p, boxes, bounds, CLEARANCE);
    return q[0] !== p[0] || q[1] !== p[1];
  };
  // The grid depends only on the boxes (rebuilt when a size step changes), so build it once per box list and copy it.
  let cached = grids.get(boxes);
  if (!cached || cached.bounds !== bounds) {
    routeStats.gridBuilds++;
    const grid = new Uint8Array(nx * nz);
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) grid[j * nx + i] = blockedAt(centre(i, j)) ? 1 : 0;
    grids.set(boxes, (cached = { bounds, grid }));
  }
  const blocked = cached.grid.slice();

  const [si, sj] = cellOf(from), [gi, gj] = cellOf(to);
  blocked[sj * nx + si] = 0; // standing on an edge is fine: the way out is what matters
  blocked[gj * nx + gi] = 0;
  const start = sj * nx + si, goal = gj * nx + gi;

  const g = new Float64Array(nx * nz).fill(Infinity);
  const prev = new Int32Array(nx * nz).fill(-1);
  const closed = new Uint8Array(nx * nz);
  const h = (i: number, j: number) => {
    const dx = Math.abs(i - gi), dz = Math.abs(j - gj);
    return Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz);
  };
  // Binary min-heap of [f, cell].
  const heap: [number, number][] = [];
  const push = (e: [number, number]) => {
    heap.push(e);
    for (let k = heap.length - 1; k > 0;) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  g[start] = 0;
  push([h(si, sj), start]);
  while (heap.length) {
    const [, c] = pop();
    if (closed[c]) continue;
    closed[c] = 1;
    if (c === goal) break;
    const ci = c % nx, cj = (c - ci) / nx;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= nx || j >= nz) continue;
      const n = j * nx + i;
      if (blocked[n] || closed[n]) continue;
      // No cutting a corner between two blocked cells.
      if (di && dj && (blocked[cj * nx + i] || blocked[j * nx + ci])) continue;
      const cost = g[c] + (di && dj ? Math.SQRT2 : 1);
      if (cost < g[n]) { g[n] = cost; prev[n] = c; push([cost + h(i, j), n]); }
    }
  }
  if (prev[goal] < 0 && goal !== start) return [];

  const cells: V2[] = [];
  for (let c = goal; c >= 0; c = prev[c]) {
    cells.push(centre(c % nx, Math.floor(c / nx)));
    if (c === start) break;
  }
  cells.reverse();
  cells[0] = from;
  cells[cells.length - 1] = to;

  const clear = (a: V2, b: V2) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (CELL / 2));
    for (let k = 1; k < n; k++) {
      const t = k / n;
      const [i, j] = cellOf([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      if (blocked[j * nx + i]) return false;
    }
    return true;
  };
  const out: V2[] = [];
  let anchor = 0;
  while (anchor < cells.length - 1) {
    let far = cells.length - 1;
    while (far > anchor + 1 && !clear(cells[anchor], cells[far])) far--;
    out.push(cells[far]);
    anchor = far;
  }
  return out;
}
