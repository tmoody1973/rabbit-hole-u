import { describe, expect, it } from "vitest";
import { PANEL_EDGE_PX, PANEL_WIDTH_PX, frameTarget, homeFor, isSheet, maxNdc, panelFor, placeCard, framePoints, TOUR_ORDER, DISTANCE } from "../src/scene/framing";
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
  it("phone: a 60%-height bottom sheet, and the camera offset follows it", () => {
    const vp = { w: 390, h: 844 };
    const panel = panelFor(vp, true);
    expect(panel).toEqual({ side: "bottom", size: 506 });
    expect(frameTarget([0, 0], panel, vp).offsetPx).toEqual([0, -253]);
  });
  it("desktop offset uses the real footprint constants (278px at 1280 wide)", () => {
    const vp = { w: 1280, h: 800 };
    const panel = panelFor(vp, false);
    expect(panel.size).toBe(PANEL_WIDTH_PX + PANEL_EDGE_PX);
    expect(frameTarget([0, 0], panel, vp).offsetPx).toEqual([-(PANEL_WIDTH_PX + PANEL_EDGE_PX) / 2, 0]);
  });
  it("isSheet: under 640px wide or a coarse pointer", () => {
    expect(isSheet(390, false)).toBe(true);
    expect(isSheet(1024, true)).toBe(true);
    expect(isSheet(1280, false)).toBe(false);
  });
});

describe("homeFor (default framing per aspect)", () => {
  it.each([[1280 / 800], [1920 / 1080], [1024 / 768]])("landscape %f: everything incl. the tower beacon is inside the screen, within X1 distance", (aspect) => {
    const h = homeFor(aspect);
    expect(h.fits).toBe(true);
    expect(h.distance).toBeLessThanOrEqual(DISTANCE[1]);
    expect(h.distance).toBeGreaterThanOrEqual(DISTANCE[0]);
    expect(maxNdc(framePoints(false), h.target, h.distance, h.fov, aspect)).toBeLessThanOrEqual(0.9 + 1e-6);
  });
  it.each([[390 / 844], [360 / 800], [430 / 932]])("phone %f: the Library and the gate fill the screen with a lens no wider than 65 degrees (buildings read at 390 px)", (aspect) => {
    const h = homeFor(aspect);
    expect(h.fits).toBe(true);
    expect(h.fov).toBeGreaterThan(36);
    expect(h.fov).toBeLessThanOrEqual(65);
    expect(h.distance).toBeLessThanOrEqual(DISTANCE[1]);
    expect(maxNdc(framePoints(true), h.target, h.distance, h.fov, aspect)).toBeLessThanOrEqual(0.9 + 1e-6);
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

import { nearFor } from "../src/scene/framing";
describe("orbit near plane hysteresis", () => {
  it("goes in below 30, out above 34, and holds in between", () => {
    expect(nearFor(25, 6)).toBe(3);
    expect(nearFor(32, 3)).toBe(3);
    expect(nearFor(32, 6)).toBe(6);
    expect(nearFor(35, 3)).toBe(6);
  });
});
