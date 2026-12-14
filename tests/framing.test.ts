import { describe, expect, it } from "vitest";
import { frameTarget, panelFor, placeCard, TOUR_ORDER } from "../src/scene/framing";
import { BUILDINGS } from "../src/scene/layout";

const vp = { w: 1280, h: 800 };

describe("frameTarget", () => {
  it("a 420px right panel pushes the target 210px left of center", () => {
    const f = frameTarget([10, -4], { side: "right", size: 420 }, vp);
    expect(f.offsetPx).toEqual([-210, 0]);
    expect(f.lookAt[0]).toBe(10);
    expect(f.lookAt[2]).toBe(-4);
  });
  it("a bottom panel pushes the target up by half its height", () => {
    expect(frameTarget([0, 0], { side: "bottom", size: 300 }, vp).offsetPx).toEqual([0, -150]);
  });
  it("never offsets more than the viewport can hold", () => {
    expect(frameTarget([0, 0], { side: "right", size: 5000 }, vp).offsetPx[0]).toBe(-vp.w / 2);
  });
});

describe("panelFor", () => {
  it("desktop: right panel of 34rem plus margin, capped by the viewport", () => {
    expect(panelFor({ w: 1280, h: 800 }, false)).toEqual({ side: "right", size: 556 });
    expect(panelFor({ w: 400, h: 800 }, false).size).toBe(400 - 24 + 12);
  });
  it("phone: bottom sheet", () => {
    expect(panelFor({ w: 390, h: 844 }, true).side).toBe("bottom");
  });
});

describe("TOUR_ORDER", () => {
  it("lists every building once, bookstore last", () => {
    expect([...TOUR_ORDER].sort()).toEqual(Object.keys(BUILDINGS).sort());
    expect(TOUR_ORDER.at(-1)).toBe("bookstore");
  });
});

describe("placeCard", () => {
  const rect = { left: 500, top: 300, right: 700, bottom: 500 };
  const overlaps = (x: number, y: number, w: number, h: number) =>
    x < rect.right && x + w > rect.left && y < rect.bottom && y + h > rect.top;
  it("sits beside the building, never over it", () => {
    const { x, y } = placeCard(rect, 240, 150, 1280, 800);
    expect(overlaps(x, y, 240, 150)).toBe(false);
    expect(x).toBeGreaterThanOrEqual(rect.right);
  });
  it("goes left when the right side has no room", () => {
    const { x, y } = placeCard({ left: 1000, top: 300, right: 1260, bottom: 500 }, 240, 150, 1280, 800);
    expect(x + 240).toBeLessThanOrEqual(1000);
    expect(y).toBeGreaterThan(0);
  });
  it("goes above when neither side fits", () => {
    const wide = { left: 20, top: 400, right: 1260, bottom: 600 };
    const { x, y } = placeCard(wide, 240, 150, 1280, 800);
    expect(y + 150).toBeLessThanOrEqual(wide.top);
    expect(x).toBeGreaterThanOrEqual(0);
  });
});
