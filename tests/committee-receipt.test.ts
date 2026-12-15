import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { campus } from "../netlify/functions/campus";
import { freshDb } from "./helpers/pglite";

let db: PGlite;
beforeAll(async () => {
  db = await freshDb();
  await db.query("insert into campuses (id, username, status) values ('v_a', 'ada', 'ready')");
  for (const id of ["owner", "v_a"]) {
    const { rows } = await db.query<any>(
      "insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd) values ($1,'x','openai','gpt-x',120,45,900,0.0123) returning id", [id]);
    await db.query("insert into committee values ($1,'craft','openai','gpt-x','r','magna cum laude',$2), ($1,'chair','anthropic','claude','r','summa cum laude',null)", [id, rows[0].id]);
  }
}, 60_000);

describe("committee seat receipts", () => {
  for (const id of ["owner", "v_a"]) {
    it(`${id}: seats carry numbers-only receipts, and a seat without one omits the key`, async () => {
      const c = (await campus(id, { db }))!;
      const craft = c.committee.find((s) => s.seat === "craft") as any;
      expect(craft.receipt).toEqual({ provider: "openai", model: "gpt-x", tokensIn: 120, tokensOut: 45, costUsd: 0.0123 });
      expect("receipt" in c.committee.find((s) => s.seat === "chair")!).toBe(false);
    });
  }
});
