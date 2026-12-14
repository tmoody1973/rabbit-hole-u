import { describe, expect, it } from "vitest";
import { doorAt, doorsFor, obstacles, resolveMove, WALK_BOUNDS } from "../src/scene/collision";
import { BLOCKS, BUILDINGS, GATE, blockBox, footprintBox, type Box, type V2 } from "../src/scene/layout";
import type { BuildingId } from "../src/shared/types";

const wall: Box = { center: [0, 0], size: [4, 4], rot: 0 };
const bounds: Box = { center: [0, 0], size: [20, 20], rot: 0 };
const R = 0.4;

describe("resolveMove", () => {
  it("stops at the wall plus the radius", () => {
    const [x, z] = resolveMove([-5, 0], [0, 0], [wall], bounds, R);
    expect(x).toBeCloseTo(-2 - R, 5);
    expect(z).toBeCloseTo(0, 5);
  });

  it("slides along the wall on a diagonal move", () => {
    const [x, z] = resolveMove([-2.5, 0], [-1.5, 1], [wall], bounds, R);
    expect(x).toBeCloseTo(-2 - R, 5);
    expect(z).toBeCloseTo(1, 1);
  });

  it("clamps to the bounds, inset by the radius", () => {
    const [x, z] = resolveMove([9, 3], [15, 3], [], bounds, R);
    expect(x).toBeCloseTo(10 - R, 5);
    expect(z).toBeCloseTo(3, 5);
  });

  it("respects a rotated box", () => {
    const turned: Box = { center: [0, 0], size: [4, 4], rot: Math.PI / 4 };
    const [x, z] = resolveMove([-6, 0], [0, 0], [turned], bounds, R);
    // The nearest corner points at the mover; it must stay outside by the radius.
    expect(Math.hypot(x, z)).toBeGreaterThanOrEqual(2 * Math.SQRT2 - 1e-6);
    expect(x).toBeLessThan(-2);
  });

  it("does not tunnel through a thin wall on a long step", () => {
    const thin: Box = { center: [0, 0], size: [0.3, 8], rot: 0 };
    const [x] = resolveMove([-3, 0], [3, 0], [thin], bounds, R);
    expect(x).toBeLessThan(0);
  });

  it("never ends inside any building or block, whatever the move (fuzz)", () => {
    const ids = Object.keys(BUILDINGS) as BuildingId[];
    const boxes = [...ids.map((id) => footprintBox(id, 2)), ...BLOCKS.map(blockBox)];
    const world: Box = { center: [0, 1], size: [74, 66], rot: 0 };
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    let p: V2 = [10, 4];
    for (let i = 0; i < 4000; i++) {
      const to: V2 = [p[0] + (rnd() - 0.5) * 4, p[1] + (rnd() - 0.5) * 4];
      p = resolveMove(p, to, boxes, world, R);
      for (const b of boxes) {
        const c = Math.cos(b.rot), s = Math.sin(b.rot);
        const dx = p[0] - b.center[0], dz = p[1] - b.center[1];
        const lx = dx * c - dz * s, lz = dx * s + dz * c;
        const inside = Math.abs(lx) < b.size[0] / 2 - 1e-6 && Math.abs(lz) < b.size[1] / 2 - 1e-6;
        expect(inside).toBe(false);
      }
      expect(Math.abs(p[0])).toBeLessThanOrEqual(37 + 1e-6);
    }
  });
});

describe("doorAt", () => {
  const doors = Object.fromEntries(Object.entries(BUILDINGS).map(([id, b]) => [id, b.door])) as Record<BuildingId, V2>;

  it("finds each building at its own door", () => {
    for (const id of Object.keys(doors) as BuildingId[]) expect(doorAt(doors[id], doors)).toBe(id);
  });

  it("returns the library at the library door and null in the yard", () => {
    expect(doorAt([BUILDINGS.library.door[0] + 0.5, BUILDINGS.library.door[1] + 0.5], doors)).toBe("library");
    expect(doorAt([0, 0], doors)).toBeNull();
  });
});

describe("the campus", () => {
  const steps = Object.fromEntries(Object.keys(BUILDINGS).map((id) => [id, 1])) as Record<BuildingId, 0 | 1 | 2>;

  it("lets Tabs walk the entry road through the gate arch", () => {
    const [gx, gz] = GATE.pos;
    const end = resolveMove([gx + 3, gz], [gx - 3, gz], obstacles(steps), WALK_BOUNDS, R);
    expect(end[0]).toBeCloseTo(gx - 3, 1);
  });

  it("stops Tabs at a gate pillar", () => {
    const [gx, gz] = GATE.pos;
    const end = resolveMove([gx + 3, gz - 2.1], [gx - 3, gz - 2.1], obstacles(steps), WALK_BOUNDS, R);
    expect(end[0]).toBeGreaterThan(gx);
  });

  it("puts every door within reach of where Tabs can stand at that building", () => {
    const doors = doorsFor(steps);
    const boxes = obstacles(steps);
    for (const id of Object.keys(doors) as BuildingId[]) {
      const b = BUILDINGS[id], [dx, dz] = doors[id];
      // Approach the door straight out of the building's front.
      const from: V2 = [dx + Math.sin(b.rot) * 3, dz + Math.cos(b.rot) * 3];
      const end = resolveMove(from, doors[id], boxes, WALK_BOUNDS, R);
      expect(doorAt(end, doors)).toBe(id);
    }
  });
});
