import type { CampusPayload } from "../../../src/shared/api";
import type { BuildingId, CommitteeSeat, Course, CrateTrack, Item, Source, Wrapped } from "../../../src/shared/types";
import type { Db } from "./ctx";

export const BUILDINGS: BuildingId[] = ["workshop", "library", "lecture_hall", "trophy_case", "station", "registrar", "bookstore"];
type Rows = Record<string, any>[];
const all = async (db: Db, sql: string, params: unknown[] = []): Promise<Rows> => (await db.query(sql, params)).rows;
const iso = (d: unknown) => (d instanceof Date ? d.toISOString() : String(d));
const day = (d: unknown) => iso(d).slice(0, 10);

export const toItem = (r: Rows[number]): Item => ({
  id: r.id, campusId: r.campus_id, source: r.source as Source, building: r.building as BuildingId, title: r.title,
  summary: r.summary, url: r.url, happenedAt: iso(r.happened_at), meta: r.meta ?? {},
});

/** 0 to 11; items dated outside 2026 clamp to the nearest end of the year. */
const monthOf = (at: string) => (at < "2026" ? 0 : at >= "2027" ? 11 : Number(at.slice(5, 7)) - 1);

function buildings(items: Item[]): CampusPayload["buildings"] {
  const out = {} as CampusPayload["buildings"];
  for (const id of BUILDINGS) {
    const mine = items.filter((i) => i.building === id); // items arrive newest first
    const counts = new Array<number>(12).fill(0);
    for (const i of mine) counts[monthOf(i.happenedAt)]++;
    let run = 0;
    const byMonth = counts.map((n) => (run += n));
    const first = counts.findIndex((n) => n > 0);
    out[id] = {
      count: mine.length, items: mine, byMonth, firstMonth: first < 0 ? null : first,
      latest: mine[0] ? { title: mine[0].title, happenedAt: mine[0].happenedAt } : null,
    };
  }
  return out;
}

