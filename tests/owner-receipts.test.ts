import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { freshDb } from "./helpers/pglite";

const PY = join(process.cwd(), ".venv/bin/python");
const BUILDER = join(process.cwd(), "ingest/build_migrations.py");
const jsonl = (rows: unknown[]) => rows.map((r) => JSON.stringify(r)).join("\n") + "\n";
const rcpt = (n: number) => ({ purpose: `derive-${n}`, provider: "anthropic", model: "claude-sonnet-5-5", tokensIn: n, tokensOut: n, ms: n, costUsd: 0.01 * n });

// Needs the local Python venv and the personal data folders, which are not in the public repo (decision 007).
describe.skipIf(!existsSync(PY))("owner derived migration and runtime receipts (T8-1)", () => {
  const root = mkdtempSync(join(tmpdir(), "owner-rcpt-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));

  it("re-applying a changed derived folder keeps a receipt /api/ask booked at runtime", async () => {
    const [norm, derived, mig] = ["norm", "derived", "mig"].map((d) => join(root, d));
    [norm, derived, mig].forEach((d) => mkdirSync(d));
    const src = join(process.cwd(), "netlify/database/migrations");
    for (const d of readdirSync(src)) if (!d.includes("_owner-")) cpSync(join(src, d), join(mig, d), { recursive: true });
    writeFileSync(join(norm, "devpost.jsonl"), jsonl([{
      id: "devpost:a", campus_id: "owner", source: "devpost", building: "trophy_case", title: "t", summary: null,
      url: "https://x", happened_at: "2026-01-02T00:00:00Z", meta: {},
    }]));
    writeFileSync(join(derived, "receipts.jsonl"), jsonl([rcpt(1), rcpt(2)]));
    const build = () => execFileSync(PY, [BUILDER, "--norm", norm, "--derived", derived, "--migrations", mig], { encoding: "utf8" });
    build();

    const db = await freshDb(mig, { includeOwner: true });
    const derivedSql = () => {
      const d = readdirSync(mig).filter((n) => n.includes("_owner-derived")).sort().at(-1)!;
      return readFileSync(join(mig, d, "migration.sql"), "utf8");
    };
    expect(derivedSql()).not.toMatch(/\b(begin|commit);/);
    // /api/ask books a receipt after go-live; the sequence must already be past the derived ids
    await db.query("insert into receipts (campus_id, purpose, provider, model, tokens_in, tokens_out, ms, cost_usd, page_id) values ('owner','compose','anthropic','claude-sonnet-5-5',1,1,1,0.1,'pg_x')");
    const runtimeId = (await db.query<{ id: number }>("select id from receipts where purpose = 'compose'")).rows[0].id;
    expect(runtimeId).toBeGreaterThan(2);

    // derive reruns with a new course: the derived hash changes, a new derived folder appears
    writeFileSync(join(derived, "courses.jsonl"), jsonl([{ code: "RHU 101", title: "T", blurb: "b", item_ids: ["devpost:a"], credits: 3 }]));
    build();
    await db.exec(derivedSql());

    const rows = (await db.query<{ purpose: string; id: number }>("select id, purpose from receipts order by id")).rows;
    expect(rows.map((r) => r.purpose)).toEqual(["derive-1", "derive-2", "compose"]);
    expect(rows[2].id).toBe(runtimeId);
    expect((await db.query("select 1 from courses")).rows).toHaveLength(1);
    await db.close();
  }, 60_000);
});
