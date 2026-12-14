// Derive step: enrich ingest/out/norm/*.jsonl through Netlify AI Gateway into ingest/out/derived/*.jsonl.
// Run: env -u OPENAI_API_KEY npx -y netlify-cli@27.29.0 dev:exec npx tsx ingest/derive.ts
// Idempotent: per-item model results are cached in ingest/out/cache/derive/ by id + content hash.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Cache, makeSpend, parseJson, pool, ROLES, sha, type Spend } from "./lib/model";
import { pairPurchases, scoreCountdown, splitShelves } from "./lib/score";
import { developerToken, makeFetcher, matchTracks, type Lookup, type MatchRow } from "./lib/apple";
import { gated, numsIn } from "./lib/prose";
import { buildFacts, type Facts } from "./lib/facts";
import { writeProse } from "./lib/stations";
import { runCommittee } from "./lib/committee";

const ROOT = new URL("..", import.meta.url).pathname;
const NORM = join(ROOT, "ingest/out/norm");
const OUT = join(ROOT, "ingest/out/derived");
const CAP = 5.0;
const V = "v1"; // bump to invalidate cached prompts

export interface Item { id: string; source: string; building: string; title: string; summary: string | null; url: string | null; happened_at: string; meta: Record<string, any> }
export interface Course { code: string; title: string; kind: "topic" | "special" | "independent"; theme?: string; blurb: string; blurb_score: number; blurb_path: string; item_ids: string[]; credits: number }