export async function wrapped(db: Db, campusId: string): Promise<Wrapped> {
  // every airplay row joined to its Rhythm Lab item; "artist" is the billed lead artist
  const base = `from airplays a join items i on i.id = a.track_item_id and i.campus_id = $1 and i.source = 'rhythm_lab'`;
  // "new music": first-time tracks from regular shows, not catalog pulls or themed-special picks (469 of 642 on the reference page)
  const freshSql = `((i.meta->>'new_to_show') = 'true' and i.meta->>'status' in ('unverified_first_aired_2026', 'verified_2026_release'))`;
  const confirmed = `${base} where (i.meta->>'new_in_2026') = 'true' and i.meta->>'release_date' is not null`;
  const p = [campusId];
  const [[tot], [fresh], months, top, debut, rel, lab, specials] = await Promise.all([
    all(db, `select count(distinct a.show_id)::int shows, count(*)::int plays, count(distinct a.track_item_id)::int tracks,
      count(distinct i.meta->>'artist')::int billings, min(a.show_date)::text first, max(a.show_date)::text last ${base}`, p),
    all(db, `with t as (select distinct on (a.track_item_id) i.meta ${base} order by a.track_item_id, a.show_date, a.show_id, a.hour, a.position)
      select count(*) filter (where (meta->>'new_to_show') = 'true')::int n,
        count(*) filter (where (meta->>'new_to_show') = 'true' and meta->>'status' in ('unverified_first_aired_2026', 'verified_2026_release'))::int regular from t`, p),
    all(db, `with t as (select distinct on (a.track_item_id) a.show_date, i.meta ${base} order by a.track_item_id, a.show_date, a.show_id, a.hour, a.position)
      select extract(month from show_date)::int m, count(*)::int n from t
      where (meta->>'new_to_show') = 'true' and meta->>'status' in ('unverified_first_aired_2026', 'verified_2026_release') group by 1`, p),
    all(db, `select i.meta->>'artist' artist, count(*)::int plays, count(distinct a.show_id)::int shows ${base}
      where i.meta->>'artist' is not null group by 1 order by plays desc, shows desc, artist limit 12`, p),
    all(db, `select i.meta->>'artist' artist, count(*)::int plays ${base} where i.meta->>'artist' is not null group by 1
      having bool_and(${freshSql}) and min(coalesce(i.meta->>'first_aired', '2026-01-01')) >= '2026-01-01'
      order by plays desc, artist`, p),
    all(db, `select i.meta->>'artist' artist, coalesce(i.meta->>'release', i.title) release, i.meta->>'release_date' release_date,
      i.meta->>'release_type' release_type, count(distinct a.track_item_id)::int tracks ${confirmed}
      group by 1, 2, 3, 4 order by tracks desc, release_date, artist, release`, p),
    all(db, `select i.meta->>'label' label, i.meta->>'artist' artist, count(distinct a.track_item_id)::int tracks ${confirmed}
      and i.meta->>'label' is not null group by 1, 2`, p),
    all(db, `select a.show_id, min(a.show_date)::text date, min(a.show_title) title, min(a.theme) theme, count(*)::int tracks,
      count(distinct i.meta->>'artist')::int artists, array_agg(distinct i.meta->>'artist') filter (where i.meta->>'artist' is not null) names
      ${base} where a.is_special group by a.show_id order by date`, p),
  ]);
  const newByMonth = new Array<number>(12).fill(0);
  for (const m of months) newByMonth[m.m - 1] = m.n;
  const byLabel = new Map<string, { tracks: number; artists: { artist: string; n: number }[] }>();
  for (const r of lab) {
    const l = byLabel.get(r.label) ?? { tracks: 0, artists: [] };
    byLabel.set(r.label, { tracks: l.tracks + r.tracks, artists: [...l.artists, { artist: r.artist, n: r.tracks }] });
  }
  return {
    shows: tot.shows, plays: tot.plays, tracks: tot.tracks, artistBillings: tot.billings, firstDate: tot.first, lastDate: tot.last,
    newToShow: fresh.n, returning: tot.tracks - fresh.n, newRegular: fresh.regular,
    topArtists: top.map((t) => ({ artist: t.artist, plays: t.plays, shows: t.shows })),
    debutCount: debut.length, debuts: debut.slice(0, 25).map((d) => ({ artist: d.artist, plays: d.plays })),
    releases: rel.slice(0, 12).map((r) => ({ artist: r.artist, release: r.release, releaseDate: r.release_date, releaseType: r.release_type, tracks: r.tracks })),
    releaseCount: rel.length, releaseTracks: rel.reduce((n, r) => n + r.tracks, 0),
    labels: [...byLabel.entries()]
      .map(([label, l]) => ({ label, tracks: l.tracks, artists: l.artists.sort((a, b) => b.n - a.n || a.artist.localeCompare(b.artist)).slice(0, 2).map((a) => a.artist) }))
      .sort((a, b) => b.tracks - a.tracks || a.label.localeCompare(b.label)).slice(0, 12),
    newByMonth,
    specials: specials.map((s) => ({ showId: s.show_id, date: s.date, title: s.title, theme: s.theme, tracks: s.tracks, artists: s.artists, artistNames: s.names ?? [] })),
  };
}

// Only the states enroll.ts writes count as enrolling; anything else is a broken campus, not a pending one.
const statusOf = (s: string | null): CampusPayload["status"] =>
  s === "ready" ? "ready" : s === "enrolling" || s === "queued" ? "enrolling" : "error";

/** The whole campus payload, or null when the id is neither "owner" nor an enrolled visitor. */
/** Same shape as CampusPayload["audible"] (src/shared/api.ts, panels lane); declared here until that field lands on this branch. */
export type AudibleStats = { totalHours: number; byMonth: number[] };

/** A bad stats row must not take the whole campus down: log it and leave `audible` out. */
function parseAudible(text: string | undefined): AudibleStats | undefined {
  if (!text) return undefined;
  try {
    const v = JSON.parse(text);
    const ok = v && typeof v.totalHours === "number" && Number.isFinite(v.totalHours) && v.totalHours >= 0
      && Array.isArray(v.byMonth) && v.byMonth.length === 12 && v.byMonth.every((n: unknown) => typeof n === "number" && Number.isFinite(n) && n >= 0);
    if (ok) return { totalHours: v.totalHours, byMonth: v.byMonth };
    console.error("owner:audible:stats has an unexpected shape; omitting audible");
  } catch (e) {
    console.error("owner:audible:stats is not valid JSON; omitting audible", (e as Error).message);
  }
  return undefined;
}

