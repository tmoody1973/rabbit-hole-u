import type { BuildingId } from "../shared/types";
import type { CampusPayload } from "../shared/api";
import { BUILDINGS } from "../scene/layout";
import { HOVER_CARD_ID } from "../scene/KeyboardTargets";
import { useApp } from "../state/store";
import { libraryStatLine } from "./LibraryPanel";

type Info = Partial<Record<BuildingId, CampusPayload["buildings"][BuildingId]>>;

/** The noun after the count, matching the header pills on the campus mockup. */
const NOUN: Record<BuildingId, string> = {
  workshop: "shipped", library: "starred", lecture_hall: "lectures", station: "episodes",
  trophy_case: "entries", registrar: "courses", bookstore: "products",
};

const fmt = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

/**
 * U3: name, one stat line, the latest item and "Click to go inside". Placed beside the building by
 * `CardPlacer` (inside the Canvas) so it never covers it; hidden while a panel is open.
 */
export function HoverCard({ info, counts }: { info?: Info; counts?: Partial<Record<BuildingId, number>> }) {
  const hovered = useApp((s) => s.hovered);
  const selected = useApp((s) => s.selected);
  if (!hovered || selected) return null;
  const b = info?.[hovered];
  const latest = b?.latest;
  const n = counts?.[hovered] ?? b?.count; // follows the lens, like the status strip
  return (
    <div
      id={HOVER_CARD_ID}
      data-hover-card={hovered}
      style={{ visibility: "hidden" }}
      className="pointer-events-none fixed top-0 left-0 z-10 w-60 rounded-2xl border-2 border-ink bg-paper px-4 py-3 shadow-lg"
    >
      <p className="font-heading text-lg font-bold">{BUILDINGS[hovered].label}</p>
      <p className="text-sm text-slate">{hovered === "library" && b ? libraryStatLine(b.items) : n !== undefined ? `${n} ${NOUN[hovered]}` : `… ${NOUN[hovered]}`}</p>
      <p className="mt-1 text-sm text-slate">
        Latest: {latest ? `${latest.title} (${fmt(latest.happenedAt)})` : "nothing yet"}
      </p>
      <p className="mt-2 text-sm font-semibold text-teal">Click to go inside</p>
    </div>
  );
}
