// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ErrorBoundary } from "../../src/shared/ErrorBoundary";

const campusProps = vi.fn();
let throwInCampus = false;
vi.mock("../../src/scene/Campus", () => ({
  Campus: (p: { unavailable?: boolean }) => {
    campusProps(p);
    if (throwInCampus) throw new Error("WebGL is not available");
    return <div data-testid="campus" data-unavailable={String(!!p.unavailable)} />;
  },
}));

import { App } from "../../src/App";

beforeEach(() => {
  localStorage.setItem("rhu.welcome.seen", "1"); // a returning visitor: the welcome popup is tested in welcome.test.tsx
  throwInCampus = false;
  campusProps.mockClear();
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const campusOk = { buildings: { library: { count: 3, latest: null } }, migrations: { count: 2 } };

describe("ErrorBoundary", () => {
  it("shows the fallback for a throwing child and keeps siblings alive", () => {
    const Boom = () => {
      throw new Error("GLB 404");
    };
    render(
      <>
        <ErrorBoundary fallback={<p>plain fallback</p>}>
          <Boom />
        </ErrorBoundary>
        <p>sibling</p>
      </>,
    );
    expect(screen.getByText("plain fallback")).toBeTruthy();
    expect(screen.getByText("sibling")).toBeTruthy();
  });
});

describe("App when the scene or the campus request fails", () => {
  it("a throwing scene shows 'Campus view unavailable' while the shell and About still work", async () => {
    throwInCampus = true;
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => campusOk }));
    render(<App />);
    expect(screen.getByRole("heading", { name: "Rabbit Hole U" })).toBeTruthy();
    expect(screen.getByText(/Campus view unavailable/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "About" }));
    expect(await screen.findByRole("dialog", { name: /about/i })).toBeTruthy();
  });

  it("a failed campus request shows a Retry banner, dims the campus, and Retry reloads it", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) })
      .mockResolvedValue({ ok: true, status: 200, json: async () => campusOk });
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toMatch(/couldn.t load the campus/i);
    expect(screen.getByTestId("campus").getAttribute("data-unavailable")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId("campus").getAttribute("data-unavailable")).toBe("false");
  });

  it("About: focus enters the dialog, Escape closes it and focus returns to the About link", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => campusOk }));
    render(<App />);
    const about = screen.getByRole("button", { name: "About" });
    about.focus();
    fireEvent.click(about);
    const dialog = await screen.findByRole("dialog", { name: /about/i });
    expect(dialog.contains(document.activeElement)).toBe(true);
    expect(about.getAttribute("aria-controls")).toBe(dialog.id);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(about);
  });
});
