import { useEffect, useState } from "react";
import { fmtDate } from "../panels/format";
import type { CampusPayload } from "../shared/api";
import { setTrail } from "../state/store";

const str = (v: unknown) => (typeof v === "string" ? v : undefined);
const DAY = 86_400_000;

/** The payload's day count, or the gap between the two dates when it is missing, or null. */
function daysBetween(p: CampusPayload["pairs"][number], boughtAt: string): number | null {
  const n = Number(p.days);
  if (Number.isFinite(n)) return Math.max(0, Math.round(n));
  const gap = (Date.parse(p.track.happenedAt) - Date.parse(boughtAt)) / DAY;
  return Number.isFinite(gap) ? Math.max(0, Math.round(gap)) : null;
}

/** S9: tracks Tarik bought on Apple in 2026 and the Rhythm Lab later aired. One row per pair; pressing one lights its trail, pressing it again turns it off. */
export function BoughtOnAir({ pairs }: { pairs: CampusPayload["pairs"] }) {
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => () => setTrail(null), []);
  if (!pairs.length) return <p className="text-sm text-slate"><b>Off the air.</b> No bought-then-aired pairs on file.</p>;
  const pick = (id: string) => {
    const next = open === id ? null : id;
    setOpen(next);
    setTrail(next);
  };
  return (
    <div className="grid gap-2">
      <p className="m-0 text-sm font-bold">{pairs.length} tracks bought, then aired</p>
      <ul className="m-0 grid list-none gap-2 p-0">
        {pairs.map((p) => {
          const bought = str(p.purchase.meta.purchase_date) ? `${str(p.purchase.meta.purchase_date)}T00:00:00Z` : p.purchase.happenedAt;
          const days = daysBetween(p, bought);
          const on = open === p.purchase.id;
          return (
            <li key={p.purchase.id} className={`rounded-xl border ${on ? "border-2 border-brick" : "border-[#D9CBAA]"}`}>
              <button type="button" aria-pressed={on} onClick={() => pick(p.purchase.id)} className="grid min-h-11 w-full gap-0.5 px-3 py-2 text-left text-sm" aria-label={`Show the trail for ${p.purchase.title}`}>
                <span className="flex items-baseline justify-between gap-2">
                  <b>{p.purchase.title}</b>
                  {days !== null && <span className="rounded-full bg-[#FFE2D9] px-2 py-0.5 text-xs font-bold">{days} {days === 1 ? "day" : "days"}</span>}
                </span>
                <span className="text-slate">{str(p.purchase.meta.artist)}</span>
                <span className="text-xs text-slate">Bought {fmtDate(bought)} → First aired {fmtDate(p.track.happenedAt)}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
