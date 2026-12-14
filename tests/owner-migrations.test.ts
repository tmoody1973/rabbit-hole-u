import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDb } from "./helpers/pglite";

const OUT = join(process.cwd(), "ingest/out");
const NORM = join(OUT, "norm");
const DERIVED = join(OUT, "derived");
const PY = join(process.cwd(), ".venv/bin/python");
const BUILDER = join(process.cwd(), "ingest/build_migrations.py");

const lines = (f: string) =>
  readFileSync(f, "utf8").split("\n").filter((l) => l.trim()).length;
const build = (dir: string) =>
  execFileSync(PY, [BUILDER, "--migrations", dir], { encoding: "utf8" });

// ingest/out is gitignored; the suite runs where the local ingest and derive steps have run.
describe.skipIf(!existsSync(join(NORM, "rhythm_lab.jsonl")))("owner migrations", () => {
  let dir: string;
  let db: PGlite;
  let first: string;

  beforeAll(async () => {
    dir = mkdtempSync(join(tmpdir(), "owner-mig-"));
    const src = join(process.cwd(), "netlify/database/migrations");
    for (const d of readdirSync(src)) if (!d.includes("_owner-")) cpSync(join(src, d), join(dir, d), { recursive: true });
    first = build(dir);
    db = await freshDb(dir, { includeOwner: true });
  }, 120_000);

  afterAll(async () => {
    await db?.close();
    rmSync(dir, { recursive: true, force: true });
  });

  const count = async (sql: string) => Number((await db.query<{ n: number }>(sql)).rows[0].n);
  const sources = () =>
    readdirSync(NORM).filter((f) => f.endsWith(".jsonl") && f !== "airplays.jsonl" && !f.endsWith(".passages.jsonl"));
  const passageFiles = () => readdirSync(NORM).filter((f) => f.endsWith(".passages.jsonl"));

  it("items, passages and airplays equal the jsonl line counts", async () => {
    expect(await count("select count(*) n from items")).toBe(sources().reduce((n, f) => n + lines(join(NORM, f)), 0));
    expect(await count("select count(*) n from passages")).toBe(passageFiles().reduce((n, f) => n + lines(join(NORM, f)), 0));
    expect(await count("select count(*) n from airplays")).toBe(lines(join(NORM, "airplays.jsonl")));
  });

  it("derived tables match their files", async () => {
    expect(await count("select count(*) n from courses")).toBe(lines(join(DERIVED, "courses.jsonl")));
    expect(await count("select count(*) n from reading_lists")).toBe(
      readFileSync(join(DERIVED, "reading_lists.jsonl"), "utf8").split("\n").filter(Boolean)
        .reduce((n, l) => n + JSON.parse(l).item_ids.length, 0),
    );
    expect(await count("select count(*) n from pa_lines")).toBe(lines(join(DERIVED, "pa_lines.jsonl")));
    expect(await count("select count(*) n from receipts")).toBe(lines(join(DERIVED, "receipts.jsonl")));
    expect(await count("select count(*) n from committee where receipt_id is null")).toBe(0);
  });

  it("campus_migrations has one row per owner folder, with items_added summing to the item count", async () => {
    const owner = readdirSync(dir).filter((d) => d.includes("_owner-"));
    expect(await count("select count(*) n from campus_migrations")).toBe(owner.length);
    expect(await count("select sum(items_added) n from campus_migrations")).toBe(await count("select count(*) n from items"));
  });

  it("every item carries topics and Rhythm Lab tracks carry Apple previews", async () => {
    expect(await count("select count(*) n from items where meta->'topics' is null")).toBe(0);
    expect(await count("select count(*) n from items where source = 'rhythm_lab' and meta->'music'->>'preview_url' is not null")).toBeGreaterThan(0);
  });

  it("a rerun with no data change writes no new folder", () => {
    const before = readdirSync(dir).sort();
    build(dir);
    expect(readdirSync(dir).sort()).toEqual(before);
    expect(first).toMatch(/new migration folder/);
  });
});
