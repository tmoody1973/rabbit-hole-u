import { fmtDate } from "../panels/format";
import type { CampusPayload } from "../shared/api";
import { setTrail } from "../state/store";

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

/** S9: tracks Tarik bought on Apple in 2026 and the Rhythm Lab later aired. One row per pair; pressing one lights its trail. */
export function BoughtOnAir({ pairs }: { pairs: CampusPayload["pairs"] }) {
  if (!pairs.length) return <p className="text-sm text-slate"><b>Off the air.</b> No bought-then-aired pairs on file.</p>;
  return (
    <div className="grid gap-2">
      <p className="m-0 text-sm font-bold">{pairs.length} tracks bought, then aired</p>
      <ul className="m-0 grid list-none gap-2 p-0">
        {pairs.map((p) => {
          const bought = str(p.purchase.meta.purchase_date) ? `${str(p.purchase.meta.purchase_date)}T00:00:00Z` : p.purchase.happenedAt;
          return (
            <li key={p.purchase.id} className="rounded-xl border border-[#D9CBAA]">
              <button type="button" onClick={() => setTrail(p.purchase.id)} className="grid min-h-11 w-full gap-0.5 px-3 py-2 text-left text-sm" aria-label={`Show the trail for ${p.purchase.title}`}>
                <span className="flex items-baseline justify-between gap-2">
                  <b>{p.purchase.title}</b>
                  <span className="rounded-full bg-[#FFE2D9] px-2 py-0.5 text-xs font-bold">{p.days} {p.days === 1 ? "day" : "days"}</span>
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
