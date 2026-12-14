import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { Html, useGLTF } from "@react-three/drei";
import type { BuildingId } from "../shared/types";
import { BUILDINGS, STEP_SCALE, type Step } from "./layout";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import { groundY } from "./groundBase";
import { OnAirSign } from "./OnAirSign";
import { sceneStatus } from "./kit";

export interface BuildingProps {
  id: BuildingId;
  step: Step;
  /** Lit windows when the building has data (C3). */
  lit: boolean;
  /** Shown under a dim building, e.g. "not enrolled". */
  dimLabel?: string;
  /** Lens highlight, 0 to 1 (U6). */
  glow?: number;
  /** Keyboard focus: a gold ring on the ground and a glow on the walls (WCAG 2.4.7). */
  focused?: boolean;
  /** A ghosted building shows this line instead of its contents (Time lens: "opens in May"). */
  ghost?: string;
  /** Pointer hover (mouse or pen) and click or tap; the camera and card live outside this file. */
  onHover?: (over: boolean) => void;
  onPick?: () => void;
  opacity?: number;
}

const url = (id: BuildingId) => `/models/${id}.glb`;
/** Lift above the forecourt so bottom faces never z-fight (bookstore fix from the asset review). */
export const BASE_Y = 0.036;
const LENS_GLOW = new THREE.Color("#FFD84D");
/** Height of each GLB at step 1, measured once it loads; block stand-ins use a guess. */
const heights: Partial<Record<BuildingId, number>> = {};
/** Roof height at the building's current size step, for markers that sit above it. */
export const roofHeight = (id: BuildingId, k: number) => (heights[id] ?? BUILDINGS[id].footprint[0] * 0.7) * k;

/**
 * Per-building shader: pulls Meshy's browner bricks and roofs toward palette brick and slate so the seven read as
 * one campus, lights or darkens the window panes, and dims the whole building when it has no data.
 */
function patch(mat: THREE.MeshStandardMaterial, u: Record<string, THREE.IUniform>) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", `#include <common>
uniform float uLit; uniform float uGlow; uniform vec3 uGlowColor; uniform float uBlueWin;
vec3 rhuWin = vec3(0.0);`)
      .replace("#include <map_fragment>", `#include <map_fragment>
{
  vec3 c = diffuseColor.rgb;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float sat = (mx - mn) / max(mx, 1e-4);
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float gr = c.g / max(c.r, 1e-3);
  // Gold window panes: warm, saturated, bright. The lum gate keeps tan and brown trim out of the mask (peeling-paint look).
  float win = smoothstep(0.32, 0.45, gr) * smoothstep(0.6, 0.8, sat) * smoothstep(0.3, 0.5, c.r) * smoothstep(0.34, 0.46, lum) * step(c.b, c.g * 0.5);
  // The library paints its panes blue: lighter than the navy roof.
  win = max(win, uBlueWin * step(c.r + 0.04, c.b) * smoothstep(0.04, 0.16, lum) * smoothstep(0.12, 0.4, sat));
  // Brick: red-dominant, saturated, not a window.
  float brick = (1.0 - smoothstep(0.32, 0.42, gr)) * smoothstep(0.35, 0.55, sat) * step(c.b, c.g + 0.06) * smoothstep(0.05, 0.09, lum) * (1.0 - win);
  // Roof: blue-leaning or grey and dark.
  float roof = clamp(step(c.r + 0.01, c.b) + (1.0 - smoothstep(0.12, 0.3, sat)) * (1.0 - smoothstep(0.05, 0.2, lum)) + (1.0 - smoothstep(0.04, 0.075, lum)), 0.0, 1.0) * (1.0 - win);
  vec3 brickT = vec3(0.485, 0.098, 0.050), slateT = vec3(0.050, 0.078, 0.095);
  c = mix(c, brickT * clamp(lum / 0.17, 0.6, 1.5), brick * 0.6);
  c = mix(c, slateT * clamp(lum / 0.075, 0.95, 1.6), roof * 0.7);
  vec3 warm = vec3(1.0, 0.72, 0.28);
  c = mix(c, uLit > 0.5 ? warm : vec3(0.03, 0.04, 0.06), win * 0.85);
  rhuWin = warm * win * uLit * 0.9;
  // No data: desaturate and darken.
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(mix(c, vec3(g), 0.55) * 0.62, c, uLit);
  diffuseColor.rgb = c;
}`)
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
totalEmissiveRadiance += rhuWin + uGlowColor * uGlow * 0.35;`);
  };
  mat.customProgramCacheKey = () => "rhu-building";
}

const vtx = new THREE.Vector3();
/** Every vertex of `root` in world space, flat. */
function worldVertices(root: THREE.Object3D): number[] {
  const out: number[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    const pos = m.isMesh && m.geometry.getAttribute("position");
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      vtx.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
      out.push(vtx.x, vtx.y, vtx.z);
    }
  });
  return out;
}

