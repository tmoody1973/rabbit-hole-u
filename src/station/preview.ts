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

export const searchUrl = (t: Pick<PreviewTrack, "artist" | "title">) =>
  `https://music.apple.com/us/search?term=${encodeURIComponent(`${t.artist} ${t.title}`.trim())}`;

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
/** Loads MusicKit JS v3 once and configures it with the developer token. */
function musicKit(token: string): Promise<MusicKitInstance> {
  kit ??= new Promise<MusicKitGlobal>((resolve, reject) => {
    if (window.MusicKit) return resolve(window.MusicKit);
    document.addEventListener("musickitloaded", () => (window.MusicKit ? resolve(window.MusicKit) : reject(new Error("no MusicKit"))), { once: true });
    const s = document.createElement("script");
    s.src = MUSICKIT;
    s.async = true;
    s.onerror = () => reject(new Error("MusicKit failed to load"));
    document.head.appendChild(s);
  }).then((mk) => mk.configure({ developerToken: token, app: APP }));
  kit.catch(() => (kit = null)); // a failed load may be retried
  return kit;
}

export const defaultDeps: PreviewDeps = {
  async fetchToken() {
    const res = await fetch("/api/music-token");
    if (!res.ok) return null;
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
  const key = `${track.artist}\u0001${track.title}`;
  const hit = cache.get(key);
  if (hit) return hit;
  let out: Resolved = { searchUrl: searchUrl(track) };
  try {
    const token = await deps.fetchToken();
    const found = token ? safeMediaUrl(await deps.lookup(token, `${track.artist} ${track.title}`.trim())) : undefined;
    if (found) out = { url: found };
  } catch {
    /* not configured, offline or no match: the search link below is the answer */
  }
  cache.set(key, out);
  return out;
}
