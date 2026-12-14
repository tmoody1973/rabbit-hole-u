import { useMemo, useState } from "react";
import type { AudibleStats, CampusPayload } from "../shared/api";
import type { Item } from "../shared/types";
import { safeUrl } from "../openui/safeUrl";
import { setLens } from "../state/store";
import { fmtDate } from "./format";
import { PanelShell } from "./PanelShell";

const SHELF_TONES = ["#2F7F86", "#E0A12B", "#6B5BB5", "#B9583F", "#2E6B4F", "#D9452B", "#3F4F57"];
const SHELF_PREVIEW = 4;
const COVER_HOSTS = ["*.media-amazon.com"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "[N] stars · [N] audiobooks": the Library's stat line (hover card and panel subtitle). */
export function libraryStatLine(items: Item[]) {
  const n = (s: Item["source"]) => items.filter((i) => i.source === s).length;
  return `${n("github_star")} stars · ${n("audible")} audiobooks`;
}

const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const length = (min: unknown) => (typeof min === "number" && min > 0 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : undefined);

export function LibraryPanel({ data, onClose }: { data: CampusPayload; onClose: () => void }) {
  const items = data.buildings.library.items;
  const [wing, setWing] = useState<"stacks" | "audible">("stacks");
  const stars = useMemo(() => items.filter((i) => i.source === "github_star"), [items]);
  const books = useMemo(() => items.filter((i) => i.source === "audible"), [items]);
  const tab = (id: typeof wing, label: string) => (
    <button
      role="tab"
      aria-selected={wing === id}
      onClick={() => setWing(id)}
      className={`min-h-11 rounded-full border-2 border-ink px-4 text-sm font-bold ${wing === id ? "bg-ink text-paper" : "bg-transparent"}`}
    >
      {label}
    </button>
  );
  return (
    <PanelShell title="Library" eyebrow="Stacks" subtitle={libraryStatLine(items)} tone="teal" onClose={onClose}>
      <div role="tablist" aria-label="Library wings" className="flex flex-wrap gap-2">
        {tab("stacks", "Main stacks: GitHub stars")}
        {tab("audible", "Second wing: Audible")}
      </div>
      {wing === "stacks" ? <Stacks stars={stars} courses={data.courses} /> : <AudibleWing books={books} stats={data.audible} />}
    </PanelShell>
  );
}

function Stacks({ stars, courses }: { stars: Item[]; courses: CampusPayload["courses"] }) {
  const shelves = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const s of stars) {
      const k = str(s.meta.shelf) ?? "Unshelved";
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  }, [stars]);
  return (
    <>
      {shelves.map(([name, list], k) => (
        <Shelf key={name} name={name} list={list} tone={SHELF_TONES[k % SHELF_TONES.length]} course={courseFor(list, courses)} />
      ))}
      <p className="rounded-xl bg-[#D6ECEE] px-4 py-3 text-sm">Shelves follow the course catalog. A star shows up on the reading list of any project it came before.</p>
    </>
  );
}

/** The course holding most of the shelf's stars, if any. */
function courseFor(list: Item[], courses: CampusPayload["courses"]) {
  const ids = new Set(list.map((i) => i.id));
  const scored = courses.map((c) => ({ c, n: c.itemIds.filter((id) => ids.has(id)).length })).filter((x) => x.n > 0);
  return scored.sort((a, b) => b.n - a.n)[0]?.c;
}

