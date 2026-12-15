// @vitest-environment jsdom
import { readdirSync } from "node:fs";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { HowItsBuilt } from "../../src/panels/HowItsBuilt";
import { AboutPanel } from "../../src/panels/AboutPanel";
import { AUTHOR, FAST } from "../../netlify/functions/_lib/ctx";
import { SEATS } from "../../ingest/lib/committee";

afterEach(cleanup);
const text = () => document.body.textContent ?? "";

describe("How it's built", () => {
  it("is a section of the About panel with one card per primitive plus the rule", () => {
    render(<AboutPanel onClose={() => {}} />);
    expect(screen.getByRole("region", { name: "How it's built" })).toBeTruthy();
    expect(document.querySelectorAll("[data-primitive]")).toHaveLength(6);
  });
  it("names the real model ids", () => {
    render(<HowItsBuilt />);
    for (const m of [AUTHOR.model, FAST.model, ...SEATS.map((s) => s.model)]) expect(text()).toContain(m);
  });
  it("lists exactly the functions and edge functions in the repo", () => {
    render(<HowItsBuilt />);
    const fns = readdirSync("netlify/functions").filter((f) => f.endsWith(".ts")).map((f) => f.replace(".ts", ""));
    expect(fns).toHaveLength(8);
    for (const f of fns) expect(text()).toContain(f);
    expect(readdirSync("netlify/edge-functions")).toHaveLength(2);
  });
  it("has no em or en dashes", () => {
    render(<HowItsBuilt />);
    expect(text()).not.toMatch(/[–—]/);
  });
});
