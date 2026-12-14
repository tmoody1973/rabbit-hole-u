import { Suspense, useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { ErrorBoundary } from "../shared/ErrorBoundary";
import type { CommitteeSeat } from "../shared/types";
import { BUILDINGS, toWorld } from "./layout";
import { PHONE, fitHeight, sceneStatus } from "./kit";

const STUDENT = "/models/student-nod.glb";
const MORTARBOARD = "/models/mortarboard.glb";
const HEIGHT = 1.9;
const BOARD = 0.95; // mortarboard's largest dimension
const GAP = 1.7; // between seats
/** Robe profile as (radius, height) from the hem up to the collar. */
const ROBE: [number, number][] = [[0.43, 0.42], [0.4, 0.7], [0.33, 1.0], [0.27, 1.25], [0.2, 1.36]];
const STAGGER = 1.1; // seconds between one examiner's nod and the next

/** Four gown colors, one per seat in committee order: chair, craft, curiosity, outside. Palette: violet, teal, brick, gold. */
export const GOWNS = ["#6B5BB5", "#2F7F86", "#B9583F", "#E0A12B"] as const;

/** The row of seats, on the lawn in front of the Registrar's door, facing out. Local x runs along the door. */
function seatPose(i: number, n: number) {
  const r = BUILDINGS.registrar;
  const [x, z] = toWorld(r.pos, r.rot, [(i - (n - 1) / 2) * GAP, r.footprint[1] / 2 * 1.15 + 3]);
  return { x, z, rot: r.rot };
}

function Examiner({ index, count, gown }: { index: number; count: number; gown: string }) {
  const { scene, animations } = useGLTF(STUDENT, false, true);
  const board = useGLTF(MORTARBOARD, false, true).scene;
  const rig = useMemo(() => {
    const model = clone(scene);
    model.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = !PHONE)));
    fitHeight(model, HEIGHT);
    const root = new THREE.Group().add(model);
    // The gown: a tinted robe over the torso (the model's one texture holds skin, hair and clothes, so a material tint cannot isolate the clothes).
    const gownMat = new THREE.MeshStandardMaterial({ color: gown, roughness: 0.85, side: THREE.DoubleSide });
    const robe = new THREE.Mesh(new THREE.LatheGeometry(ROBE.map(([r, y]) => new THREE.Vector2(r, y)), 14), gownMat);
    robe.castShadow = !PHONE;
    root.add(robe);
    const hat = clone(board);
    const box = new THREE.Box3().setFromObject(hat);
    const dim = box.getSize(new THREE.Vector3());
    const k = BOARD / Math.max(dim.x, dim.y, dim.z);
    hat.scale.setScalar(k);
    hat.position.copy(box.getCenter(new THREE.Vector3()).multiplyScalar(-k));
    const holder = new THREE.Group().add(hat);
    holder.position.y = HEIGHT + 0.05;
    root.add(holder);
    const mixer = new THREE.AnimationMixer(model);
    const clip = animations[0];
    const action = mixer.clipAction(clip);
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
    return { root, mixer, action, gownMat, robe };
  }, [scene, animations, board, gown]);

  // The nod: one pass per vote, staggered along the row, replayed whenever the committee is seated again.
  useEffect(() => {
    const t = setTimeout(() => rig.action.reset().play(), index * STAGGER * 1000);
    return () => {
      clearTimeout(t);
      rig.mixer.stopAllAction();
    };
  }, [rig, index]);
  useEffect(() => () => { rig.gownMat.dispose(); rig.robe.geometry.dispose(); }, [rig]);

  const { x, z, rot } = seatPose(index, count);
  useFrame((_, dt) => rig.mixer.update(Math.min(dt, 0.1)));
  return <primitive object={rig.root} position={[x, 0, z]} rotation={[0, rot, 0]} name={`examiner-${index}`} />;
}

/** The Thesis Committee (N6), seated at the Registrar once a degree is granted: the student model four times, one gown color each. */
export function Committee({ seats }: { seats: CommitteeSeat[] }) {
  const n = Math.min(seats.length, GOWNS.length);
  useEffect(() => {
    sceneStatus.committee = n;
    return () => void (sceneStatus.committee = 0);
  }, [n]);
  return (
    <group name="committee">
      {seats.slice(0, GOWNS.length).map((s, i) => <Examiner key={s.seat} index={i} count={n} gown={GOWNS[i]} />)}
    </group>
  );
}

/**
 * The committee with its own error boundary and Suspense, so a missing or slow committee asset (student-nod.glb,
 * mortarboard.glb) never blanks Tabs and the walking students that share the scene.
 */
export function CommitteeLayer({ seats }: { seats: CommitteeSeat[] }) {
  return (
    <ErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        <Committee seats={seats} />
      </Suspense>
    </ErrorBoundary>
  );
}

useGLTF.preload(STUDENT, false, true);
useGLTF.preload(MORTARBOARD, false, true);
