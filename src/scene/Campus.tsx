import { Suspense } from "react";
import * as THREE from "three";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { BuildingId } from "../shared/types";
import { BUILDINGS, growthStep } from "./layout";
import { Building, preloadBuildings } from "./Building";
import { Ground } from "./Ground";
import { Lighting } from "./Lighting";
import { Props } from "./Props";
import { Students } from "./Students";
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
  observe: () => ({ ...sceneStatus, models: { ...sceneStatus.models }, phone: PHONE }),
  act: () => {},
  setState: () => {},
};

export function Campus({ counts }: CampusProps) {
  const full = counts && (Object.fromEntries(IDS.map((id) => [id, counts[id] ?? 0])) as Record<BuildingId, number>);
  return (
    <Canvas
      shadows={PHONE ? false : "percentage"}
      dpr={[1, 2]} // M10: never above 2, phone included
      camera={{ position: [0, 43, 55], fov: 36, near: 1, far: 420 }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ gl, scene }) => {
        gl.toneMapping = THREE.NeutralToneMapping;
        gl.toneMappingExposure = 1.05;
        // `scene` is for the harness's eval checks; observe() stays plain JSON.
        (window as unknown as { __game: unknown }).__game = { ...bridge, scene };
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
          <Building key={id} id={id} step={full ? growthStep(full, id) : 1} lit={lit} dimLabel="not enrolled" />
        );
      })}
      <Suspense fallback={null}>
        <Students />
      </Suspense>
      {/* ponytail: plain orbit until Task 17's CameraRig replaces it; limits from X1. */}
      <OrbitControls
        target={[0, 0, 4]}
        minPolarAngle={THREE.MathUtils.degToRad(20)}
        maxPolarAngle={THREE.MathUtils.degToRad(70)}
        minDistance={18}
        maxDistance={90}
        enableDamping
      />
    </Canvas>
  );
}
