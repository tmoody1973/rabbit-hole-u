// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { HoverCard } from "../../src/panels/HoverCard";
import { LibraryPanel } from "../../src/panels/LibraryPanel";
import { WorkshopPanel } from "../../src/panels/WorkshopPanel";
import { BuildingPanel, PANELS } from "../../src/panels/registry";
import { makeCampus } from "../helpers/campus";
import type { CampusPayload } from "../../src/shared/api";
import type { BuildingId, Item, Source } from "../../src/shared/types";
import { getState, resetStore, select, setHovered } from "../../src/state/store";

beforeEach(() => {
  vi.stubGlobal("innerWidth", 1280);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  resetStore();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const item = (id: string, source: Source, building: BuildingId, title: string, at: string, meta: Record<string, unknown> = {}, url?: string): Item => ({
  id, campusId: "owner", source, building, title, summary: `About ${title}`, url: url ?? `https://example.com/${encodeURIComponent(id)}`, happenedAt: at, meta,
});

// Repos
const repos = [
  item("github_repo:o/OneLot", "github_repo", "workshop", "One Lot", "2026-09-03T20:22:58Z"),
  item("github_repo:o/Iterum", "github_repo", "workshop", "Iterum", "2026-08-07T14:49:13Z"),
  item("github_repo:o/Lonely", "github_repo", "workshop", "Lonely", "2026-02-01T00:00:00Z"),
];
// Reading-list sources: 10 stars before One Lot (only 8 may show), one video, one episode.
const stars = Array.from({ length: 10 }, (_, i) =>
  item(`github_star:a/s${i}`, "github_star", "library", `a/s${i}`, `2026-08-${String(i + 1).padStart(2, "0")}T00:00:00Z`, { shelf: "shelf A" }));
const video = item("youtube:v1", "youtube", "lecture_hall", "A video", "2026-08-20T00:00:00Z");
const episode = item("own_podcast:e1", "own_podcast", "station", "An episode", "2026-09-01T00:00:00Z");
const trailFor = (ids: Item[]) => ids.map((i, k) => ({ n: k + 1, itemId: i.id, building: i.building, title: i.title, date: i.happenedAt.slice(0, 10) }));

// Library shelves: 8 shelves x 4 stars = 12.5% each.
const shelfStars = Array.from({ length: 32 }, (_, i) =>
  item(`github_star:b/r${i}`, "github_star", "library", `b/r${i}`, "2026-05-05T00:00:00Z", { shelf: `shelf ${i % 8}` }, `https://github.com/b/r${i}`));
const books = [
  item("audible:B1", "audible", "library", "Project Hail Mary", "2026-03-29T02:05:45Z",
    { authors: "Andy Weir", narrators: "Ray Porter", runtime_min: 970, genre: "Science Fiction & Fantasy", borrowed: false, cover_url: "https://m.media-amazon.com/images/I/51POf8gOyLL._SL500_.jpg" },
    "https://www.audible.com/pd/B08G9PRS1K"),
  item("audible:B2", "audible", "library", "Bulletproof Problem Solving", "2026-05-02T00:00:00Z",
    { authors: "Charles Conn", narrators: "Jonathan Cowley", runtime_min: 454, genre: "Business & Careers", borrowed: true, cover_url: "https://m.media-amazon.com/images/I/51zbkw8lyxL._SL500_.jpg" },
    "https://www.audible.com/pd/1469072254"),
];

function bld(items: Item[]) {
  return { count: items.length, latest: null, items, firstMonth: null, byMonth: new Array(12).fill(0) };
}
const campus = makeCampus({
  buildings: { workshop: bld(repos), library: bld([...shelfStars, ...books, ...stars]), lecture_hall: bld([video]), station: bld([episode]), trophy_case: bld([]), registrar: bld([]), bookstore: bld([]) },
  courses: [{ id: "c1", code: "CS 301", title: "Agents", blurb: null, itemIds: shelfStars.filter((s) => s.meta.shelf === "shelf 0").map((s) => s.id), credits: 3 }],
  coursesByBuilding: {},
  trails: { "github_repo:o/OneLot": trailFor([...stars.slice(0, 5), video, episode, ...stars.slice(5)]) },
  audible: { totalHours: 23.51, byMonth: [0, 0, 0.012, 0, 10.137, 0.178, 6.372, 5.428, 0, 0, 0, 1.387] },
});

describe("Workshop panel (B1)", () => {
  it("lists every repo with its date", () => {
    render(<WorkshopPanel data={campus} onClose={() => {}} />);
    for (const r of repos) expect(screen.getByRole("button", { name: new RegExp(r.title) })).toBeTruthy();
    expect(screen.getByText(/Shipped Sep 3, 2026/)).toBeTruthy();
    expect(screen.getByText(/3 projects shipped in 2026/)).toBeTruthy();
  });

  it("shows up to 8 numbered reading-list rows that link out and match the trail numbers", () => {
    render(<WorkshopPanel data={campus} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /One Lot/ }));
    const rows = within(screen.getByRole("list", { name: /reading list/i })).getAllByRole("listitem");
    expect(rows).toHaveLength(8);
    const trail = campus.trails["github_repo:o/OneLot"];
    rows.forEach((row, k) => {
      expect(within(row).getByText(String(trail[k].n))).toBeTruthy();
      const a = within(row).getByRole("link");
      expect(a.getAttribute("href")).toBe([...campus.buildings.library.items, video, episode].find((i) => i.id === trail[k].itemId)!.url);
    });
    expect(within(rows[5]).getByText("Video")).toBeTruthy();
    expect(within(rows[6]).getByText("Episode")).toBeTruthy();
    expect(getState().trail).toBe("github_repo:o/OneLot");
  });

  it("a project with no reading list says so, and the trail clears on close", () => {
    const { unmount } = render(<WorkshopPanel data={campus} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /Lonely/ }));
    expect(screen.getByText(/No earlier items/i)).toBeTruthy();
    unmount();
    expect(getState().trail).toBeNull();
  });
});

