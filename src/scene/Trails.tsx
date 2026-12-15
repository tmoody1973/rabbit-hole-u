import { useEffect, useLayoutEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import type { BuildingId, Item } from "../shared/types";
import { PreviewButton } from "../station/PreviewButton";
import type { CampusPayload } from "../shared/api";
import { BUILDINGS, STEP_SCALE, type Step } from "./layout";
import { roofHeight } from "./Building";
import { reducedMotion } from "./CameraRig";
import { walk, walkTo } from "./WalkControls";
import type { TrailPlan } from "../state/lens";
import { getState, setTrail, setTrailStop, setTrailWalking, setView, useApp } from "../state/store";

const IDS = Object.keys(BUILDINGS) as BuildingId[];
const SPACING = 1.3;
/** Six sources at most (one per building) at about 40 dots each. */
const MAX_DOTS = 400;
/** How long Tabs stays at each stop while its row highlights. */
const PAUSE_MS = 1500;

const textOn = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? "#1F2A2E" : "#FFFFFF";
};

// ---- the dotted lines: one instanced mesh, so one draw call however many trails ----

const m4 = new THREE.Matrix4();
const col = new THREE.Color();

/** Dots along an arc from one door to another, in the source building's colour. Filled when the plan changes, never per frame. */
function fill(mesh: THREE.InstancedMesh, plan: TrailPlan | null): void {
  let n = 0;
  for (const seg of plan?.segments ?? []) {
    const [ax, az] = BUILDINGS[seg.from].door;
    const [bx, bz] = BUILDINGS[seg.to].door;
    const dots = Math.max(2, Math.round(Math.hypot(bx - ax, bz - az) / SPACING));
    col.set(seg.color);
    for (let i = 0; i <= dots && n < MAX_DOTS; i++, n++) {
      const t = i / dots;
      m4.makeTranslation(ax + (bx - ax) * t, 1.2 + 3.2 * Math.sin(Math.PI * t), az + (bz - az) * t);
      mesh.setMatrixAt(n, m4);
      mesh.setColorAt(n, col);
    }
  }
  mesh.count = n;
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
}

function Dots({ plan }: { plan: TrailPlan | null }) {
  const mesh = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    if (mesh.current) fill(mesh.current, plan);
  }, [plan]);
  return (
    // Drawn over the buildings (no depth test), so a trail is never hidden behind a roof.
    <instancedMesh ref={mesh} name="trail-dots" args={[undefined, undefined, MAX_DOTS]} frustumCulled={false} renderOrder={6}>
      <sphereGeometry args={[0.32, 8, 6]} />
      <meshBasicMaterial toneMapped={false} depthTest={false} transparent />
    </instancedMesh>
  );
}

// ---- number markers: DOM, placed over the buildings by one projector ----

const els = new Map<BuildingId, HTMLElement>();
const ref = (b: BuildingId) => (el: HTMLElement | null) => void (el ? els.set(b, el) : els.delete(b));

/** U5: numbered circles in date order, grouped over the building they come from. The numbers are the panel's row numbers. */
export function TrailMarkers({ plan }: { plan: TrailPlan | null }) {
  const view = useApp((s) => s.view);
  const stop = useApp((s) => s.trailStop);
  if (view === "first" || !plan || plan.markers.length === 0) return null;
  const at = plan.markers.find((m) => m.n === stop);
  return (
    <div data-trail-markers className="pointer-events-none fixed inset-0 z-[6] overflow-hidden">
      {IDS.filter((b) => plan.markers.some((m) => m.building === b)).map((b) => (
        <span key={b} ref={ref(b)} data-trail-group={b} style={{ visibility: "hidden" }} className="absolute top-0 left-0 flex gap-1">
          {plan.markers
            .filter((m) => m.building === b)
            .map((m) => (
              <span
                key={m.n}
                data-trail-marker={m.n}
                aria-hidden="true"
                style={{ background: BUILDINGS[b].color, color: textOn(BUILDINGS[b].color) }}
                className={`grid size-7 place-items-center rounded-full border-2 border-paper font-sans text-xs font-bold shadow ${stop === m.n ? "scale-125 ring-4 ring-gold" : ""}`}
              >
                {m.n}
              </span>
            ))}
        </span>
      ))}
      <p role="status" aria-live="polite" className="sr-only">
        {at ? `Stop ${at.n}: ${at.title}` : ""}
      </p>
    </div>
  );
}