const readJsonl = <T,>(f: string): T[] => readFileSync(f, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
const writeJsonl = (name: string, rows: unknown[]) => writeFileSync(join(OUT, `${name}.jsonl`), rows.map((r) => JSON.stringify(r)).join("\n") + (rows.length ? "\n" : ""));
const log = (...a: unknown[]) => process.stderr.write(a.join(" ") + "\n");
const month = (iso: string) => iso.slice(0, 7);
const credits = (n: number) => Math.min(5, Math.ceil(n / 4));

function loadItems(): { items: Item[]; airplays: any[] } {
  const items: Item[] = [];
  const files = readdirSync(NORM).filter((f) => f.endsWith(".jsonl") && !f.endsWith(".passages.jsonl") && f !== "airplays.jsonl").sort();
  for (const f of files) items.push(...readJsonl<Item>(join(NORM, f)));
  for (const i of items) if (!/^[a-z_0-9]+:.+/.test(i.id)) throw new Error(`Bad item id "${i.id}" (title "${i.title}"): empty after the source prefix. Fix it at ingest.`);
  if (new Set(items.map((i) => i.id)).size !== items.length) throw new Error("Duplicate item ids in norm files");
  if (!files.some((f) => f === "youtube.jsonl")) log("WARN: youtube.jsonl not present yet; lecture hall derives nothing until it lands");
  if (!files.some((f) => f.startsWith("spotify_"))) log("WARN: no spotify_*.jsonl yet; the stacks derive nothing until it lands");
  const ap = join(NORM, "airplays.jsonl");
  return { items, airplays: existsSync(ap) ? readJsonl<any>(ap) : [] };
}

// ---------- tags ----------
const HINT_KEYS = ["artist", "label", "genre", "authors", "topics", "built_with", "language", "show", "hackathon", "channel"];
function tagInput(i: Item) {
  const hint: Record<string, unknown> = {};
  for (const k of HINT_KEYS) {
    const v = i.meta[k];
    if (v == null || (Array.isArray(v) && !v.length)) continue;
    hint[k] = Array.isArray(v) ? v.slice(0, 8) : String(v).slice(0, 80);
  }
  return { title: i.title.slice(0, 120), source: i.source, text: (i.summary ?? "").slice(0, 200), hint };
}
const cleanTag = (t: unknown) => String(t).toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * `concurrency` batches run at once in waves. Each wave sees the vocabulary as it stood when the wave began and its
 * results are applied in batch order, so a given input always tags the same; 1 (the owner run) is fully sequential.
 */
export async function tagAll(items: Item[], spend: Spend, cache: Cache, concurrency = 1): Promise<Map<string, string[]>> {
  const tags = new Map<string, string[]>();
  const freq = new Map<string, number>();
  const todo: Item[] = [];
  for (const i of items) {
    const hit = cache.get<string[]>("tags", i.id, sha([V, tagInput(i)]));
    if (hit) { tags.set(i.id, hit); hit.forEach((t) => freq.set(t, (freq.get(t) ?? 0) + 1)); } else todo.push(i);
  }
  log(`tags: ${items.length - todo.length} cached, ${todo.length} to tag`);
  const system = "You tag items from one person's 2026 (code repos, starred repos, hackathon entries, audiobooks, podcast episodes, songs). " +
    "Give each item 1 to 3 short lowercase topic tags: broad subjects (for code: the domain such as mcp, voice-agents, 3d-web, devtools; for music: genres such as jazz, hip-hop, afrobeat, soul; for books and podcasts: the subject). " +
    'Return JSON {"tags": {"0": ["tag"], "1": [...]}} keyed by the item number.';
  const BATCH = 50;
  for (let w = 0; w < todo.length; w += BATCH * concurrency) {
    const vocab = [...freq].sort((a, c) => c[1] - a[1]).slice(0, 80).map(([t]) => t);
    const batches: Item[][] = [];
    for (let b = w; b < Math.min(todo.length, w + BATCH * concurrency); b += BATCH) batches.push(todo.slice(b, b + BATCH));
    const answers = await Promise.all(batches.map(async (batch) => {
      const user = `Known tags so far (reuse when they fit): ${vocab.join(", ") || "none yet"}\n\nItems:\n` +
        batch.map((i, n) => `${n}. ${JSON.stringify(tagInput(i))}`).join("\n");
      try { return parseJson<{ tags: Record<string, string[]> }>((await spend.call({ ...ROLES.tag, system, user, maxTokens: 4000, json: true, purpose: "derive:tags" })).text).tags ?? {}; }
      catch (e) { if (String((e as Error).message).startsWith("Spend cap")) throw e; log("WARN: tag batch failed, using fallback tags:", (e as Error).message.slice(0, 120)); return {} as Record<string, string[]>; }
    }));
    batches.forEach((batch, k) => batch.forEach((i, n) => {
      const t = [...new Set((answers[k][String(n)] ?? []).map(cleanTag).filter(Boolean))].slice(0, 3);
      const final = t.length ? t : [cleanTag(i.meta.language ?? i.meta.genre ?? i.source) || i.source];
      tags.set(i.id, final);
      if (t.length) cache.set("tags", i.id, sha([V, tagInput(i)]), final);
      final.forEach((x) => freq.set(x, (freq.get(x) ?? 0) + 1));
    }));
    cache.flush();
    log(`tags: ${Math.min(w + BATCH * concurrency, todo.length)}/${todo.length}, spent $${spend.total().toFixed(3)}`);
  }
  return tags;
}

// ---------- courses ----------
const specialTitle = (theme: string) => theme.replace(/\s*special$/i, "").replace(/^annual\s+/i, "").trim();
const sourceCounts = (ids: string[], by: Map<string, Item>) => {
  const c: Record<string, number> = {};
  for (const id of ids) { const s = by.get(id)?.source ?? "other"; c[s] = (c[s] ?? 0) + 1; }
  return c;
};
const SOURCE_NOUN: Record<string, string> = { github_star: "stars", github_repo: "repos", devpost: "entries", apple_purchase: "purchases", audible: "audiobooks", own_podcast: "episodes", rhythm_lab: "tracks", youtube: "videos" };
const countText = (c: Record<string, number>) => Object.entries(c).sort((a, b) => b[1] - a[1]).map(([s, n]) => `${n} ${SOURCE_NOUN[s] ?? s}`).join(", ");

export async function buildCourses(items: Item[], tags: Map<string, string[]>, airplays: any[], by: Map<string, Item>, spend: Spend, cache: Cache): Promise<Course[]> {
  // Rhythm Lab themed specials: each one becomes a course.
  // A track belongs only to the earliest special it aired in, so course totals never double count.
  const themes = new Map<string, Set<string>>();
  const specialOf = new Map<string, string>();
  for (const a of [...airplays].sort((x, y) => x.date.localeCompare(y.date))) {
    if (!a.is_special || !a.theme || !by.has(a.track_item_id) || specialOf.has(a.track_item_id)) continue;
    specialOf.set(a.track_item_id, a.theme);
    themes.set(a.theme, (themes.get(a.theme) ?? new Set<string>()).add(a.track_item_id));
  }

  const freq = new Map<string, number>();
  for (const i of items) if (!specialOf.has(i.id)) for (const t of tags.get(i.id) ?? []) freq.set(t, (freq.get(t) ?? 0) + 1);
  const top = [...freq].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).slice(0, 160);
  const maxTopic = Math.max(3, 11 - themes.size);
  const defIn = { v: V, top, maxTopic };
  let defs = cache.get<{ code: string; title: string; tags: string[] }[]>("courses", "defs", sha(defIn));
  if (!defs) {
    const system = "You design the course catalog of a small university built from one person's 2026 (code, reading, music). Group tags into topic courses. " +
      `Return JSON {"courses":[{"code":"ABC 301","title":"Course title","tags":["tag",...]}]} with 4 to ${maxTopic} courses. Codes are a 3 letter department plus a number from 101 to 499, unique. ` +
      "Titles are short and plain (2 to 5 words), no dashes. Each course lists the tags that belong to it; every tag goes to at most one course; broad, high-count tags matter most.";
    const user = `Tags with item counts:\n${top.map(([t, n]) => `${t}:${n}`).join(", ")}`;
    const r = await spend.call({ ...ROLES.prose, system, user, maxTokens: 3000, json: true, purpose: "derive:courses" });
    defs = parseJson<{ courses: { code: string; title: string; tags: string[] }[] }>(r.text).courses.slice(0, maxTopic);
    cache.set("courses", "defs", sha(defIn), defs); cache.flush();
  }
  const tagOwner = new Map<string, number>();
  defs.forEach((d, n) => d.tags.map(cleanTag).forEach((t) => !tagOwner.has(t) && tagOwner.set(t, n)));

  const members: Course[] = defs.map((d) => ({ code: d.code, title: d.title.replace(/[—–]/g, ","), kind: "topic" as const, blurb: "", blurb_score: 0, blurb_path: "", item_ids: [], credits: 0 }));
  const themeList = [...themes.keys()];
  const special: Course[] = themeList.map((theme, n) => ({ code: `RLR ${401 + n}`, title: specialTitle(theme), kind: "special" as const, theme, blurb: "", blurb_score: 0, blurb_path: "", item_ids: [...themes.get(theme)!], credits: 0 }));
  const indep: Course = { code: "IND 199", title: "Independent study", kind: "independent", blurb: "", blurb_score: 0, blurb_path: "", item_ids: [], credits: 0 };
  for (const i of items) {
    if (specialOf.has(i.id)) continue;
    const score = new Array(members.length).fill(0);
    for (const t of tags.get(i.id) ?? []) { const o = tagOwner.get(t); if (o !== undefined) score[o]++; }
    const best = score.indexOf(Math.max(...score));
    (score[best] > 0 ? members[best] : indep).item_ids.push(i.id);
  }
  // clusters under four items merge into independent study; keep the whole catalog within 12 courses
  let topics = members.filter((c) => (c.item_ids.length >= 4 ? true : (indep.item_ids.push(...c.item_ids), false)));
  topics.sort((a, b) => b.item_ids.length - a.item_ids.length);
  while (topics.length + special.length + 1 > 12) { const c = topics.pop()!; indep.item_ids.push(...c.item_ids); }
  const smallSpecial = special.filter((c) => c.item_ids.length < 4);
  for (const c of smallSpecial) indep.item_ids.push(...c.item_ids);
  const courses = [...topics, ...special.filter((c) => c.item_ids.length >= 4), ...(indep.item_ids.length ? [indep] : [])];
  for (const c of courses) c.credits = credits(c.item_ids.length);

  // blurbs, count-based and gated
  const facts = courses.map((c) => ({ code: c.code, title: c.title, n: c.item_ids.length, credits: c.credits, counts: sourceCounts(c.item_ids, by), sample: c.item_ids.slice(0, 4).map((id) => by.get(id)?.title ?? "") }));
  const bh = sha([V, facts]);
  let blurbs = cache.get<Record<string, string>>("courses", "blurbs", bh);
  if (!blurbs) {
    const system = "You write one-sentence course catalog blurbs for a small university built from one person's 2026. Each blurb is plain, specific, under 30 words, no dashes, no hype. " +
      'You may use only the numbers given for that course. Return JSON {"blurbs": {"ABC 301": "..."}}.';
    const r = await spend.call({ ...ROLES.prose, system, user: JSON.stringify(facts), maxTokens: 3000, json: true, purpose: "derive:blurbs" });
    blurbs = parseJson<{ blurbs: Record<string, string> }>(r.text).blurbs;
    cache.set("courses", "blurbs", bh, blurbs); cache.flush();
  }
  for (const [n, c] of courses.entries()) {
    const f = facts[n];
    const template = `${c.title}: ${countText(f.counts)}, worth ${c.credits} ${c.credits === 1 ? "credit" : "credits"}.`;
    const allowed = [f.n, f.credits, ...Object.values(f.counts), ...numsIn(c.title), ...numsIn(c.code)];
    const g = await gated(spend, (blurbs[c.code] ?? "").trim() || template, allowed, template, "derive:blurb");
    Object.assign(c, { blurb: g.text, blurb_score: g.score, blurb_path: g.path });
  }
  return courses;
}

