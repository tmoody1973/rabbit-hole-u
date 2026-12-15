import { COLOR_HEX, MERCH, deviceTimeZone, isOutsideUS, priceLabel, type MerchItem } from "./merch";
import { safeUrl } from "../openui/safeUrl";
import { K7_LINE } from "./AboutPanel";
import { PanelShell } from "./PanelShell";
import { resetOutfit, setOutfit, setOutfitColor, useApp, type SweaterColor } from "../state/store";

const BTN = "inline-flex min-h-12 items-center justify-center rounded-full px-4 text-sm font-semibold";

/** K2 to K6: seven items; wearables can be tried on Tabs; Buy is an outbound link to the Quick Store, nothing more. */
export function BookstorePanel({ onClose }: { onClose: () => void }) {
  const outfit = useApp((s) => s.outfit);
  const worn = MERCH.find((m) => m.id === outfit);
  const abroad = isOutsideUS(deviceTimeZone());
  return (
    <PanelShell title="Bookstore" subtitle="Merch for the year, from the campus shop" tone="brick" onClose={onClose}>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#D9CBAA] bg-white px-4 py-2">
        <p className="text-sm">{worn ? <>Tabs is wearing the <strong>{worn.name.toLowerCase()}</strong>.</> : "Tabs is in the default sweater."}</p>
        {worn && (
          <button type="button" onClick={resetOutfit} className={`${BTN} border border-ink text-ink hover:bg-ink/10`}>
            Reset Tabs
          </button>
        )}
      </div>
      {abroad && <p role="note" className="rounded-xl bg-[#FFF3CF] px-4 py-2 text-sm">Ships within the US.</p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{MERCH.map((m) => <Card key={m.id} item={m} />)}</div>
      <p className="text-sm text-slate">{K7_LINE} Buy opens the store in a new tab.</p>
    </PanelShell>
  );
}

function Card({ item }: { item: MerchItem }) {
  const outfit = useApp((s) => s.outfit);
  const color = useApp((s) => s.outfitColor);
  const on = outfit === item.id;
  const tryOn = () => {
    if (on) return resetOutfit();
    if (item.defaultColor) setOutfitColor(item.defaultColor);
    setOutfit(item.outfit ?? null);
  };
  return (
    <article data-merch={item.id} className={`grid content-start gap-2 rounded-xl border bg-white p-3 ${on ? "border-2 border-brick" : "border-[#D9CBAA]"}`}>
      <img src={item.photo} alt={item.name} width={240} height={240} loading="lazy" className="aspect-square w-full rounded-lg bg-[#EFE4CF] object-contain" />
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-heading text-lg font-bold">{item.name}</h3>
        <span className="text-right font-semibold">{priceLabel(item)}</span>
      </div>
      {item.wearable && on && item.colors && (
        <div role="radiogroup" aria-label="Sweater colour" className="flex gap-2">
          {item.colors.map((c: SweaterColor) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={color === c}
              aria-label={c}
              title={c}
              onClick={() => setOutfitColor(c)}
              style={{ backgroundColor: COLOR_HEX[c] }}
              className={`size-11 rounded-full border-2 ${color === c ? "border-ink ring-2 ring-gold" : "border-[#D9CBAA]"}`}
            />
          ))}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {item.wearable && (
          <button type="button" aria-pressed={on} onClick={tryOn} className={`${BTN} min-h-12 flex-1 ${on ? "bg-ink text-paper" : "bg-teal text-white hover:bg-teal/90"}`}>
            {on && <span aria-hidden="true">✓ </span>}Try it on Tabs
          </button>
        )}
        <a
          href={safeUrl(item.storeUrl)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Buy ${item.name}`}
          className={`${BTN} flex-1 border-2 border-brick text-brick hover:bg-brick/10`}
        >
          Buy<span aria-hidden="true"> ↗</span>
        </a>
      </div>
    </article>
  );
}
