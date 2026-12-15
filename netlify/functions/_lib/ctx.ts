import { z } from "zod";
import type { Receipt } from "../../../src/shared/types";
import type { CallOpts } from "./gateway";

/** The slice of pg Pool / PGlite we use: both return `{ rows }`. */
export interface Db {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

/** One model call with the campus and receipt recording already bound (see ask.ts). */
export type Call = (o: Omit<CallOpts, "campusId">) => Promise<{ text: string; receipt: Receipt }>;

export interface Ctx {
  db: Db;
  call: Call;
  campusId: string;
}

/** Display name of the owner campus; visitor campuses are named by their stored username. */
export const OWNER_NAME = "Tarik Moody";

export const AUTHOR = { provider: "anthropic", model: "claude-sonnet-5-5" } as const;
// Different provider from the author on purpose: the examiner is a second pair of eyes.
export const FAST = { provider: "gemini", model: "gemini-3.8-flash" } as const;

/** Parses a model's JSON reply (tolerating a code fence) and validates it; null when it is not usable. */
export function jsonOf<T>(text: string, schema: z.ZodType<T>): T | null {
  const body = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    const r = schema.safeParse(JSON.parse(body));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

/** Control characters except \n and \t. NUL makes Postgres reject a text parameter, so user text is cleaned before it can reach a query. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g;
export const stripControl = (s: string) => s.replace(CONTROL, "");
export const hasControl = (s: string) => stripControl(s) !== s;
