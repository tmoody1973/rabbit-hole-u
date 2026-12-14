// PA lines, countdown script, program log and transcript text. Every row cites counts and passes the gate.
import { ROLES, parseJson, sha, type Cache, type Spend } from "./model";
import { gated, numsIn } from "./prose";
import type { Facts } from "./facts";
import type { Item, Course } from "../derive";

export interface PaLine { building: string; position: number; text: string; cites: { key: string; value: number }[]; item_ids: string[]; score: number; path: string }
export interface ProseRow { kind: "countdown" | "program_log" | "transcript"; key: string; text: string; score: number; path: string; item_id?: string; cites?: { key: string; value: number }[] }

export const VOICE = "You write for WRHU, the campus radio station of Rabbit Hole U, a small university built from one person's 2026. Plain, warm, specific sentences. No dashes, no exclamation marks, no filler. ";
const isCap = (e: unknown) => String((e as Error)?.message ?? e).startsWith("Spend cap");

export async function ask<T>(spend: Spend, cache: Cache, key: string, hash: string, system: string, user: string, purpose: string, maxTokens = 3000): Promise<T | null> {
  const hit = cache.get<T>("raw", key, hash);
  if (hit) return hit;
  try {
    const v = parseJson<T>((await spend.call({ ...ROLES.prose, system, user, maxTokens, json: true, purpose })).text);
    cache.set("raw", key, hash, v);
    cache.flush();
    return v;
  } catch (e) {
    if (isCap(e)) throw e;
    process.stderr.write(`WARN: ${purpose} failed (${String((e as Error).message).slice(0, 100)}); using templates\n`);
    return null;
  }
}

