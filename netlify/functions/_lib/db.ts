import { getDatabase } from "@netlify/database";

// getDatabase() throws on import outside Netlify (no database env), so tests must not import this file.
export const { sql } = getDatabase();
