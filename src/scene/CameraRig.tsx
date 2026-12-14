import { useEffect, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { getState, useApp } from "../state/store";
import { BUILDINGS } from "./layout";
import { frameTarget, panelFor, type Panel } from "./framing";
import { PHONE } from "./kit";

/** X1 limits. */
const POLAR: [number, number] = [THREE.MathUtils.degToRad(20), THREE.MathUtils.degToRad(70)];
const DISTANCE: [number, number] = [18, 90];
/** Pan stays inside the campus plus its trees (x east, z south). */
const BOUNDS = { x: [-34, 40], z: [-34, 36] } as const;
const FLY_SECONDS = 1.2;
const FLY_POLAR = THREE.MathUtils.degToRad(48);
const FLY_DISTANCE = 32;
const HOME = { target: new THREE.Vector3(0, 0, 4), position: new THREE.Vector3(0, 43, 55) };

const ease = (t: number) => t * t * (3 - 2 * t);
const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** What `window.__game.observe()` reports about the camera. */
export const cameraStatus = { flying: false, target: [0, 0, 4] as number[], offsetPx: [0, 0] as number[], flights: 0 };

interface Flight { t: number; fromT: THREE.Vector3; toT: THREE.Vector3; fromP: THREE.Vector3; toP: THREE.Vector3; fromO: [number, number]; toO: [number, number] }

/** Orbit camera: fly-to a building (1.2 s, or a cut under reduced motion), panel-aware framing, clamped pan. */
export function CameraRig() {
  const controls = useRef<OrbitControlsImpl>(null);
  const { camera, size, invalidate } = useThree();
  const view = useApp((s) => s.view);
  const selected = useApp((s) => s.selected);
  const flight = useApp((s) => s.flight);
  const offset = useRef<[number, number]>([0, 0]);
  const fly = useRef<Flight | null>(null);
  const saved = useRef<{ position: THREE.Vector3; target: THREE.Vector3 } | null>(null);

  const panel = (): Panel => panelFor({ w: size.width, h: size.height }, PHONE);

  /** Start a move to `target` (or just a new offset when `target` is null). */
  const go = (target: THREE.Vector3 | null, toO: [number, number]) => {
    const c = controls.current;
    if (!c) return;
    if (!target && Math.hypot(toO[0] - offset.current[0], toO[1] - offset.current[1]) < 0.5) return;
    const toT = target ?? c.target.clone();
    const fromT = c.target.clone();
    const fromP = camera.position.clone();
    const toP = fromP.clone();
    if (target) {
      // Keep the way the visitor is facing; settle at a comfortable angle and distance.
      const az = Math.atan2(fromP.x - fromT.x, fromP.z - fromT.z);
      toP.set(
        toT.x + FLY_DISTANCE * Math.sin(FLY_POLAR) * Math.sin(az),
        toT.y + FLY_DISTANCE * Math.cos(FLY_POLAR),
        toT.z + FLY_DISTANCE * Math.sin(FLY_POLAR) * Math.cos(az),
      );
    }
    const f: Flight = { t: 0, fromT, toT, fromP, toP, fromO: [...offset.current], toO };
    fly.current = f;
    cameraStatus.flights += 1;
    if (reducedMotion()) step(f, FLY_SECONDS); // C7: cut, no tween
    else {
      cameraStatus.flying = true;
      c.enabled = false;
    }
    invalidate();
  };

  /** Advance a flight by dt seconds and write the camera. */
  const step = (f: Flight, dt: number) => {
    const c = controls.current;
    if (!c) return;
    f.t = Math.min(1, f.t + dt / FLY_SECONDS);
    const k = ease(f.t);
    c.target.lerpVectors(f.fromT, f.toT, k);
    camera.position.lerpVectors(f.fromP, f.toP, k);
    offset.current = [THREE.MathUtils.lerp(f.fromO[0], f.toO[0], k), THREE.MathUtils.lerp(f.fromO[1], f.toO[1], k)];
    if (f.t >= 1) {
      fly.current = null;
      cameraStatus.flying = false;
      c.enabled = getState().view === "orbit";
    }
    c.update();
  };

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    c.object.position.copy(HOME.position);
    c.target.copy(HOME.target);
    c.update();
  }, []);

  // The walking views take over the camera: remember the orbit pose going out, restore it coming back.
  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    if (view !== "orbit") {
      saved.current ??= { position: camera.position.clone(), target: c.target.clone() };
      fly.current = null;
      cameraStatus.flying = false;
      return;
    }
    if (saved.current) {
      camera.position.copy(saved.current.position);
      c.target.copy(saved.current.target);
      saved.current = null;
      c.enabled = true;
      c.update();
    }
  }, [view, camera]);

  // A selection or an explicit flight request moves the camera; closing the panel recentres the view.
  const flightKey = flight?.nonce ?? 0;
  const lastFlight = useRef(flightKey);
  useEffect(() => {
    if (view !== "orbit") return;
    // A flight request counts once; coming back from walking must not replay an old one.
    const fresh = flightKey !== lastFlight.current;
    lastFlight.current = flightKey;
    const id = selected ?? (fresh ? flight?.building : null) ?? null;
    if (!id) return go(null, [0, 0]);
    const [x, z] = BUILDINGS[id].pos;
    const framed = frameTarget([x, z], panel(), { w: size.width, h: size.height });
    go(new THREE.Vector3(...framed.lookAt), selected ? framed.offsetPx : [0, 0]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, flightKey, view]);

  useFrame((_, dt) => {
    const c = controls.current;
    if (!c) return;
    if (fly.current) step(fly.current, Math.min(dt, 0.1));
    if (view !== "orbit") {
      // The walking views own the camera and want no panel offset.
      if ((camera as THREE.PerspectiveCamera).view?.enabled) (camera as THREE.PerspectiveCamera).clearViewOffset();
      return;
    }
    // Pan clamp (X1): keep the target inside the campus, moving the camera with it.
    const t = c.target;
    const cx = THREE.MathUtils.clamp(t.x, BOUNDS.x[0], BOUNDS.x[1]);
    const cz = THREE.MathUtils.clamp(t.z, BOUNDS.z[0], BOUNDS.z[1]);
    if (cx !== t.x || cz !== t.z) {
      camera.position.x += cx - t.x;
      camera.position.z += cz - t.z;
      t.x = cx;
      t.z = cz;
    }
    // Slide the picture so the building sits in the uncovered part of the view.
    const [ox, oy] = offset.current;
    const cam = camera as THREE.PerspectiveCamera;
    if (ox !== 0 || oy !== 0) cam.setViewOffset(size.width, size.height, -ox, -oy, size.width, size.height);
    else if (cam.view?.enabled) cam.clearViewOffset();
    cameraStatus.target = [t.x, t.y, t.z];
    cameraStatus.offsetPx = [ox, oy];
  });

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enabled={view === "orbit"}
      enableDamping
      screenSpacePanning={false}
      minPolarAngle={POLAR[0]}
      maxPolarAngle={POLAR[1]}
      minDistance={DISTANCE[0]}
      maxDistance={DISTANCE[1]}
    />
  );
}
