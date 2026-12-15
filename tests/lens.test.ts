import { afterEach, describe, expect, it, vi } from "vitest";
import { statusCounts } from "../src/state/tour";
import { BUILDINGS, growthStep } from "../src/scene/layout";
import { TRAIL_ROWS, courseBars, courseGlow, lensScene, nextPa, timeState, trailPlan } from "../src/state/lens";
import type { BuildingId } from "../src/shared/types";
import type { CampusPayload } from "../src/shared/api";

const IDS = Object.keys(BUILDINGS) as BuildingId[];
const bld = (count: number, byMonth: number[], firstMonth: number | null = 0) => ({ count, items: [], latest: null, firstMonth, byMonth });
const ramp = (n: number) => Array.from({ length: 12 }, (_, m) => Math.round(((m + 1) / 12) * n));
const buildings = {
  workshop: bld(14, ramp(14)),
  library: bld(40, ramp(40)),
  lecture_hall: bld(9, ramp(9)),
  station: bld(22, ramp(22)),
  trophy_case: bld(3, [0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 3], 9),
  registrar: bld(6, ramp(6)),
  bookstore: bld(0, new Array(12).fill(0), null),
} as unknown as CampusPayload["buildings"];

const zero = () => Object.fromEntries(IDS.map((b) => [b, 0])) as Record<BuildingId, number>;
const byB = { "CS 301": { ...zero(), library: 6, workshop: 3, lecture_hall: 1 }, "ART 118": zero() } as CampusPayload["coursesByBuilding"];

describe("course lens", () => {
  it("bars sum to the course's total items and glow is each building's share of it", () => {
    const bars = courseBars(byB, "CS 301");
    expect(bars.reduce((s, b) => s + b.n, 0)).toBe(10);
    const g = courseGlow(byB, "CS 301");
    expect(g.library).toBeCloseTo(0.6);
    expect(g.workshop).toBeCloseTo(0.3);
    expect(g.station).toBe(0);
    expect(Object.values(g).reduce((s, v) => s + v, 0)).toBeCloseTo(1);
  });
  it("is all zeros for an empty or unknown course", () => {
    expect(Object.values(courseGlow(byB, "ART 118")).every((v) => v === 0)).toBe(true);
    expect(Object.values(courseGlow(byB, "nope")).every((v) => v === 0)).toBe(true);
  });
});

describe("time lens", () => {
  it("December equals the no-lens campus", () => {
    const t = timeState(buildings, 12);
    // Fixed expectation, ranks of 40/22/14/9/6/3: two biggest tall, two middle, two smallest short; the shop never grows.
    expect(Object.fromEntries(IDS.map((id) => [id, t[id].step]))).toEqual({
      library: 2, station: 2, workshop: 1, lecture_hall: 1, registrar: 0, trophy_case: 0, bookstore: 1,
    });
    const plain = Object.fromEntries(IDS.map((id) => [id, buildings[id].count])) as Record<BuildingId, number>;
    for (const id of IDS) {
      expect(t[id].step).toBe(growthStep(plain, id));
      expect(t[id].ghost).toBeUndefined();
    }
    expect(t.library.barShare).toBe(1);
  });
  it("ghosts a building with nothing yet and names the month it opens", () => {
    const t = timeState(buildings, 4);
    expect(t.trophy_case.ghost).toBe("Opens in October");
    expect(t.trophy_case.barShare).toBe(0);
    expect(t.library.ghost).toBeUndefined();
    expect(t.library.barShare).toBeCloseTo(buildings.library.byMonth[3] / 40);
    expect(timeState(buildings, 10).trophy_case.ghost).toBeUndefined();
  });
  it("the 1-based month here and the 0-based store month agree with the strip counts", () => {
    for (const m of [0, 3, 11]) {
      const strip = statusCounts({ buildings, coursesByBuilding: byB }, { kind: "time", month: m });
      for (const id of IDS) {
        expect(strip[id]).toBe(buildings[id].byMonth[m]);
        expect(timeState(buildings, m + 1)[id].barShare).toBeCloseTo(buildings[id].count ? buildings[id].byMonth[m] / buildings[id].count : 0);
      }
    }
  });
  it("never ghosts a building with no data at all (nothing to open)", () => {
    expect(timeState(buildings, 1).bookstore.ghost).toBeUndefined();
    expect(timeState(buildings, 1).bookstore.barShare).toBe(0);
  });
});

