// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeCampus } from "../helpers/campus";
import type { CommitteeSeat } from "../../src/shared/types";

const campusProps = vi.fn();
vi.mock("../../src/scene/Campus", () => ({
  Campus: (p: { committee?: CommitteeSeat[] }) => {
    campusProps(p);
    return <div data-testid="campus" />;
  },
}));

import { App } from "../../src/App";

const seat = (n: number): CommitteeSeat => ({ seat: `s${n}`, provider: "anthropic", model: "m", report: "r", vote: "cum laude" });
const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body });

let urls: string[] = [];
const route = (handlers: Record<string, unknown>) =>
  vi.stubGlobal("fetch", vi.fn(async (u: string) => {
    urls.push(u);
    const key = Object.keys(handlers).find((k) => u.startsWith(k));
    return key ? json(handlers[key]) : json({}, 404);
  }));

beforeEach(() => {
  urls = [];
  campusProps.mockClear();
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  history.pushState({}, "", "/");
});

describe("/t/<id> shared link (review 7)", () => {
  it("asks for the page, then that page's campus, and never loads the owner campus or the 3D scene", async () => {
    history.pushState({}, "", "/t/abc123");
    route({
      "/api/page": { id: "abc123", kind: "transcript", question: "q", openui: `root = TranscriptPage("T", "a", [])`, receipts: [], campusId: "v-7", campusName: "Ada" },
      "/api/campus": makeCampus(),
    });
    render(<App />);
    await screen.findByRole("heading", { name: "Ada" });
    expect(urls).toEqual(["/api/page?id=abc123", "/api/campus?id=v-7"]);
    expect(campusProps).not.toHaveBeenCalled();
  });
});

describe("the committee is seated only once a degree is granted (review test gap)", () => {
  it("passes the four seats to the scene when the campus has a degree", async () => {
    route({ "/api/campus": makeCampus({ degree: { title: "BA", citation: "c" }, committee: [1, 2, 3, 4].map(seat) }) });
    render(<App />);
    await waitFor(() => expect(campusProps.mock.calls.some(([p]) => p.committee?.length === 4)).toBe(true));
  });

  it("passes no committee while the degree is withheld", async () => {
    route({ "/api/campus": makeCampus({ degree: null, committee: [1, 2, 3, 4].map(seat) }) });
    render(<App />);
    await waitFor(() => expect(urls).toContain("/api/campus?id=owner"));
    await new Promise((r) => setTimeout(r, 20));
    expect(campusProps.mock.calls.every(([p]) => p.committee === undefined)).toBe(true);
  });
});
