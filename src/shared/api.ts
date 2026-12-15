import { useEffect, useState } from "react";
import type { BuildingId, CommitteeSeat, Course, CrateTrack, Item, Receipt, Wrapped } from "./types";

/** `status` is the HTTP status when the server answered (404 = not on file), absent when it could not be reached. */
export type Result<T> = { data: T } | { error: string; status?: number };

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
  /** "answer" or "transcript". */
  kind: string;
  question: string;
  openui: string;
  receipts: Receipt[];
  // The backend lane serves both (netlify/functions/page.ts on this branch predates it, so they are optional until the merge).
  /** The campus the page was written about: "owner" or a visitor campus id. */
  campusId?: string;
  /** Display name for that campus ("Tarik Moody", or the visitor's GitHub username). */
  campusName?: string;
}
export interface EnrollResponse {
  campusId: string;
  status: string;
}
export interface EnrollStatus {
  status: string;
  step: "repos" | "stars" | "courses" | "transcript" | "done";
  /** "failed" is what the server stores for any other failure (a pipeline error, or the background start was refused). */
  error?: "unknown_user" | "no_2026_activity" | "queued" | "failed";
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
  /** Devpost entries counted once by best placement (winner > finalist > honorable), from the prize text. */
  // Optional only until the backend lane merges (netlify/functions/_lib/campus-queries.ts here predates it); panels read it with `?? 0`.
  placements?: Placements;
  /** Audible listening stats (audible_stats.json); the Library wing says so when absent. */
  audible?: AudibleStats;
}
export interface Placements {
  winner: number;
  finalist: number;
  honorable: number;
}
/** Audible listening hours per month, Jan..Dec, and the 2026 total. */
export interface AudibleStats {
  totalHours: number;
  byMonth: number[];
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
    if (typeof msg === "string" && msg) return { error: msg, status: res.status };
    if (res.status === 404) return { error: "That one isn't on file.", status: 404 };
    return { error: BROKEN, status: res.status };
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
/** `scope` narrows retrieval to one source: "lectures" (YouTube in the lecture hall) or a source name such as "github_repo". */
export type AskScope =
  | "lectures" | "youtube" | "github_repo" | "github_star" | "devpost" | "audible"
  | "spotify_episode" | "spotify_track" | "own_podcast" | "apple_purchase" | "rhythm_lab";
export const ask = (campusId: string, question: string, scope?: AskScope) =>
  call<AskResponse>("/api/ask", post({ campusId, question, ...(scope ? { scope } : {}) }));
/** The campus's official transcript page, built from its own rows with no model call and cached. */
export const askTranscript = (campusId: string) => call<AskResponse>("/api/ask", post({ campusId, kind: "transcript" }));
export const getPage = (id: string) => call<PageResponse>(`/api/page?id=${q(id)}`);
export const enroll = (username: string) => call<EnrollResponse>("/api/enroll", post({ username }));
export const enrollStatus = (username: string) => call<EnrollStatus>(`/api/enroll?u=${q(username)}`);

export type RequestState<T> =
  | { status: "loading" }
  | { status: "error"; error: string; http?: number }
  | { status: "data"; data: T };

/** Runs `fn` on mount and whenever `deps` change; ignores stale results. */
export function useRequest<T>(fn: () => Promise<Result<T>>, deps: unknown[] = []): RequestState<T> {
  const [state, setState] = useState<RequestState<T>>({ status: "loading" });
  useEffect(() => {
    let live = true;
    setState({ status: "loading" });
    fn().then((r) => {
      if (live) setState("error" in r ? { status: "error", error: r.error, http: r.status } : { status: "data", data: r.data });
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return state;
}
