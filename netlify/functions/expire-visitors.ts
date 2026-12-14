import type { Config } from "@netlify/functions";
import { expireVisitors } from "./_lib/visitor";

export const config: Config = { schedule: "@daily" };

export default async (): Promise<void> => {
  const { getDatabase } = await import("@netlify/database");
  const n = await expireVisitors(getDatabase().pool);
  console.log(`expired ${n} visitor campuses`);
};