function Model({ id, lit, glow = 0, opacity = 1 }: BuildingProps) {
  const { scene } = useGLTF(url(id), false, true);
  const spot = BUILDINGS[id];
  const { root, uniforms, mats } = useMemo(() => {
    const model = scene.clone(true);
    const root = new THREE.Group().add(model);
    root.updateMatrixWorld(true);
    const uniforms = {
      uLit: { value: 1 }, uGlow: { value: 0 }, uGlowColor: { value: LENS_GLOW }, uBlueWin: { value: id === "library" ? 1 : 0 },
    };
    const mats: THREE.MeshStandardMaterial[] = [];
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      m.castShadow = m.receiveShadow = true;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      // Keep Meshy's double-sided flag: its winding is inconsistent, and front faces alone drop the porticoes.
      mat.roughness = 0.85;
      patch(mat, uniforms);
      mat.userData.rhu = uniforms; // lets look/eval flip lit and glow
      m.material = mat;
      mats.push(mat);
    });
    // Normalise: footprint width in x, base on the ground.
    const box = new THREE.Box3().setFromObject(root);
    const k = spot.footprint[0] / (box.max.x - box.min.x);
    // Stand on the body, not on a low protrusion (see groundBase.ts).
    const base = groundY(worldVertices(root));
    root.scale.setScalar(k);
    root.position.set(-((box.max.x + box.min.x) / 2) * k, -base * k + BASE_Y, -((box.max.z + box.min.z) / 2) * k);
    heights[id] = (box.max.y - base) * k;
    return { root, uniforms, mats };
  }, [scene, id, spot]);

  useEffect(() => {
    uniforms.uLit.value = lit ? 1 : 0;
    uniforms.uGlow.value = glow;
    for (const m of mats) {
      // Crossing 1 flips the shader's OPAQUE define, so the program has to be rebuilt (lens and trail dimming, U5/U6).
      if (m.transparent !== opacity < 1) m.needsUpdate = true;
      m.transparent = opacity < 1;
      m.opacity = opacity;
      m.depthWrite = opacity >= 1;
    }
  }, [uniforms, mats, lit, glow, opacity]);

  useEffect(() => {
    sceneStatus.models[id] = true;
    return () => void (sceneStatus.models[id] = false);
  }, [id]);

  return <primitive object={root} />;
}

/** Brick box with a slate roof, drawn until the GLB arrives (first view under 3 s). */
function Stand({ id }: { id: BuildingId }) {
  const [w, d] = BUILDINGS[id].footprint;
  const h = w * 0.45;
  return (
    <group>
      <mesh position={[0, h / 2 + BASE_Y, 0]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.92, h, d * 0.92]} />
        <meshStandardMaterial color="#B9583F" roughness={0.9} />
      </mesh>
      <mesh position={[0, h + BASE_Y + w * 0.12, 0]} rotation={[0, Math.PI / 4, 0]} scale={[w * 0.68, w * 0.24, d * 0.68]} castShadow>
        <coneGeometry args={[1, 1, 4]} />
        <meshStandardMaterial color="#3F4F57" roughness={0.9} flatShading />
      </mesh>
    </group>
  );
}

/** A flat gold frame around the forecourt, drawn on top so no lawn or path hides it. */
function FocusRing({ id }: { id: BuildingId }) {
  const geo = useMemo(() => {
    const [w, d] = BUILDINGS[id].footprint.map((v) => v * STEP_SCALE[2] + 2.4);
    const outer = new THREE.Shape().moveTo(-w / 2, -d / 2).lineTo(w / 2, -d / 2).lineTo(w / 2, d / 2).lineTo(-w / 2, d / 2).closePath();
    const t = 0.35;
    outer.holes.push(new THREE.Path().moveTo(-w / 2 + t, -d / 2 + t).lineTo(-w / 2 + t, d / 2 - t).lineTo(w / 2 - t, d / 2 - t).lineTo(w / 2 - t, -d / 2 + t).closePath());
    const g = new THREE.ShapeGeometry(outer);
    g.rotateX(-Math.PI / 2);
    return g;
  }, [id]);
  return (
    <mesh name="focus-ring" geometry={geo} position={[0, 0.09, 0]} renderOrder={5}>
      <meshBasicMaterial color="#E0A12B" toneMapped={false} depthTest={false} transparent />
    </mesh>
  );
}

export function Building(props: BuildingProps) {
  const { id, step, dimLabel, ghost, lit, focused, onHover, onPick } = props;
  const spot = BUILDINGS[id];
  const k = STEP_SCALE[step];
  const label = ghost ?? (!lit ? dimLabel : undefined);
  return (
    <group
      name={`building-${id}`}
      position={[spot.pos[0], 0, spot.pos[1]]}
      rotation={[0, spot.rot, 0]}
      onPointerOver={(e) => {
        // Touch has no hover: a tap opens the building directly (U3).
        if (e.pointerType === "touch") return;
        e.stopPropagation();
        onHover?.(true);
      }}
      onPointerOut={() => onHover?.(false)}
      onClick={(e) => {
        // A drag that orbits the camera also ends in a click; only a real press counts.
        if (e.delta > 4) return;
        e.stopPropagation();
        onPick?.();
      }}
    >
      <group scale={k}>
        {id === "station" && <OnAirSign />}
        {/* A 404 or corrupt GLB leaves the stand-in box up instead of unmounting the scene. */}
        <ErrorBoundary fallback={<Stand id={id} />}>
          <Suspense fallback={<Stand id={id} />}>
            <Model {...props} glow={focused ? Math.max(props.glow ?? 0, 0.8) : props.glow} />
          </Suspense>
        </ErrorBoundary>
      </group>
      {focused && <FocusRing id={id} />}
      {label && (
        <Html position={[0, (heights[id] ?? spot.footprint[0] * 0.7) * k + 0.8, 0]} center zIndexRange={[5, 0]}>
          <span className="pointer-events-none whitespace-nowrap rounded-full bg-ink/80 px-3 py-1 font-sans text-xs text-paper">
            {label}
          </span>
        </Html>
      )}
    </group>
  );
}

export const preloadBuildings = (ids: BuildingId[]) => ids.forEach((id) => useGLTF.preload(url(id), false, true));
