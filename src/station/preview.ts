// Where a 30-second Apple Music preview comes from (Review Focus 4): the URL stored at ingest, else a MusicKit
// catalog lookup (needs the music token), else a link to search Apple Music. Never throws.
import { safeMediaUrl } from "../openui/safeUrl";

export interface PreviewTrack {
  previewUrl: string | null;
  artist: string;
  title: string;
}
export type Resolved = { url: string } | { searchUrl: string };
export interface PreviewDeps {
  /** The MusicKit developer token, or null when /api/music-token is not configured. */
  fetchToken(): Promise<string | null>;
  /** First catalog song's preview URL for a search term, or null. */
  lookup(token: string, term: string): Promise<string | null>;
}

/** "Artist Title", without saying the artist twice when the title already starts with it ("Artist - Title"). */
export const termFor = (t: Pick<PreviewTrack, "artist" | "title">): string => {
  const a = t.artist.trim();
  const ti = t.title.trim();
  return a && ti.toLowerCase().startsWith(a.toLowerCase()) ? ti : `${a} ${ti}`.trim();
};
export const searchUrl = (t: Pick<PreviewTrack, "artist" | "title">) => `https://music.apple.com/us/search?term=${encodeURIComponent(termFor(t))}`;

/** How long the token fetch, the MusicKit script and a lookup may each take before the search link stands in. */
export const TIMEOUT_MS = 8000;
const withTimeout = <T,>(p: Promise<T>, ms = TIMEOUT_MS): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });

const MUSICKIT = "https://js-cdn.music.apple.com/musickit/v3/musickit.js";
const APP = { name: "Rabbit Hole U", build: "1" };

interface MusicKitGlobal {
  configure(c: { developerToken: string; app: { name: string; build: string } }): Promise<MusicKitInstance>;
}
interface MusicKitInstance {
  api: { music(path: string, q: Record<string, unknown>): Promise<{ data: { results?: { songs?: { data?: { attributes?: { previews?: { url?: string }[] } }[] } } } }> };
}
declare global {
  interface Window { MusicKit?: MusicKitGlobal }
}

let kit: Promise<MusicKitInstance> | null = null;
export const resetMusicKitForTests = () => {
  kit = null;
};
/** Loads MusicKit JS v3 once (8 s at most) and configures it with the developer token. */
function musicKit(token: string): Promise<MusicKitInstance> {
  if (kit) return kit;
  const load = new Promise<MusicKitGlobal>((resolve, reject) => {
    if (window.MusicKit) return resolve(window.MusicKit);
    document.addEventListener("musickitloaded", () => (window.MusicKit ? resolve(window.MusicKit) : reject(new Error("no MusicKit"))), { once: true });
    const s = document.createElement("script");
    s.src = MUSICKIT;
    s.async = true;
    s.onerror = () => reject(new Error("MusicKit failed to load"));
    document.head.appendChild(s);
  });
  const mine = withTimeout(load).then((mk) => mk.configure({ developerToken: token, app: APP }));
  kit = mine;
  mine.catch(() => {
    if (kit === mine) kit = null; // a failed or stalled load may be retried
    document.head.querySelectorAll(`script[src="${MUSICKIT}"]`).forEach((n) => n.remove());
  });
  return mine;
}

export const defaultDeps: PreviewDeps = {
  async fetchToken() {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch("/api/music-token", { signal: ctl.signal });
    } finally {
      clearTimeout(timer);
    }
    if (!res.ok) return null; // 503: APPLE_MUSIC_* is not set, a clean "not configured"
    const body = (await res.json()) as { token?: unknown };
    return typeof body.token === "string" ? body.token : null;
  },
  async lookup(token, term) {
    const music = await musicKit(token);
    const r = await music.api.music("/v1/catalog/us/search", { term, types: ["songs"], limit: 1 });
    return r.data.results?.songs?.data?.[0]?.attributes?.previews?.[0]?.url ?? null;
  },
};

const cache = new Map<string, Resolved>();
export const clearPreviewCache = () => cache.clear();

export async function resolvePreview(track: PreviewTrack, deps: PreviewDeps = defaultDeps): Promise<Resolved> {
  const stored = safeMediaUrl(track.previewUrl);
  if (stored) return { url: stored };
  const key = termFor(track);
  const hit = cache.get(key);
  if (hit) return hit;
  const fallback: Resolved = { searchUrl: searchUrl(track) };
  try {
    const token = await withTimeout(deps.fetchToken());
    const found = token ? safeMediaUrl(await withTimeout(deps.lookup(token, key))) : undefined;
    const out: Resolved = found ? { url: found } : fallback;
    cache.set(key, out); // a clean answer, including "no match" and "not configured", is remembered
    return out;
  } catch {
    return fallback; // offline, stalled or rejected: show the link now, try again on the next press
  }
}
