import { describe, expect, it } from "vitest";
import {
  BLOCKS,
  BUILDINGS,
  GATE,
  PATHS,
  RESERVOIR,
  STADIUM,
  blockBox,
  corners,
  footprintBox,
  growthStep,
  pathBox,
  type Box,
} from "../src/scene/layout";
import type { BuildingId } from "../src/shared/types";

const SIX: BuildingId[] = ["workshop", "library", "lecture_hall", "trophy_case", "station", "registrar"];

/** Separating-axis test for two rotated rectangles; touching edges (within eps) do not count. */
function overlaps(a: Box, b: Box, eps = 0.01): boolean {
  const ca = corners(a), cb = corners(b);
  const axes = [ca, cb].flatMap((c) => [0, 1].map((i) => {
    const [x1, z1] = c[i], [x2, z2] = c[i + 1];
    return [-(z2 - z1), x2 - x1] as const;
  }));
  return axes.every(([ax, az]) => {
    const pa = ca.map(([x, z]) => x * ax + z * az), pb = cb.map(([x, z]) => x * ax + z * az);
    const len = Math.hypot(ax, az);
    const gap = Math.max(Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb)) / len;
    return gap < -eps;
  });
}

describe("layout", () => {
  it("has all seven buildings", () => {
    expect(Object.keys(BUILDINGS).sort()).toEqual([...SIX, "bookstore"].sort());
  });

  it("has fifteen plain blocks, a gate and a reservoir", () => {
    expect(BLOCKS).toHaveLength(15);
    expect(GATE.pos).toHaveLength(2);
    expect(RESERVOIR.radii[0]).toBeGreaterThan(0);
  });

  it("puts the reservoir northwest, library at the head and lecture hall at the foot of the yard", () => {
    expect(RESERVOIR.pos[0]).toBeLessThan(0);
    expect(RESERVOIR.pos[1]).toBeLessThan(0);
    expect(BUILDINGS.library.pos[1]).toBeLessThan(0);
    expect(BUILDINGS.lecture_hall.pos[1]).toBeGreaterThan(0);
    expect(BUILDINGS.station.pos[0]).toBeGreaterThan(0);
    expect(BUILDINGS.station.pos[1]).toBeLessThan(0);
    expect(BUILDINGS.trophy_case.pos[0]).toBeLessThan(0);
    expect(BUILDINGS.workshop.pos[0]).toBeGreaterThan(GATE.pos[0]);
  });

  it("the overlap check itself catches overlaps and lets touching boxes pass", () => {
    const a: Box = { center: [0, 0], size: [4, 2], rot: 0.7 };
    expect(overlaps(a, { center: [1, 0.5], size: [1, 1], rot: 0 })).toBe(true);
    expect(overlaps({ center: [0, 0], size: [2, 2], rot: 0 }, { center: [2, 0], size: [2, 2], rot: 0 })).toBe(false);
    expect(overlaps(footprintBox("library", 2), { center: [0, -14], size: [1, 1], rot: 0 })).toBe(true);
  });

  it("no footprint at step 2 overlaps another footprint, a path, a block, the water or the stadium (U7)", () => {
    const ids = Object.keys(BUILDINGS) as BuildingId[];
    const fixed: [string, Box][] = [
      ...PATHS.map((p, i) => [`path ${i}`, pathBox(p)] as [string, Box]),
      ...BLOCKS.map((b, i) => [`block ${i}`, blockBox(b)] as [string, Box]),
      ["reservoir", { center: RESERVOIR.pos, size: [RESERVOIR.radii[0] * 2, RESERVOIR.radii[1] * 2], rot: 0 }],
      ["stadium", { center: STADIUM.pos, size: STADIUM.size, rot: 0 }],
    ];
    const hits: string[] = [];
    ids.forEach((a, i) => {
      const box = footprintBox(a, 2);
      ids.slice(i + 1).forEach((b) => overlaps(box, footprintBox(b, 2)) && hits.push(`${a} x ${b}`));
      fixed.forEach(([name, f]) => overlaps(box, f) && hits.push(`${a} x ${name}`));
    });
    expect(hits).toEqual([]);
  });

  it("no block overlaps a path", () => {
    const hits = BLOCKS.flatMap((b, i) =>
      PATHS.flatMap((p, j) => (overlaps(blockBox(b), pathBox(p)) ? [`block ${i} x path ${j}`] : [])));
    expect(hits).toEqual([]);
  });

  it("every door is reached by a path", () => {
    for (const id of Object.keys(BUILDINGS) as BuildingId[]) {
      const [dx, dz] = BUILDINGS[id].door;
      const near = PATHS.some((p) => [p.from, p.to].some(([x, z]) => Math.hypot(x - dx, z - dz) < 0.01));
      expect(near, id).toBe(true);
    }
  });
});

describe("growthStep", () => {
  const counts: Record<BuildingId, number> = {
    workshop: 40, library: 900, lecture_hall: 120, trophy_case: 6, station: 300, registrar: 12, bookstore: 0,
  };

  it("gives the largest count step 2 and the smallest step 0", () => {
    expect(growthStep(counts, "library")).toBe(2);
    expect(growthStep(counts, "trophy_case")).toBe(0);
  });

  it("splits the six into bottom two, middle two, top two", () => {
    const steps = SIX.map((b) => growthStep(counts, b)).sort();
    expect(steps).toEqual([0, 0, 1, 1, 2, 2]);
  });

  it("keeps empty buildings at step 0 and the bookstore at step 1", () => {
    const visitor = { ...counts, lecture_hall: 0, trophy_case: 0, station: 0 };
    expect(["lecture_hall", "trophy_case", "station"].map((b) => growthStep(visitor, b as BuildingId))).toEqual([0, 0, 0]);
    expect(growthStep(counts, "bookstore")).toBe(1);
  });
});