describe("Library panel (B2, B7)", () => {
  it("shelves come from item shelves, none over 25% of stars, every card links out", () => {
    render(<LibraryPanel data={campus} onClose={() => {}} />);
    const shelves = screen.getAllByRole("region", { name: /^Shelf:/ });
    expect(shelves).toHaveLength(9);
    const total = 32 + stars.length; // stars carry shelf "shelf A"
    const counts = shelves.map((s) => Number(s.getAttribute("data-count")));
    expect(counts.reduce((a, b) => a + b, 0)).toBe(total);
    // "shelf A" holds 10 of 42 (24%); the other eight hold 4 each
    for (const c of counts) expect(c / total).toBeLessThanOrEqual(0.25);
    for (const a of within(shelves[0]).getAllByRole("link", { name: /\// })) expect(a.getAttribute("href")).toMatch(/^https:\/\//);
    expect(within(screen.getByRole("region", { name: /Shelf: shelf 0/ })).getByText(/CS 301/)).toBeTruthy();
  });

  it("subtitle reads '[N] stars · [N] audiobooks' and never mentions upvotes", () => {
    render(<LibraryPanel data={campus} onClose={() => {}} />);
    expect(screen.getByText("42 stars · 2 audiobooks")).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/upvote|product hunt/i);
  });

  it("the Audible wing shows full cards, borrowed flag, hours and a 12-bar month chart", () => {
    render(<LibraryPanel data={campus} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("tab", { name: /Audible/ }));
    expect(screen.getByText("23.5 h listened in 2026")).toBeTruthy();
    expect(within(screen.getByRole("img", { name: /listening hours by month/i })).getAllByTestId("month-bar")).toHaveLength(12);
    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(2);
    const hail = cards[0];
    expect(within(hail).getByRole("img").getAttribute("src")).toMatch(/^https:\/\/m\.media-amazon\.com/);
    for (const t of ["Project Hail Mary", "Andy Weir", /Ray Porter/, /16 h 10 min/, /Science Fiction/, /Mar 29, 2026/]) expect(within(hail).getByText(t)).toBeTruthy();
    expect(within(hail).queryByText(/borrowed/i)).toBeNull();
    expect(within(cards[1]).getByText(/borrowed/i)).toBeTruthy();
    expect(within(hail).getByRole("link", { name: /Project Hail Mary/ }).getAttribute("href")).toBe("https://www.audible.com/pd/B08G9PRS1K");
    expect(within(cards[1]).getByRole("link", { name: /Bulletproof/ }).getAttribute("href")).toBe("https://www.audible.com/pd/1469072254");
  });

  it("without listening stats it says so instead of inventing hours", () => {
    render(<LibraryPanel data={{ ...campus, audible: undefined } as CampusPayload} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("tab", { name: /Audible/ }));
    expect(screen.getByText(/listening hours aren.t on file/i)).toBeTruthy();
  });

  it("hover card stat line for the Library", () => {
    setHovered("library");
    render(<HoverCard info={campus.buildings} />);
    expect(screen.getByText("42 stars · 2 audiobooks")).toBeTruthy();
  });
});

describe("registry", () => {
  it("every building has a panel, and a selected building opens its dialog (none is left as a placeholder)", () => {
    expect(PANELS.workshop).toBe(WorkshopPanel);
    expect(PANELS.library).toBe(LibraryPanel);
    for (const id of ["lecture_hall", "trophy_case", "registrar", "station"] as const) expect(PANELS[id]).toBeTruthy();
    act(() => select("registrar"));
    render(<BuildingPanel state={{ status: "data", data: campus }} />);
    expect(screen.getByRole("dialog", { name: /Registrar/ })).toBeTruthy();
    expect(screen.queryByText(/coming/i)).toBeNull();
  });
});
