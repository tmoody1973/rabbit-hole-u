// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RegistrarPanel } from "../../src/panels/RegistrarPanel";
import { TrophyPanel, trophyStats } from "../../src/panels/TrophyPanel";
import { SharedTranscript, TranscriptView, voteTally } from "../../src/panels/TranscriptView";
import { PANELS } from "../../src/panels/registry";
import { transcriptIdFromPath } from "../../src/state/route";
import type { CampusPayload, PageResponse } from "../../src/shared/api";
import type { CommitteeSeat, Item } from "../../src/shared/types";
import { makeCampus } from "../helpers/campus";
import { resetStore } from "../../src/state/store";

const api = vi.hoisted(() => ({ ask: vi.fn(), askTranscript: vi.fn(), getPage: vi.fn(), getCampus: vi.fn() }));
vi.mock("../../src/shared/api", async (orig) => ({ ...(await orig<typeof import("../../src/shared/api")>()), ...api }));
const route = vi.hoisted(() => ({ openTranscript: vi.fn() }));
vi.mock("../../src/state/route", async (orig) => ({ ...(await orig<typeof import("../../src/state/route")>()), ...route }));

beforeEach(() => {
  vi.stubGlobal("innerWidth", 1280);
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  resetStore();
  Object.values(api).forEach((m) => m.mockReset());
  route.openTranscript.mockReset();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const entry = (slug: string, title: string, at: string, meta: Record<string, unknown> = {}, url?: string): Item => ({
  id: `devpost:${slug}`, campusId: "owner", source: "devpost", building: "trophy_case", title, summary: null,
  url: url ?? `https://devpost.com/software/${slug}`, happenedAt: at, meta: { hackathon: "Some Hack", winner: false, prizes: [], ...meta },
});
const entries = [
  entry("plain-a", "Plain A", "2026-09-09T00:00:00Z"),
  entry("blk", "BLK Exchange", "2026-03-30T00:00:00Z", { hackathon: "Hack Black", winner: true, prizes: ["Design Award"] }),
  entry("plain-b", "Plain B", "2026-12-11T00:00:00Z"),
  entry("split", "Split Decision", "2026-07-19T00:00:00Z", { hackathon: "Hack Split", winner: true, prizes: ["Blog Post Award", "Top 10 Honorable Mention Projects"] }),
  entry("fin", "Finalist Thing", "2026-05-01T00:00:00Z", { winner: true, prizes: ["Finalist"] }),
  entry("bad", "Bad Link", "2026-04-01T00:00:00Z", {}, "javascript:alert(1)"),
];
const bld = (items: Item[]) => ({ count: items.length, latest: null, items, firstMonth: 0, byMonth: Array(12).fill(0) });
const repo = (n: number): Item => ({ ...entry(`r${n}`, `Repo ${n}`, "2026-02-01T00:00:00Z"), id: `github_repo:r${n}`, source: "github_repo", building: "workshop" });

const seats: CommitteeSeat[] = [
  { seat: "chair", provider: "anthropic", model: "claude-sonnet-5-5", report: "Chair report text.", vote: "magna cum laude", receipt: { provider: "anthropic", model: "claude-sonnet-5-5", tokensIn: 1234, tokensOut: 567, costUsd: 0.0123 } },
  { seat: "craft", provider: "openai", model: "gpt-6.1-sol", report: "Craft report text.", vote: "summa cum laude" },
  { seat: "curiosity", provider: "gemini", model: "gemini-3.8-flash", report: "Curiosity report text.", vote: "magna cum laude" },
  { seat: "outside", provider: "openrouter", model: "deepseek/deepseek-v4-flash", report: "Outside report text.", vote: "cum laude" },
];
const campus = makeCampus({
  buildings: { trophy_case: bld(entries), workshop: bld([repo(1), repo(2), repo(3)]) },
  courses: [
    { id: "c1", code: "MCP 301", title: "Agent protocols", blurb: "How agents talk to tools.", itemIds: [], credits: 4 },
    { id: "c2", code: "LLM 210", title: "Models in practice", blurb: null, itemIds: [], credits: 2 },
  ],
  coursesByBuilding: {
    "MCP 301": { library: 5, lecture_hall: 3, workshop: 2, station: 0, trophy_case: 0, registrar: 0, bookstore: 0 },
    "LLM 210": { library: 1, lecture_hall: 0, workshop: 0, station: 0, trophy_case: 0, registrar: 0, bookstore: 0 },
  },
  colophon: { costUsd: 4.2567, providers: 4, calls: 311 },
  migrations: {
    count: 3,
    list: [
      { name: "20261214180000_repos", itemsAdded: 12, appliedAt: "2026-12-14T18:00:00Z" },
      { name: "20261214181000_stars", itemsAdded: 340, appliedAt: "2026-12-14T18:10:00Z" },
      { name: "20261214182000_talks", itemsAdded: 0, appliedAt: "2026-12-14T18:20:00Z" },
    ],
  },
  committee: seats,
  placements: { winner: 3, finalist: 1, honorable: 1 },
  degree: { title: "Bachelor of Arts in Agents and Radio", citation: "Granted magna cum laude, with 2 courses." },
});

const page = (o: Partial<PageResponse> = {}): PageResponse => ({
  id: "p1", kind: "transcript", campusId: "owner", campusName: "Tarik Moody", question: "Issue my official transcript",
  openui: `root = TranscriptPage("Transcript", "Two courses in 2026.", [])`, receipts: [
    { via: "Netlify AI Gateway", provider: "anthropic", model: "claude-sonnet-5-5", tokensIn: 100, tokensOut: 50, ms: 1500, costUsd: 0.0123, purpose: "page" },
  ], ...o,
});

describe("routing", () => {
  it("reads the page id from /t/<id> only", () => {
    expect(transcriptIdFromPath("/t/abc123")).toBe("abc123");
    expect(transcriptIdFromPath("/t/abc123/")).toBe("abc123");
    expect(transcriptIdFromPath("/t/a_b-C9")).toBe("a_b-C9");
    for (const bad of ["/t/a%20b", "/t/..%2Fx", "/t/a.b", "/t/a b", `/t/${"a".repeat(65)}`]) expect(transcriptIdFromPath(bad), bad).toBeNull();
    expect(transcriptIdFromPath("/")).toBeNull();
    expect(transcriptIdFromPath("/t/")).toBeNull();
    expect(transcriptIdFromPath("/t/a/b")).toBeNull();
    expect(transcriptIdFromPath("/tx/abc")).toBeNull();
  });
});

describe("Trophy case (B4, U10)", () => {
  it("is registered for the trophy case", () => {
    expect(PANELS.trophy_case).toBe(TrophyPanel);
    expect(PANELS.registrar).toBe(RegistrarPanel);
  });

  it("counts entries from the items and placements from the server", () => {
    expect(trophyStats(campus)).toEqual({ entries: 6, wins: 3, placed: 2 });
  });

  it("shows no placed tile at all when the server omits placements, even if prizes say finalist", () => {
    // the type now requires placements; this pins the panel's guard for a stale or partial payload
    const bare = { ...campus, placements: undefined } as unknown as typeof campus;
    render(<TrophyPanel data={bare} onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: /finalist/ })).toBeNull();
  });

  it("hides the finalist tile when the server reports none (owner data: finalist 0)", () => {
    render(<TrophyPanel data={{ ...campus, placements: { winner: 3, finalist: 0, honorable: 0 } }} onClose={() => {}} />);
    expect(screen.getAllByRole("button")).toHaveLength(3); // two tiles plus Close
    expect(screen.queryByRole("button", { name: /finalist/ })).toBeNull();
    expect(screen.queryByText(/and launches/)).toBeNull();
  });

  it("shows every entry, wins lit and listed first with their prizes", () => {
    render(<TrophyPanel data={campus} onClose={() => {}} />);
    expect(screen.getByRole("heading", { name: "Trophy case" })).toBeTruthy();
    const cards = screen.getAllByRole("article");
    expect(cards).toHaveLength(6);
    expect(cards[0]!.textContent).toMatch(/WINNER: (Blog Post Award, Top 10 Honorable Mention Projects|Design Award|Finalist)/);
    expect(cards.map((c) => c.getAttribute("data-item-id")).slice(0, 3).sort()).toEqual(["devpost:blk", "devpost:fin", "devpost:split"]);
    expect(cards.slice(0, 3).every((c) => /WINNER/.test(c.textContent ?? ""))).toBe(true);
    expect(cards.slice(3).every((c) => /Entered/.test(c.textContent ?? ""))).toBe(true);
    expect(screen.getByText("BLK Exchange").closest("a")?.getAttribute("href")).toBe("https://devpost.com/software/blk");
  });

  it("links only through safeUrl", () => {
    render(<TrophyPanel data={campus} onClose={() => {}} />);
    expect(screen.getByText("Bad Link").closest("a")).toBeNull();
  });

  it("three stat tiles filter the list below them", () => {
    render(<TrophyPanel data={campus} onClose={() => {}} />);
    const tile = (name: RegExp) => screen.getByRole("button", { name });
    expect(tile(/entries/).getAttribute("aria-pressed")).toBe("true");
    expect(tile(/entries/).textContent).toContain("6");
    fireEvent.click(tile(/wins/));
    expect(tile(/wins/).getAttribute("aria-pressed")).toBe("true");
    expect(tile(/entries/).getAttribute("aria-pressed")).toBe("false");
    expect(screen.getAllByRole("article")).toHaveLength(3);
    fireEvent.click(tile(/finalist or honorable mention/));
    expect(screen.getAllByRole("article")).toHaveLength(2);
    expect(screen.queryByText("Plain A")).toBeNull();
    fireEvent.click(tile(/entries/));
    expect(screen.getAllByRole("article")).toHaveLength(6);
  });
});

