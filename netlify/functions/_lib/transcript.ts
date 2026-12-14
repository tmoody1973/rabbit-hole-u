// The transcript page (B5, N6): composed from a campus's own stored rows, so every fact carries an itemId that is
// one of that campus's items by construction. No model call: the prose (degree citation, transcript opening) was
// already written and gated at ingest/enrollment, and is read back here.
import { randomUUID } from "node:crypto";
import { checkCitations } from "./citations";
import { CitationRejected } from "./compose";
import type { Db } from "./ctx";
import { parsePage, serialize } from "./page";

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
  const openui = serialize(root);

  // The same checks every composed page passes: it parses against the library and cites only this campus's items.
  const { problems } = parsePage(openui);
  if (problems.length) throw new Error(`transcript did not validate: ${problems.join("; ")}`);
  const cites = checkCitations(openui, new Set(byId.keys()));
  if (!cites.ok) throw new CitationRejected(cites.unknown);
  return { openui, spoken: answer, cited: [...new Set([...cards, ...wins].map((b) => b.props.itemId as string))] };
}

/** The campus's stored transcript page, composed and stored on first use. */
export async function issueTranscript(db: Db, campusId: string): Promise<TranscriptPageRow> {
  const { rows } = await db.query("select id, openui, question from pages where campus_id = $1 and kind = 'transcript' order by created_at desc limit 1", [campusId]);
  if (rows[0]) return { pageId: rows[0].id, openui: rows[0].openui, spoken: parsePage(rows[0].openui).root?.props.answer ?? "", fromStacks: true };
  const t = await composeTranscript(db, campusId);
  const pageId = `pg_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
  await db.query(
    "insert into pages (id, campus_id, kind, question, normalized, openui, cited_item_ids) values ($1,$2,'transcript','Issue transcript',null,$3,$4)",
    [pageId, campusId, t.openui, t.cited],
  );
  return { pageId, openui: t.openui, spoken: t.spoken, fromStacks: false };
}
