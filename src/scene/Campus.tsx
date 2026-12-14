import { Suspense, useMemo } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { KeyboardControls } from "@react-three/drei";
import { EffectComposer, TiltShift2, ToneMapping } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import type { BuildingId } from "../shared/types";
import { BUILDINGS, growthStep } from "./layout";
import { getState, select, setHovered, setOutfit, setView, useApp, type Outfit, type ViewMode } from "../state/store";
import { CameraRig, cameraStatus } from "./CameraRig";
import { CardPlacer, screenRect } from "./CardPlacer";
import { Building, preloadBuildings } from "./Building";
import { Ground } from "./Ground";
import { Lighting } from "./Lighting";
import { Props } from "./Props";
import { Students } from "./Students";
import { FirstPerson } from "./FirstPerson";
import { KEY_MAP, WalkControls, walk, walkStatus } from "./WalkControls";
import { tabsStatus } from "./Tabs";
import type { Step, V2 } from "./layout";
import { Tower } from "./Tower";
import { PHONE, sceneStatus, shaderTime } from "./kit";

const IDS = Object.keys(BUILDINGS) as BuildingId[];
preloadBuildings(IDS);

export interface CampusProps {
  /** Items per building; omitted while the campus loads, which draws every building lit at step 1. */
  counts?: Partial<Record<BuildingId, number>>;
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
  // Test hook: `{ view, outfit, tabs: { pos, heading } }` switches mode or puts Tabs somewhere.
  setState: (s: { view?: ViewMode; outfit?: Outfit; tabs?: { pos?: V2; heading?: number } }) => {
    if (s.view) setView(s.view);
    if (s.outfit !== undefined) setOutfit(s.outfit);
    if (s.tabs?.pos) walk.pos = s.tabs.pos;
    if (s.tabs?.heading !== undefined) walk.heading = s.tabs.heading;
  },
};

export function Campus({ counts }: CampusProps) {
  const view = useApp((s) => s.view);
  const full = counts && (Object.fromEntries(IDS.map((id) => [id, counts[id] ?? 0])) as Record<BuildingId, number>);
  const steps = useMemo(
    () => Object.fromEntries(IDS.map((id) => [id, full ? growthStep(full, id) : 1])) as Record<BuildingId, Step>,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [counts],
  );
  return (
    <KeyboardControls map={KEY_MAP}>
    <Canvas
      shadows={PHONE ? false : "percentage"}
      dpr={[1, 2]} // M10: never above 2, phone included
      camera={{ position: [0, 43, 55], fov: 36, near: 1, far: 420 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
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
        const lit = id === "bookstore" || !full || full[id] > 0;
        return (
          <Building
            key={id}
            id={id}
            step={steps[id]}
            lit={lit}
            dimLabel="not enrolled"
            onHover={(over) => {
              setHovered(over ? id : getState().hovered === id ? null : getState().hovered);
              document.body.style.cursor = over ? "pointer" : "";
            }}
            onPick={() => select(id)}
          />
        );
      })}
      <Suspense fallback={null}>
        <Students />
      </Suspense>
      <CameraRig />
      <WalkControls steps={steps} />
      <FirstPerson />
      <CardPlacer />
      {/* Orbit only, and never on the phone path (M10): tilt-shift blurs the top and bottom so the campus reads as a miniature (decision 001). */}
      {view === "orbit" && !PHONE && (
        <EffectComposer multisampling={4}>
          <TiltShift2 blur={0.4} taper={0.6} start={[0.0, 0.5]} end={[1.0, 0.5]} samples={8} />
          <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        </EffectComposer>
      )}
    </Canvas>
    </KeyboardControls>
  );
}
