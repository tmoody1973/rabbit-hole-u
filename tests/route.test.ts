import { describe, expect, it } from "vitest";
import { BUILDINGS, type Step } from "../src/scene/layout";
import { WALK_BOUNDS, doorsFor, obstacles, resolveMove } from "../src/scene/collision";
import { approachPoint, routeTo } from "../src/scene/route";
import type { BuildingId } from "../src/shared/types";

const steps = Object.fromEntries(Object.keys(BUILDINGS).map((id) => [id, 1])) as Record<BuildingId, Step>;
const boxes = obstacles(steps);
const doors = doorsFor(steps);
const SPAWN: [number, number] = [9.6, 4];

/** Walk the route the way the autopilot does: aim at the next waypoint, let collision push back. */
function follow(from: [number, number], route: [number, number][]) {
  let p = from;
  const q = [...route];
  for (let i = 0; i < 6000 && q.length; i++) {
    if (Math.hypot(q[0][0] - p[0], q[0][1] - p[1]) < 0.45) { q.shift(); continue; }
    const d = Math.hypot(q[0][0] - p[0], q[0][1] - p[1]);
    p = resolveMove(p, [p[0] + ((q[0][0] - p[0]) / d) * 0.08, p[1] + ((q[0][1] - p[1]) / d) * 0.08], boxes, WALK_BOUNDS, 0.4);
  }
  return { p, left: q.length };
}

describe("routeTo", () => {
  for (const id of ["library", "workshop", "lecture_hall", "trophy_case", "station", "registrar"] as BuildingId[]) {
    it(`gets Tabs from the gate to the ${id} door without getting stuck`, () => {
      const goal = approachPoint(id, doors[id]);
      const route = routeTo(SPAWN, goal, boxes, WALK_BOUNDS);
      expect(route.length).toBeGreaterThan(0);
      const { p, left } = follow(SPAWN, route);
      expect(left).toBe(0);
      expect(Math.hypot(p[0] - doors[id][0], p[1] - doors[id][1])).toBeLessThan(1.5);
    });
  }
  it("routes from a building on the far side too", () => {
    const route = routeTo(approachPoint("trophy_case", doors.trophy_case), approachPoint("station", doors.station), boxes, WALK_BOUNDS);
    expect(follow(approachPoint("trophy_case", doors.trophy_case), route).left).toBe(0);
  });
});

describe("routeTo cost", () => {
  it("the blocked grid is built once per box list: later requests are much cheaper than the first", () => {
    const cold = obstacles(steps); // a fresh list, so nothing is cached for it
    const go = () => {
      const t = performance.now();
      routeTo(SPAWN, approachPoint("library", doors.library), cold, WALK_BOUNDS);
      return performance.now() - t;
    };
    const first = go();
    const later = Math.min(go(), go(), go());
    console.log(`routeTo first ${first.toFixed(1)} ms, cached ${later.toFixed(1)} ms`);
    expect(later).toBeLessThan(first * 0.5);
    expect(routeTo(SPAWN, approachPoint("library", doors.library), cold, WALK_BOUNDS).length).toBeGreaterThan(0);
  });
});
