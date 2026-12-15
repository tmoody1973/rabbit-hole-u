import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { useApp } from "../state/store";
import { PHONE, fitHeight, sceneStatus } from "./kit";
import { useOutfit } from "./useOutfit";
import { PRINTED } from "./outfit";
import { strideSpeed } from "./stride";
import { WALK_SPEED, walk } from "./WalkControls";

const IDLE = "/models/tabs-idle.glb", WALK = "/models/tabs-walk.glb", WAVE = "/models/tabs-wave.glb";
const CAP = "/models/cap.glb", TOTE = "/models/tote.glb";
const TABS_H = 3.4; // 1.6x the first pass so the mascot reads in the default view

/** What `window.__game.observe()` reports about Tabs's animation and outfit. */
/**
 * Starts the idle clip and returns the cleanup. Playing lives here, not in the rig's memo: React's dev StrictMode runs
 * the effect, its cleanup (which stops every action) and the effect again on the same rig, and a rig whose idle was
 * started only once would stay frozen in the bind pose.
 */
export function bindMixer(rig: { mixer: THREE.AnimationMixer; actions: { idle: THREE.AnimationAction }; root: THREE.Object3D }) {
  rig.actions.idle.play();
  // Stop only: uncaching the root would kill these action objects, and a StrictMode remount plays them again.
  return () => void rig.mixer.stopAllAction();
}

export const tabsStatus = { clip: "idle", timeScale: 1, stride: null as number | null, outfit: null as string | null, color: "teal" as string };

/** A small prop that follows a bone but stays upright, sized by its largest dimension. */
function useProp(url: string, size: number) {
  const { scene } = useGLTF(url, false, true);
  return useMemo(() => {
    const obj = clone(scene);
    const box = new THREE.Box3().setFromObject(obj);
    const dim = box.getSize(new THREE.Vector3());
    const k = size / Math.max(dim.x, dim.y, dim.z);
    const holder = new THREE.Group();
    obj.scale.setScalar(k);
    obj.position.copy(box.getCenter(new THREE.Vector3()).multiplyScalar(-k));
    obj.traverse((o) => void ((o as THREE.Mesh).isMesh && (o.castShadow = !PHONE)));
    holder.add(obj);
    holder.visible = false;
    return holder;
  }, [scene, size]);
}

/**
 * Tabs the mascot: idle, walk and wave clips from the three GLBs, the sweater colour and print baked in by useOutfit.ts (K3, K5),
 * and the cap and tote as small props. Position and heading come from `walk`; the walk clip's speed is the
 * pace over the clip's own stride speed, so the feet do not slide (X3).
 */
export function Tabs() {
  const idleG = useGLTF(IDLE, false, true), walkG = useGLTF(WALK, false, true), waveG = useGLTF(WAVE, false, true);
  const cap = useProp(CAP, 1.15), tote = useProp(TOTE, 0.75);
  const outfit = useApp((s) => s.outfit);
  const outfitColor = useApp((s) => s.outfitColor);
  const view = useApp((s) => s.view);

  const rig = useMemo(() => {
    const model = clone(idleG.scene);
    fitHeight(model, TABS_H);
    let skinned: THREE.SkinnedMesh | null = null;
    model.traverse((o) => {
      const m = o as THREE.SkinnedMesh;
      if (m.isMesh) m.castShadow = !PHONE;
      if (m.isSkinnedMesh) skinned = m;
    });
    const sk = skinned as THREE.SkinnedMesh | null;
    if (sk) sk.material = (sk.material as THREE.MeshStandardMaterial).clone();
    const base = sk ? ((sk.material as THREE.MeshStandardMaterial).map as THREE.Texture) : null;
    const root = new THREE.Group().add(model);
    const walkClip = walkG.animations[0];
    const stride = strideSpeed(model, walkClip);
    const mixer = new THREE.AnimationMixer(model);
    const actions = {
      idle: mixer.clipAction(idleG.animations[0]),
      walk: mixer.clipAction(walkClip),
      wave: mixer.clipAction(waveG.animations[0]),
    };
    actions.wave.setLoop(THREE.LoopOnce, 1);
    actions.wave.clampWhenFinished = true;
    const head = model.getObjectByName("mixamorigHeadTop_End") ?? null;
    const hand = model.getObjectByName("mixamorigRightHand") ?? null;
    return { root, mixer, actions, sk, base, stride, head, hand };
  }, [idleG, walkG, waveG]);

  // Outfit (K3, K5): sweater colour and print are baked by useOutfit.ts; the cap and tote are props shown from here.
  useOutfit({ sk: rig.sk, base: rig.base, cap, tote });
  useEffect(() => {
    tabsStatus.outfit = outfit;
    tabsStatus.color = outfit && PRINTED.has(outfit) ? outfitColor : "teal";
  }, [outfit, outfitColor]);

  // Not in the memo: React runs memos twice in dev and these two holders can only have one parent.
  useEffect(() => {
    rig.root.add(cap, tote);
    return () => void rig.root.remove(cap, tote);
  }, [rig, cap, tote]);

  useEffect(() => {
    sceneStatus.tabs = true;
    tabsStatus.stride = rig.stride;
    const unbind = bindMixer(rig);
    return () => {
      sceneStatus.tabs = false;
      unbind();
    };
  }, [rig]);

  const state = useRef({ clip: "idle" as "idle" | "walk" | "wave", wave: walk.wave });
  const tmp = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const { root, mixer, actions, stride, head, hand } = rig;
    const s = state.current;
    root.visible = view !== "first";
    root.position.set(walk.pos[0], 0, walk.pos[1]);
    root.rotation.y = walk.heading;

    let next = s.clip;
    if (walk.wave !== s.wave) {
      s.wave = walk.wave;
      next = "wave";
      actions.wave.reset();
    } else if (walk.moving) next = "walk";
    else if (s.clip === "walk" || (s.clip === "wave" && !actions.wave.isRunning())) next = "idle";
    if (next !== s.clip) {
      const to = actions[next];
      if (next !== "wave") to.reset();
      to.fadeIn(0.18).play();
      actions[s.clip].fadeOut(0.18);
      s.clip = next;
    }
    actions.walk.timeScale = stride ? (walk.moving ? walk.speed : WALK_SPEED) / stride : 1;
    tabsStatus.clip = s.clip;
    tabsStatus.timeScale = actions.walk.timeScale;
    mixer.update(Math.min(dt, 0.1));

    // Props follow the head and hand but stay upright.
    root.updateMatrixWorld(true);
    if (cap.visible && head) cap.position.copy(root.worldToLocal(head.getWorldPosition(tmp))).add(CAP_OFFSET);
    if (tote.visible && hand) tote.position.copy(root.worldToLocal(hand.getWorldPosition(tmp))).add(TOTE_OFFSET);
  });

  return <primitive object={rig.root} name="tabs" />;
}

const CAP_OFFSET = new THREE.Vector3(0, 0.1, 0.02);
const TOTE_OFFSET = new THREE.Vector3(0, -0.35, 0);

useGLTF.preload(IDLE, false, true);
useGLTF.preload(WALK, false, true);
useGLTF.preload(WAVE, false, true);
useGLTF.preload(CAP, false, true);
useGLTF.preload(TOTE, false, true);
