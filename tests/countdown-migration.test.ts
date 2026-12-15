import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb } from "./helpers/pglite";
import { loadCampus } from "../netlify/functions/_lib/campus-queries";

const SRC = join(process.cwd(), "netlify/database/migrations");
const NAME = "20261215050000_owner-countdown-new-releases";
// The top ten new 2026 releases, rank 1 first (ingest/countdown_new.ts).
const TEN = ["RLT02780", "RLT05493", "RLT06206", "RLT06211", "RLT07740", "RLT09016", "RLT09023", "RLT05526", "RLT09028", "RLT06320"].map((s) => `rhythm_lab:${s}`);
const OLD_ONE = "rhythm_lab:RLT00738"; // Cal Tjader, the old number one

// This migration holds personal data, so it is not in the public repo (decision 007); the test runs only where it exists.
describe.skipIf(!existsSync(join(SRC, NAME)))("corrective countdown migration on top of production", () => {
  let dir: string;
  let db: PGlite;
  let before: Record<string, number>;
  let runtimeReceipt: number;
  const TABLES = ["items", "courses", "committee", "pages", "pa_lines", "reading_lists", "passages", "airplays"];
  const count = async (t: string) => Number((await db.query<{ n: number }>(`select count(*)::int n from ${t}`)).rows[0].n);

  beforeAll(async () => {
    // production today: every applied migration, then a receipt /api/ask booked after go-live
    dir = mkdtempSync(join(tmpdir(), "countdown-mig-"));
    const all = readdirSync(SRC).sort();
    expect(all.at(-1)).toBe(NAME);
    for (const d of all) if (d !== NAME) cpSync(join(SRC, d), join(dir, d), { recursive: true });
    db = await freshDb(dir, { includeOwner: true });
    await db.query("insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd) values ('owner','compose','anthropic','m',1,1,1,0.1)");
    runtimeReceipt = (await db.query<{ id: number }>("select max(id)::int id from receipts")).rows[0].id;
    before = Object.fromEntries(await Promise.all(TABLES.map(async (t) => [t, await count(t)])));
    before.receipts = await count("receipts");
    await db.exec(readFileSync(join(SRC, NAME, "migration.sql"), "utf8")); // throws on any key or guard error
  }, 290_000);

  afterAll(async () => {
    await db?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  it("touches no other rows", async () => {
    for (const t of TABLES) expect(await count(t), t).toBe(before[t]);
    expect(await count("receipts")).toBe(before.receipts + 1); // the one gateway call that wrote the lines
    const ids = (await db.query<{ id: number }>("select id::int id from receipts where purpose = 'derive:countdown-new'")).rows.map((r) => r.id);
    expect(ids).toHaveLength(1);
    expect(ids[0]).toBeGreaterThan(runtimeReceipt);
  });

  it("ranks exactly ten new 2026 releases, 1..10, each with a preview", async () => {
    const rows = (await db.query<{ id: string; meta: any }>("select id, meta from items where campus_id = 'owner' and meta->'countdown' is not null")).rows;
    const ranked = rows.sort((a, b) => a.meta.countdown.rank - b.meta.countdown.rank);
    expect(ranked.map((r) => r.meta.countdown.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(ranked.map((r) => r.id)).toEqual(TEN);
    for (const r of ranked) {
      expect(r.meta.new_in_2026, r.id).toBe(true);
      expect(r.meta.music?.preview_url, r.id).toMatch(/^https:\/\//);
      expect([0, 2], r.id).toContain(r.meta.countdown.score - Number(r.meta.plays_2026)); // plays + purchase bonus
    }
    const scores = ranked.map((r) => r.meta.countdown.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
  });

  it("replaces every countdown line; lines cite their track and carry no dashes", async () => {
    const rows = (await db.query<{ id: string; ref: string; text: string }>("select id, ref, text from prose where campus_id = 'owner' and kind = 'countdown'")).rows;
    expect(rows).toHaveLength(12);
    for (const r of rows) expect(r.text, r.id).not.toMatch(/[—–]/);
    const byId = new Map(rows.map((r) => [r.id, r]));
    TEN.forEach((id, n) => expect(byId.get(`owner:countdown:rank-${n + 1}`)?.ref).toBe(id));
    expect(byId.get("owner:countdown:intro")?.text).toMatch(/new releases of 2026/);
    expect(rows.some((r) => r.ref === OLD_ONE || /Cal Tjader/.test(r.text))).toBe(false);
  });

  it("/api/campus serves the new ten in order", async () => {
    const c = await loadCampus(db, "owner");
    expect(c!.countdown.map((e) => e.itemId)).toEqual(TEN);
    for (const e of c!.countdown) {
      expect(e.line).toMatch(/^Number /);
      expect(e.previewUrl).toMatch(/^https:\/\//);
    }
    expect(c!.crate.filter((t) => TEN.includes(t.itemId)).every((t) => t.newIn2026)).toBe(true);
  });
});

it.skipIf(!existsSync(join(SRC, NAME)))("aborts before writing anything when the ten tracks are missing", async () => {
  const db = await freshDb(); // schema only, no owner data
  await expect(db.exec(readFileSync(join(SRC, NAME, "migration.sql"), "utf8"))).rejects.toThrow(/not all present/);
  expect((await db.query<{ n: number }>("select count(*)::int n from prose")).rows[0].n).toBe(0);
  await db.close();
}, 290_000);
