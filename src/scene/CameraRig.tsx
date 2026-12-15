import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { getState, useApp } from "../state/store";
import { BUILDINGS } from "./layout";
import { DISTANCE, nearFor, frameTarget, homeFor, isSheet, panelFor, type Panel } from "./framing";

/** X1 limits. */
const POLAR: [number, number] = [THREE.MathUtils.degToRad(20), THREE.MathUtils.degToRad(70)];
/** Pan stays inside the campus plus its trees (x east, z south). */
const BOUNDS = { x: [-34, 40], z: [-34, 36] } as const;
const FLY_SECONDS = 1.2;
const FLY_POLAR = THREE.MathUtils.degToRad(48);
const FLY_DISTANCE = 32;

const ease = (t: number) => t * t * (3 - 2 * t);
export const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/** What `window.__game.observe()` reports about the camera. */
export const cameraStatus = { flying: false, target: [0, 0, 4] as number[], offsetPx: [0, 0] as number[], flights: 0, fov: 36, distance: 0, homes: 0 };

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

  // Default pose for this aspect: frames the whole campus on desktop, the six buildings and the gate on a phone.
  const aspect = size.width / Math.max(1, size.height);
  const home = useMemo(() => homeFor(aspect), [aspect]);
  const homePose = () => ({ target: new THREE.Vector3(...home.target), position: new THREE.Vector3(...home.position) });
  const moved = useRef(false); // the visitor has orbited, zoomed or flown: a resize must not yank the camera home

  const panel = (): Panel =>
    panelFor({ w: size.width, h: size.height }, isSheet(size.width, window.matchMedia?.("(pointer: coarse)").matches ?? false));

  /** Start a move to `target` (or just a new offset when `target` is null). */
  const go = (target: THREE.Vector3 | null, toO: [number, number], toPos?: THREE.Vector3) => {
    const c = controls.current;
    if (!c) return;
    if (!target && Math.hypot(toO[0] - offset.current[0], toO[1] - offset.current[1]) < 0.5) return;
    const toT = target ?? c.target.clone();
    const fromT = c.target.clone();
    const fromP = camera.position.clone();
    const toP = toPos ? toPos.clone() : fromP.clone();
    if (target && !toPos) {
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

  // Lens and pose for the viewport: set on mount and when the aspect changes, until the visitor moves the camera.
  useEffect(() => {
    const c = controls.current;
    const cam = camera as THREE.PerspectiveCamera;
    if (!c || view !== "orbit" || size.height === 0) return;
    cam.fov = home.fov;
    cam.updateProjectionMatrix();
    cameraStatus.fov = home.fov;
    cameraStatus.distance = home.distance;
    if (moved.current || getState().selected) return;
    const { position, target } = homePose();
    cam.position.copy(position);
    c.target.copy(target);
    c.update();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [home, view, size.height]);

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
  const wasSelected = useRef(false);
  useEffect(() => {
    if (view !== "orbit") return;
    const closed = wasSelected.current && !selected;
    wasSelected.current = !!selected;
    // A flight request counts once; coming back from walking must not replay an old one.
    const fresh = flightKey !== lastFlight.current;
    lastFlight.current = flightKey;
    const id = selected ?? (fresh ? flight?.building : null) ?? null;
    if (!id) {
      // Closing a panel returns to the default view for this window; it never replays an old flight.
      if (closed) {
        const { position, target } = homePose();
        cameraStatus.homes += 1;
        moved.current = false;
        return go(target, [0, 0], position);
      }
      return go(null, [0, 0]);
    }
    moved.current = true;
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
    // Close in, pull the near plane in too, so the tower beside the camera is not sliced; far out the ground decals need 6.
    const cam = camera as THREE.PerspectiveCamera;
    const near = nearFor(camera.position.distanceTo(c.target), cam.near);
    if (cam.near !== near) {
      cam.near = near;
      cam.updateProjectionMatrix();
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
      enableDamping={!reducedMotion()}
      onStart={() => void (moved.current = true)}
      screenSpacePanning={false}
      minPolarAngle={POLAR[0]}
      maxPolarAngle={POLAR[1]}
      minDistance={DISTANCE[0]}
      maxDistance={DISTANCE[1]}
    />
  );
}