/** A committee seat plus its gateway receipt (numbers only); the key is left out when the seat has none. */
export type SeatReceipt = { provider: string; model: string; tokensIn: number; tokensOut: number; costUsd?: number };
const seatOf = (r: Rows[number]) => ({
  seat: r.seat, provider: r.provider, model: r.model, report: r.report, vote: r.vote,
  ...(r.rm ? { receipt: { provider: r.rp, model: r.rm, tokensIn: r.tokens_in, tokensOut: r.tokens_out, ...(r.cost_usd == null ? {} : { costUsd: Number(r.cost_usd) }) } satisfies SeatReceipt } : {}),
});

export type Placements = { winner: number; finalist: number; honorable: number };

/** Devpost entries by best placement (winner > finalist > honorable), read from the prize text Devpost shows; one count per entry. */
export function placementsOf(items: Pick<Item, "source" | "meta">[]): Placements {
  const out = { winner: 0, finalist: 0, honorable: 0 };
  for (const i of items) {
    if (i.source !== "devpost") continue;
    const prizes = Array.isArray(i.meta.prizes) ? (i.meta.prizes as unknown[]).filter((p): p is string => typeof p === "string" && p.trim() !== "") : [];
    const other = (p: string) => !/finalist|hono(?:u)?rable/i.test(p);
    if (prizes.some(other)) out.winner++;
    else if (prizes.some((p) => /finalist/i.test(p))) out.finalist++;
    else if (prizes.length) out.honorable++;
  }
  return out;
}