// ---------- reading lists ----------
const STOP = new Set("with that this from into your have been will they their about which when what using built tool tools more than just also like over some only make made need want very".split(" "));
const words = (s: string) => new Set((s.toLowerCase().match(/[a-z][a-z0-9]{3,}/g) ?? []).filter((w) => !STOP.has(w)));
const DAY = 86_400_000;
const READ_SOURCES = new Set(["github_star", "audible", "own_podcast", "youtube"]);

export async function readingLists(items: Item[], tags: Map<string, string[]>, by: Map<string, Item>, spend: Spend, cache: Cache) {
  const repos = items.filter((i) => i.source === "github_repo");
  const pool0 = items.filter((i) => READ_SOURCES.has(i.source) || i.source.startsWith("spotify_"));
  const rows: { repo_id: string; item_ids: string[] }[] = [];
  await pool(repos, 4, async (r) => {
    const t0 = Date.parse(r.happened_at);
    const rt = new Set(tags.get(r.id) ?? []);
    const rw = words(`${r.title} ${r.summary ?? ""} ${(r.meta.topics ?? []).join(" ")}`);
    const cands = pool0
      .filter((c) => { const d = Date.parse(c.happened_at); return d < t0 && t0 - d <= 120 * DAY; })
      .map((c) => {
        const shared = (tags.get(c.id) ?? []).filter((t) => rt.has(t)).length;
        const cw = words(`${c.title} ${c.summary ?? ""} ${(c.meta.topics ?? []).join(" ")}`);
        let hits = 0; for (const w of rw) if (cw.has(w)) hits++;
        return { c, score: shared * 3 + hits };
      })
      .filter((x) => x.score > 0).sort((a, b) => b.score - a.score || b.c.happened_at.localeCompare(a.c.happened_at)).slice(0, 20);
    let ids = cands.map((x) => x.c.id);
    if (ids.length > 8) {
      const h = sha([V, r.id, r.title, r.summary, ids]);
      let ranked = cache.get<string[]>("reading", r.id, h);
      if (!ranked) {
        const system = 'You rank reading material for a project. Pick the up to 8 candidates that most likely informed the project, best first. Return JSON {"ids": ["..."]} using only candidate ids.';
        const user = `Project: ${r.title}: ${r.summary ?? ""}\n\nCandidates:\n` + cands.map((x) => `${x.c.id} | ${x.c.title.slice(0, 80)} | ${(x.c.summary ?? "").slice(0, 100)}`).join("\n");
        try { ranked = parseJson<{ ids: string[] }>((await spend.call({ ...ROLES.tag, system, user, maxTokens: 600, json: true, purpose: "derive:reading-rank" })).text).ids; }
        catch (e) { if (String((e as Error).message).startsWith("Spend cap")) throw e; ranked = []; }
        ranked = (ranked ?? []).filter((id) => ids.includes(id));
        if (ranked.length) cache.set("reading", r.id, h, ranked);
      }
      ids = [...new Set([...ranked, ...ids])].slice(0, 8); // model order first, FTS order fills any shortfall
    }
    rows.push({ repo_id: r.id, item_ids: ids.filter((id) => by.has(id)) });
  });
  cache.flush();
  return rows.sort((a, b) => a.repo_id.localeCompare(b.repo_id));
}

