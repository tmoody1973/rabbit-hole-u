import { useState } from "react";
import { fmtDate } from "../panels/format";
import type { CrateTrack } from "../shared/types";
import { PreviewButton } from "./PreviewButton";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** The Rhythm Lab crate (S8): every imported track, grouped by month first aired, each with artist, title and date. */
export function Crate({ crate }: { crate: CrateTrack[] }) {
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (!crate.length) return <p className="text-sm text-slate"><b>Off the air.</b> No Rhythm Lab tracks on file.</p>;
  const by = new Map<string, CrateTrack[]>();
  for (const t of [...crate].sort((a, b) => a.firstAired.localeCompare(b.firstAired))) by.set(t.firstAired.slice(0, 7), [...(by.get(t.firstAired.slice(0, 7)) ?? []), t]);
  const toggle = (k: string) => setOpen((s) => new Set(s.has(k) ? [...s].filter((x) => x !== k) : [...s, k]));
  return (
    <div className="grid gap-2">
      <p className="m-0 text-sm font-bold">{crate.length} tracks aired in 2026</p>
      {[...by.entries()].map(([k, tracks]) => {
        const name = `${MONTHS[Number(k.slice(5, 7)) - 1] ?? k} ${k.slice(0, 4)}`;
        return (
          <div key={k} className="rounded-xl border border-[#D9CBAA]">
            <button type="button" aria-expanded={open.has(k)} onClick={() => toggle(k)} className="flex min-h-11 w-full items-center justify-between px-3 text-left font-bold">
              <span>{name}</span>
              <span className="text-xs font-normal text-slate">{tracks.length} tracks</span>
            </button>
            {open.has(k) && (
              <ul className="m-0 grid list-none gap-2 px-3 pb-3">
                {tracks.map((t) => (
                  <li key={t.itemId} className="grid gap-1 border-t border-[#EADFC8] pt-2 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <b>{t.title}</b>
                      <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: t.newIn2026 ? "#D6ECEE" : "#EFE7D6" }}>
                        {t.newIn2026 ? "New in 2026" : "From the crate"}
                      </span>
                    </div>
                    <span className="text-slate">{t.artist}</span>
                    <span className="text-xs text-slate">{fmtDate(`${t.firstAired}T00:00:00Z`)}</span>
                    <PreviewButton track={t} fullUrl={t.appleUrl} lazy />
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
    </div>
  );
}
