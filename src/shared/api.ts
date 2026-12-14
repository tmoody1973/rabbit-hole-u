import { useEffect, useState } from "react";
import type { BuildingId, CommitteeSeat, Course, CrateTrack, Item, Receipt, Wrapped } from "./types";

export type Result<T> = { data: T } | { error: string };

export interface AskResponse {
  pageId: string;
  openui: string;
  spoken: string;
  building: BuildingId | null;
  receipts: Receipt[];
  fromStacks: boolean;
}
export interface PageResponse {
  id: string;
  kind: string;
  question: string;
  openui: string;
  receipts: Receipt[];
}
export interface EnrollResponse {
  campusId: string;
  status: string;
}
export interface EnrollStatus {
  status: string;
  step: "repos" | "stars" | "courses" | "transcript" | "done";
  error?: "unknown_user" | "no_2026_activity" | "queued";
  retryInSec?: number;
}
export interface CampusPayload {
  buildings: Record<BuildingId, { count: number; latest: { title: string; happenedAt: string } | null; items: Item[]; firstMonth: number | null; byMonth: number[] }>;
  courses: Course[];
  coursesByBuilding: Record<string, Record<BuildingId, number>>;
  trails: Record<string, { n: number; itemId: string; building: BuildingId; title: string; date: string }[]>;
  paLines: { building: BuildingId; text: string }[];
  wrapped: Wrapped;
  crate: CrateTrack[];
  pairs: { purchase: Item; track: Item; days: number }[];
  countdown: { rank: number; itemId: string; score: number; line: string; previewUrl: string | null }[];
  colophon: { costUsd: number; providers: number; calls: number };
  migrations: { count: number; list: { name: string; itemsAdded: number; appliedAt: string }[] };
  committee: CommitteeSeat[];
  degree: { title: string; citation: string } | null;
  requests: { top: { question: string; n: number }[]; last5: { question: string; at: string }[] };
  status: "ready" | "enrolling" | "error";
}

const DOWN = "The registrar's office can't be reached right now. Try again in a moment.";
const BROKEN = "Something went wrong on campus. Try again in a moment.";

async function call<T>(url: string, init?: RequestInit): Promise<Result<T>> {
  let res: Response;
  try {
    res = await fetch(url, init);
  } catch {
    return { error: DOWN };
  }
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    /* non-JSON error body */
  }
  if (!res.ok) {
    const msg = (body as { message?: unknown } | null)?.message;
    if (typeof msg === "string" && msg) return { error: msg };
    if (res.status === 404) return { error: "That one isn't on file." };
    return { error: BROKEN };
  }
  if (body === null) return { error: BROKEN };
  return { data: body as T };
}

const post = (body: unknown): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body),
});
const q = encodeURIComponent;

export const getCampus = (id: string) => call<CampusPayload>(`/api/campus?id=${q(id)}`);
export const ask = (campusId: string, question: string) =>
  call<AskResponse>("/api/ask", post({ campusId, question }));
export const getPage = (id: string) => call<PageResponse>(`/api/page?id=${q(id)}`);
export const enroll = (username: string) => call<EnrollResponse>("/api/enroll", post({ username }));
export const enrollStatus = (username: string) => call<EnrollStatus>(`/api/enroll?u=${q(username)}`);

export type RequestState<T> =
  | { status: "loading" }
  | { status: "error"; error: string }
  | { status: "data"; data: T };

/** Runs `fn` on mount and whenever `deps` change; ignores stale results. */
export function useRequest<T>(fn: () => Promise<Result<T>>, deps: unknown[] = []): RequestState<T> {
  const [state, setState] = useState<RequestState<T>>({ status: "loading" });
  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
    fn().then((r) => {
      if (live) setState("error" in r ? { status: "error", error: r.error } : { status: "data", data: r.data });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}

// ---- Task 21 (panels lane) additions: optional so the server payload stays assignable. ----
/** Audible listening stats (audible_stats.json): hours per month, Jan..Dec, and the 2026 total. */
export interface AudibleStats {
  totalHours: number;
  byMonth: number[];
}
export interface CampusPayload {
  /** Not yet served by /api/campus; the Library wing says so when absent. */
  audible?: AudibleStats;
}
// ---- end Task 21 additions ----

// ---- Task 23 (panels lane) additions: optional so the server payload stays assignable. ----
export interface PageResponse {
  /** Not yet served by /api/page; a shared transcript falls back to the owner campus without it. */
  campusId?: string;
  campusName?: string;
}
// ---- end Task 23 additions ----
