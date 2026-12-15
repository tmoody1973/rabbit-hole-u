import type { AskScope } from "../shared/api";
import type { Item } from "../shared/types";

/** Source values the payload carries that the shared union does not list yet. */
export const isSource = (i: Item, ...s: string[]) => s.includes(i.source as string);

/** "RLR-20261002" -> "2026-10-02": the Rhythm Lab show a Mixcloud archive episode belongs to. */
export function showDate(showId: unknown): string | null {
  const m = typeof showId === "string" ? /^RLR-(\d{4})(\d{2})(\d{2})$/.exec(showId) : null;
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

/** Spotify episode id from an item id like "spotify_episode:0TV6AI6qKollaFOZIpjE9P"; null when it is not a bare id. */
export function spotifyEpisodeId(item: Pick<Item, "id">): string | null {
  const id = item.id.split(":")[1];
  return id && /^[A-Za-z0-9]{10,32}$/.test(id) ? id : null;
}

/** Saved episodes grouped by show, most saved first (ties by name). */
export function groupByShow(items: Item[]): { show: string; items: Item[] }[] {
  const by = new Map<string, Item[]>();
  for (const i of items) {
    const show = typeof i.meta.show === "string" && i.meta.show ? i.meta.show : "Other shows";
    by.set(show, [...(by.get(show) ?? []), i]);
  }
  return [...by.entries()].map(([show, items]) => ({ show, items })).sort((a, b) => b.items.length - a.items.length || a.show.localeCompare(b.show));
}

/** Scope picker values for /api/ask (ASK_SCOPES) with plain labels. */
export const SCOPES: { value: "" | AskScope; label: string }[] = [
  { value: "", label: "Everything" },
  { value: "lectures", label: "Lectures" },
  { value: "github_repo", label: "Projects I shipped" },
  { value: "github_star", label: "Starred code" },
  { value: "devpost", label: "Hackathons" },
  { value: "audible", label: "Audiobooks" },
  { value: "spotify_episode", label: "Saved episodes" },
  { value: "own_podcast", label: "My shows" },
  { value: "spotify_track", label: "Songs I saved" },
  { value: "rhythm_lab", label: "Rhythm Lab" },
  { value: "apple_purchase", label: "Apple purchases" },
];

/** Two typed starters; the third starter plays the countdown (U9). */
export const STARTERS = ["What did I learn about voice agents?", "What shipped in October?"] as const;
