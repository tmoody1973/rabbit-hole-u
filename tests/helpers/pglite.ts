import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite/vector";

const MIGRATIONS = join(process.cwd(), "netlify/database/migrations");

/** In-memory Postgres with pgvector and every migration applied in name order. */
export async function freshDb(migrations: string = MIGRATIONS): Promise<PGlite> {
  const db = new PGlite({ extensions: { vector } });
  const dirs = readdirSync(migrations, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const dir of dirs) {
    await db.exec(readFileSync(join(migrations, dir, "migration.sql"), "utf8"));
  }
  return db;
}
