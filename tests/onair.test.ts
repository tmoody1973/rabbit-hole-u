import { describe, expect, it, vi } from "vitest";
import { roundedRect } from "../src/scene/OnAirSign";

describe("roundedRect", () => {
  it("draws on a context that has no roundRect", () => {
    const calls: string[] = [];
    const g = new Proxy({}, { get: (_, k: string) => (k === "roundRect" ? undefined : vi.fn(() => void calls.push(k))) }) as unknown as CanvasRenderingContext2D;
    expect(() => roundedRect(g, 0, 0, 256, 70, 30)).not.toThrow();
    expect(calls).toContain("quadraticCurveTo");
    expect(calls.at(-1)).toBe("closePath");
  });
});
