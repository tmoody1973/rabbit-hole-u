import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";

const MIGRATIONS = join(process.cwd(), "netlify/database/migrations");

/**
 * In-memory Postgres with pgvector and the schema migrations applied in name order.
 * Owner data migrations (folders containing `_owner-`) are skipped unless `includeOwner` is set.
 */
export async function freshDb(
  migrations: string = MIGRATIONS,
  opts: { includeOwner?: boolean } = {},
): Promise<PGlite> {
  const db = new PGlite({ extensions: { vector } });
  const dirs = readdirSync(migrations, { withFileTypes: true })
    .filter((d) => d.isDirectory() && (opts.includeOwner || !d.name.includes("_owner-")))
    .map((d) => d.name)
    .sort();
  for (const dir of dirs) {
    await db.exec(readFileSync(join(migrations, dir, "migration.sql"), "utf8"));
  }
  return db;
}
