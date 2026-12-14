// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { flyTo, getState, lightTower, markVisited, resetStore, select, setLens, setOutfit } from "../../src/state/store";

beforeEach(() => {
  localStorage.clear();
  resetStore();
});

describe("store", () => {
  it("select and lens update state immutably", () => {
    const before = getState();
    select("library");
    setLens({ kind: "time", month: 3 });
    expect(before.selected).toBeNull();
    expect(getState().selected).toBe("library");
    expect(getState().lens).toEqual({ kind: "time", month: 3 });
  });
  it("visited persists and survives a reload, without duplicates", () => {
    markVisited("library");
    markVisited("library");
    markVisited("station");
    resetStore();
    expect(getState().visited).toEqual(["library", "station"]);
  });
  it("outfit persists", () => {
    setOutfit("hoodie");
    resetStore();
    expect(getState().outfit).toBe("hoodie");
  });
  it("flyTo gives repeat flights a new nonce", () => {
    flyTo("library");
    const a = getState().flight!;
    flyTo("library");
    expect(getState().flight!.nonce).toBe(a.nonce + 1);
  });
  it("lightTower sets a deadline", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    lightTower(500);
    expect(getState().towerUntil).toBe(1500);
    vi.useRealTimers();
  });
  it("keeps working when storage throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("quota"); });
    expect(() => markVisited("workshop")).not.toThrow();
    expect(getState().visited).toContain("workshop");
    vi.restoreAllMocks();
  });
});
