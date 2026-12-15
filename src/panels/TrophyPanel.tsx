import { useMemo, useState } from "react";
import type { CampusPayload } from "../shared/api";
import type { Item } from "../shared/types";
import { safeUrl } from "../openui/safeUrl";
import { fmtDate } from "./format";
import { PanelShell } from "./PanelShell";

type Filter = "entries" | "wins" | "placed";

const prizesOf = (i: Item): string[] => (Array.isArray(i.meta.prizes) ? i.meta.prizes.filter((p): p is string => typeof p === "string") : []);
const isWin = (i: Item) => i.meta.winner === true;
// The counts come from the server's `placements` (one per entry, best placement); this only picks which cards the third
// tile lists. Devpost has no finalist field, so it matches the prize text.
const isPlaced = (i: Item) => prizesOf(i).some((p) => /finalist|honorable mention/i.test(p));

/** Tile numbers: entries from the items, placements from the server (falls back to the item flags before it serves them). */
export function trophyStats(data: CampusPayload) {
  const items = data.buildings.trophy_case.items;
  const p = data.placements;
  return {
    entries: items.length,
    wins: p?.winner ?? items.filter(isWin).length,
    placed: (p?.finalist ?? 0) + (p?.honorable ?? 0),
  };
}

const SHOW: Record<Filter, (i: Item) => boolean> = { entries: () => true, wins: isWin, placed: isPlaced };

export function TrophyPanel({ data, onClose }: { data: CampusPayload; onClose: () => void }) {
  const items = data.buildings.trophy_case.items;
  const [filter, setFilter] = useState<Filter>("entries");
  const stats = useMemo(() => trophyStats(data), [data]);
  // Wins first (lit), then newest.
  const shown = useMemo(
    () => items.filter(SHOW[filter]).sort((a, b) => Number(isWin(b)) - Number(isWin(a)) || b.happenedAt.localeCompare(a.happenedAt)),
    [items, filter],
  );
  const tile = (id: Filter, n: number, label: string) => (
    <button
      type="button"
      aria-pressed={filter === id}
      onClick={() => setFilter(id)}
      className={`grid min-h-20 content-center rounded-xl border px-4 py-3 text-left ${filter === id ? "border-2 border-gold bg-[#FFF3CF]" : "border-[#D9CBAA] bg-white"}`}
    >
      <span className="font-heading text-3xl font-bold">{n}</span>
      <span className="text-sm text-slate">{label}</span>
    </button>
  );
  return (
    <PanelShell title="Trophy case" subtitle="Hackathon entries from Devpost" tone="trophy" onClose={onClose}>
      <div className={`grid gap-3 ${stats.placed > 0 ? "grid-cols-3" : "grid-cols-2"}`}>
        {tile("entries", stats.entries, "entries")}
        {tile("wins", stats.wins, "wins")}
        {stats.placed > 0 && tile("placed", stats.placed, "finalist or honorable mention")}
      </div>
      {shown.length === 0 ? (
        <p className="text-slate">Nothing in this case yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">{shown.map((i) => <Entry key={i.id} item={i} />)}</div>
      )}
    </PanelShell>
  );
}

function Entry({ item }: { item: Item }) {
  const href = safeUrl(item.url);
  const win = isWin(item);
  const hack = typeof item.meta.hackathon === "string" ? item.meta.hackathon : null;
  const prizes = prizesOf(item);
  return (
    <article data-item-id={item.id} className={`grid content-start gap-1 rounded-xl border px-4 py-3 ${win ? "border-2 border-gold bg-[#FFF3CF]" : "border-[#D9CBAA] bg-white"}`}>
      <p className={`text-xs font-bold uppercase ${win ? "text-[#7A5A07]" : "text-slate"}`}>
        {win ? `WINNER${prizes.length ? `: ${prizes.join(", ")}` : ""}` : "Entered"}
      </p>
      <h3 className="font-heading text-lg font-bold">
        {href ? <a href={href} target="_blank" rel="noreferrer" className="underline decoration-ink/30 hover:decoration-ink">{item.title}</a> : item.title}
      </h3>
      <p className="text-sm text-slate">{[hack, win ? fmtDate(item.happenedAt) : null].filter(Boolean).join(", ")}</p>
    </article>
  );
}
