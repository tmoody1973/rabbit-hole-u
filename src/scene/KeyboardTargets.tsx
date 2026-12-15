import { PANEL_ID } from "../panels/PanelShell";
import { focusGuard, select, setFocused, setHovered, useApp } from "../state/store";
import { BUILDINGS } from "./layout";
import { TOUR_ORDER } from "./framing";

/** The hover card's id; the focused button is described by it instead of the card announcing itself. */
export const HOVER_CARD_ID = "rhu-hover-card";

/**
 * One visually hidden button per building, in tour order (C2). Tab focuses a building (ring on the canvas, hover card)
 * and Enter opens it. Rendered before the shell in the DOM so it is first in the Tab order; the panel comes after.
 */
export function KeyboardTargets() {
  const selected = useApp((s) => s.selected);
  const hovered = useApp((s) => s.hovered);
  const focused = useApp((s) => s.focused);
  return (
    <nav aria-label="Campus buildings" className="sr-only">
      {TOUR_ORDER.map((id) => (
        <button
          key={id}
          type="button"
          data-building={id}
          aria-haspopup="dialog"
          aria-expanded={selected === id}
          aria-controls={selected === id ? PANEL_ID : undefined}
          aria-describedby={focused === id && hovered === id ? HOVER_CARD_ID : undefined}
          onFocus={() => {
            if (focusGuard.restoring) return;
            setFocused(id);
            setHovered(id);
          }}
          onBlur={() => {
            setFocused(null);
            setHovered(null);
          }}
          onClick={() => select(id)}
        >
          {BUILDINGS[id].label}
        </button>
      ))}
    </nav>
  );
}
