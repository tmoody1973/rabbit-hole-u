import { Suspense, useMemo } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { KeyboardControls } from "@react-three/drei";
import { EffectComposer, SMAA, TiltShift2, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import type { BuildingId, CommitteeSeat } from "../shared/types";
import { BUILDINGS, dimLabelFor, growthStep } from "./layout";
import { flyTo, getState, select, setHovered, setOutfit, setTrail, setView, useApp, type Outfit, type ViewMode } from "../state/store";
import { CameraRig, cameraStatus } from "./CameraRig";
import { CardPlacer, screenRect } from "./CardPlacer";
import { Building, preloadBuildings } from "./Building";
import { BadgeProjector } from "./Badges";
import { Ground } from "./Ground";
import { Lighting } from "./Lighting";
import { Props } from "./Props";
import { Students } from "./Students";
import { CommitteeLayer } from "./Committee";
import { FirstPerson } from "./FirstPerson";
import { KEY_MAP, WalkControls, walk, walkStatus } from "./WalkControls";
import { tabsStatus } from "./Tabs";
import type { Step, V2 } from "./layout";
import { Tower } from "./Tower";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import { PHONE, sceneStatus, shaderTime } from "./kit";
import { Trails } from "./Trails";
import type { SceneLens, TrailPlan } from "../state/lens";

const IDS = Object.keys(BUILDINGS) as BuildingId[];
preloadBuildings(IDS);

export interface CampusProps {
  /** Items per building; omitted while the campus loads, which draws every building lit at step 1. */
  counts?: Partial<Record<BuildingId, number>>;
  /** The campus request failed: draw the buildings dim and say so, never lit as if loaded. */
  unavailable?: boolean;
  /** U6 lens values (glow, dimming, ghosts, time-lens size steps) and U5 trail; both pure data from `state/lens`. */
  lens?: SceneLens;
  trail?: TrailPlan | null;
  /** Seated at the Registrar once a degree is granted (N6). */
  committee?: CommitteeSeat[];
}

function Clock() {
  useFrame((_, dt) => void (shaderTime.value += Math.min(dt, 0.1)));
  return null;
}

const bridge = {
  subject: "building-library",
  describe: () => ({
    name: "Rabbit Hole U campus",
    stack: "react-three-fiber",
    units: "1 unit ~ 1 m at toy scale; x east, z south",
    controls: "drag to orbit, scroll to zoom",
  }),
  observe: () => ({
    ...sceneStatus,
    models: { ...sceneStatus.models },
    phone: PHONE,
    camera: { ...cameraStatus },
    selected: getState().selected,
    hovered: getState().hovered,
    view: getState().view,
    tabs: { ...walkStatus(), ...tabsStatus, pitch: walk.pitch },
  }),
  act: () => {},
  // Test hook: `{ view, outfit, tabs: { pos, heading }, flyTo, selected }` switches mode, puts Tabs somewhere or moves the camera.
  setState: (s: { view?: ViewMode; outfit?: Outfit; tabs?: { pos?: V2; heading?: number }; flyTo?: BuildingId; selected?: BuildingId | null; trail?: string | null }) => {
    if (s.trail !== undefined) setTrail(s.trail);
    if (s.flyTo) flyTo(s.flyTo);
    if (s.selected !== undefined) select(s.selected);
    if (s.view) setView(s.view);
    if (s.outfit !== undefined) setOutfit(s.outfit);
    if (s.tabs?.pos) walk.pos = s.tabs.pos;
    if (s.tabs?.heading !== undefined) walk.heading = s.tabs.heading;
  },
};

export function Campus({ counts, unavailable = false, committee = [], lens, trail = null }: CampusProps) {
  const view = useApp((s) => s.view);
  const focused = useApp((s) => s.focused);
  const full = counts && (Object.fromEntries(IDS.map((id) => [id, counts[id] ?? 0])) as Record<BuildingId, number>);
  const plain = useMemo(
    () => Object.fromEntries(IDS.map((id) => [id, full ? growthStep(full, id) : 1])) as Record<BuildingId, Step>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [counts],
  );
  const steps = lens?.steps ?? plain; // the Time lens resizes the campus to the chosen month
  return (
    <KeyboardControls map={KEY_MAP}>
    <Canvas
      shadows={PHONE ? false : "percentage"}
      dpr={[1, 2]} // M10: never above 2, phone included
      camera={{ position: [0, 43, 55], fov: 36, near: 6, far: 420 }}
      gl={{ antialias: PHONE, powerPreference: "high-performance" }}
      onCreated={({ gl, scene, camera, get }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1.05;
        // `scene` is for the harness's eval checks; observe() stays plain JSON.
        // `screenBox` lets tests compare the hover card with the building's box on screen.
        const screenBox = (id: BuildingId) => screenRect(scene, camera, id, get().size.width, get().size.height);
        (window as unknown as { __game: unknown }).__game = { ...bridge, screenBox, scene };
      }}
    >
      <Clock />
      <Lighting />
      <Ground />
      <Props />
      <Tower />
      {IDS.map((id) => {
        const lit = unavailable ? false : !lens?.ghost?.[id] && (id === "bookstore" || !full || full[id] > 0);
        return (
          <Building
            key={id}
            id={id}
            step={steps[id]}
            lit={lit}
            focused={focused === id}
            glow={lens?.glow[id]}
            opacity={lens?.opacity[id]}
            ghost={lens?.ghost?.[id]}
            dimLabel={dimLabelFor(id, unavailable)}
            onHover={(over) => {
              setHovered(over ? id : getState().hovered === id ? null : getState().hovered);
              document.body.style.cursor = over ? "pointer" : "";
            }}
            onPick={() => select(id)}
          />
        );
      })}
      <ErrorBoundary fallback={null}>
        <Suspense fallback={null}>
          <Students />
        </Suspense>
      </ErrorBoundary>
      <BadgeProjector steps={steps} />
      <Trails plan={trail} steps={steps} />
      {committee.length > 0 && <CommitteeLayer seats={committee} />}
      <CameraRig />
      <WalkControls steps={steps} />
      <FirstPerson />
      <CardPlacer />
      {/* Desktop only (M10). SMAA instead of 4x MSAA on the composer (about 54 MB less at DPR 1, about 4x that at DPR 2);
          the canvas itself is not antialiased because the composer owns the frame. Tilt-shift is orbit-only: it blurs the
          top and bottom so the campus reads as a miniature (decision 001). */}
      {!PHONE && view === "orbit" && (
        <EffectComposer key="orbit" multisampling={0}>
          <TiltShift2 blur={0.4} taper={0.6} start={[0.0, 0.5]} end={[1.0, 0.5]} samples={8} />
          <SMAA />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      )}
      {!PHONE && view !== "orbit" && (
        <EffectComposer key="walk" multisampling={0}>
          <SMAA />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      )}
    </Canvas>
    </KeyboardControls>
  );
}
