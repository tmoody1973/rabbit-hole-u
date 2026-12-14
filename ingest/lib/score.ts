// Pure helpers for the derive step: shelf splitting, countdown scoring, purchase-to-airplay pairing.

export interface Shelf { shelf: string; ids: string[] }

function chunk<T>(xs: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += size) out.push(xs.slice(i, i + size));
  return out;
}

function group(stars: { id: string; tags: string[] }[], key: (s: { id: string; tags: string[] }) => string): Map<string, string[]> {
  const m = new Map<string, string[]>();
  for (const s of stars) m.set(key(s), [...(m.get(key(s)) ?? []), s.id]);
  return m;
}

/** One shelf per primary tag; a shelf over cap * total splits by second tag, then into numbered parts. */
export function splitShelves(stars: { id: string; tags: string[] }[], cap = 0.25): Shelf[] {
  const limit = Math.max(1, Math.floor(stars.length * cap));
  const byPrimary = group(stars, (s) => s.tags[0] ?? "unsorted");
  const out: Shelf[] = [];
  const emit = (name: string, ids: string[]) => {
    if (ids.length <= limit) return out.push({ shelf: name, ids });
    chunk(ids, limit).forEach((ids2, i) => out.push({ shelf: `${name} ${i + 1}`, ids: ids2 }));
  };
  for (const [name, ids] of byPrimary) {
    if (ids.length <= limit) { out.push({ shelf: name, ids }); continue; }
    const idSet = new Set(ids);
    const subset = stars.filter((s) => idSet.has(s.id));
    for (const [sub, subIds] of group(subset, (s) => s.tags[1] ?? "general")) emit(`${name}: ${sub}`, subIds);
  }
  return out;
}

export function scoreCountdown(
  tracks: { id: string; plays: number; bought: boolean; firstAired?: string }[],
): { id: string; score: number }[] {
  return tracks
    .map((t) => ({ id: t.id, score: t.plays + (t.bought ? 2 : 0), firstAired: t.firstAired ?? "9999" }))
    .sort((a, b) => b.score - a.score || a.firstAired.localeCompare(b.firstAired) || a.id.localeCompare(b.id))
    .slice(0, 10)
    .map(({ id, score }) => ({ id, score }));
}

const FEAT = /\s*[(\[]?\s*\b(?:feat|ft|featuring)\b\.?[^)\]]*[)\]]?/gi;
const SUFFIX = /\s*[(\[-]\s*(?:radio edit|edit|single version|album version|remaster(?:ed)?(?: \d{4})?|\d{4} remaster(?:ed)?|explicit|clean|extended(?: mix)?)\s*[)\]]?\s*$/gi;

export function normalize(s: string): string {
  return s
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(FEAT, "")
    .replace(SUFFIX, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Artist keys: the full normalized name plus its first member ("A & B", "A, B", "A x B" all key on A). */
function artistKeys(artist: string): string[] {
  const full = normalize(artist);
  const first = normalize(artist.split(/\s+(?:&|x|and)\s+|,\s*|\s+\/\s+/i)[0] ?? artist);
  return first && first !== full ? [full, first] : [full];
}

const DAY = 86_400_000;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to.slice(0, 10)) - Date.parse(from.slice(0, 10))) / DAY);

export function pairPurchases(
  purchases: { id: string; artist: string; title: string; date: string; precision?: "day" | "month" }[],
  tracks: { id: string; artist: string; title: string; firstAired: string }[],
): { purchaseId: string; trackId: string; days: number; datePrecision: "day" | "month" }[] {
  const index = new Map<string, (typeof tracks)[number]>();
  for (const t of tracks) for (const a of artistKeys(t.artist)) index.set(`${a}|${normalize(t.title)}`, index.get(`${a}|${normalize(t.title)}`) ?? t);
  const out: { purchaseId: string; trackId: string; days: number; datePrecision: "day" | "month" }[] = [];
  for (const p of purchases) {
    const title = normalize(p.title);
    const hit = artistKeys(p.artist).map((a) => index.get(`${a}|${title}`)).find(Boolean);
    if (hit) out.push({ purchaseId: p.id, trackId: hit.id, days: daysBetween(p.date, hit.firstAired), datePrecision: p.precision ?? "day" });
  }
  return out;
}
