import { useEffect, useMemo, useState } from "react";
import type { CampusPayload } from "../shared/api";
import type { Item, Source } from "../shared/types";
import { safeUrl } from "../openui/safeUrl";
import { setTrail, setTrailWalking, useApp } from "../state/store";
import { TRAIL_ROWS } from "../state/lens";
import { fmtDate } from "./format";
import { PanelShell } from "./PanelShell";

const MAX_ROWS = TRAIL_ROWS; // the map draws a marker for exactly these rows
const DAY = 86_400_000;

/** Chip label and tint per source; episodes use the Station tint (U10). */
const CHIP: Partial<Record<Source, { label: string; bg: string }>> = {
  github_star: { label: "Star", bg: "#D6ECEE" },
  audible: { label: "Book", bg: "#D6ECEE" },
  youtube: { label: "Video", bg: "#E4DFF6" },
  own_podcast: { label: "Episode", bg: "#FFE2D9" },
  spotify_episode: { label: "Episode", bg: "#FFE2D9" },
  rhythm_lab: { label: "Track", bg: "#FFE2D9" },
  spotify_track: { label: "Track", bg: "#FFE2D9" },
  apple_purchase: { label: "Purchase", bg: "#DDEFE4" },
};

const plural = (n: number) => `${n} ${n === 1 ? "day" : "days"}`;
const daysBefore = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / DAY));

export function WorkshopPanel({ data, onClose }: { data: CampusPayload; onClose: () => void }) {
  const repos = data.buildings.workshop.items;
  const byId = useMemo(() => new Map(Object.values(data.buildings).flatMap((b) => b.items).map((i) => [i.id, i])), [data]);
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => () => setTrail(null), []);
  const pick = (id: string) => {
    const next = open === id ? null : id;
    setOpen(next);
    setTrail(next);
  };
  return (
    <PanelShell title="Workshop" eyebrow="Shipped" subtitle={`${repos.length} projects shipped in 2026`} tone="brick" onClose={onClose}>
      {repos.map((r) => (
        <Project key={r.id} repo={r} open={open === r.id} onPick={() => pick(r.id)} stops={data.trails[r.id] ?? []} byId={byId} />
      ))}
    </PanelShell>
  );
}

function Project({ repo, open, onPick, stops, byId }: { repo: Item; open: boolean; onPick: () => void; stops: CampusPayload["trails"][string]; byId: Map<string, Item> }) {
  const href = safeUrl(repo.url);
  const rows = stops.slice(0, MAX_ROWS);
  const at = useApp((s) => s.trailStop);
  const walking = useApp((s) => s.trailWalking);
  return (
    <div className={`rounded-2xl border bg-white ${open ? "border-2 border-brick" : "border-[#D9CBAA]"}`}>
      <button type="button" aria-expanded={open} onClick={onPick} className="flex min-h-14 w-full items-center justify-between gap-3 px-4 text-left">
        <span className="font-heading text-lg font-bold">{repo.title}</span>
        <span className="text-sm text-slate">Shipped {fmtDate(repo.happenedAt)}</span>
      </button>
      {open && (
        <div className="grid gap-3 px-4 pb-4">
          {repo.summary && <p>{repo.summary}</p>}
          {href && (
            <a href={href} target="_blank" rel="noreferrer" className="w-fit text-sm font-bold underline">
              Repo
            </a>
          )}
          <h3 className="border-t border-[#E8D9B5] pt-3 text-xs font-bold tracking-wide text-[#9B3F23] uppercase">Reading list: what came before it</h3>
          {rows.length === 0 ? (
            <p className="text-sm text-slate">No earlier items on file for this one.</p>
          ) : (
            <ol aria-label="Reading list" className="grid gap-2">
              {rows.map((s) => {
                const it = byId.get(s.itemId);
                const chip = it ? CHIP[it.source] : undefined;
                const link = safeUrl(it?.url);
                return (
                  <li key={s.itemId} aria-current={at === s.n ? "step" : undefined} className={`flex items-center gap-2.5 rounded-lg text-sm ${at === s.n ? "bg-gold/30 ring-2 ring-gold" : ""}`}>
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-paper">{s.n}</span>
                    <span className="w-[4.5rem] shrink-0 rounded-md py-0.5 text-center text-xs font-semibold" style={{ background: chip?.bg ?? "#EEE" }}>
                      {chip?.label ?? "Item"}
                    </span>
                    {link ? (
                      <a href={link} target="_blank" rel="noreferrer" className="flex-1 underline">
                        {s.title}
                      </a>
                    ) : (
                      <span className="flex-1">{s.title}</span>
                    )}
                    <span className="shrink-0 text-xs text-slate">{plural(daysBefore(s.date, repo.happenedAt))} before</span>
                  </li>
                );
              })}
            </ol>
          )}
          {rows.length > 0 && (
            <div className="flex gap-3">
              <button type="button" disabled={walking} onClick={() => setTrailWalking(true)} className="min-h-11 flex-1 rounded-full bg-ink px-4 text-sm font-bold text-paper disabled:opacity-60">
                {walking ? "Walking…" : "Walk the trail"}
              </button>
              <button type="button" onClick={onPick} className="min-h-11 flex-1 rounded-full border-2 border-ink px-4 text-sm font-bold">
                Hide trail
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