const v = new THREE.Vector3();
const last = new Float32Array(16);

/** Inside the Canvas: moves the marker groups. Works only when the camera, the viewport, a size step or the trail changed. */
function MarkerProjector({ steps, plan }: { steps: Record<BuildingId, Step>; plan: TrailPlan | null }) {
  const { camera, size } = useThree();
  const stepKey = IDS.map((id) => steps[id]).join("");
  const seen = useRef("");
  const seenPlan = useRef<TrailPlan | null>(null);
  useFrame(() => {
    // A new (or cleared) plan means new marker elements, still hidden: place them even if the camera has not moved.
    if (seenPlan.current !== plan || els.size === 0) {
      seenPlan.current = plan;
      seen.current = "";
    }
    if (els.size === 0) return;
    const m = camera.matrixWorld.elements;
    const key = `${stepKey}|${size.width}x${size.height}|${(camera as THREE.PerspectiveCamera).fov}|${els.size}`;
    let same = key === seen.current;
    for (let i = 0; i < 16; i++) {
      if (last[i] !== m[i]) same = false;
      last[i] = m[i];
    }
    if (same && ((camera as THREE.PerspectiveCamera).view?.offsetX ?? 0) === 0) return;
    seen.current = key;
    for (const [id, el] of els) {
      const b = BUILDINGS[id];
      // Above the roof; the trophy case also carries its "wins" pill there, so its markers sit higher.
      v.set(b.pos[0], roofHeight(id, STEP_SCALE[steps[id]]) + (id === "trophy_case" ? 3.6 : 1.8), b.pos[1]).project(camera);
      const behind = v.z > 1 || v.z < -1;
      el.style.visibility = behind ? "hidden" : "visible";
      if (!behind) el.style.transform = `translate(${((v.x + 1) / 2) * size.width}px, ${((1 - v.y) / 2) * size.height}px) translate(-50%, -50%)`;
    }
  });
  return null;
}

// ---- walk the trail ----

interface Leg { building: BuildingId; n: number | null }
const run = { legs: [] as Leg[], i: 0, phase: "go" as "go" | "pause", settle: 0, until: 0 };

const begin = (leg: Leg) => {
  run.phase = "go";
  run.settle = 3; // frames for WalkControls to take the request
  if (reducedMotion()) {
    // No walking animation: Tabs steps to the door.
    setView("walk");
    walk.quiet = true;
    walk.pos = [...BUILDINGS[leg.building].door];
  } else walkTo(leg.building, true);
};
const end = () => {
  walk.quiet = false;
  setTrailWalking(false);
};

/** Stops Tabs where it is: no goal, route or request left, so arriving somewhere never opens a building, then door behaviour is normal again. */
export function stopAutopilot() {
  walk.goal = null;
  walk.request = null;
  walk.route = [];
  walk.quiet = false;
}

