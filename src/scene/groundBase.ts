/**
 * The y a model should stand on: the lowest slab (of 40, by height) whose vertices span at least 60% of the model's
 * x-width. A small protrusion below the body (the workshop's gear annex) then sinks into the grass instead of lifting
 * the body off it. `xyz` is a flat list of world-space vertex positions. Falls back to the lowest vertex.
 */
export function groundY(xyz: ArrayLike<number>, slabs = 40, share = 0.6): number {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < xyz.length; i += 3) {
    minX = Math.min(minX, xyz[i]); maxX = Math.max(maxX, xyz[i]);
    minY = Math.min(minY, xyz[i + 1]); maxY = Math.max(maxY, xyz[i + 1]);
  }
  const h = (maxY - minY) / slabs;
  if (!(h > 0)) return minY;
  const lo = new Array<number>(slabs).fill(Infinity), hi = new Array<number>(slabs).fill(-Infinity), low = new Array<number>(slabs).fill(Infinity);
  for (let i = 0; i < xyz.length; i += 3) {
    const s = Math.min(slabs - 1, Math.floor((xyz[i + 1] - minY) / h));
    lo[s] = Math.min(lo[s], xyz[i]); hi[s] = Math.max(hi[s], xyz[i]); low[s] = Math.min(low[s], xyz[i + 1]);
  }
  for (let s = 0; s < slabs; s++) if (hi[s] - lo[s] >= share * (maxX - minX)) return low[s];
  return minY;
}
