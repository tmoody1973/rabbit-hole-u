import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { GATE, YARD, type V2 } from "./layout";
import { PHONE, sceneStatus } from "./kit";

const STUDENT = "/models/student-walk.glb", TABS = "/models/tabs-idle.glb";
const STUDENT_H = 1.6, TABS_H = 2.1;
const SPEED = 1.1; // units per second; the walk clip plays at 1x for this pace at this height

const Y = YARD;
/** Closed loops along the walks (each loop returns to its first point). */
const LOOPS: V2[][] = [
  [[-Y, -Y], [Y, Y], [Y, -Y], [-Y, Y]],
  [[Y, -Y], [-Y, -Y], [-Y, Y], [Y, Y]],
  [[Y, 4], [36, 4]],
  [[-32, 30], [32, 30]],
  [[Y, -Y], [Y, 30]],
];
const WALKERS: { loop: number; at: number; side: number }[] = [
  { loop: 0, at: 0, side: 0.45 }, { loop: 0, at: 0.52, side: -0.45 }, { loop: 1, at: 0.25, side: 0.5 },
  { loop: 2, at: 0.1, side: -0.6 }, { loop: 3, at: 0.3, side: 0.5 }, { loop: 3, at: 0.78, side: -0.5 },
  { loop: 4, at: 0.6, side: 0.5 },
];

function loopLength(pts: V2[]) {
  return pts.reduce((sum, p, i) => sum + Math.hypot(...sub(pts[(i + 1) % pts.length], p)), 0);
}
const sub = (a: V2, b: V2): V2 => [a[0] - b[0], a[1] - b[1]];

/** Position and heading at distance d along a closed loop, shifted sideways by `side`. */
export function along(pts: V2[], d: number, side = 0): { pos: V2; heading: number } {
  const total = loopLength(pts);
  let rest = ((d % total) + total) % total;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length], [dx, dz] = sub(b, a), len = Math.hypot(dx, dz);
    if (rest <= len) {
      const t = rest / len, nx = -dz / len, nz = dx / len;
      return { pos: [a[0] + dx * t + nx * side, a[1] + dz * t + nz * side], heading: Math.atan2(dx, dz) };
    }
    rest -= len;
  }
  return { pos: pts[0], heading: 0 };
}

/** Clone a rigged GLB, scale it to height h with its feet on the ground, and start its first clip. */
function useRigged(url: string, h: number, phase: number) {
  const { scene, animations } = useGLTF(url, false, true);
  const { root, mixer } = useMemo(() => {
    const model = clone(scene);
    model.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = !PHONE;
    });
    const box = new THREE.Box3().setFromObject(model);
    const k = h / (box.max.y - box.min.y);
    model.scale.setScalar(k);
    model.position.y = -box.min.y * k;
    const root = new THREE.Group();
    root.add(model);
    const mixer = new THREE.AnimationMixer(model);
    const clip = animations[0];
    if (clip) {
      const action = mixer.clipAction(clip);
      action.time = phase * clip.duration;
      action.play();
    }
    return { root, mixer };
  }, [scene, animations, h, phase]);
  useEffect(() => () => void mixer.stopAllAction(), [mixer]);
  return { root, mixer };
}

function Walker({ loop, at, side }: { loop: number; at: number; side: number }) {
  const { root, mixer } = useRigged(STUDENT, STUDENT_H, at);
  const dist = useRef(at * loopLength(LOOPS[loop]));
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.1);
    dist.current += SPEED * step;
    mixer.update(step);
    const { pos, heading } = along(LOOPS[loop], dist.current, side);
    root.position.set(pos[0], 0, pos[1]);
    root.rotation.y = heading;
  });
  return <primitive object={root} name="student" />;
}

/** Tabs waits by the main gate; walking and following are Task 18. */
function IdleTabs() {
  const { root, mixer } = useRigged(TABS, TABS_H, 0);
  useMemo(() => {
    root.position.set(GATE.pos[0] - 2, 0, GATE.pos[1] + 3.2);
    root.rotation.y = -0.5;
  }, [root]);
  useFrame((_, dt) => mixer.update(Math.min(dt, 0.1)));
  useEffect(() => {
    sceneStatus.tabs = true;
    return () => void (sceneStatus.tabs = false);
  }, []);
  return <primitive object={root} name="tabs" />;
}

export function Students() {
  useEffect(() => {
    sceneStatus.students = WALKERS.length;
    return () => void (sceneStatus.students = 0);
  }, []);
  return (
    <group name="people">
      {WALKERS.map((w, i) => <Walker key={i} {...w} />)}
      <IdleTabs />
    </group>
  );
}

useGLTF.preload(STUDENT, false, true);
useGLTF.preload(TABS, false, true);
