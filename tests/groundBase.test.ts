import { describe, expect, it } from "vitest";
import { groundY } from "../src/scene/groundBase";

const box = (x0: number, x1: number, y0: number, y1: number) =>
  [x0, y0, 0, x1, y0, 0, x0, y0, 1, x1, y0, 1, x0, y1, 0, x1, y1, 0, x0, y1, 1, x1, y1, 1];

describe("groundY", () => {
  it("a flat-bottomed model stands on its lowest point", () => {
    expect(groundY(box(0, 10, 0, 5))).toBe(0);
  });
  it("a small low protrusion sinks into the ground instead of lifting the body", () => {
    const body = box(0, 10, 0.7, 7);
    const annex = box(2, 5, 0, 3); // 30% wide, 0.7 below the body
    expect(groundY([...body, ...annex])).toBeCloseTo(0.7, 5);
  });
  it("a wide low part still counts", () => {
    expect(groundY([...box(0, 10, 0.7, 7), ...box(1, 9, 0, 3)])).toBe(0);
  });
});
