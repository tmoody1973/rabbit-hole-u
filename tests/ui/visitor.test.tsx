// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCampus } from "../helpers/campus";
import type { BuildingId } from "../../src/shared/types";

const campusProps = vi.fn();
vi.mock("../../src/scene/Campus", () => ({
  Campus: (p: { counts?: Partial<Record<BuildingId, number>> }) => {
    campusProps(p);
    return <div data-testid="campus" />;
  },
}));

import { App } from "../../src/App";
import { dimLabelFor } from "../../src/scene/layout";
import { getState, resetStore, select } from "../../src/state/store";

const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });
const owner = makeCampus({ buildings: { lecture_hall: { count: 9, latest: null, items: [], firstMonth: 1, byMonth: [] }, trophy_case: { count: 4, latest: null, items: [], firstMonth: 1, byMonth: [] } } });
const visitor = makeCampus({
  buildings: { workshop: { count: 7, latest: null, items: [], firstMonth: 1, byMonth: [] }, library: { count: 31, latest: null, items: [], firstMonth: 1, byMonth: [] }, lecture_hall: { count: 2, latest: null, items: [], firstMonth: 1, byMonth: [] } },
  courses: [{ id: "c1", title: "T", credits: 3 }] as never,
});
let urls: string[] = [];
let campusV1: () => Promise<ReturnType<typeof json>> | ReturnType<typeof json> = () => json(visitor);

beforeEach(() => {
  urls = [];
  campusV1 = () => json(visitor);
  campusProps.mockClear();
  resetStore();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", vi.fn(async (u: string, init?: RequestInit) => {
    urls.push(`${init?.method ?? "GET"} ${u}`);
    if (u.startsWith("/api/campus?id=owner")) return json(owner);
    if (u.startsWith("/api/campus?id=v_1")) return campusV1();
    if (u === "/api/enroll") return json({ campusId: "v_1", status: "enrolling" });
    if (u.startsWith("/api/enroll?u=")) return json({ status: "ready", step: "done" });
    return json({}, 404);
  }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const enrollAs = async (name: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Enroll with your GitHub username" }));
  fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: name } });
  fireEvent.click(screen.getByRole("button", { name: "Enroll" }));
  await screen.findByText(/Class of 2026/);
};
const lastCounts = () => campusProps.mock.calls.at(-1)![0].counts as Partial<Record<BuildingId, number>>;

