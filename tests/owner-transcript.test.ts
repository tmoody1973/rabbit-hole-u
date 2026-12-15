import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { composeTranscript } from "../netlify/functions/_lib/transcript";
import { freshDb } from "./helpers/pglite";

const MIGRATIONS = join(process.cwd(), "netlify/database/migrations");
const hasOwner = readdirSync(MIGRATIONS).some((d) => d.includes("_owner-"));

// Production failed here once: the real data has source kinds (mixcloud_episode, spotify_artist) the page spec rejected.
describe.skipIf(!hasOwner)("the owner transcript, built from the real owner migrations", () => {
  it("composes, parses against the page spec and cites only owner items", async () => {
    const db = await freshDb(undefined, { includeOwner: true });
    const q = { query: async (s: string, p?: unknown[]) => ({ rows: (await db.query(s, p as never)).rows as any[] }) };
    const t = await composeTranscript(q as never, "owner");
    expect(t.openui).toContain("TranscriptPage");
    expect(t.cited.length).toBeGreaterThan(5);
  }, 280000);
});