// ---------- music ----------
const songTitle = (i: Item) => (i.title.startsWith(`${i.meta.artist} - `) ? i.title.slice(String(i.meta.artist).length + 3) : i.title.split(" - ").slice(1).join(" - ") || i.title);

async function musicMatches(tracks: Item[], cache: Cache): Promise<MatchRow[]> {
  const f = makeFetcher(developerToken());
  const store = { get: (k: string) => cache.get<Lookup>("apple", k, "1"), set: (k: string, v: Lookup) => cache.set("apple", k, "1", v) };
  const timer = setInterval(() => cache.flush(), 20_000);
  try {
    return await matchTracks(tracks.map((t) => ({ id: t.id, artist: String(t.meta.artist ?? ""), title: songTitle(t), catalogId: t.meta.apple_catalog_id, isrc: t.meta.isrc })), f, store);
  } finally { clearInterval(timer); cache.flush(); }
}

// ---------- main ----------
async function main() {
  mkdirSync(OUT, { recursive: true });
  const receipts = join(OUT, "receipts.jsonl");
  if (!existsSync(receipts)) writeFileSync(receipts, "");
  const spend = makeSpend(receipts, CAP);
  const cache = new Cache(join(ROOT, "ingest/out/cache/derive"));
  const appleCache = new Cache(join(ROOT, "ingest/out/cache/apple"));

  const { items, airplays } = loadItems();
  const by = new Map(items.map((i) => [i.id, i]));
  log(`items: ${items.length} from ${new Set(items.map((i) => i.source)).size} sources; airplay rows: ${airplays.length}`);

  const tags = await tagAll(items, spend, cache);
  writeJsonl("topics", items.map((i) => ({ item_id: i.id, tags: tags.get(i.id) ?? [] })));

  const courses = await buildCourses(items, tags, airplays, by, spend, cache);
  writeJsonl("courses", courses);

  const stars = items.filter((i) => i.source === "github_star");
  const shelves = splitShelves(stars.map((s) => ({ id: s.id, tags: tags.get(s.id) ?? [] })));
  writeJsonl("shelves", shelves);

  const reading = await readingLists(items, tags, by, spend, cache);
  writeJsonl("reading_lists", reading);

  // music: pairs (S9), countdown scores (S4), Apple matches (S8)
  const rl = items.filter((i) => i.source === "rhythm_lab");
  const purchases = items.filter((i) => i.source === "apple_purchase");
  const aired2026 = new Map<string, string>(); // first airplay in 2026, not the all-time first
  for (const a of airplays) if (a.date.startsWith("2026") && (!aired2026.has(a.track_item_id) || a.date < aired2026.get(a.track_item_id)!)) aired2026.set(a.track_item_id, a.date);
  const allPairs = pairPurchases(
    purchases.map((p) => ({ id: p.id, artist: String(p.meta.artist ?? ""), title: p.title, date: p.meta.purchase_date, precision: p.meta.date_precision === "month" ? "month" as const : "day" as const })),
    rl.map((t) => ({ id: t.id, artist: String(t.meta.artist ?? ""), title: songTitle(t), firstAired: aired2026.get(t.id) ?? t.meta.first_aired ?? t.happened_at.slice(0, 10) })),
  );
  const pairs = allPairs.filter((p) => p.days >= 0).map((p) => ({ purchase_id: p.purchaseId, track_id: p.trackId, days: p.days, date_precision: p.datePrecision, purchase_date: by.get(p.purchaseId)!.meta.purchase_date, first_aired: aired2026.get(p.trackId) }));
  writeJsonl("pairs", pairs);
  const boughtTracks = new Set(allPairs.map((p) => p.trackId)); // bought in 2026, whichever came first
  const top10 = scoreCountdown(rl.map((t) => ({ id: t.id, plays: Number(t.meta.plays_2026 ?? 0), bought: boughtTracks.has(t.id), firstAired: t.meta.first_aired }))).map((s, n) => ({ rank: n + 1, ...s }));
  writeJsonl("countdown_scores", top10);

  let matches: MatchRow[] = [];
  try { matches = await musicMatches(rl, appleCache); }
  catch (e) { log("ERROR: Apple Music matching failed:", (e as Error).message); throw e; }
  const matchById = new Map(matches.map((m) => [m.item_id, m]));
  const rows = matches.map((m) => ({ item_id: m.item_id, apple_catalog_id: m.match.id, preview_url: m.match.previewUrl, artwork_url: m.match.artworkUrl, apple_url: m.match.url, isrc: m.match.isrc, method: m.method }));
  for (const p of pairs) { // a bought track shares the aired track's preview
    const m = matchById.get(p.track_id);
    if (m) rows.push({ item_id: p.purchase_id, apple_catalog_id: m.match.id, preview_url: m.match.previewUrl, artwork_url: m.match.artworkUrl, apple_url: m.match.url, isrc: m.match.isrc, method: m.method });
  }
  writeJsonl("music_matches", rows);

  // prose
  const facts: Facts = buildFacts({ items, airplays, courses, shelves, reading, pairs, top10, matchCount: matches.length, by, normDir: NORM });
  const prose = await writeProse({ spend, cache, facts, by, courses, top10, V });
  writeJsonl("pa_lines", prose.paLines);
  writeJsonl("prose", prose.prose);
  const committee = await runCommittee({ spend, cache, facts, courses, by, V });
  writeJsonl("committee", [committee]);
  cache.flush();

  const byMethod = (m: string) => matches.filter((x) => x.method === m).length;
  const summary = {
    items: items.length, topics: items.length, courses: courses.map((c) => [c.code, c.title, c.item_ids.length, c.credits]),
    shelves: shelves.length, reading_lists: reading.length, reading_items: reading.reduce((n, r) => n + r.item_ids.length, 0),
    pa_lines: prose.paLines.length, prose_rows: prose.prose.length, committee_seats: committee.seats.map((s: any) => [s.seat, s.provider, s.vote ?? "failed"]),
    pairs: pairs.length, music_tracks: rl.length, music_matched: matches.length, music_unmatched: rl.length - matches.length,
    match_methods: { catalog_id: byMethod("catalog_id"), isrc: byMethod("isrc"), search: byMethod("search") },
    new_in_2026: rl.filter((t) => t.meta.new_in_2026).length,
    run_cost_usd: Number(spend.total().toFixed(4)),
  };
  writeFileSync(join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
  log(JSON.stringify(summary));
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1]}`).href) main().catch((e) => { log("FAILED:", (e as Error).message); process.exit(1); });
