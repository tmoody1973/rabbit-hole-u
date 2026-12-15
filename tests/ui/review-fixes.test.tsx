// @vitest-environment jsdom
import * as THREE from "three";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement, useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { CampusPayload } from "../../src/shared/api";
import { focusGuard, getState, resetStore, select, setLens } from "../../src/state/store";

let mounts = 0;
let boom = true;
vi.mock("../../src/openui/library", () => ({ library: {} }));
vi.mock("@openuidev/react-lang", () => ({
  Renderer: ({ response }: { response: string }) => {
    useEffect(() => void mounts++, []);
    if (boom && response.includes("BOOM")) throw new Error("bad page");
    return createElement("p", null, response);
  },
}));

import { Page } from "../../src/openui/Page";
import { PaToast } from "../../src/panels/PaToast";
import { LensControl } from "../../src/panels/LensControl";
import { PanelShell } from "../../src/panels/PanelShell";
import { ViewSwitcher } from "../../src/panels/ViewSwitcher";
import { KeyboardTargets } from "../../src/scene/KeyboardTargets";
import { bindMixer } from "../../src/scene/Tabs";
import { stopAutopilot } from "../../src/scene/Trails";
import { walk } from "../../src/scene/WalkControls";

beforeEach(() => {
  localStorage.clear();
  resetStore();
  mounts = 0;
  boom = true;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("Tabs idle clip", () => {
  it("is playing after a StrictMode style bind, unbind, bind on the same rig", () => {
    const root = new THREE.Group();
    const model = new THREE.Object3D();
    root.add(model);
    const mixer = new THREE.AnimationMixer(model);
    const clip = new THREE.AnimationClip("idle", 1, [new THREE.NumberKeyframeTrack(".position[x]", [0, 1], [0, 1])]);
    const rig = { mixer, root, actions: { idle: mixer.clipAction(clip) } };
    bindMixer(rig)();
    expect(rig.actions.idle.isRunning()).toBe(false);
    bindMixer(rig);
    expect(rig.actions.idle.isRunning()).toBe(true);
  });
});

describe("ViewSwitcher arrows", () => {
  it("ArrowRight on the focused radio changes the view and never reaches the walking keys", () => {
    const onWindow = vi.fn();
    window.addEventListener("keydown", onWindow);
    render(<ViewSwitcher />);
    const orbit = screen.getByRole("radio", { name: "Orbit" });
    orbit.focus();
    fireEvent.keyDown(orbit, { key: "ArrowRight" });
    window.removeEventListener("keydown", onWindow);
    expect(getState().view).toBe("walk");
    expect(onWindow).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByRole("radio", { name: "Walk with Tabs" }));
  });
});

describe("Page", () => {
  it("does not remount the renderer as streaming text grows", () => {
    const { rerender } = render(<Page openui="a" receipts={[]} isStreaming id="p1" />);
    rerender(<Page openui="a b" receipts={[]} isStreaming id="p1" />);
    rerender(<Page openui="a b c" receipts={[]} isStreaming id="p1" />);
    expect(mounts).toBe(1);
  });
  it("shows Retry on a draw error, and Retry redraws", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<Page openui="BOOM" receipts={[]} id="p1" />);
    expect(screen.getByRole("alert").textContent).toMatch(/could not be drawn/);
    boom = false;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText("BOOM")).toBeTruthy();
  });
});

describe("hide mid-walk", () => {
  it("leaves no goal, route or request, and not quiet, so no building opens on arrival", () => {
    walk.goal = "library";
    walk.request = "library";
    walk.route = [[2, 2]];
    walk.quiet = true;
    stopAutopilot();
    expect([walk.goal, walk.request, walk.route, walk.quiet]).toEqual([null, null, [], false]);
  });
});

describe("Escape with a panel open", () => {
  it("the panel closes and claims the key, so a window handler that checks defaultPrevented (WalkControls) sees it taken", () => {
    const onClose = vi.fn();
    const seen: boolean[] = [];
    const w = (e: KeyboardEvent) => void seen.push(e.defaultPrevented);
    window.addEventListener("keydown", w);
    render(<PanelShell title="Library" onClose={onClose}><p>x</p></PanelShell>);
    fireEvent.keyDown(document, { key: "Escape" });
    window.removeEventListener("keydown", w);
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(seen).toEqual([true]);
  });
});

describe("focusGuard", () => {
  it("restoring focus to a building button does not set hovered or focused", () => {
    render(<KeyboardTargets />);
    const btn = screen.getByRole("button", { name: "Library" });
    focusGuard.restoring = true;
    btn.focus();
    focusGuard.restoring = false;
    expect(getState().focused).toBeNull();
    expect(getState().hovered).toBeNull();
    btn.blur();
    screen.getByRole("button", { name: "Workshop" }).focus();
    expect(getState().focused).toBe("workshop");
  });
});

const data = {
  courses: [{ code: "CS1", title: "Intro" }],
  coursesByBuilding: {},
  buildings: Object.fromEntries(["library", "workshop", "lecture_hall", "trophy_case", "station", "registrar", "bookstore"].map((id) => [id, { count: 3, byMonth: Array(12).fill(1) }])),
  paLines: [{ building: "library", text: "Library line" }],
} as unknown as CampusPayload;

describe("aria-live throttle", () => {
  it("announces Play-the-year month changes at most every 5 s, latest last", () => {
    vi.useFakeTimers();
    vi.setSystemTime(1_000_000);
    render(<LensControl data={data} />);
    const live = () => document.querySelector('[role="status"]')?.textContent ?? "";
    act(() => setLens({ kind: "time", month: 0 }));
    act(() => void vi.advanceTimersByTime(0));
    const first = live();
    expect(first).toMatch(/January/);
    for (let m = 1; m <= 3; m++) {
      act(() => setLens({ kind: "time", month: m }));
      act(() => void vi.advanceTimersByTime(1500));
    }
    expect(live()).toBe(first); // 4.5 s in: nothing new yet
    act(() => void vi.advanceTimersByTime(600));
    expect(live()).toMatch(/April/); // the latest, once the gap has passed
  });
});

describe("PA toast announce delay", () => {
  it("is cancelled when the panel closes before the 2.5 s are up", () => {
    vi.useFakeTimers();
    render(<PaToast data={data} />);
    act(() => select("library"));
    act(() => select(null));
    act(() => void vi.advanceTimersByTime(3000));
    expect(document.querySelector("[data-pa]")).toBeNull();
  });
  it("still shows when the panel stays open", () => {
    vi.useFakeTimers();
    render(<PaToast data={data} />);
    act(() => select("library"));
    act(() => void vi.advanceTimersByTime(3000));
    expect(document.querySelector("[data-pa]")?.textContent).toMatch(/Library line/);
  });
  it("is cancelled when the lens goes off before it is due", () => {
    vi.useFakeTimers();
    render(<PaToast data={data} />);
    act(() => setLens({ kind: "time", month: 2 }));
    act(() => setLens({ kind: "off" }));
    act(() => void vi.advanceTimersByTime(3000));
    expect(document.querySelector("[data-pa]")).toBeNull();
  });
});
