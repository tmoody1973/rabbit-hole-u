import { getDatabase } from "@netlify/database";

// getDatabase() is lazy about connecting, so importing this is safe in tests.
export const { sql } = getDatabase();
