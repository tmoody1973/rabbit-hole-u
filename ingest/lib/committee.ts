// Thesis Committee (N6): four examiners from four providers vote, the chair tallies and writes the degree.
import type { Receipt } from "../../src/shared/types";
import type { CallOpts } from "../../netlify/functions/_lib/gateway";
import { ROLES, parseJson, sha, type Cache, type Spend } from "./model";
import { gated, numsIn } from "./prose";
import type { Facts } from "./facts";
import type { Item, Course } from "../derive";

export const HONORS = ["cum laude", "magna cum laude", "summa cum laude"] as const;
export type Honors = (typeof HONORS)[number];
export const toHonors = (v: unknown): Honors => (/summa/i.test(String(v)) ? "summa cum laude" : /magna/i.test(String(v)) ? "magna cum laude" : "cum laude");

export interface Seat { seat: string; role: string; provider: CallOpts["provider"]; model: string; brief: string }
export const SEATS: Seat[] = [
  { seat: "chair", role: "Chair", ...ROLES.prose, brief: "You chair the committee and judge the whole year, balancing what was shipped with what was read, watched and heard." },
  { seat: "craft", role: "Professor of Craft", provider: "openai", model: "gpt-6.1-sol", brief: "You judge what was shipped: the repos, the hackathon entries and how finished the work is." },
  { seat: "curiosity", role: "Professor of Curiosity", provider: "gemini", model: "gemini-3.8-flash", brief: "You judge what was read, watched and heard: stars, audiobooks, podcasts and the music." },
  { seat: "outside", role: "Outside examiner", provider: "openrouter", model: "deepseek/deepseek-v4-flash", brief: "You are the skeptic from outside the department. Look for what is thin or padded, then give a fair vote." },
];

export const BASE = "You sit on the Thesis Committee of Rabbit Hole U, a small university built from one person's 2026. Judge the record below. Plain sentences, no dashes. ";

/** Counts the votes; a tie goes to the chair's vote (votes[0]) if it is among the leaders, else the higher honors. */
export function tallyHonors(votes: (Honors | null)[]): { tally: Record<string, number>; honors: Honors } {
  const tally: Record<string, number> = Object.fromEntries(HONORS.map((h) => [h, 0]));
  for (const v of votes) if (v) tally[v]++;
  const max = Math.max(...Object.values(tally));
  const leaders = HONORS.filter((h) => tally[h] === max);
  const chairVote = votes[0];
  return { tally, honors: leaders.length === 1 ? leaders[0] : chairVote && leaders.includes(chairVote) ? chairVote : leaders[leaders.length - 1] };
}

export async function runCommittee(a: { spend: Spend; cache: Cache; facts: Facts; courses: Course[]; by: Map<string, Item>; V: string }) {
  const { spend, facts, courses } = a;
  const T = facts.totals;
  const record = {
    totals: { items: T.items, sources: T.sources, courses: T.courses, credits: T.credits, repos_shipped: T.repos, hackathon_entries: T.devpost, prizes_won: T.winners, starred_repos: T.stars, audiobooks: T.audiobooks, own_show_episodes: T.episodes, rhythm_lab_shows: T.shows, rhythm_lab_plays: T.plays, new_releases_aired: T.newIn2026 },
    courses: courses.map((c) => ({ code: c.code, title: c.title, items: c.item_ids.length, credits: c.credits })),
    recent_repos: facts.names.workshop?.map((n) => n.title) ?? [],
    hackathon_entries: facts.names.trophy_case?.map((n) => n.title) ?? [],
  };
  const allowed = [...Object.values(record.totals), ...record.courses.flatMap((c) => [c.items, c.credits, ...numsIn(c.code + c.title)]), ...numsIn(JSON.stringify([record.recent_repos, record.hackathon_entries]))];
  const key = sha([a.V, record]);
  const cached = a.cache.get<unknown>("committee", "owner", key);
  if (cached) return cached as Awaited<ReturnType<typeof fresh>>;
  const out = await fresh();
  if (out.seats.every((x) => x.vote)) { a.cache.set("committee", "owner", key, out); a.cache.flush(); } // a failed seat is retried next run
  return out;

  async function fresh() {
    const base = BASE;
    const reports = await Promise.all(SEATS.map(async (s) => {
      const template = `${s.role}: the record shows ${T.repos} repos, ${T.devpost} hackathon entries and ${T.items} items across ${T.sources} sources.`;
      try {
        const r = await spend.call({
          provider: s.provider, model: s.model, json: true, maxTokens: 2500, purpose: `derive:committee:${s.seat}`,
          system: base + s.brief + ' Return JSON {"report":"two short sentences","vote":"cum laude" | "magna cum laude" | "summa cum laude"}. Use only numbers from the record.',
          user: JSON.stringify(record),
        });
        const j = parseJson<{ report: string; vote: string }>(r.text);
        if (!j.report || !j.vote) throw new Error(`seat reply missing report or vote: ${r.text.slice(0, 80).replace(/\s+/g, " ")}`);
        const g = await gated(spend, String(j.report ?? "").trim() || template, allowed, template, `derive:committee:${s.seat}`);
        return { seat: s.seat, role: s.role, provider: s.provider, model: s.model, report: g.text, score: g.score, path: g.path, vote: toHonors(j.vote), receipt: r.receipt as Receipt };
      } catch (e) {
        if (String((e as Error).message).startsWith("Spend cap")) throw e;
        process.stderr.write(`WARN: committee seat ${s.seat} failed: ${String((e as Error).message).slice(0, 120)}\n`);
        return { seat: s.seat, role: s.role, provider: s.provider, model: s.model, report: null, score: null, path: "failed", vote: null, receipt: null };
      }
    }));
    const voted = reports.filter((r) => r.vote);
    const { tally, honors } = tallyHonors(reports.map((r) => r.vote));

    const top = courses.filter((c) => c.kind !== "independent").slice(0, 2).map((c) => c.title);
    const dTemplate = { title: `Bachelor of Arts in ${top.join(" and ") || "Independent Study"}`, citation: `Granted ${honors}, with ${T.courses} courses and ${T.credits} credits earned from ${T.items} items.` };
    let title = dTemplate.title, citation = dTemplate.citation;
    try {
      const r = await spend.call({
        ...ROLES.prose, json: true, maxTokens: 700, purpose: "derive:committee:degree",
        system: base + `You are the chair. The committee voted ${JSON.stringify(tally)}; the degree is granted ${honors}. Write the degree title (for example "Bachelor of Arts in X and Y", drawn from the courses) and a citation of two or three sentences. Return JSON {"title":"...","citation":"..."}. Use only numbers from the record.`,
        user: JSON.stringify({ record, reports: voted.map((v) => ({ seat: v.role, report: v.report, vote: v.vote })) }),
      });
      const j = parseJson<{ title: string; citation: string }>(r.text);
      title = (await gated(spend, String(j.title ?? "").trim() || dTemplate.title, allowed, dTemplate.title, "derive:committee:degree-title")).text;
      citation = (await gated(spend, String(j.citation ?? "").trim() || dTemplate.citation, allowed, dTemplate.citation, "derive:committee:citation")).text;
    } catch (e) {
      if (String((e as Error).message).startsWith("Spend cap")) throw e;
      process.stderr.write(`WARN: chair degree call failed, using template: ${String((e as Error).message).slice(0, 100)}\n`);
    }
    return { campus_id: "owner", seats: reports, tally, honors, degree: { title, citation, honors } };
  }
}