describe("Registrar (B5, N3)", () => {
  it("shows the degree, credits and the course catalog with counts by building", () => {
    render(<RegistrarPanel data={campus} onClose={() => {}} />);
    expect(screen.getByText("Bachelor of Arts in Agents and Radio")).toBeTruthy();
    expect(screen.getByText(/2 courses, 6 credits/)).toBeTruthy();
    const mcp = screen.getByText("MCP 301").closest("article")!;
    expect(within(mcp).getByText("Agent protocols")).toBeTruthy();
    expect(within(mcp).getByText("4 credits")).toBeTruthy();
    expect(within(mcp).getByText("5 readings")).toBeTruthy();
    expect(within(mcp).getByText("3 lectures")).toBeTruthy();
    expect(within(mcp).getByText("2 lab projects")).toBeTruthy();
    expect(within(screen.getByText("LLM 210").closest("article")!).queryByText(/lectures/)).toBeNull();
  });

  it("says plainly when no degree has been granted", () => {
    render(<RegistrarPanel data={{ ...campus, degree: null, committee: [] }} onClose={() => {}} />);
    expect(screen.getByText(/No degree has been granted yet/)).toBeTruthy();
  });

  it("Issue transcript asks the station and opens /t/<pageId>", async () => {
    api.askTranscript.mockResolvedValue({ data: { pageId: "p9", openui: "", spoken: "", building: null, receipts: [], fromStacks: false } });
    render(<RegistrarPanel data={campus} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Issue transcript" }));
    await waitFor(() => expect(route.openTranscript).toHaveBeenCalledWith("p9"));
    expect(api.askTranscript).toHaveBeenCalledWith("owner");
    expect(api.ask).not.toHaveBeenCalled();
  });

  it("the request box posts the typed question to /api/ask", async () => {
    api.ask.mockResolvedValue({ data: { pageId: "p10", openui: "", spoken: "", building: null, receipts: [], fromStacks: false } });
    render(<RegistrarPanel data={campus} onClose={() => {}} />);
    const box = screen.getByRole("textbox", { name: /request a transcript/i });
    fireEvent.change(box, { target: { value: "only my shipped work" } });
    fireEvent.click(screen.getByRole("button", { name: "Request" }));
    await waitFor(() => expect(route.openTranscript).toHaveBeenCalledWith("p10"));
    expect(api.ask).toHaveBeenCalledWith("owner", "only my shipped work");
  });

  it("a failed request shows the readable error and does not navigate", async () => {
    api.askTranscript.mockResolvedValue({ error: "The registrar's office can't be reached right now." });
    render(<RegistrarPanel data={campus} onClose={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Issue transcript" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/registrar's office/);
    expect(route.openTranscript).not.toHaveBeenCalled();
  });

  it("the growth strip lists every migration in order with items added, and the count", () => {
    render(<RegistrarPanel data={campus} onClose={() => {}} />);
    expect(screen.getByText(/3 migrations built this campus/)).toBeTruthy();
    const rows = within(screen.getByRole("list", { name: /migrations/i })).getAllByRole("listitem");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("20261214180000_repos"),
      expect.stringContaining("20261214181000_stars"),
      expect.stringContaining("20261214182000_talks"),
    ]);
    expect(rows[0].textContent).toContain("+12 items");
    expect(rows[1].textContent).toContain("+340 items");
    expect(rows[2].textContent).toContain("+0 items");
  });
});

describe("Transcript (N1, N2, N6, K5)", () => {
  const view = () => render(<TranscriptView page={page()} campus={campus} />);

  it("shows the seal, degree, stat tiles and course rows", () => {
    view();
    expect(screen.getByRole("img", { name: /seal/i }).getAttribute("src")).toBe("/og-assets/seal.png");
    expect(screen.getByRole("heading", { name: "Bachelor of Arts in Agents and Radio" })).toBeTruthy();
    expect(screen.getByText("Granted magna cum laude, with 2 courses.")).toBeTruthy();
    expect(screen.getByText("MCP 301")).toBeTruthy();
    expect(screen.getByText("Models in practice")).toBeTruthy();
    const tiles = screen.getByRole("list", { name: "Totals" });
    expect(tiles.textContent).toContain("2courses");
    expect(tiles.textContent).toContain("6credits");
    expect(tiles.textContent).toContain("3projects shipped");
    expect(tiles.textContent).toContain("3hackathon wins");
  });

  it("renders the generated page and its receipt cards under it", () => {
    view();
    expect(screen.getByText("Two courses in 2026.")).toBeTruthy();
    expect(screen.getByLabelText("Receipts").textContent).toContain("claude-sonnet-5-5");
  });

  it("copy-link failure tells the reader instead of staying silent", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    view();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    expect(screen.getByRole("status").textContent).toMatch(/Couldn't copy/);
  });

  it("colophon states only what is true about keys", () => {
    view();
    const t = screen.getByRole("region", { name: "Colophon" }).textContent ?? "";
    expect(t).toMatch(/Model calls go through Netlify AI Gateway/);
    expect(t).toMatch(/live voice session connects directly to OpenAI with a short-lived key minted by the server/);
    expect(t).toMatch(/No API keys in this codebase/);
    expect(t).not.toMatch(/Every model call/); // the voice is a model call that skips the gateway
    expect(t).toMatch(/developer token/);
    expect(t).not.toMatch(/All of it went through/);
  });

  it("colophon: cost, providers, calls and no API keys", () => {
    view();
    const c = screen.getByRole("region", { name: "Colophon" });
    expect(c.textContent).toContain("$4.26");
    expect(c.textContent).toMatch(/4 providers/);
    expect(c.textContent).toMatch(/311 gateway calls/);
    expect(c.textContent).toMatch(/no API keys in this codebase/i);
  });

  it("four examiner cards each carry report, vote and receipt", () => {
    view();
    const cards = within(screen.getByRole("region", { name: "Thesis Committee" })).getAllByRole("article");
    expect(cards).toHaveLength(4);
    const text = cards.map((c) => c.textContent ?? "");
    expect(text[0]).toContain("Chair");
    expect(text[0]).toContain("Chair report text.");
    expect(text[0]).toContain("magna cum laude");
    expect(text[0]).toMatch(/via Netlify AI Gateway/);
    expect(text[0]).toContain("anthropic");
    expect(text[0]).toContain("claude-sonnet-5-5");
    expect(text[0]).toContain("1,234 in, 567 out");
    expect(text[0]).toContain("$0.0123");
    expect(text[1]).not.toContain(" in, ");
    expect(text[1]).toContain("Professor of Craft");
    expect(text[2]).toContain("Professor of Curiosity");
    expect(text[3]).toContain("Outside examiner");
    expect(text[3]).toContain("deepseek/deepseek-v4-flash");
  });

  it("the tally matches the votes", () => {
    expect(voteTally(seats)).toEqual({ "cum laude": 1, "magna cum laude": 2, "summa cum laude": 1 });
    view();
    expect(screen.getByText(/Tally: 1 summa cum laude, 2 magna cum laude, 1 cum laude/)).toBeTruthy();
  });

  it("with three seats it shows three cards and a matching tally", () => {
    render(<TranscriptView page={page()} campus={{ ...campus, committee: seats.slice(0, 3) }} />);
    expect(within(screen.getByRole("region", { name: "Thesis Committee" })).getAllByRole("article")).toHaveLength(3);
    expect(screen.getByText(/Tally: 1 summa cum laude, 2 magna cum laude, 0 cum laude/)).toBeTruthy();
  });

  it("offers Copy link and Visit the campus", () => {
    view();
    expect(screen.getByRole("button", { name: "Copy link" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Visit the campus" }).getAttribute("href")).toBe("/");
  });

  it("Copy link copies the page's own address", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    view();
    await act(async () => void fireEvent.click(screen.getByRole("button", { name: "Copy link" })));
    expect(writeText).toHaveBeenCalledWith(location.href);
    expect(screen.getByText("Link copied")).toBeTruthy();
  });
});

describe("shared transcript route", () => {
  it("fetches the page and its campus and draws the transcript, not the campus", async () => {
    api.getPage.mockResolvedValue({ data: page({ id: "abc", campusId: "owner" }) });
    api.getCampus.mockResolvedValue({ data: campus });
    render(<SharedTranscript pageId="abc" />);
    expect(await screen.findByRole("heading", { name: "Bachelor of Arts in Agents and Radio" })).toBeTruthy();
    expect(api.getPage).toHaveBeenCalledWith("abc");
    expect(api.getCampus).toHaveBeenCalledWith("owner");
  });

  it("uses the campus the page names when it names one", async () => {
    api.getPage.mockResolvedValue({ data: page({ id: "abc", campusId: "v-123", campusName: "Ada Lovelace" }) });
    api.getCampus.mockResolvedValue({ data: campus });
    render(<SharedTranscript pageId="abc" />);
    expect(await screen.findByRole("heading", { name: "Ada Lovelace" })).toBeTruthy();
    expect(api.getCampus).toHaveBeenCalledWith("v-123");
  });

  it("a 404 for the page says the campus has expired and links to the owner's campus", async () => {
    api.getPage.mockResolvedValue({ error: "That one isn't on file.", status: 404 });
    render(<SharedTranscript pageId="gone" />);
    expect(await screen.findByRole("heading", { name: "This campus has expired" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Visit the campus" }).getAttribute("href")).toBe("/");
    expect(api.getCampus).not.toHaveBeenCalled();
  });

  it("a 404 for the visitor campus (expired after 7 days) says so instead of a broken page", async () => {
    api.getPage.mockResolvedValue({ data: page({ campusId: "v-9", campusName: "Ada" }) });
    api.getCampus.mockResolvedValue({ error: "That one isn't on file.", status: 404 });
    render(<SharedTranscript pageId="abc" />);
    expect(await screen.findByRole("heading", { name: "This campus has expired" })).toBeTruthy();
  });

  it("names the campus from the page, never a hardcoded owner name", async () => {
    api.getPage.mockResolvedValue({ data: page({ campusId: "owner", campusName: "Someone Else" }) });
    api.getCampus.mockResolvedValue({ data: campus });
    render(<SharedTranscript pageId="abc" />);
    expect(await screen.findByRole("heading", { name: "Someone Else" })).toBeTruthy();
    expect(screen.queryByText("Tarik Moody")).toBeNull();
  });

  it("a missing page says so and offers the campus", async () => {
    api.getPage.mockResolvedValue({ error: "The registrar's office can't be reached right now." });
    render(<SharedTranscript pageId="nope" />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/registrar's office/);
    expect(screen.getByRole("link", { name: "Visit the campus" })).toBeTruthy();
  });
});

describe("the council sits directly under the degree card", () => {
  it("names the models and providers from the payload, before the transcript box", () => {
    render(<RegistrarPanel data={campus} onClose={() => {}} />);
    const region = screen.getByRole("region", { name: "Thesis Committee" });
    expect(region.textContent).toContain("Four AI models from four providers, via the Netlify AI Gateway, vote on the degree");
    expect(within(region).getAllByRole("article")).toHaveLength(4);
    expect(region.textContent).toContain("deepseek/deepseek-v4-flash");
    const degree = screen.getByRole("region", { name: "Degree" });
    const box = screen.getByRole("textbox", { name: /request a transcript/i });
    expect(degree.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(region.compareDocumentPosition(box) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
