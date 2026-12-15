// The transcript page (B5, N6): composed from a campus's own stored rows, so every fact carries an itemId that is
// one of that campus's items by construction. No model call: the prose (degree citation, transcript opening) was
// already written and gated at ingest/enrollment, and is read back here.
import { randomUUID } from "node:crypto";
import { checkCitations } from "./citations";
import { CitationRejected } from "./compose";
import type { Db } from "./ctx";
import { fixUrls, parsePage, serialize } from "./page";

export interface TranscriptPageRow { pageId: string; openui: string; spoken: string; fromStacks: boolean }

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const humanDate = (d: unknown) => {
  const t = new Date(d as string);
  return Number.isNaN(t.getTime()) ? "" : `${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()}`;
};
const el = (typeName: string, props: Record<string, unknown>) => ({ type: "element", typeName, props });

/** Composes the page text and its spoken line from the campus's rows, checks it, and returns it unsaved. */
export async function composeTranscript(db: Db, campusId: string): Promise<{ openui: string; spoken: string; cited: string[] }> {
  const p = [campusId];
  const [items, courses, prose] = await Promise.all([
    db.query("select id, source, title, url, happened_at, meta from items where campus_id = $1 order by happened_at, id", p),
    db.query("select code, title, blurb, item_ids, credits from courses where campus_id = $1 order by code", p),
    db.query("select kind, ref, text from prose where campus_id = $1 and kind in ('degree','transcript')", p),
  ]);
  const byId = new Map<string, any>(items.rows.map((i) => [i.id, i]));
  const text = (kind: string, ref?: string) => prose.rows.find((r) => r.kind === kind && (!ref || r.ref === ref))?.text as string | undefined;

  const credits = courses.rows.reduce((n, c) => n + (c.credits ?? 0), 0);
  const cards = courses.rows.flatMap((c) => {
    const ids = ((c.item_ids ?? []) as string[]).filter((id) => byId.has(id));
    if (ids.length === 0) return []; // nothing to cite, nothing to show
    const counts = new Map<string, number>();
    for (const id of ids) counts.set(byId.get(id).source, (counts.get(byId.get(id).source) ?? 0) + 1);
    return [el("CourseCard", {
      itemId: ids[0], code: c.code, title: c.title, blurb: c.blurb ?? "",
      counts: [...counts].map(([source, count]) => ({ source, count })),
    })];
  });
  const wins = items.rows.filter((i) => i.source === "devpost" && i.meta?.winner === true).map((i) =>
    el("ItemCard", {
      itemId: i.id, title: i.title, source: "devpost", date: humanDate(i.happened_at),
      excerpt: Array.isArray(i.meta.prizes) ? i.meta.prizes.join("; ") : undefined, url: i.url ?? undefined,
    }));

  const template = `${items.rows.length} items earned ${credits} credits across ${cards.length} courses.`;
  const answer = text("transcript") ?? text("degree", "citation") ?? template;
  const root = el("TranscriptPage", { title: text("degree", "title") ?? "Official transcript", answer, blocks: [...cards, ...wins] });
  // Links come from the stored items and must be http(s); anything else is dropped, as on every composed page.
  const openui = serialize(fixUrls(root, new Map(items.rows.map((i) => [i.id, i.url]))));

  // The same checks every composed page passes: it parses against the library and cites only this campus's items.
  const { problems } = parsePage(openui);
  if (problems.length) throw new Error(`transcript did not validate: ${problems.join("; ")}`);
  const cites = checkCitations(openui, new Set(byId.keys()));
  if (!cites.ok) throw new CitationRejected(cites.unknown);
  return { openui, spoken: answer, cited: [...new Set([...cards, ...wins].map((b) => b.props.itemId as string))] };
}

/** What the stored page was built from; when it changes the page is rebuilt. */
async function signature(db: Db, campusId: string) {
  const { rows } = await db.query(
    `select (select count(*)::int from items where campus_id = $1) items, (select count(*)::int from courses where campus_id = $1) courses,
            (select count(*)::int from prose where campus_id = $1 and kind in ('degree','transcript')) prose`, [campusId]);
  return rows[0] as { items: number; courses: number; prose: number };
}
const same = (a: any, b: any) => a && b && a.items === b.items && a.courses === b.courses && a.prose === b.prose;
const spokenOf = (openui: string) => parsePage(openui).root?.props.answer ?? "";

/** The campus's stored transcript page: composed on first use, rebuilt in place (same id, so shared links hold) when its data changed. */
export async function issueTranscript(db: Db, campusId: string): Promise<TranscriptPageRow> {
  const find = async () => (await db.query("select id, openui, meta from pages where campus_id = $1 and kind = 'transcript' limit 1", [campusId])).rows[0];
  const sig = await signature(db, campusId);
  const have = await find();
  if (have && same(have.meta, sig)) return { pageId: have.id, openui: have.openui, spoken: spokenOf(have.openui), fromStacks: true };
  const t = await composeTranscript(db, campusId);
  if (have) {
    await db.query("update pages set openui = $2, cited_item_ids = $3, meta = $4, created_at = now() where id = $1", [have.id, t.openui, t.cited, JSON.stringify(sig)]);
    return { pageId: have.id, openui: t.openui, spoken: t.spoken, fromStacks: false };
  }
  const pageId = `pg_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  const { rows } = await db.query(
    `insert into pages (id, campus_id, kind, question, normalized, openui, cited_item_ids, meta) values ($1,$2,'transcript','Issue transcript',null,$3,$4,$5)
     on conflict (campus_id) where kind = 'transcript' do nothing returning id`,
    [pageId, campusId, t.openui, t.cited, JSON.stringify(sig)],
  );
  if (rows[0]) return { pageId, openui: t.openui, spoken: t.spoken, fromStacks: false };
  const won = await find(); // another request stored it first: serve its page so every caller gets one id
  return { pageId: won.id, openui: won.openui, spoken: spokenOf(won.openui), fromStacks: true };
}
