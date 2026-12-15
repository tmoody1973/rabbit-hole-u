// Corrective countdown: the top ten NEW 2026 releases on Rhythm Lab Radio, same score as derive.ts (plays + 2 if bought).
// Run: NODE_OPTIONS=--dns-result-order=ipv4first env -u OPENAI_API_KEY npx -y netlify-cli@27.29.0 dev:exec npx tsx ingest/countdown_new.ts
// Writes ingest/out/derived/{countdown_scores.new,prose.countdown_new,receipts.countdown_new}.jsonl; touches no other derive output.
// Then: .venv/bin/python ingest/countdown_migration.py
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cache, makeSpend, sha } from "./lib/model";
import { pairPurchases } from "./lib/score";
import { gated, numsIn } from "./lib/prose";
import { ask, VOICE, type ProseRow } from "./lib/stations";

const ROOT = new URL("..", import.meta.url).pathname;
const NORM = join(ROOT, "ingest/out/norm");
const OUT = join(ROOT, "ingest/out/derived");
const CAP = 1.0;
const V = "countdown-new-v1";

const readJsonl = (f: string): any[] => readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const writeJsonl = (name: string, rows: unknown[]) => writeFileSync(join(OUT, `${name}.jsonl`), rows.map((r) => JSON.stringify(r)).join("\n") + "\n");
const log = (...a: unknown[]) => process.stderr.write(a.join(" ") + "\n");
const songTitle = (i: any) => (i.title.startsWith(`${i.meta.artist} - `) ? i.title.slice(String(i.meta.artist).length + 3) : i.title.split(" - ").slice(1).join(" - ") || i.title);

export interface Cand { id: string; newIn2026: boolean; plays: number; bought: boolean; firstAired?: string; hasPreview: boolean }

/** derive.ts scoring restricted to new 2026 releases; ties: preview first, then earliest first airing, then id. */
export function rankNew(tracks: Cand[]): { rank: number; id: string; score: number }[] {
  return tracks
    .filter((t) => t.newIn2026)
    .map((t) => ({ ...t, score: t.plays + (t.bought ? 2 : 0), fa: t.firstAired ?? "9999" }))
    .sort((a, b) => b.score - a.score || Number(b.hasPreview) - Number(a.hasPreview) || a.fa.localeCompare(b.fa) || a.id.localeCompare(b.id))
    .slice(0, 10)
    .map((t, n) => ({ rank: n + 1, id: t.id, score: t.score }));
}

