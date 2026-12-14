import { describe, expect, it, vi } from "vitest";
import { gateProse } from "../netlify/functions/_lib/gate";

const slop =
  "In today's fast-paced world, the Library stands as a testament to a rich tapestry of learning — truly a game-changer.";
const template = () => "Template line.";

describe("gateProse", () => {
  it("rewrites slop and returns the clean rewrite", async () => {
    const rewrite = vi.fn(async (_t: string, _p: string[]) => "The Library holds 936 stars from 2026.");
    const r = await gateProse(slop, { rewrite, template });
    expect(r.path).toBe("rewritten");
    expect(r.text).toBe("The Library holds 936 stars from 2026.");
    expect(r.score).toBeLessThanOrEqual(25);
    expect(rewrite.mock.calls[0][1].length).toBeGreaterThan(0);
  });

  it("falls back to the template when the rewrite still fails", async () => {
    const r = await gateProse(slop, { rewrite: async () => slop, template });
    expect(r).toMatchObject({ path: "template", text: "Template line." });
    expect(r.score).toBeLessThanOrEqual(25);
  });

  it("falls back to the template when the rewrite throws", async () => {
    const r = await gateProse(slop, {
      rewrite: async () => {
        throw new Error("gateway down");
      },
      template,
    });
    expect(r.path).toBe("template");
  });

  it("throws when the template itself fails the gate", async () => {
    await expect(
      gateProse(slop, { rewrite: async () => slop, template: () => "Bad template — with a dash." }),
    ).rejects.toThrow(/template fails the gate/);
  });

  it("passes a clean line untouched without calling rewrite", async () => {
    const rewrite = vi.fn(async () => "x");
    const r = await gateProse("The Library holds 936 stars from 2026.", { rewrite, template });
    expect(r.path).toBe("pass");
    expect(rewrite).not.toHaveBeenCalled();
  });

  it("fails a clean-scoring line that has an em or en dash", async () => {
    for (const dash of ["—", "–"]) {
      const r = await gateProse(`Ten books ${dash} all read in 2026.`, { rewrite: async () => "Ten books, all read in 2026.", template });
      expect(r.path).toBe("rewritten");
    }
    const hyphen = await gateProse("Ten books - all read in 2026.", { rewrite: async () => "x", template });
    expect(hyphen.path).toBe("pass");
  });
});