export async function writeProse(a: { spend: Spend; cache: Cache; facts: Facts; by: Map<string, Item>; courses: Course[]; top10: { id: string; score: number; rank: number }[]; V: string }) {
  const { spend, cache, facts, by, V } = a;
  const paLines: PaLine[] = [];
  const prose: ProseRow[] = [];
  const T = facts.totals;

  // PA lines: 3 to 5 per building, each citing the counts it uses
  for (const [building, fs] of Object.entries(facts.buildings)) {
    const byKey = new Map(fs.map((f) => [f.key, f]));
    const names = facts.names[building] ?? [];
    const system = VOICE + 'Write public address announcements for one building. Return JSON {"lines":[{"text":"...","cites":["fact_key"],"itemIds":["id"]}]} with 4 lines. ' +
      "Each line is one or two short sentences. Use only numbers that appear in the facts you cite for that line, and list those fact keys in cites (at least one). " +
      "You may name an item from the Items list; then put its id in itemIds, otherwise itemIds is empty.";
    const user = `Building: ${building.replace("_", " ")}\nFacts:\n${fs.map((f) => `${f.key} = ${f.value} (${f.sentence})`).join("\n")}\nItems:\n${names.map((n) => `${n.id} | ${n.title}`).join("\n") || "none"}`;
    const raw = await ask<{ lines: { text: string; cites: string[]; itemIds?: string[] }[] }>(spend, cache, `pa:${building}`, sha([V, system, user]), system, user, `derive:pa:${building}`);
    const good: PaLine[] = [];
    for (const l of raw?.lines ?? []) {
      const cites = [...new Set(l.cites ?? [])].filter((k) => byKey.has(k));
      const ids = (l.itemIds ?? []).filter((id) => names.some((n) => n.id === id));
      if (!l.text || !cites.length || (l.itemIds ?? []).length !== ids.length) continue;
      for (const n of names) if (l.text.includes(n.title) && !ids.includes(n.id)) ids.push(n.id); // a named item always carries its id
      const cf = cites.map((k) => byKey.get(k)!);
      const g = await gated(spend, l.text, cf.map((f) => f.value), cf[0].sentence, `derive:pa:${building}`);
      good.push({ building, position: 0, text: g.text, cites: cf.map((f) => ({ key: f.key, value: f.value })), item_ids: ids, score: g.score, path: g.path });
    }
    const used = new Set(good.flatMap((l) => l.cites.map((c) => c.key)));
    for (const f of fs) { // pad to three with plain count sentences
      if (good.length >= 3) break;
      if (used.has(f.key)) continue;
      const g = await gated(spend, f.sentence, [f.value], f.sentence, `derive:pa:${building}`);
      good.push({ building, position: 0, text: g.text, cites: [{ key: f.key, value: f.value }], item_ids: [], score: g.score, path: g.path });
    }
    good.slice(0, 5).forEach((l, n) => paLines.push({ ...l, position: n + 1 }));
  }

  // countdown script
  const entries = a.top10.map((t) => {
    const it = by.get(t.id)!;
    const artist = String(it.meta.artist);
    return { rank: t.rank, id: t.id, title: it.title.startsWith(`${artist} - `) ? it.title.slice(artist.length + 3) : it.title, artist, plays_2026: Number(it.meta.plays_2026 ?? 0), first_aired: it.meta.first_aired as string, score: t.score };
  });
  {
    const system = VOICE + "You are the host of a two minute year end countdown of the top ten tracks on Rhythm Lab Radio in 2026. Score is times aired plus 2 if Tarik also bought the track in 2026. " +
      'Return JSON {"intro":"...","entries":{"10":"...","9":"...","1":"..."},"outro":"..."} with all ten entries. Each entry is one or two short spoken sentences that name the track and artist and use only that entry\'s numbers. Intro and outro may use only these numbers: ' + `${T.shows} shows, ${T.plays} plays.`;
    const user = JSON.stringify(entries);
    const raw = await ask<{ intro: string; entries: Record<string, string>; outro: string }>(spend, cache, "countdown", sha([V, system, user]), system, user, "derive:countdown", 4000);
    type Row = { key: string; text: string; template: string; allowed: number[]; entry?: (typeof entries)[number] };
    const rows: Row[] = [
      { key: "intro", text: raw?.intro ?? "", template: "Here is the Rhythm Lab countdown for 2026. Ten tracks, ranked by plays and purchases.", allowed: [T.shows, T.plays] },
      ...entries.slice().reverse().map((e): Row => ({
        key: `rank-${e.rank}`, text: raw?.entries?.[String(e.rank)] ?? "", entry: e,
        template: `Number ${e.rank}: ${e.title} by ${e.artist}. Aired ${e.plays_2026} ${e.plays_2026 === 1 ? "time" : "times"}, score ${e.score}.`,
        allowed: [e.rank, e.score, e.plays_2026, ...numsIn(`${e.title} ${e.artist} ${e.first_aired}`)],
      })),
      { key: "outro", text: raw?.outro ?? "", template: `That was the countdown. ${T.shows} Rhythm Lab shows aired this year.`, allowed: [T.shows, T.plays] },
    ];
    for (const r of rows) {
      const g = await gated(spend, r.text || r.template, r.allowed, r.template, "derive:countdown");
      prose.push({ kind: "countdown", key: r.key, text: g.text, score: g.score, path: g.path, item_id: r.entry?.id, cites: r.entry ? [{ key: "score", value: r.entry.score }, { key: "plays_2026", value: r.entry.plays_2026 }] : undefined });
    }
  }

  // program log: twelve monthly segments
  {
    const system = VOICE + "Write the station program log: one short segment per month (one or two sentences) saying what came in that month (stars saved, audiobook hours, tracks) and what came out (repos shipped, hackathon entries, show episodes). " +
      'Return JSON {"months":{"2026-01":"...","2026-02":"..."}} with all twelve months. Use only the numbers given for that month. If a month has no facts, say it was quiet.';
    const user = JSON.stringify(facts.months.map((m) => ({ month: m.month, label: m.label, facts: m.facts.map((f) => ({ key: f.key, value: f.value })) })));
    const raw = await ask<{ months: Record<string, string> }>(spend, cache, "program_log", sha([V, system, user]), system, user, "derive:program-log", 4000);
    for (const m of facts.months) {
      const template = m.facts.length ? `${m.label}: ${m.facts.map((f) => f.sentence).join(", ")}.` : `${m.label}: a quiet month.`;
      const g = await gated(spend, raw?.months?.[m.month] || template, m.facts.map((f) => f.value), template, "derive:program-log");
      prose.push({ kind: "program_log", key: m.month, text: g.text, score: g.score, path: g.path, cites: m.facts.map((f) => ({ key: f.key, value: f.value })) });
    }
  }

  // transcript text
  {
    const list = a.courses.map((c) => ({ code: c.code, title: c.title, items: c.item_ids.length, credits: c.credits }));
    const nums = [T.items, T.courses, T.credits, T.sources, T.repos, T.stars, T.devpost, ...list.flatMap((c) => [c.items, c.credits, ...numsIn(c.code + c.title)])];
    const system = VOICE + 'Write the opening paragraph of a university transcript: three or four sentences summarizing the year from the totals and the courses. Return JSON {"text":"..."}. Use only the numbers provided. Name at most four courses.';
    const user = JSON.stringify({ totals: { items: T.items, courses: T.courses, credits: T.credits, sources: T.sources, repos_shipped: T.repos, stars: T.stars, hackathon_entries: T.devpost }, courses: list });
    const raw = await ask<{ text: string }>(spend, cache, "transcript", sha([V, system, user]), system, user, "derive:transcript");
    const template = `This transcript lists ${T.courses} courses and ${T.credits} credits drawn from ${T.items} items across ${T.sources} sources.`;
    const g = await gated(spend, raw?.text || template, nums, template, "derive:transcript");
    prose.push({ kind: "transcript", key: "owner", text: g.text, score: g.score, path: g.path, cites: [{ key: "items", value: T.items }, { key: "courses", value: T.courses }, { key: "credits", value: T.credits }] });
  }
  return { paLines, prose };
}