async function main() {
  const rl = readJsonl(join(NORM, "rhythm_lab.jsonl"));
  const buys = readJsonl(join(NORM, "apple_purchase.jsonl"));
  const airplays = readJsonl(join(NORM, "airplays.jsonl"));
  const preview = new Map(readJsonl(join(OUT, "music_matches.jsonl")).map((m) => [m.item_id, m.preview_url as string | null]));
  const by = new Map(rl.map((t) => [t.id, t]));

  // bought = paired with a 2026 purchase, whichever came first (exactly as derive.ts)
  const aired2026 = new Map<string, string>();
  for (const a of airplays) if (a.date.startsWith("2026") && (!aired2026.has(a.track_item_id) || a.date < aired2026.get(a.track_item_id)!)) aired2026.set(a.track_item_id, a.date);
  const bought = new Set(pairPurchases(
    buys.map((p) => ({ id: p.id, artist: String(p.meta.artist ?? ""), title: p.title, date: p.meta.purchase_date, precision: p.meta.date_precision === "month" ? "month" as const : "day" as const })),
    rl.map((t) => ({ id: t.id, artist: String(t.meta.artist ?? ""), title: songTitle(t), firstAired: aired2026.get(t.id) ?? t.meta.first_aired ?? t.happened_at.slice(0, 10) })),
  ).map((p) => p.trackId));

  const top10 = rankNew(rl.map((t) => ({ id: t.id, newIn2026: t.meta.new_in_2026 === true, plays: Number(t.meta.plays_2026 ?? 0), bought: bought.has(t.id), firstAired: t.meta.first_aired, hasPreview: !!preview.get(t.id) })));
  if (top10.length !== 10) throw new Error(`expected 10 new releases, got ${top10.length}`);
  const entries = top10.map((t) => {
    const it = by.get(t.id)!;
    return { rank: t.rank, id: t.id, title: songTitle(it), artist: String(it.meta.artist), plays_2026: Number(it.meta.plays_2026 ?? 0), bought: bought.has(t.id), first_aired: it.meta.first_aired as string, score: t.score };
  });
  for (const e of entries) if (!preview.get(e.id)) throw new Error(`${e.id} has no preview`);
  writeJsonl("countdown_scores.new", entries.map((e) => ({ ...e, preview_url: preview.get(e.id) })));

  // facts the intro and outro may cite (same as facts.ts station: shows, plays, new_in_2026)
  const shows = new Set(airplays.map((a) => a.show_id)).size, plays = airplays.length, newIn = rl.filter((t) => t.meta.new_in_2026).length;

  const receipts = join(OUT, "receipts.countdown_new.jsonl");
  if (!existsSync(receipts)) writeFileSync(receipts, "");
  const spend = makeSpend(receipts, CAP);
  const cache = new Cache(join(ROOT, "ingest/out/cache/countdown_new")); // own cache: derive's cache stays untouched

  const system = VOICE + "You are the host of a two minute year end countdown of the top ten new releases of 2026 on Rhythm Lab Radio: tracks released this year that aired on the show. Score is times aired plus 2 if Tarik also bought the track in 2026 (bought is true). " +
    'Return JSON {"intro":"...","entries":{"10":"...","9":"...","1":"..."},"outro":"..."} with all ten entries. Each entry is one or two short spoken sentences that name the track and artist and use only that entry\'s numbers, ' +
    'in this style: "Number five, Instant Love by Leon Ware and Minnie Riperton. Two plays and a Tarik purchase make a score of 4." ' +
    `The intro says these are the top ten new releases of 2026 on Rhythm Lab Radio. Intro and outro may use only these numbers: ${shows} shows, ${plays} plays, ${newIn} new releases.`;
  const user = JSON.stringify(entries.map(({ id: _id, ...e }) => e));
  const raw = await ask<{ intro: string; entries: Record<string, string>; outro: string }>(spend, cache, "countdown-new", sha([V, system, user]), system, user, "derive:countdown-new", 4000);

  type Row = { key: string; text: string; template: string; allowed: number[]; entry?: (typeof entries)[number] };
  const rows: Row[] = [
    { key: "intro", text: raw?.intro ?? "", template: "Here is the Rhythm Lab countdown of new releases for 2026. Ten tracks from this year, ranked by plays and purchases.", allowed: [shows, plays, newIn] },
    ...entries.slice().reverse().map((e): Row => ({
      key: `rank-${e.rank}`, text: raw?.entries?.[String(e.rank)] ?? "", entry: e,
      template: `Number ${e.rank}: ${e.title} by ${e.artist}. Aired ${e.plays_2026} ${e.plays_2026 === 1 ? "time" : "times"}, score ${e.score}.`,
      allowed: [e.rank, e.score, e.plays_2026, ...numsIn(`${e.title} ${e.artist} ${e.first_aired}`)],
    })),
    { key: "outro", text: raw?.outro ?? "", template: `That was the new music countdown. ${shows} Rhythm Lab shows aired this year.`, allowed: [shows, plays, newIn] },
  ];
  const prose: ProseRow[] = [];
  for (const r of rows) {
    const g = await gated(spend, r.text || r.template, r.allowed, r.template, "derive:countdown-new");
    prose.push({ kind: "countdown", key: r.key, text: g.text, score: g.score, path: g.path, item_id: r.entry?.id, cites: r.entry ? [{ key: "score", value: r.entry.score }, { key: "plays_2026", value: r.entry.plays_2026 }] : undefined });
  }
  writeJsonl("prose.countdown_new", prose);
  cache.flush();
  for (const p of prose) log(`${p.key} [${p.path} ${p.score}] ${p.text}`);
  log(`spent this run $${spend.total().toFixed(4)}`);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main().catch((e) => { log("FAILED:", (e as Error).message); process.exit(1); });
