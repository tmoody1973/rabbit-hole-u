import { afterEach, describe, expect, it, vi } from "vitest";
import { BUILDINGS } from "../src/scene/layout";
import { TOUR_ORDER, TOUR_STOP_MS, lensLine, nextStop, statusCounts, tourProgress } from "../src/state/tour";
import { getState, markVisited, resetStore, select } from "../src/state/store";
import type { BuildingId } from "../src/shared/types";
import type { CampusPayload } from "../src/shared/api";

const SIX = ["library", "workshop", "lecture_hall", "trophy_case", "station", "registrar"] as BuildingId[];
const none = new Set<BuildingId>();

describe("nextStop", () => {
  it("picks the unvisited building nearest to Tabs", () => {
    const at = (id: BuildingId): [number, number] => BUILDINGS[id].door;
    expect(nextStop(at("lecture_hall"), none)).toBe("lecture_hall");
    expect(nextStop(at("lecture_hall"), new Set<BuildingId>(["lecture_hall"]))).not.toBe("lecture_hall");
    expect(nextStop(at("library"), new Set<BuildingId>(["library", "station"]))).toBe("workshop");
  });
  it("returns null once all six are visited, and the bookstore never appears", () => {
    expect(nextStop([0, 0], new Set(SIX))).toBeNull();
    // standing at the bookstore door, it is still not offered
    expect(nextStop(BUILDINGS.bookstore.door, none)).not.toBe("bookstore");
    for (let i = 0; i < SIX.length; i++) {
      const seen = new Set(SIX.slice(0, i));
      expect(nextStop(BUILDINGS.bookstore.door, seen)).not.toBe("bookstore");
    }
  });
  it("lists exactly the six on a 90 second tour", () => {
    expect([...TOUR_ORDER].sort()).toEqual([...SIX].sort());
    expect(TOUR_STOP_MS * TOUR_ORDER.length).toBe(90_000);
  });
});

const bld = (count: number, byMonth: number[]) => ({ count, items: [], latest: null, firstMonth: 0, byMonth });
const campus = {
  buildings: {
    workshop: bld(14, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 14]),
    library: bld(40, [4, 8, 12, 16, 20, 24, 28, 32, 36, 38, 39, 40]),
    lecture_hall: bld(9, [0, 0, 1, 1, 2, 3, 3, 4, 5, 6, 8, 9]),
    station: bld(22, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 22]),
    trophy_case: bld(3, [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 3, 3]),
    registrar: bld(6, [0, 0, 0, 1, 1, 2, 3, 4, 4, 5, 6, 6]),
    bookstore: bld(0, new Array(12).fill(0)),
  },
  coursesByBuilding: { c1: { workshop: 2, library: 5, lecture_hall: 1, station: 0, trophy_case: 0, registrar: 1, bookstore: 0 } },
  courses: [{ id: "c1", code: "RH 101", title: "Voice agents", blurb: null, itemIds: [], credits: 3 }],
} as unknown as CampusPayload;

describe("statusCounts", () => {
  it("equals the panel header counts when no lens is on", () => {
    const c = statusCounts(campus, { kind: "off" });
    for (const id of SIX) expect(c[id]).toBe(campus.buildings[id].count);
  });
  it("follows the course lens and the time lens", () => {
    expect(statusCounts(campus, { kind: "course", courseId: "c1" }).library).toBe(5);
    expect(statusCounts(campus, { kind: "course", courseId: "nope" }).library).toBe(0);
    expect(statusCounts(campus, { kind: "time", month: 2 }).library).toBe(12);
  });
  it("is undefined per building until the campus has loaded", () => {
    expect(statusCounts(undefined, { kind: "off" }).library).toBeUndefined();
  });
  it("names the lens under the title", () => {
    expect(lensLine({ kind: "off" }, campus.courses)).toBeNull();
    expect(lensLine({ kind: "course", courseId: "c1" }, campus.courses)).toMatch(/Voice agents/);
    expect(lensLine({ kind: "time", month: 2 }, campus.courses)).toMatch(/March/);
  });
});

describe("tour progress", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  it("counts the six, not the bookstore", () => {
    expect(tourProgress(["library", "bookstore", "library"])).toEqual({ n: 1, complete: false, set: new Set(["library"]) });
    expect(tourProgress(SIX).complete).toBe(true);
  });
  it("opening a building marks it visited; survives a throwing localStorage", () => {
    const boom = () => { throw new Error("blocked"); };
    vi.stubGlobal("localStorage", { getItem: boom, setItem: boom, removeItem: boom });
    resetStore();
    select("workshop");
    select(null);
    expect(getState().visited).toContain("workshop");
    markVisited("library");
    resetStore(); // a fresh read goes through the in-memory fallback
    expect(getState().visited).toEqual(expect.arrayContaining(["workshop", "library"]));
  });
});
