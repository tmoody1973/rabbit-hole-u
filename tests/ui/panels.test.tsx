// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AboutPanel } from "../../src/panels/AboutPanel";
import { AsyncBody, PanelShell } from "../../src/panels/PanelShell";
import { HoverCard } from "../../src/panels/HoverCard";
import { HOVER_CARD_ID, KeyboardTargets } from "../../src/scene/KeyboardTargets";
import { ToastHost } from "../../src/panels/Toast";
import { getPage, useRequest } from "../../src/shared/api";
import { clearToast, getState, resetStore, select, showToast, useApp } from "../../src/state/store";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  clearToast();
});

function Probe() {
  const state = useRequest(() => getPage("p1"), []);
  return <AsyncBody state={state}>{(d) => <p>{d.question}</p>}</AsyncBody>;
}

describe("panels show the message, not a blank (Q2)", () => {
  it("a 500 from /api/page renders a readable alert", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) }));
    render(<Probe />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/went wrong/i);
  });
  it("shows data on success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ question: "Hello?" }) }));
    render(<Probe />);
    await waitFor(() => expect(screen.getByText("Hello?")).toBeTruthy());
  });
});

describe("AboutPanel", () => {
  it("carries the Howard line verbatim (X7)", () => {
    render(<AboutPanel onClose={() => {}} migrationCount={7} />);
    expect(screen.getByText("Campus layout inspired by Howard University, my alma mater. Not affiliated with or endorsed by the university.")).toBeTruthy();
  });
  it("states the N5 split, the K7 line and the migration count", () => {
    render(<AboutPanel onClose={() => {}} migrationCount={7} />);
    expect(screen.getByText("Voice runs on OpenAI Realtime with my own key because the gateway serves no realtime models. Every lookup the voice makes is a Netlify Function through the AI Gateway and Netlify Database.")).toBeTruthy();
    expect(screen.getByText("Merch is sold and fulfilled by Printful through a separate store.")).toBeTruthy();
    expect(screen.getByText(/7 migrations/)).toBeTruthy();
  });
  it("credits Meshy, Apple Music, OpenUI, Netlify and sloplint (MIT)", () => {
    render(<AboutPanel onClose={() => {}} migrationCount={1} />);
    for (const t of [/Meshy/, /Apple Music/, /OpenUI/, /AI Gateway/, /sloplint \(MIT\)/]) {
      expect(screen.getAllByText(t).length).toBeGreaterThan(0);
    }
  });
});

describe("Toast", () => {
  it("shows a message and dismisses itself", () => {
    vi.useFakeTimers();
    render(<ToastHost />);
    act(() => showToast("Saved to the stacks"));
    expect(screen.getByRole("status").textContent).toBe("Saved to the stacks");
    act(() => vi.advanceTimersByTime(5000));
    expect(screen.queryByRole("status")).toBeNull();
    vi.useRealTimers();
  });
});

describe("PanelShell keyboard and layout (items 5, 10, 11)", () => {
  function Host() {
    const selected = useApp((s) => s.selected);
    return (
      <>
        <KeyboardTargets />
        <button>after the canvas</button>
        {selected && (
          <PanelShell title="Library" onClose={() => select(null)}>
            <a href="#x">first link in the panel</a>
          </PanelShell>
        )}
      </>
    );
  }
  const setWidth = (w: number, coarse = false) => {
    vi.stubGlobal("innerWidth", w);
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: coarse && q.includes("coarse"), addEventListener() {}, removeEventListener() {} }));
  };

  it("is a non-modal dialog labelled by its heading", () => {
    setWidth(1280);
    render(<PanelShell title="Workshop" onClose={() => {}}>x</PanelShell>);
    const d = screen.getByRole("dialog", { name: "Workshop" });
    expect(d.getAttribute("aria-modal")).toBe("false");
    expect(d.getAttribute("data-sheet")).toBe("false");
  });

  it("Enter on a building: focus enters the panel, aria-controls points at it, Escape closes and focus returns", () => {
    setWidth(1280);
    resetStore();
    render(<Host />);
    const lib = screen.getByRole("button", { name: "Library" });
    lib.focus();
    expect(lib.getAttribute("aria-controls")).toBeNull();
    act(() => lib.click());
    const dialog = screen.getByRole("dialog");
    expect(lib.getAttribute("aria-expanded")).toBe("true");
    expect(lib.getAttribute("aria-controls")).toBe(dialog.id);
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Library" }));
    expect(dialog.contains(document.activeElement)).toBe(true);
    act(() => void document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(lib);
  });

  it("canvas click (nothing focused): focus still returns to the building's hidden button", () => {
    setWidth(1280);
    resetStore();
    render(<Host />);
    (document.activeElement as HTMLElement | null)?.blur();
    act(() => select("library"));
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Library" }));
    fireEvent.click(screen.getByRole("button", { name: "Close panel" }));
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Library" }));
  });

  it("the keyboard button is described by the hover card, which is not a live region", () => {
    setWidth(1280);
    resetStore();
    render(<><KeyboardTargets /><HoverCard /></>);
    const lib = screen.getByRole("button", { name: "Library" });
    act(() => lib.focus());
    expect(lib.getAttribute("aria-describedby")).toBe(HOVER_CARD_ID);
    const card = document.getElementById(HOVER_CARD_ID)!;
    expect(card.getAttribute("role")).toBeNull();
    expect(getState().focused).toBe("library");
  });

  it("phone width: a bottom sheet with peek, half and full; a drag settles on the nearest and only a pull below peek closes it", () => {
    setWidth(390, true);
    const onClose = vi.fn();
    render(<PanelShell title="Library" onClose={onClose}>x</PanelShell>);
    const dialog = screen.getByRole("dialog");
    expect(dialog.getAttribute("data-sheet")).toBe("true");
    expect(dialog.getAttribute("data-snap")).toBe("half");
    expect(dialog.className).toMatch(/rounded-t-3xl/);
    const handle = dialog.querySelector("[data-sheet-handle]")!;
    const drag = (dy: number) => {
      fireEvent.pointerDown(handle, { clientY: 400, pointerId: 1 });
      fireEvent.pointerMove(handle, { clientY: 400 + dy, pointerId: 1 });
      fireEvent.pointerUp(handle, { clientY: 400 + dy, pointerId: 1 });
    };
    drag(40); // a small drag stays on half
    expect(dialog.getAttribute("data-snap")).toBe("half");
    drag(-300);
    expect(dialog.getAttribute("data-snap")).toBe("full");
    drag(500);
    expect(dialog.getAttribute("data-snap")).toBe("peek");
    expect(onClose).not.toHaveBeenCalled();
    drag(200); // pulled below the peek strip
    expect(onClose).toHaveBeenCalledTimes(1);
  });

});