describe("nextPa", () => {
  const lines = ["The Library reports 40 stars.", "The Workshop shipped 14."];
  it("is null within 20 s of the last toast and gives a line after", () => {
    expect(nextPa(lines, [1_000], 20_000)).toBeNull();
    expect(nextPa(lines, [1_000], 21_000)).not.toBeNull();
    expect(lines).toContain(nextPa(lines, [1_000], 21_000));
  });
  it("shows the first one at once and nothing when there are no lines", () => {
    expect(nextPa(lines, [], 5)).toBe(lines[0]);
    expect(nextPa([], [], 5)).toBeNull();
  });
  it("rotates through the lines, by the list's own turn count", () => {
    expect(nextPa(lines, [0], 30_000)).toBe(lines[1]);
    expect(nextPa(lines, [0, 25_000, 50_000], 80_000, 0)).toBe(lines[0]);
    expect(nextPa(lines, [0], 30_000, 3)).toBe(lines[1]);
  });
  describe("on a fake clock", () => {
    afterEach(() => vi.useRealTimers());
    it("19 s after the last toast gives nothing, 21 s gives a line", () => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000_000);
      const shown = [Date.now()];
      vi.advanceTimersByTime(19_000);
      expect(nextPa(lines, shown, Date.now())).toBeNull();
      vi.advanceTimersByTime(2_000);
      expect(nextPa(lines, shown, Date.now())).toBe(lines[1]);
    });
  });
});

describe("trails", () => {
  const stops = [
    { n: 1, itemId: "a", building: "library" as const, title: "A", date: "2026-01-01" },
    { n: 2, itemId: "b", building: "lecture_hall" as const, title: "B", date: "2026-02-01" },
    { n: 3, itemId: "c", building: "library" as const, title: "C", date: "2026-03-01" },
  ];
  it("every marker number matches its panel row, and rows past the panel cap get none", () => {
    const many = Array.from({ length: TRAIL_ROWS + 3 }, (_, i) => ({ ...stops[i % 3], n: i + 1, itemId: `i${i}` }));
    const plan = trailPlan(many, false);
    expect(plan.markers.map((m) => [m.n, m.building])).toEqual(many.slice(0, TRAIL_ROWS).map((s) => [s.n, s.building]));
  });
  it("draws one trail per source building to the Workshop, and dims the rest", () => {
    const plan = trailPlan(stops, false);
    expect(plan.target).toBe("workshop");
    expect(plan.segments.map((s) => s.from).sort()).toEqual(["lecture_hall", "library"]);
    expect(plan.segments.every((s) => s.to === "workshop")).toBe(true);
    expect([...plan.on].sort()).toEqual(["lecture_hall", "library", "workshop"]);
  });
  it("a bought-then-aired pair runs from the Bookstore to the Station", () => {
    const pair = [
      { n: 1, itemId: "p", building: "bookstore" as const, title: "Purchase", date: "2026-03-01" },
      { n: 2, itemId: "t", building: "station" as const, title: "Track", date: "2026-03-20" },
    ];
    const plan = trailPlan(pair, true);
    expect(plan.segments).toEqual([{ from: "bookstore", to: "station", color: BUILDINGS.bookstore.color }]);
    expect(plan.markers.map((m) => m.n)).toEqual([1, 2]);
    expect(plan.target).toBe("station");
  });
  it("no stops, no trail", () => {
    expect(trailPlan([], false).segments).toEqual([]);
  });
});

describe("lensScene", () => {
  it("off with no trail changes nothing", () => {
    const s = lensScene(buildings, byB, { kind: "off" }, null);
    expect(s.steps).toBeUndefined();
    expect(s.glow).toEqual({});
    expect(s.opacity).toEqual({});
  });
  it("an empty course dims nothing and glows nothing", () => {
    const s = lensScene(buildings, byB, { kind: "course", courseId: "ART 118" }, null);
    expect(s.opacity).toEqual({});
    expect(s.glow).toEqual({});
  });
  it("course lens: the top building is full gold and buildings with none dim to 35%", () => {
    const s = lensScene(buildings, byB, { kind: "course", courseId: "CS 301" }, null);
    expect(s.glow.library).toBe(1);
    expect(s.glow.workshop).toBeCloseTo(0.5);
    expect(s.opacity.station).toBe(0.35);
    expect(s.opacity.library).toBeUndefined();
  });
  it("time lens: ghosts carry their label and dim; December has no ghost", () => {
    const s = lensScene(buildings, byB, { kind: "time", month: 3 }, null);
    expect(s.ghost?.trophy_case).toBe("Opens in October");
    expect(s.opacity.trophy_case).toBe(0.35);
    expect(s.steps).toBeDefined();
    expect(lensScene(buildings, byB, { kind: "time", month: 11 }, null).ghost).toEqual({});
  });
  it("a trail dims every building off it to 35%", () => {
    const plan = trailPlan([{ n: 1, itemId: "a", building: "library", title: "A", date: "2026-01-01" }], false);
    const s = lensScene(buildings, byB, { kind: "off" }, plan);
    expect(s.opacity.station).toBe(0.35);
    expect(s.opacity.library).toBeUndefined();
    expect(s.opacity.workshop).toBeUndefined();
  });
});
