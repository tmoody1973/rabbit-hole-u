import { select, setHovered, useApp } from "../state/store";
import { BUILDINGS } from "./layout";
import { TOUR_ORDER } from "./framing";

/**
 * One visually hidden button per building, in tour order (C2). Tab focuses a building and shows its
 * hover card; Enter opens it. Rendered before the shell in the DOM so it is first in the Tab order.
 */
export function KeyboardTargets() {
  const selected = useApp((s) => s.selected);
  return (
    <nav aria-label="Campus buildings" className="sr-only">
      {TOUR_ORDER.map((id) => (
        <button
          key={id}
          type="button"
          data-building={id}
          aria-expanded={selected === id}
          onFocus={() => setHovered(id)}
          onBlur={() => setHovered(null)}
          onClick={() => select(id)}
        >
          {BUILDINGS[id].label}
        </button>
      ))}
    </nav>
  );
}
