// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@react-three/fiber", () => ({ useFrame: () => {}, useThree: () => ({}) }));
vi.mock("@react-three/drei", () => ({
  useGLTF: Object.assign(
    () => {
      throw new Error("student-nod.glb 404");
    },
    { preload: () => {} },
  ),
}));

import { CommitteeLayer, GOWNS } from "../../src/scene/Committee";

afterEach(cleanup);

describe("Thesis Committee in 3D (N6)", () => {
  it("has four distinct gown colors, one per seat", () => {
    expect(GOWNS).toHaveLength(4);
    expect(new Set(GOWNS).size).toBe(4);
  });

  it("a committee asset that fails to load drops the committee only, never its siblings (Tabs, students)", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const seats = [{ seat: "chair", provider: "p", model: "m", report: "r", vote: "v" }];
    render(
      <div>
        <CommitteeLayer seats={seats} />
        <p>students and Tabs</p>
      </div>,
    );
    expect(screen.getByText("students and Tabs")).toBeTruthy();
    vi.restoreAllMocks();
  });
});