/** Moves Tabs stop to stop in date order, pausing at each while its row highlights, then to the Workshop. Renders nothing. */
function TrailWalker({ plan }: { plan: TrailPlan | null }) {
  const walking = useApp((s) => s.trailWalking);
  useEffect(() => {
    if (!walking) return;
    if (!plan || plan.markers.length === 0) return end();
    run.legs = [...plan.markers.map((m) => ({ building: m.building, n: m.n })), { building: plan.target, n: null }];
    run.i = 0;
    begin(run.legs[0]);
    return () => {
      // Hidden, closed or replaced mid-walk: stop Tabs where it is. Clear the autopilot first, so arriving
      // somewhere never opens a building, and only then let normal door behaviour back in.
      stopAutopilot();
    };
  }, [walking, plan]);
  useFrame(() => {
    if (!getState().trailWalking) return;
    const leg = run.legs[run.i];
    if (!leg) return;
    if (run.phase === "pause") {
      if (performance.now() < run.until) return;
      setTrailStop(null);
      const next = run.legs[++run.i];
      return next ? begin(next) : end();
    }
    if (run.settle > 0) return void run.settle--;
    if (walk.goal || walk.request) return; // still on the way
    const [dx, dz] = BUILDINGS[leg.building].door;
    // Idle and nowhere near the door: the visitor took the wheel (or left the walking view), so the walk ends.
    if (getState().view !== "walk" || Math.hypot(walk.pos[0] - dx, walk.pos[1] - dz) > 4) return end();
    setTrailStop(leg.n);
    run.phase = "pause";
    run.until = performance.now() + (leg.n === null ? 0 : PAUSE_MS);
  });
  return null;
}

/** Inside the Canvas: the dotted lines, and Tabs's walk along them. */
export function Trails({ plan, steps }: { plan: TrailPlan | null; steps: Record<BuildingId, Step> }) {
  return (
    <>
      <Dots plan={plan} />
      <MarkerProjector steps={steps} plan={plan} />
      <TrailWalker plan={plan} />
    </>
  );
}

// ---- bought -> on air (S9): the pairs, reachable from the map until the Station panel offers them ----

const text = (v: unknown): string => (typeof v === "string" ? v : "");

/** Hear the track that aired: the stored 30-second preview when the data has one, else a lookup on press. */
function PairListen({ track }: { track: Item }) {
  const music = (track.meta.music ?? {}) as { preview_url?: unknown; apple_url?: unknown };
  const artist = text(track.meta.artist);
  const title = artist && track.title.startsWith(`${artist} - `) ? track.title.slice(artist.length + 3) : track.title;
  return (
    <div className="rounded-2xl border-2 border-ink bg-paper px-3 py-1.5">
      <PreviewButton track={{ artist, title, previewUrl: text(music.preview_url) || null }} fullUrl={text(music.apple_url) || null} lazy />
    </div>
  );
}

/** Bottom-left chip: show a bought-then-aired pair as a Bookstore to Station trail, step to the next, or hide it. */
export function PairChip({ pairs, inline = false }: { pairs: CampusPayload["pairs"] | undefined; inline?: boolean }) {
  const trail = useApp((s) => s.trail);
  const selected = useApp((s) => s.selected);
  if (!pairs?.length || selected) return null;
  const i = pairs.findIndex((p) => p.purchase.id === trail);
  const cls = "min-h-11 rounded-full border-2 border-ink bg-paper px-4 text-sm font-semibold hover:bg-ink/5";
  if (trail && i < 0) return null; // a project trail is showing; its panel owns Hide
  return (
    <div className={`pointer-events-auto flex flex-wrap items-center gap-2 ${inline ? "md:hidden" : "fixed bottom-24 left-6 z-10 hidden max-w-sm md:flex"}`}>
      {i < 0 ? (
        <button type="button" className={cls} onClick={() => setTrail(pairs[0].purchase.id)}>
          Bought → on air ({pairs.length})
        </button>
      ) : (
        <>
          <p className="rounded-2xl border-2 border-ink bg-paper px-3 py-1.5 text-sm">
            <b>{pairs[i].purchase.title}</b> aired {pairs[i].days} {pairs[i].days === 1 ? "day" : "days"} after it was bought
          </p>
          {pairs.length > 1 && (
            <button type="button" className={cls} onClick={() => setTrail(pairs[(i + 1) % pairs.length].purchase.id)}>
              Next
            </button>
          )}
          <button type="button" className={cls} onClick={() => setTrail(null)}>
            Hide trail
          </button>
          <PairListen track={pairs[i].track} />
        </>
      )}
    </div>
  );
}