export async function loadCampus(db: Db, id: string): Promise<(CampusPayload & { audible?: AudibleStats; placements: Placements }) | null> {
  let status: CampusPayload["status"] = "ready";
  if (id !== "owner") {
    const [row] = await all(db, "select status, coalesce(expires_at < now(), false) as dead from campuses where id = $1", [id]);
    if (!row || row.status === "expired" || row.dead) return null; // an expired campus is gone, like an unknown one
    status = statusOf(row.status);
  }
  const p = [id];
  const [itemRows, courseRows, lists, pa, prose, cost, migs, seats, top, last5, w] = await Promise.all([
    all(db, "select * from items where campus_id = $1 order by happened_at desc, id", p),
    all(db, "select id, code, title, blurb, item_ids, credits from courses where campus_id = $1 order by code", p),
    all(db, "select project_item_id, source_item_id from reading_lists where campus_id = $1", p),
    all(db, "select building, text from pa_lines where campus_id = $1 order by building, length(id), id", p),
    all(db, "select kind, ref, text from prose where campus_id = $1 and kind in ('countdown','degree','audible')", p),
    all(db, "select coalesce(sum(cost_usd), 0)::float8 cost, count(distinct provider)::int providers, count(*)::int calls from receipts where campus_id = $1", p),
    all(db, "select name, items_added, applied_at from campus_migrations where campus_id = $1 order by applied_at, name", p),
    all(db, `select c.seat, c.provider, c.model, c.report, c.vote, r.provider rp, r.model rm, r.tokens_in, r.tokens_out, r.cost_usd
      from committee c left join receipts r on r.id = c.receipt_id where c.campus_id = $1 order by c.ctid`, p),
    // I5: only requests that produced a stored answer page; visitor-typed text with no page is never shown.
    all(db, `select (array_agg(r.question order by r.created_at desc, r.id desc))[1] question, count(*)::int n from requests r
      join pages pg on pg.id = r.page_id and pg.kind = 'answer'
      where r.campus_id = $1 and r.created_at > now() - interval '7 days' group by regexp_replace(r.normalized, E'^\\001[^\\001]*\\001', '') order by n desc, max(r.created_at) desc limit 5`, p),
    all(db, `select r.question, r.created_at from requests r join pages pg on pg.id = r.page_id and pg.kind = 'answer'
      where r.campus_id = $1 order by r.created_at desc, r.id desc limit 5`, p),
    wrapped(db, id),
  ]);
  const items = itemRows.map(toItem);
  const byId = new Map(items.map((i) => [i.id, i]));

  const courses: Course[] = courseRows.map((c) => ({ id: c.id, code: c.code, title: c.title, blurb: c.blurb, itemIds: c.item_ids ?? [], credits: c.credits }));
  const coursesByBuilding = Object.fromEntries(courses.map((c) => {
    const counts = Object.fromEntries(BUILDINGS.map((b) => [b, 0])) as Record<BuildingId, number>;
    for (const i of c.itemIds) { const b = byId.get(i)?.building; if (b) counts[b]++; }
    return [c.code, counts];
  }));

  const stop = (n: number, i: Item) => ({ n, itemId: i.id, building: i.building, title: i.title, date: day(i.happenedAt) });
  const trails: CampusPayload["trails"] = {};
  for (const l of lists) {
    const src = byId.get(l.source_item_id);
    if (src) (trails[l.project_item_id] ??= []).push(stop(0, src));
  }
  for (const [k, stops] of Object.entries(trails)) trails[k] = stops.sort((a, b) => a.date.localeCompare(b.date)).map((s, n) => ({ ...s, n: n + 1 }));

  const pairs: CampusPayload["pairs"] = [];
  for (const purchase of items) {
    const pair = purchase.meta.pair as { track_id?: string; days?: number } | undefined;
    const track = pair?.track_id ? byId.get(pair.track_id) : undefined;
    if (!pair || !track) continue;
    pairs.push({ purchase, track, days: Number(pair.days) });
    trails[purchase.id] = [stop(1, purchase), stop(2, track)]; // S9: purchase to station
  }

  const lines = new Map(prose.filter((r) => r.kind === "countdown").map((r) => [r.ref, r.text as string]));
  const countdown = items
    .filter((i) => i.meta.countdown)
    .map((i) => {
      const c = i.meta.countdown as { rank: number; score: number };
      const music = i.meta.music as { preview_url?: string } | undefined;
      return { rank: c.rank, itemId: i.id, score: c.score, line: lines.get(i.id) ?? "", previewUrl: music?.preview_url ?? null };
    })
    .sort((a, b) => a.rank - b.rank);

  const crate: CrateTrack[] = items.filter((i) => i.source === "rhythm_lab").reverse().map((i) => {
    const m = i.meta as Record<string, any>;
    return {
      itemId: i.id, artist: m.artist ?? "", title: i.title, firstAired: day(i.happenedAt), newIn2026: m.new_in_2026 === true,
      previewUrl: m.music?.preview_url ?? null, artworkUrl: m.music?.artwork_url ?? null, appleUrl: m.music?.apple_url ?? null, url: i.url,
    };
  });

  const audibleRow = prose.find((r) => r.kind === "audible" && r.ref === "stats")?.text as string | undefined;
  const audible = parseAudible(audibleRow);
  const deg = (k: string) => prose.find((r) => r.kind === "degree" && r.ref === k)?.text as string | undefined;
  return {
    buildings: buildings(items), courses, coursesByBuilding, trails,
    paLines: pa.map((r) => ({ building: r.building, text: r.text })),
    wrapped: w, crate, pairs, countdown,
    colophon: { costUsd: cost[0].cost, providers: cost[0].providers, calls: cost[0].calls },
    migrations: { count: migs.length, list: migs.map((m) => ({ name: m.name, itemsAdded: m.items_added, appliedAt: iso(m.applied_at) })) },
    placements: placementsOf(items),
    committee: seats.map(seatOf) as CommitteeSeat[],
    degree: deg("title") && deg("citation") ? { title: deg("title")!, citation: deg("citation")! } : null,
    requests: { top: top.map((t) => ({ question: t.question, n: t.n })), last5: id === "owner" ? last5.map((r) => ({ question: r.question, at: iso(r.created_at) })) : [] },
    ...(audible ? { audible } : {}),
    status,
  };
}
