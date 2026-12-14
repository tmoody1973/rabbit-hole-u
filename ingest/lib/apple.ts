// Apple Music catalog lookups for music_matches: song id first, then ISRC, then artist + title search.
import { createPrivateKey, sign } from "node:crypto";
import { normalize } from "./score";
import { pool, sleep } from "./model";

export interface Match { id: string; previewUrl: string; artworkUrl: string | null; name: string; artist: string; url: string | null; isrc: string | null }
export type Lookup = Match | null;
export interface Track { id: string; artist: string; title: string; catalogId?: string | null; isrc?: string | null }

const b64 = (x: Buffer | string) => Buffer.from(x).toString("base64url");

/** MusicKit developer token: ES256 JWT, one hour. Reads the key from env, never logs it. */
export function developerToken(env = process.env): string {
  const { APPLE_MUSIC_KEY_ID: kid, APPLE_TEAM_ID: iss, APPLE_MUSIC_PRIVATE_KEY: raw } = env;
  if (!kid || !iss || !raw) throw new Error("APPLE_MUSIC_KEY_ID, APPLE_TEAM_ID and APPLE_MUSIC_PRIVATE_KEY must be set");
  const pem = raw.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n");
  const iat = Math.floor(Date.now() / 1000);
  const data = `${b64(JSON.stringify({ alg: "ES256", kid }))}.${b64(JSON.stringify({ iss, iat, exp: iat + 3600 }))}`;
  const sig = sign("sha256", Buffer.from(data), { key: createPrivateKey(pem), dsaEncoding: "ieee-p1363" });
  return `${data}.${b64(sig)}`;
}

interface Song { id: string; attributes?: { name?: string; artistName?: string; isrc?: string; url?: string; previews?: { url: string }[]; artwork?: { url: string } } }

export function toMatch(s: Song): Lookup {
  const a = s.attributes;
  const previewUrl = a?.previews?.[0]?.url;
  if (!a || !previewUrl) return null;
  return {
    id: s.id, previewUrl, name: a.name ?? "", artist: a.artistName ?? "", url: a.url ?? null, isrc: a.isrc ?? null,
    artworkUrl: a.artwork?.url ? a.artwork.url.replace("{w}", "300").replace("{h}", "300") : null,
  };
}

const primary = (artist: string) => normalize(artist.split(/\s+(?:&|x|and)\s+|,\s*|\s+\/\s+/i)[0] ?? artist);

/** Accept a search hit only when the title is equal and one artist name contains the other's primary artist. */
export function pickSearchHit(t: Track, songs: Song[]): Lookup {
  const title = normalize(t.title);
  const want = primary(t.artist);
  for (const s of songs) {
    const a = s.attributes;
    if (!a || normalize(a.name ?? "") !== title) continue;
    const got = normalize(a.artistName ?? "");
    if (got.includes(want) || normalize(t.artist).includes(primary(a.artistName ?? ""))) return toMatch(s);
  }
  return null;
}

const stripBrackets = (s: string) => s.replace(/[(\[][^)\]]*[)\]]/g, " ");

/** Looser second pass: same primary artist, candidate title starts with ours (bracketed extras ignored); remixes must stay remixes. */
export function pickLooseHit(t: Track, songs: Song[]): Lookup {
  const title = normalize(stripBrackets(t.title));
  if (!title) return null;
  const remix = /remix|rework|dub/i.test(t.title);
  for (const s of songs) {
    const a = s.attributes;
    if (!a || primary(a.artistName ?? "") !== primary(t.artist)) continue;
    const name = normalize(stripBrackets(a.name ?? ""));
    if ((name === title || name.startsWith(title + " ")) && (!remix || /remix|rework|dub/i.test(a.name ?? ""))) return toMatch(s);
  }
  return null;
}

export type Fetcher = (path: string) => Promise<{ status: number; json: () => Promise<any> }>;

export function makeFetcher(token: string, storefront = "us"): Fetcher {
  return (path) => fetch(`https://api.music.apple.com/v1/catalog/${storefront}/${path}`, { headers: { Authorization: `Bearer ${token}` } });
}

let succeeded = false;

async function get(f: Fetcher, path: string): Promise<any | null> {
  for (let attempt = 1; ; attempt++) {
    const r = await f(path);
    if (r.status === 404) return null;
    if (r.status === 200) { succeeded = true; return r.json(); }
    // Apple throttles bursts with 429 and, under load, sometimes 401/403; only a token that never worked is fatal.
    const fatal = (r.status === 401 || r.status === 403) && !succeeded && attempt >= 2;
    if (fatal || attempt >= 8) throw new Error(`Apple Music request failed (HTTP ${r.status})`);
    await sleep(3000 * attempt);
  }
}

export interface MatchRow { item_id: string; method: "catalog_id" | "isrc" | "search"; match: Match }

export async function matchTracks(
  tracks: Track[], f: Fetcher, cache: { get: (k: string) => Lookup | undefined; set: (k: string, v: Lookup) => void }, concurrency = 2,
): Promise<MatchRow[]> {
  const out = new Map<string, MatchRow>();
  const cached = async (key: string, run: () => Promise<Lookup>): Promise<Lookup> => {
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    const v = await run();
    cache.set(key, v);
    await sleep(250);
    return v;
  };
  await pool(tracks, concurrency, async (t) => {
    const tries: [MatchRow["method"], string, () => Promise<Lookup>][] = [];
    if (t.catalogId) tries.push(["catalog_id", `id:${t.catalogId}`, async () => toMatch((await get(f, `songs/${t.catalogId}`))?.data?.[0] ?? { id: "" })]);
    if (t.isrc) tries.push(["isrc", `isrc:${t.isrc}`, async () => toMatch((await get(f, `songs?filter[isrc]=${encodeURIComponent(t.isrc!)}`))?.data?.[0] ?? { id: "" })]);
    if (t.catalogId) { // the id may be an album id: match the title among that album's tracks
      tries.push(["catalog_id", `alb:${t.catalogId}:${normalize(t.title)}`, async () => pickSearchHit(t, (await get(f, `albums/${t.catalogId}/tracks`))?.data ?? [])]);
    }
    const term = `${t.artist} ${t.title}`.replace(/\s+/g, " ").trim();
    tries.push(["search", `q:${normalize(term)}`, async () => pickSearchHit(t, (await get(f, `search?types=songs&limit=5&term=${encodeURIComponent(term)}`))?.results?.songs?.data ?? [])]);
    const loose = `${t.artist.split(/\s+(?:&|x|and)\s+|,\s*/i)[0]} ${stripBrackets(t.title)}`.replace(/\s+/g, " ").trim();
    tries.push(["search", `s2:${normalize(loose)}`, async () => pickLooseHit(t, (await get(f, `search?types=songs&limit=10&term=${encodeURIComponent(loose)}`))?.results?.songs?.data ?? [])]);
    for (const [method, key, run] of tries) {
      const m = await cached(key, run);
      if (m) { out.set(t.id, { item_id: t.id, method, match: m }); return; }
    }
  });
  return tracks.flatMap((t) => (out.has(t.id) ? [out.get(t.id)!] : []));
}
