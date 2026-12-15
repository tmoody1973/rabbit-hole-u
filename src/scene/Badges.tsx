import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { BuildingId } from "../shared/types";
import { BUILDINGS, STEP_SCALE, toWorld, type Step } from "./layout";
import { roofHeight } from "./Building";
import { useApp } from "../state/store";

const IDS = Object.keys(BUILDINGS) as BuildingId[];
const WINS = "wins";
type Key = BuildingId | typeof WINS;

/** The DOM labels by key, filled by ref callbacks in `BadgeLabels` and moved by `BadgeProjector`. */
const els = new Map<Key, HTMLElement>();
const ref = (key: Key) => (el: HTMLElement | null) => void (el ? els.set(key, el) : els.delete(key));

/** Ink on the light building colours (gold), white on the dark ones. */
const textOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1F2A2E" : "#FFFFFF";
};

/**
 * U2: a name pill under every building with its count in the building's colour and a check once it has been
 * opened, plus "[N] wins" above the trophy case roof. Plain DOM over the canvas (see `BadgeProjector`), so they stay
 * the same size at every orbit zoom. Hidden in first person. Decorative: the building buttons carry the names.
 */
export function BadgeLabels({ counts, bars, wins: winsProp }: { counts?: Partial<Record<BuildingId, number>>; bars?: Partial<Record<BuildingId, number>>; wins?: number }) {
  const view = useApp((s) => s.view);
  const visited = useApp((s) => s.visited);
  if (view === "first") return null;
  const wins = winsProp ?? 0; // the winners, not the building's entry count (27 entries, 3 wins)
  return (
    <div aria-hidden="true" data-badges className="pointer-events-none fixed inset-0 z-[5] overflow-hidden">
      {IDS.map((id) => {
        const b = BUILDINGS[id];
        const n = id === "bookstore" ? undefined : counts?.[id];
        return (
          // Hidden until the projector has placed it, so nothing flashes in the corner.
          <span key={id} ref={ref(id)} data-badge={id} style={{ visibility: "hidden" }} className="absolute top-0 left-0 flex items-center gap-1 font-sans text-xs font-semibold whitespace-nowrap">
            {visited.includes(id) && (
              <span data-visited className="grid size-5 place-items-center rounded-full border-2 border-paper bg-green text-[11px] text-paper">✓</span>
            )}
            <span className="rounded-full bg-ink px-3 py-1 text-paper shadow max-md:px-2 max-md:py-0.5 max-md:text-[10px]">{b.label}</span>
            {n !== undefined && (
              <span data-count style={{ background: b.color, color: textOn(b.color) }} className="rounded-full border-2 border-paper px-2 py-0.5 font-bold shadow">
                {n}
              </span>
            )}
            {bars?.[id] !== undefined && (
              <span data-bar={id} className="absolute top-full left-1/2 mt-0.5 h-1.5 w-20 -translate-x-1/2 rounded-full border border-ink/40 bg-paper">
                <span className="block h-full rounded-full" style={{ width: `${(bars[id] ?? 0) * 100}%`, background: b.color }} />
              </span>
            )}
          </span>
        );
      })}
      {wins > 0 && (
        <span ref={ref(WINS)} data-wins style={{ visibility: "hidden" }} className="absolute top-0 left-0 rounded-full border-2 border-ink bg-gold px-3 py-1 font-sans text-xs font-bold whitespace-nowrap text-ink shadow">
          {wins} wins
        </span>
      )}
    </div>
  );
}

const v = new THREE.Vector3();
const last = new Float32Array(16);

/**
 * Inside the Canvas: puts each label under (or over) its building. Work happens only when the camera, the viewport or a
 * building's size step has changed, so a still camera costs a 16-number comparison per frame.
 */
export function BadgeProjector({ steps }: { steps: Record<BuildingId, Step> }) {
  const { camera, size } = useThree();
  const stepKey = IDS.map((id) => steps[id]).join("");
  let seen = "";
  useFrame(() => {
    if (els.size === 0) return;
    const m = camera.matrixWorld.elements;
    const key = `${stepKey}|${size.width}x${size.height}|${(camera as THREE.PerspectiveCamera).fov}|${els.size}`;
    let same = key === seen;
    for (let i = 0; i < 16; i++) {
      if (last[i] !== m[i]) same = false;
      last[i] = m[i];
    }
    const offset = (camera as THREE.PerspectiveCamera).view?.offsetX ?? 0;
    if (same && offset === 0) return;
    seen = key;
    const place = (k: Key, x: number, y: number, z: number) => {
      const el = els.get(k);
      if (!el) return;
      v.set(x, y, z).project(camera);
      const behind = v.z > 1 || v.z < -1;
      el.style.visibility = behind ? "hidden" : "visible";
      if (!behind) el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`;
    };
    for (const id of IDS) {
      const b = BUILDINGS[id];
      const [x, z] = toWorld(b.pos, b.rot, [0, (b.footprint[1] * STEP_SCALE[steps[id]]) / 2 + 0.9]);
      place(id, x, 0.3, z);
    }
    const t = BUILDINGS.trophy_case;
    place(WINS, t.pos[0], roofHeight("trophy_case", STEP_SCALE[steps.trophy_case]) + 1.4, t.pos[1]);
  });
  return null;
}
