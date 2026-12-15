import type { MerchId, SweaterColor } from "../state/store";

/*
 * OWNER TODO LIST (Tarik): the store address is real; the items below are still placeholders until you supply the rest.
 *   1. storeUrl on each item: every Buy link points at the Quick Store root (QUICK_STORE_URL) because the store
 *      lists one item so far. Set a per-product page URL on each item as it goes live.
 *   2. priceUsd on each item: the prices are guesses; set them to what you charge in the Quick Store, then set
 *      PRICES_CONFIRMED = true (until then no number is shown).
 *   3. photo on each item: public/merch/*.jpg are the real Printful mockups (front shots, 800 px, under 80 KB).
 *      Embroidery thread colour renders the teal as royal blue on the cap and beanie; accepted unless Tarik picks another.
 *   4. Add the beanie and cap to the Printful Quick Store, supply their product URLs and prices (thread colour renders
 *      teal as royal blue). The beanie is photo only: no try-on, no 3D.
 *   5. Then un-skip the test "merch has per-product urls and confirmed prices" in tests/ui/bookstore.test.tsx.
 * The app sells nothing: Buy is an outbound link to the store, and the shop holds no order or money code.
 */
export const QUICK_STORE_URL = "https://rabbitholeuniversity.printful.me/";

/** Flip to true once the prices in MERCH match the Quick Store. Until then the cards say "See price in the store". */
export const PRICES_CONFIRMED = false;
export const priceLabel = (m: Pick<MerchItem, "priceUsd">, confirmed = PRICES_CONFIRMED): string =>
  confirmed ? `$${m.priceUsd}` : "See price in the store";

export interface MerchItem {
  id: MerchId;
  name: string;
  priceUsd: number;
  photo: string;
  storeUrl: string;
  /** Try it on Tabs: sweaters print, the cap and tote are props; the mug, sticker and beanie are shelf only. */
  wearable: boolean;
  /** The outfit the store switches to; the same as `id` for every wearable. */
  outfit?: MerchId;
  /** Sweater colours on offer (K3) and the one worn first. */
  colors?: readonly SweaterColor[];
  defaultColor?: SweaterColor;
}

export const SWEATER_COLORS: readonly SweaterColor[] = ["teal", "brick", "cream", "ink"];
export const COLOR_HEX: Record<SweaterColor, string> = { teal: "#2F7F86", brick: "#B9583F", cream: "#FBF7EF", ink: "#1F2A2E" };

const item = (id: MerchId, name: string, priceUsd: number, wearable: boolean, extra: Partial<MerchItem> = {}): MerchItem => ({
  id, name, priceUsd, photo: `/merch/${id}.jpg`, storeUrl: QUICK_STORE_URL, wearable, ...(wearable ? { outfit: id } : {}), ...extra,
});
const sweater = (defaultColor: SweaterColor): Partial<MerchItem> => ({ colors: SWEATER_COLORS, defaultColor });

export const MERCH: readonly MerchItem[] = [
  item("crewneck", "Crewneck", 48, true, sweater("teal")),
  item("hoodie", "Hoodie", 58, true, sweater("ink")),
  item("tee", "Tee", 28, true, sweater("brick")),
  item("cap", "Cap", 26, true),
  item("tote", "Tote bag", 22, true),
  item("mug", "Mug", 16, false),
  item("sticker", "Sticker", 4, false),
  item("beanie", "Cuffed Beanie", 24, false), // Yupoong 1501KC, embroidered Tabs head; photo only, no try-on or 3D
];

// ponytail: time-zone heuristic, no geolocation. Names every IANA zone the US uses; a US traveller whose device is
// set to a foreign zone sees the note too, which is harmless. Swap for a real country check only if shipping grows.
const US_ZONE = /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit|Boise|Juneau|Sitka|Nome|Yakutat|Metlakatla|Adak|Menominee|Indiana|Kentucky|North_Dakota)|US\/|Pacific\/Honolulu)/;

/** True when the IANA time-zone name is known and not a US one. An unknown zone says nothing. */
export const isOutsideUS = (timeZone: string): boolean => timeZone !== "" && !US_ZONE.test(timeZone);

export const deviceTimeZone = (): string => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone ?? "";
  } catch {
    return "";
  }
};
