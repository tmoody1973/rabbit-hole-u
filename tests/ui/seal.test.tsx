// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CampusHeader } from "../../src/panels/StatusStrip";
import { RegistrarPanel } from "../../src/panels/RegistrarPanel";
import { makeCampus } from "../helpers/campus";
import { resetStore } from "../../src/state/store";

beforeEach(() => {
  vi.stubGlobal("innerWidth", 1280);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  resetStore();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("the seal", () => {
  it("is the header's logo mark, beside the title", () => {
    render(<CampusHeader counts={{}} />);
    expect(screen.getByAltText("Rabbit Hole U seal").getAttribute("src")).toBe("/seal.webp");
  });
  it("sits on the Registrar's degree card", () => {
    render(<RegistrarPanel data={makeCampus({})} onClose={() => {}} />);
    const card = screen.getByRole("region", { name: "Degree" });
    expect(card.querySelector("img")?.getAttribute("alt")).toBe("Rabbit Hole U seal");
  });
});
