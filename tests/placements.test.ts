import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { campus } from "../netlify/functions/campus";
import { placementsOf } from "../netlify/functions/_lib/campus-queries";
import { freshDb } from "./helpers/pglite";

describe("placementsOf", () => {
  it("counts each Devpost entry once, by its best placement", () => {
    const m = (winner: boolean, prizes: string[]) => ({ source: "devpost", meta: { winner, prizes } });
    expect(placementsOf([
      m(true, ["Design Award"]), m(true, ["Fourth Place"]),
      m(true, ["Blog Post Award", "Top 10 Honorable Mention Projects"]), // a real award beats the honorable mention
      m(true, ["Honorable Mention"]), m(true, ["Finalist"]), m(false, []),
      { source: "youtube", meta: {} },
    ] as never)).toEqual({ winner: 3, finalist: 1, honorable: 1 });
  });
});

describe("campus payload", () => {
  let db: PGlite;
  beforeAll(async () => { db = await freshDb(); }, 60_000);
  it("exposes placements (zeros when empty)", async () => {
    expect((await campus("owner", { db }))!.placements).toEqual({ winner: 0, finalist: 0, honorable: 0 });
  });
});
