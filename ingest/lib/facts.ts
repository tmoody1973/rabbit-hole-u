// Counts the prose is allowed to cite. Every sentence here is also the plain template fallback (Q5).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Item, Course } from "../derive";
import type { Shelf } from "./score";

export interface Fact { key: string; value: number; sentence: string }
export interface Named { id: string; title: string }
export interface Facts {
  buildings: Record<string, Fact[]>;
  names: Record<string, Named[]>;
  months: { month: string; label: string; facts: Fact[] }[];
  totals: { shows: number; plays: number; items: number; courses: number; credits: number; sources: number; repos: number; devpost: number; winners: number; stars: number; audiobooks: number; episodes: number; pairs: number; matched: number; newIn2026: number; videos: number };
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const fact = (key: string, value: number, sentence: string): Fact => ({ key, value, sentence });
const named = (xs: Item[], n = 5): Named[] => xs.slice(0, n).map((i) => ({ id: i.id, title: i.title }));

export function buildFacts(a: {
  items: Item[]; airplays: any[]; courses: Course[]; shelves: Shelf[]; reading: { repo_id: string; item_ids: string[] }[];
  pairs: unknown[]; top10: { id: string; score: number }[]; matchCount: number; by: Map<string, Item>; normDir: string;
}): Facts {
  const src = (s: string) => a.items.filter((i) => i.source === s);
  const repos = src("github_repo"), stars = src("github_star"), devpost = src("devpost"), books = src("audible"), eps = src("own_podcast"), rl = src("rhythm_lab"), buys = src("apple_purchase");
  const videos = src("youtube");
  const sf = join(a.normDir, "audible_stats.json");
  const stats = existsSync(sf) ? (JSON.parse(readFileSync(sf, "utf8")) as { months: Record<string, number>; total_hours_2026: number }) : null;
  const r1 = (n: number) => Math.round(n * 10) / 10;

  const repoMonths = new Map<string, number>();
  for (const r of repos) repoMonths.set(r.happened_at.slice(5, 7), (repoMonths.get(r.happened_at.slice(5, 7)) ?? 0) + 1);
  const [bm, bn] = [...repoMonths].sort((x, y) => y[1] - x[1])[0] ?? ["01", 0];
  const langs = new Map<string, number>();
  for (const r of repos) if (r.meta.language) langs.set(r.meta.language, (langs.get(r.meta.language) ?? 0) + 1);
  const [lang, ln] = [...langs].sort((x, y) => y[1] - x[1])[0] ?? ["", 0];
  const readingEntries = a.reading.reduce((n, r) => n + r.item_ids.length, 0);
  const withLists = a.reading.filter((r) => r.item_ids.length).length;
  const fullest = [...a.shelves].sort((x, y) => y.ids.length - x.ids.length)[0];

  const showIds = new Set(a.airplays.map((x) => x.show_id));
  const distinct = new Set(a.airplays.map((x) => x.track_item_id)).size;
  const specials = new Set(a.airplays.filter((x) => x.is_special && x.theme).map((x) => x.theme)).size;
  const newIn = rl.filter((t) => t.meta.new_in_2026).length;
  const winners = devpost.filter((d) => d.meta.winner).length;
  const hackathons = new Set(devpost.map((d) => d.meta.hackathon)).size;
  const sources = new Set(a.items.map((i) => i.source)).size;
  const itemsTotal = a.items.length;
  const credits = a.courses.reduce((n, c) => n + c.credits, 0);
  const top = a.by.get(a.top10[0]?.id ?? "");

  const buildings: Record<string, Fact[]> = {
    workshop: [
      fact("repos", repos.length, `${plural(repos.length, "repo", "repos")} shipped in 2026.`),
      fact("busiest_month_repos", bn, `${MONTHS[Number(bm) - 1]} was the busiest month, with ${plural(bn, "repo", "repos")}.`),
      ...(lang ? [fact("top_language_repos", ln, `${lang} led the workshop, with ${plural(ln, "repo", "repos")}.`)] : []),
      fact("repos_with_reading_lists", withLists, `${plural(withLists, "repo has", "repos have")} a reading list.`),
      fact("reading_entries", readingEntries, `${plural(readingEntries, "reading list entry links", "reading list entries link")} earlier stars, books and episodes to those repos.`),
    ],
    library: [
      fact("stars", stars.length, `${plural(stars.length, "starred repo sits", "starred repos sit")} on the library shelves.`),
      fact("shelves", a.shelves.length, `${plural(a.shelves.length, "shelf sorts", "shelves sort")} the stars by topic.`),
      ...(fullest ? [fact("fullest_shelf", fullest.ids.length, `The ${fullest.shelf} shelf is the fullest, with ${plural(fullest.ids.length, "star", "stars")}.`)] : []),
      fact("audiobooks", books.length, `${plural(books.length, "audiobook waits", "audiobooks wait")} in the second wing.`),
      ...(stats ? [fact("audible_hours", r1(stats.total_hours_2026), `${r1(stats.total_hours_2026)} hours of audiobooks were played in 2026.`)] : []),
    ],
    trophy_case: [
      fact("entries", devpost.length, `${plural(devpost.length, "hackathon entry sits", "hackathon entries sit")} in the trophy case.`),
      fact("hackathons", hackathons, `They come from ${plural(hackathons, "hackathon", "different hackathons")}.`),
      ...(winners ? [fact("winners", winners, `${plural(winners, "entry won", "entries won")} a prize.`)] : []),
    ],
    station: [
      fact("shows", showIds.size, `${plural(showIds.size, "Rhythm Lab show", "Rhythm Lab shows")} aired in 2026.`),
      fact("plays", a.airplays.length, `Those shows played ${plural(a.airplays.length, "track", "tracks")} in all.`),
      fact("distinct_tracks", distinct, `${plural(distinct, "different track", "different tracks")} made the crate.`),
      fact("new_in_2026", newIn, `${newIn} of them are new releases of 2026.`),
      fact("specials", specials, `${plural(specials, "themed special", "themed specials")} aired.`),
      fact("own_episodes", eps.length, `${plural(eps.length, "episode", "episodes")} of the station's own shows are in Studio B.`),
      fact("bought_and_aired", a.pairs.length, `${plural(a.pairs.length, "track was", "tracks were")} both bought on Apple and aired on Rhythm Lab.`),
      fact("previews", a.matchCount, `${plural(a.matchCount, "crate track has", "crate tracks have")} a short preview.`),
      ...(a.top10[0] ? [fact("top_score", a.top10[0].score, `The countdown leader scored ${a.top10[0].score} points.`)] : []),
    ],
    registrar: [
      fact("items", itemsTotal, `${plural(itemsTotal, "item", "items")} of every kind fill the transcript (repos, starred repos, hackathon entries, videos, songs, radio plays, audiobooks, episodes); most are not listening.`),
      fact("courses", a.courses.length, `${plural(a.courses.length, "course appears", "courses appear")} on it.`),
      fact("credits", credits, `${plural(credits, "credit adds", "credits add")} up across them.`),
      fact("sources", sources, `${plural(sources, "source feeds", "sources feed")} the campus.`),
    ],
  };
  if (videos.length) buildings.lecture_hall = [fact("videos", videos.length, `${plural(videos.length, "lecture", "lectures")} play in the hall.`)];

  const names: Record<string, Named[]> = {
    workshop: named([...repos].sort((x, y) => y.happened_at.localeCompare(x.happened_at))),
    library: named(books),
    trophy_case: named(devpost.filter((d) => d.meta.winner).concat(devpost)),
    station: named(top ? [top] : []),
    registrar: [],
    lecture_hall: named(videos),
  };

  const months = MONTHS.map((label, n) => {
    const m = `2026-${String(n + 1).padStart(2, "0")}`;
    const cnt = (xs: Item[], f: (i: Item) => string = (i) => i.happened_at) => xs.filter((i) => f(i).slice(0, 7) === m).length;
    const aired = cnt(rl, (i) => i.meta.first_aired ?? i.happened_at);
    const bought = cnt(buys, (i) => i.meta.purchase_date ?? i.happened_at);
    const hours = stats?.months[m] ? r1(stats.months[m]) : 0;
    const fs: Fact[] = [
      fact("stars_saved", cnt(stars), `${plural(cnt(stars), "star", "stars")} saved`),
      fact("repos_shipped", cnt(repos), `${plural(cnt(repos), "repo", "repos")} shipped`),
      fact("hackathon_entries", cnt(devpost), plural(cnt(devpost), "hackathon entry", "hackathon entries")),
      fact("audiobook_hours", hours, `${hours} hours of audiobooks`),
      fact("episodes_published", cnt(eps), plural(cnt(eps), "own show episode", "own show episodes")),
      fact("tracks_first_aired", aired, `${plural(aired, "track", "tracks")} aired for the first time`),
      fact("tracks_bought", bought, `${plural(bought, "track", "tracks")} bought`),
    ].filter((f) => f.value > 0);
    return { month: m, label, facts: fs };
  });

  return {
    buildings, names, months,
    totals: { shows: showIds.size, plays: a.airplays.length, items: itemsTotal, courses: a.courses.length, credits, sources, repos: repos.length, devpost: devpost.length, winners, stars: stars.length, audiobooks: books.length, episodes: eps.length, pairs: a.pairs.length, matched: a.matchCount, newIn2026: newIn, videos: videos.length },
  };
}
