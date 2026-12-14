import { useLayoutEffect, useRef } from "react";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Phone path (M10): coarse pointer on a small screen gets shadows off, DPR capped at 2 and fewer trees. */
export const PHONE =
  typeof matchMedia !== "undefined" &&
  matchMedia("(pointer: coarse)").matches &&
  Math.min(innerWidth, innerHeight) < 820;

/** Seeded PRNG (mulberry32), so the campus scatter is the same on every visit. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type V3 = [number, number, number];
export interface Place { p?: V3; r?: V3; s?: V3 | number }

/** One coloured piece of a merged prop: baked transform plus a vertex colour, no uvs. */
export function part(g: THREE.BufferGeometry, color: string, { p = [0, 0, 0], r = [0, 0, 0], s = 1 }: Place = {}) {
  const geo = g.index ? g.toNonIndexed() : g.clone();
  geo.deleteAttribute("uv");
  const scale = typeof s === "number" ? [s, s, s] : s;
  geo.applyMatrix4(new THREE.Matrix4().compose(
    new THREE.Vector3(...p),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)),
    new THREE.Vector3(...scale),
  ));
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) colors.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return geo;
}

export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const g = mergeGeometries(parts);
  if (!g) throw new Error("merge: parts have mismatched attributes");
  g.computeBoundingSphere();
  return g;
}

/** Flat ground decal geometry for a rotated rectangle at height y. */
export function flatRect(w: number, d: number, x: number, z: number, rot: number, y: number) {
  const g = new THREE.PlaneGeometry(w, d);
  g.rotateX(-Math.PI / 2);
  g.rotateY(rot);
  g.translate(x, y, z);
  return g;
}

/** Scale a model to height h with its feet on y = 0. */
export function fitHeight(model: THREE.Object3D, h: number) {
  const box = new THREE.Box3().setFromObject(model);
  const k = h / (box.max.y - box.min.y);
  model.scale.setScalar(k);
  model.position.y = -box.min.y * k;
}

/** Shared clock for shader uniforms (tree sway, water). */
export const shaderTime = { value: 0 };

/** What `window.__game.observe()` reports: which GLBs have swapped in, and the walkers. */
export const sceneStatus = {
  models: {} as Record<string, boolean>,
  students: 0,
  /** Walk clip speed of a student: pace over the clip's stride speed (1 when the rig has no measurable stride). */
  studentTimeScale: 1,
  tabs: false,
  /** Examiners seated at the Registrar (N6). */
  committee: 0,
};

export interface Item { p: V3; r?: number; s?: V3 | number; color?: string }

/** One draw call for many copies; vertex colours multiply with the per-instance colour. */
export function Instanced({ geometry, material, items, name, castShadow = true, receiveShadow = true }: {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  items: Item[];
  name: string;
  castShadow?: boolean;
  receiveShadow?: boolean;
}) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new THREE.Object3D(), c = new THREE.Color();
    items.forEach((it, i) => {
      o.position.set(...it.p);
      o.rotation.set(0, it.r ?? 0, 0);
      const s = it.s ?? 1;
      if (typeof s === "number") o.scale.setScalar(s); else o.scale.set(...s);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
      if (it.color) m.setColorAt(i, c.set(it.color));
    });
    m.instanceMatrix.needsUpdate = true;
    if (m.instanceColor) m.instanceColor.needsUpdate = true;
    m.computeBoundingSphere();
  }, [items]);
  if (!items.length) return null;
  return (
    <instancedMesh
      key={items.length}
      ref={ref}
      name={name}
      args={[geometry, material, items.length]}
      castShadow={castShadow && !PHONE}
      receiveShadow={receiveShadow}
    />
  );
}