describe("landing (E2) and the visitor campus (C3)", () => {
  it("invites a GitHub username on the owner's campus, which is not a visitor campus", async () => {
    render(<App />);
    expect(screen.getByRole("button", { name: "Enroll with your GitHub username" })).toBeTruthy();
    await waitFor(() => expect(lastCounts().lecture_hall).toBe(9));
    expect(screen.queryByText(/You.re enrolled/)).toBeNull();
  });

  it("after enrolling loads that campus and dims the lecture hall and trophy case even if the server sent a count", async () => {
    render(<App />);
    await enrollAs("ada");
    expect(urls).toContain("GET /api/campus?id=v_1");
    await waitFor(() => expect(lastCounts().library).toBe(31));
    expect(lastCounts().lecture_hall).toBe(0);
    expect(lastCounts().trophy_case).toBe(0);
    expect(screen.getByText("ada campus, Class of 2026")).toBeTruthy();
  });

  it("the card lists what the visitor has and what is dim or off the air", async () => {
    render(<App />);
    await enrollAs("ada");
    const card = (await screen.findByText(/You.re enrolled/)).closest("section")!;
    expect(card.textContent).toMatch(/Workshop.*7 projects/);
    expect(card.textContent).toMatch(/Library.*31 stars/);
    expect(card.textContent).toMatch(/Registrar.*1 course(?!s)/);
    expect(card.textContent).toMatch(/Lecture hall.*Not enrolled/);
    expect(card.textContent).toMatch(/Trophy case.*Not enrolled/);
    expect(card.textContent).toMatch(/Studios and record wall.*Off the air/);
    expect(card.textContent).toMatch(/YouTube, Devpost and music accounts/);
  });

  it("a dim wing opens a 'not enrolled' panel instead of the owner's data", async () => {
    render(<App />);
    await enrollAs("ada");
    select("lecture_hall");
    expect(await screen.findByRole("dialog", { name: "Lecture hall" })).toBeTruthy();
    expect(screen.getByText(/Not enrolled/, { selector: "p" })).toBeTruthy();
  });

  it("'Your transcript' asks for this campus's transcript, not the owner's", async () => {
    render(<App />);
    await enrollAs("ada");
    const assign = vi.fn();
    vi.stubGlobal("location", { ...window.location, assign, pathname: "/" });
    (globalThis.fetch as ReturnType<typeof vi.fn>).mockImplementation(async (u: string, init?: RequestInit) => {
      urls.push(`${init?.method ?? "GET"} ${u}:${init?.body ?? ""}`);
      return json({ pageId: "p9", id: "p9" });
    });
    fireEvent.click(screen.getByRole("button", { name: "Your transcript" }));
    await waitFor(() => expect(urls.some((u) => u.includes('"campusId":"v_1"') && u.includes('"kind":"transcript"'))).toBe(true));
  });

  it("'Back to Tarik's campus' reloads the owner campus and lifts the dimming", async () => {
    render(<App />);
    await enrollAs("ada");
    fireEvent.click(screen.getByRole("button", { name: "Back to Tarik's campus" }));
    await waitFor(() => expect(lastCounts().lecture_hall).toBe(9));
    expect(getState().campus.id).toBe("owner");
    expect(screen.queryByText(/Class of 2026/)).toBeNull();
  });
});

describe("never strand a visitor (review T29 important 1)", () => {
  it("a visitor campus that has expired (404) says so, offers Back and Enroll, and no Retry that re-asks the dead id", async () => {
    render(<App />);
    campusV1 = () => json({ message: "That campus isn't on file." }, 404);
    fireEvent.click(screen.getByRole("button", { name: "Enroll with your GitHub username" }));
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Enroll" }));
    expect(await screen.findByText(/expired/i)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to Tarik's campus" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Enroll with your GitHub username" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Retry" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Back to Tarik's campus" }));
    await waitFor(() => expect(lastCounts().lecture_hall).toBe(9));
  });
  it("Back is there while the visitor campus is still loading, and after a plain failure (with Retry)", async () => {
    render(<App />);
    campusV1 = () => new Promise(() => {}); // never answers
    fireEvent.click(screen.getByRole("button", { name: "Enroll with your GitHub username" }));
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Enroll" }));
    expect(await screen.findByRole("button", { name: "Back to Tarik's campus" })).toBeTruthy();
    cleanup();
    resetStore();
    render(<App />);
    campusV1 = () => json({ message: "boom" }, 500);
    fireEvent.click(screen.getByRole("button", { name: "Enroll with your GitHub username" }));
    fireEvent.change(screen.getByLabelText("GitHub username"), { target: { value: "ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Enroll" }));
    expect(await screen.findByRole("button", { name: "Retry" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Back to Tarik's campus" })).toBeTruthy();
  });
});

describe("map labels (review T29)", () => {
  it("only the wings the spec dims for visitors are labelled 'not enrolled'; a Library with no stars is not", () => {
    expect(dimLabelFor("lecture_hall", false)).toBe("not enrolled");
    expect(dimLabelFor("trophy_case", false)).toBe("not enrolled");
    expect(dimLabelFor("station", false)).toBe("not enrolled");
    for (const id of ["library", "workshop", "registrar", "bookstore"] as const) expect(dimLabelFor(id, false)).toBeUndefined();
  });
  it("an unavailable campus labels every building 'unavailable'", () => {
    expect(dimLabelFor("library", true)).toBe("unavailable");
  });
});
