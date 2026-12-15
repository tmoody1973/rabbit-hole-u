// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HOWARD_LINE } from "../../src/panels/AboutPanel";
import { WELCOME_KEY, WelcomePopup, markWelcomeSeen, shouldWelcome } from "../../src/panels/WelcomePopup";
import { safeStorage } from "../../src/shared/safeStorage";

beforeEach(() => { localStorage.clear(); safeStorage.set(WELCOME_KEY, ""); localStorage.clear(); });
afterEach(cleanup);

const setup = () => {
  const fns = { onClose: vi.fn(), onTour: vi.fn(), onAsk: vi.fn() };
  render(<WelcomePopup {...fns} />);
  return fns;
};

describe("when the welcome shows", () => {
  it("shows once on a plain first visit, then never again", () => {
    // safeStorage keeps a memory copy, so use a fresh key state by checking the contract through markWelcomeSeen
    vi.spyOn(safeStorage, "get").mockReturnValue(null);
    expect(shouldWelcome("")).toBe(true);
    vi.restoreAllMocks();
    markWelcomeSeen();
    expect(shouldWelcome("")).toBe(false);
  });
  it.each(["?embed=1", "?campus=abc", "?c=abc", "?visitor=1"])("stays away on %s", (q) => {
    vi.spyOn(safeStorage, "get").mockReturnValue(null);
    expect(shouldWelcome(q)).toBe(false);
  });
});

describe("the welcome popup", () => {
  it("is a labelled modal dialog with the title, subtitle, seal and the About line verbatim", () => {
    setup();
    const d = screen.getByRole("dialog", { name: "Rabbit Hole U" });
    expect(d.getAttribute("aria-modal")).toBe("true");
    expect(d.textContent).toContain("Class of 2026 · Tarik Moody");
    expect(d.textContent).toContain(HOWARD_LINE);
    expect(screen.getByAltText("Rabbit Hole U seal")).toBeTruthy();
    expect(d.querySelectorAll("li")).toHaveLength(3);
    expect(d.textContent).toMatch(/committee/i);
    expect(d.textContent).not.toMatch(/[–—]/);
  });
  it("moves focus in, and Tab wraps inside", () => {
    setup();
    const buttons = screen.getAllByRole("button");
    expect(document.activeElement).toBe(buttons[0]);
    buttons[buttons.length - 1].focus();
    fireEvent.keyDown(buttons[buttons.length - 1], { key: "Tab" });
    expect(document.activeElement).toBe(buttons[0]);
  });
  it("its three buttons do what they say", () => {
    const f = setup();
    fireEvent.click(screen.getByRole("button", { name: "Start the 90-second tour" }));
    fireEvent.click(screen.getByRole("button", { name: "Ask the station" }));
    fireEvent.click(screen.getByRole("button", { name: "Explore on my own" }));
    expect([f.onTour, f.onAsk, f.onClose].map((m) => m.mock.calls.length)).toEqual([1, 1, 1]);
  });
  it("closes on Escape and on a backdrop click, not on a click inside", () => {
    const f = setup();
    fireEvent.mouseDown(screen.getByRole("dialog"));
    expect(f.onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    fireEvent.mouseDown(document.querySelector("[data-welcome-backdrop]")!);
    expect(f.onClose).toHaveBeenCalledTimes(2);
  });
});

describe("reopening", () => {
  it("the About panel offers the welcome again", async () => {
    const { AboutPanel } = await import("../../src/panels/AboutPanel");
    const onWelcome = vi.fn();
    render(<AboutPanel onClose={() => {}} onWelcome={onWelcome} />);
    fireEvent.click(screen.getByRole("button", { name: "Show the welcome again" }));
    expect(onWelcome).toHaveBeenCalled();
  });
});
