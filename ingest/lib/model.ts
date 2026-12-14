// Shared plumbing for the derive step: spend cap, retrying gateway calls, receipts file, per-item cache.
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { callModel, type CallOpts } from "../../netlify/functions/_lib/gateway";
import type { Receipt } from "../../src/shared/types";

export const CAMPUS = "owner";
export const ROLES = {
  tag: { provider: "gemini", model: "gemini-3.8-flash" },
  prose: { provider: "anthropic", model: "claude-sonnet-5-5" },
} as const;

export const sha = (x: unknown) => createHash("sha1").update(typeof x === "string" ? x : JSON.stringify(x)).digest("hex").slice(0, 16);
export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type CallFn = (o: CallOpts, deps: { record: (r: Receipt & { campusId: string }) => Promise<void> }) => Promise<{ text: string; receipt: Receipt }>;
export type Call = (o: Omit<CallOpts, "campusId">) => Promise<{ text: string; receipt: Receipt }>;

export interface Spend { call: Call; total: () => number }

/** Wraps callModel: receipts go to a jsonl file, rate limits are retried, a run that passes the cap aborts. */
export function makeSpend(receiptsFile: string, cap = 5, callFn: CallFn = callModel, wait = sleep, maxSleepMs = Infinity): Spend {
  let total = 0;
  let slept = 0; // total backoff so far: a visitor run gives up rather than sleep past its budget
  const record = async (r: Receipt & { campusId: string }) => { appendFileSync(receiptsFile, JSON.stringify(r) + "\n"); };
  const call: Call = async (o) => {
    for (let attempt = 1; ; attempt++) {
      if (total > cap) throw new Error(`Spend cap $${cap.toFixed(2)} exceeded ($${total.toFixed(4)}). Aborting; cached work is kept.`);
      try {
        const res = await callFn({ ...o, campusId: CAMPUS }, { record });
        total += res.receipt.costUsd;
        if (total > cap) throw new Error(`Spend cap $${cap.toFixed(2)} exceeded ($${total.toFixed(4)}). Aborting; cached work is kept.`);
        return res;
      } catch (e) {
        const msg = String((e as Error)?.message ?? e);
        if (msg.startsWith("Spend cap") || attempt >= 5 || !/429|rate|overload|503|529|timeout|ECONNRESET/i.test(msg)) throw e;
        const delay = 15_000 * attempt;
        if (slept + delay > maxSleepMs) throw e;
        slept += delay;
        await wait(delay);
      }
    }
  };
  return { call, total: () => total };
}

export function parseJson<T = unknown>(text: string): T {
  const t = text.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/, "").trim();
  const start = t.search(/[{[]/);
  const end = Math.max(t.lastIndexOf("}"), t.lastIndexOf("]"));
  return JSON.parse(start >= 0 && end > start ? t.slice(start, end + 1) : t) as T;
}

/** Every number written in the text must be one the facts allow (commas stripped). */
export function numbersOk(text: string, allowed: Iterable<number>): boolean {
  const ok = new Set([...allowed, 2026]);
  return (text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []).every((n) => ok.has(Number(n.replace(/,/g, ""))));
}

export class Cache {
  private maps = new Map<string, Record<string, { h: string; v: unknown }>>();
  constructor(private dir: string) { mkdirSync(dir, { recursive: true }); }
  private load(stage: string) {
    let m = this.maps.get(stage);
    if (!m) {
      const f = join(this.dir, `${stage}.json`);
      m = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : {};
      this.maps.set(stage, m!);
    }
    return m!;
  }
  get<T>(stage: string, key: string, hash: string): T | undefined {
    const e = this.load(stage)[key];
    return e && e.h === hash ? (e.v as T) : undefined;
  }
  set(stage: string, key: string, hash: string, v: unknown) { this.load(stage)[key] = { h: hash, v }; }
  flush() { for (const [s, m] of this.maps) writeFileSync(join(this.dir, `${s}.json`), JSON.stringify(m)); }
}

export async function pool<T>(items: T[], n: number, fn: (x: T, i: number) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; await fn(items[i], i); }
  }));
}