function Shelf({ name, list, tone, course }: { name: string; list: Item[]; tone: string; course?: CampusPayload["courses"][number] }) {
  const [all, setAll] = useState(false);
  const shown = all ? list : list.slice(0, SHELF_PREVIEW);
  return (
    <section aria-label={`Shelf: ${name}`} data-count={list.length} className="grid gap-2.5">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-heading text-lg font-bold">Shelf: {name}</h3>
        {course && (
          <button type="button" onClick={() => setLens({ kind: "course", courseId: course.code })} className="min-h-11 text-sm font-semibold underline">
            Course {course.code}
          </button>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {shown.map((s) => (
          <StarCard key={s.id} s={s} tone={tone} />
        ))}
      </div>
      {list.length > SHELF_PREVIEW && (
        <button type="button" aria-expanded={all} onClick={() => setAll(!all)} className="w-fit text-sm text-slate underline">
          {all ? "Show fewer" : `${list.length - SHELF_PREVIEW} more on this shelf`}
        </button>
      )}
    </section>
  );
}

function StarCard({ s, tone }: { s: Item; tone: string }) {
  const href = safeUrl(s.url);
  const body = (
    <>
      <span className="text-sm font-semibold break-words">{s.title}</span>
      {s.summary && <span className="line-clamp-3 text-xs text-slate">{s.summary}</span>}
      <span className="text-xs text-slate">Starred {fmtDate(s.happenedAt)}</span>
    </>
  );
  const cls = "flex flex-col gap-1.5 rounded-xl border border-[#D9CBAA] border-t-[6px] bg-white p-3.5 no-underline";
  return href ? (
    <a href={href} target="_blank" rel="noreferrer" className={cls} style={{ borderTopColor: tone }}>
      {body}
    </a>
  ) : (
    <div className={cls} style={{ borderTopColor: tone }}>{body}</div>
  );
}

function AudibleWing({ books, stats }: { books: Item[]; stats?: AudibleStats }) {
  return (
    <>
      <section className="grid gap-2 rounded-xl bg-[#D6ECEE] p-4">
        {stats ? (
          <>
            <p className="font-heading text-xl font-bold">{stats.totalHours.toFixed(1)} h listened in 2026</p>
            <MonthBars hours={stats.byMonth} />
          </>
        ) : (
          <p className="text-sm">Listening hours aren&apos;t on file yet. {books.length} audiobooks are.</p>
        )}
      </section>
      {books.map((b) => (
        <BookCard key={b.id} b={b} />
      ))}
    </>
  );
}

function MonthBars({ hours }: { hours: number[] }) {
  const max = Math.max(...hours, 0.001);
  return (
    <div role="img" aria-label={`Listening hours by month: ${hours.map((h, i) => `${MONTHS[i]} ${h.toFixed(1)}`).join(", ")}`} className="flex h-16 items-end gap-1">
      {MONTHS.map((m, i) => (
        <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-0.5">
          <div data-testid="month-bar" className="w-full rounded-t bg-teal" style={{ height: `${Math.max(((hours[i] ?? 0) / max) * 100, hours[i] ? 4 : 0)}%` }} />
          <span aria-hidden="true" className="text-[10px] text-slate">{m[0]}</span>
        </div>
      ))}
    </div>
  );
}

function BookCard({ b }: { b: Item }) {
  const href = safeUrl(b.url);
  const cover = safeUrl(b.meta.cover_url, COVER_HOSTS);
  const narrator = str(b.meta.narrators);
  const len = length(b.meta.runtime_min);
  const genre = str(b.meta.genre);
  return (
    <article className="flex gap-3 rounded-xl border border-[#D9CBAA] border-t-[6px] border-t-teal bg-white p-3.5">
      {cover && <img src={cover} alt={`Cover of ${b.title}`} className="h-24 w-24 shrink-0 rounded-lg object-cover" />}
      <div className="grid min-w-0 content-start gap-0.5 text-sm">
        {href ? (
          <a href={href} target="_blank" rel="noreferrer" className="font-heading text-base font-bold underline">{b.title}</a>
        ) : (
          <span className="font-heading text-base font-bold">{b.title}</span>
        )}
        {str(b.meta.authors) && <span>{str(b.meta.authors)}</span>}
        {narrator && <span className="text-slate">Narrated by {narrator}</span>}
        <span className="text-slate">{[len, `added ${fmtDate(b.happenedAt)}`].filter(Boolean).join(" · ")}</span>
        {genre && <span className="line-clamp-1 text-xs text-slate" title={genre}>{genre}</span>}
        {b.meta.borrowed === true && <span className="w-fit rounded-md bg-gold/30 px-2 py-0.5 text-xs font-bold">borrowed</span>}
      </div>
    </article>
  );
}
