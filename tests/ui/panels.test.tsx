// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, act } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AboutPanel } from "../../src/panels/AboutPanel";
import { AsyncBody } from "../../src/panels/PanelShell";
import { ToastHost } from "../../src/panels/Toast";
import { getPage, useRequest } from "../../src/shared/api";
import { clearToast, showToast } from "../../src/state/store";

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
