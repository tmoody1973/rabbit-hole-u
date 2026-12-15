import { GateSeal } from "./GateSeal";
import { useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { BuildingId } from "../shared/types";
import {
  BLOCKS, BUILDINGS, GATE, PATHS, RESERVOIR, STADIUM, STEP_SCALE, TOWER, YARD, blockBox, footprintBox, pathBox,
  toWorld, type Box, type V2,
} from "./layout";
import { Instanced, PHONE, merge, part, rng, shaderTime, type Item } from "./kit";

// ---------- where things may go ----------

function inBox(x: number, z: number, { center: [cx, cz], size: [w, d], rot }: Box, m: number) {
  const dx = x - cx, dz = z - cz, c = Math.cos(rot), s = Math.sin(rot);
  return Math.abs(dx * c - dz * s) < w / 2 + m && Math.abs(dx * s + dz * c) < d / 2 + m;
}
const OBSTACLES: Box[] = [
  ...(Object.keys(BUILDINGS) as BuildingId[]).map((id) => {
    const b = footprintBox(id, 2);
    return { ...b, size: [b.size[0] + 1.6, b.size[1] + 1.2] as V2 };
  }),
  ...PATHS.map(pathBox),
  ...BLOCKS.map(blockBox),
  { center: STADIUM.pos, size: STADIUM.size, rot: 0 },
  { center: TOWER.pos, size: [4, 4], rot: 0 },
  { center: GATE.pos, size: [10, 2], rot: GATE.rot },
];
/** True when (x, z) is within margin m of a building, walk, block, the water, stadium, tower or gate. */
export function blocked(x: number, z: number, m: number): boolean {
  const [rx, rz] = RESERVOIR.radii, [cx, cz] = RESERVOIR.pos;
  if (((x - cx) / (rx + m + 1)) ** 2 + ((z - cz) / (rz + m + 1)) ** 2 < 1) return true;
  return OBSTACLES.some((b) => inBox(x, z, b, m));
}

// ---------- trees ----------

function treeGeometries() {
  const trunk = merge([
    part(new THREE.CylinderGeometry(0.2, 0.32, 1.8, 7), "#7A5233", { p: [0, 0.9, 0] }),
    part(new THREE.CylinderGeometry(0.07, 0.12, 0.9, 5), "#7A5233", { p: [0.35, 1.7, 0], r: [0, 0, -0.7] }),
  ]);
  const blob = new THREE.IcosahedronGeometry(1, 1);
  const canopy = merge([
    [0, 2.75, 0, 1.35], [0.85, 2.4, 0.35, 0.95], [-0.8, 2.45, -0.25, 1.0],
    [0.15, 3.45, -0.15, 0.95], [0.2, 2.3, -0.85, 0.85], [-0.35, 2.3, 0.8, 0.85],
  ].map(([x, y, z, r]) => part(blob, "#ffffff", { p: [x, y, z], s: r })));
  // Toy shading: darker underside, sunlit crown.
  const pos = canopy.attributes.position, col = canopy.attributes.color;
  for (let i = 0; i < pos.count; i++) {
    const k = THREE.MathUtils.smoothstep(pos.getY(i), 1.5, 4.2) * 0.45 + 0.6;
    col.setXYZ(i, k, k, k);
  }
  return { trunk, canopy };
}

function swayMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shaderTime;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float uTime;")
      .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
  float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
#else
  float ph = 0.0;
#endif
  float h = max(position.y - 1.6, 0.0);
  transformed.x += sin(uTime * 1.3 + ph) * 0.045 * h;
  transformed.z += cos(uTime * 1.05 + ph * 1.7) * 0.03 * h;`);
  };
  m.customProgramCacheKey = () => "rhu-sway";
  return m;
}

const LEAVES = ["#8DBB3C", "#7FAE35", "#9BC447", "#73A536", "#A6C94E"];

/** Campus trees cast shadows; the far ring sits outside the shadow camera and does not. */
function scatterTrees(): { near: Item[]; far: Item[] } {
  const r = rng(2026), near: Item[] = [], far: Item[] = [];
  const add = (x: number, z: number, big = 1) => {
    (big > 1 ? far : near).push({ p: [x, 0, z], r: r() * Math.PI * 2, s: (0.85 + r() * 0.45) * big, color: LEAVES[Math.floor(r() * LEAVES.length)] });
  };
  // Inside the campus: a loose grid with jitter, thin in the yard so the quad stays open.
  for (let x = -46; x <= 46; x += 4.4) {
    for (let z = -44; z <= 44; z += 4.4) {
      const jx = x + (r() - 0.5) * 3, jz = z + (r() - 0.5) * 3;
      const yard = Math.abs(jx) < YARD && Math.abs(jz) < YARD;
      if (r() > (yard ? 0.12 : PHONE ? 0.35 : 0.6)) continue;
      if (!blocked(jx, jz, 2.0)) add(jx, jz);
    }
  }
  // The dense ring that fades into the haze (decision 001).
  const ring = PHONE ? 110 : 260;
  for (let i = 0; i < ring; i++) {
    const a = r() * Math.PI * 2, d = 50 + Math.sqrt(r()) * 55;
    const x = Math.cos(a) * d, z = Math.sin(a) * d * 0.9;
    if (!blocked(x, z, 2.0)) add(x, z, 1.25);
  }
  return { near, far };
}

// ---------- small props (prop-craft: lathe posts, rounded slats, layered hardware) ----------

const IRON = "#2E3638", WOOD = "#A8703F";

function benchGeometry() {
  const slat = new RoundedBoxGeometry(1.8, 0.07, 0.15, 1, 0.025);
  return merge([
    ...[-0.17, 0, 0.17].map((z) => part(slat, WOOD, { p: [0, 0.45, z] })),
    ...[0.62, 0.8].map((y) => part(slat, WOOD, { p: [0, y, -0.27], r: [-0.18, 0, 0] })),
    ...[-0.75, 0.75].flatMap((x) => [
      part(new THREE.BoxGeometry(0.06, 0.45, 0.06), IRON, { p: [x, 0.22, 0.17] }),
      part(new THREE.BoxGeometry(0.06, 0.85, 0.06), IRON, { p: [x, 0.42, -0.24], r: [-0.18, 0, 0] }),
      part(new THREE.BoxGeometry(0.06, 0.06, 0.5), IRON, { p: [x, 0.4, -0.03] }),
    ]),
  ]);
}

function lampGeometries() {
  const profile = [[0.0005, 0], [0.17, 0], [0.17, 0.12], [0.12, 0.2], [0.08, 0.45], [0.055, 0.55], [0.05, 2.55], [0.09, 2.62], [0.0005, 2.66]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const post = merge([
    part(new THREE.LatheGeometry(profile, 10), IRON),
    part(new THREE.ConeGeometry(0.27, 0.22, 6), IRON, { p: [0, 3.18, 0] }),
    part(new THREE.SphereGeometry(0.05, 6, 4), IRON, { p: [0, 3.32, 0] }),
  ]);
  const glass = new THREE.CylinderGeometry(0.2, 0.14, 0.45, 6);
  glass.translate(0, 2.88, 0);
  return { post, glass };
}

function signGeometry() {
  const arrow = new THREE.Shape([[-0.6, -0.14], [0.45, -0.14], [0.62, 0], [0.45, 0.14], [-0.6, 0.14]].map(([x, y]) => new THREE.Vector2(x, y)));
  const board = new THREE.ExtrudeGeometry(arrow, { depth: 0.05, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 1 });
  return merge([
    part(new THREE.CylinderGeometry(0.06, 0.07, 2.4, 8), "#5B4632", { p: [0, 1.2, 0] }),
    part(new THREE.SphereGeometry(0.09, 8, 6), "#E0A12B", { p: [0, 2.45, 0] }),
    part(board, "#2F7F86", { p: [0.55, 2.0, 0] }),
    part(board, "#B9583F", { p: [-0.5, 1.65, 0.05], r: [0, Math.PI, 0] }),
    part(board, "#FBF7EF", { p: [0.5, 1.3, -0.05], r: [0, 0.5, 0] }),
  ]);
}

function rackGeometry() {
  const hoop = new THREE.TorusGeometry(0.32, 0.035, 6, 14, Math.PI);
  return merge([
    part(new THREE.BoxGeometry(2.4, 0.05, 0.12), "#3F4F57", { p: [0, 0.03, 0] }),
    ...[-0.9, -0.3, 0.3, 0.9].map((x) => part(hoop, "#2F7F86", { p: [x, 0.05, 0], r: [0, Math.PI / 2, 0] })),
  ]);
}

function gateGeometry() {
  const brick = "#B9583F", cream = "#F3E6CC";
  const pillar = (x: number) => [
    part(new THREE.BoxGeometry(0.9, 2.98, 0.9), brick, { p: [x, 1.51, 0] }),
    part(new THREE.BoxGeometry(1.05, 0.18, 1.05), cream, { p: [x, 3.09, 0] }),
    part(new THREE.SphereGeometry(0.22, 10, 8), cream, { p: [x, 3.38, 0] }),
    part(new THREE.BoxGeometry(1.05, 0.3, 1.05), cream, { p: [x, 0.15, 0] }),
  ];
  const wall = (x: number) => [
    part(new THREE.BoxGeometry(1.2, 0.88, 0.4), brick, { p: [x, 0.46, 0] }),
    part(new THREE.BoxGeometry(1.3, 0.1, 0.5), cream, { p: [x, 0.95, 0] }),
  ];
  return merge([
    ...pillar(-2.1), ...pillar(2.1), ...wall(-3.15), ...wall(3.15),
    part(new THREE.TorusGeometry(2.1, 0.08, 6, 28, Math.PI), IRON, { p: [0, 2.9, 0] }),
    part(new THREE.TorusGeometry(1.75, 0.05, 6, 28, Math.PI), IRON, { p: [0, 2.9, 0] }),
    part(new THREE.BoxGeometry(1.6, 0.42, 0.06), "#2F7F86", { p: [0, 4.15, 0] }),
  ]);
}

/** Positions along a building's front, in world space. */
function front(id: BuildingId, lx: number, out: number): V2 {
  const b = BUILDINGS[id];
  return toWorld(b.pos, b.rot, [lx, (b.footprint[1] * STEP_SCALE[2]) / 2 + out]);
}

function placements() {
  const r = rng(77);
  const ids = Object.keys(BUILDINGS) as BuildingId[];
  const benches: Item[] = [
    { p: [-5, 0, -8.3], r: Math.PI }, { p: [5, 0, -8.3], r: Math.PI },
    { p: [-5, 0, 8.3], r: 0 }, { p: [5, 0, 8.3], r: 0 },
    { p: [-8.3, 0, -4], r: -Math.PI / 2 }, { p: [-8.3, 0, 4], r: -Math.PI / 2 },
    { p: [8.3, 0, -4], r: Math.PI / 2 }, { p: [-14, 0, 31.6], r: Math.PI }, { p: [14, 0, 31.6], r: Math.PI },
  ];
  const lamps: Item[] = [
    [-11.8, -11.8], [11.8, -11.8], [-11.8, 11.8], [11.8, 11.8], [0, -8.6], [-1.6, 1.6],
    [11.6, 22], [24, 2.2], [33, 5.8], [-20, 31.8], [-6, 31.8], [20, 31.8], [8.2, 1.2], [-8.4, -1],
  ].map(([x, z]) => ({ p: [x, 0, z] }));
  const signs: Item[] = [{ p: [8.3, 0, 5.6], r: 0.3 }, { p: [-11.6, 0, 28.4], r: -0.4 }];
  const racks: Item[] = [{ p: [7.8, 0, -11.9], r: 0 }, { p: [30, 0, 6.2], r: 0 }, { p: [-8.6, 0, 31.8], r: 0 }];
  const hedges: Item[] = [], mounds: Item[] = [], blossoms: Item[] = [];
  const BLOOM = ["#E58FB5", "#F6F1E8", "#9C7BD3", "#F2C94C", "#EF8F7A"];
  const bed = (x: number, z: number, s = 1) => {
    mounds.push({ p: [x, 0, z], r: r() * 6, s: [s * 1.1, s * 0.55, s * 0.9] });
    blossoms.push({ p: [x, 0, z], r: r() * 6, s, color: BLOOM[Math.floor(r() * BLOOM.length)] });
  };
  for (const id of ids) {
    const b = BUILDINGS[id], w = b.footprint[0] * STEP_SCALE[2];
    for (const side of [-1, 1]) {
      const [x, z] = front(id, side * (w / 4 + 0.8), 0.55);
      hedges.push({ p: [x, 0, z], r: b.rot, s: [w / 2 - 2, 0.75, 0.6] });
      const [fx, fz] = front(id, side * (w / 2 + 0.2), 0.4);
      bed(fx, fz, 1.1);
    }
  }
  for (const [x, z] of [[-12.5, -12.5], [12.5, -12.5], [-12.5, 12.5], [12.5, 12.5], [9.6, 1.6], [14.4, 7.2]]) bed(x, z, 0.9);
  // A few loose beds on open lawn.
  for (let i = 0; i < 40; i++) {
    const x = (r() - 0.5) * 80, z = (r() - 0.5) * 76;
    if (!blocked(x, z, 1)) bed(x, z, 0.7 + r() * 0.4);
  }
  return { benches, lamps, signs, racks, hedges, mounds, blossoms };
}

function blossomGeometry() {
  const dot = new THREE.IcosahedronGeometry(0.13, 0);
  const pts: [number, number, number][] = [[0, 0.55, 0], [0.4, 0.42, 0.2], [-0.38, 0.44, -0.15], [0.12, 0.45, -0.42], [-0.15, 0.4, 0.42], [0.45, 0.3, -0.3], [-0.5, 0.28, 0.25]];
  return merge(pts.map((p) => part(dot, "#ffffff", { p })));
}

export function Props() {
  const geo = useMemo(() => ({
    ...treeGeometries(), bench: benchGeometry(), ...lampGeometries(), sign: signGeometry(), rack: rackGeometry(),
    hedge: new RoundedBoxGeometry(1, 1, 1, 2, 0.3).translate(0, 0.5, 0),
    mound: new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    blossom: blossomGeometry(), gate: gateGeometry(),
  }), []);
  const mats = useMemo(() => ({
    vc: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }),
    metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.3 }),
    canopy: swayMaterial(),
    hedge: new THREE.MeshStandardMaterial({ color: "#5E9A3E", roughness: 0.9 }),
    mound: new THREE.MeshStandardMaterial({ color: "#4F8A36", roughness: 0.9 }),
    blossom: new THREE.MeshStandardMaterial({ roughness: 0.6 }),
    glass: new THREE.MeshStandardMaterial({ color: "#FFF2CC", emissive: "#FFC766", emissiveIntensity: 1.3, roughness: 0.3 }),
  }), []);
  const trees = useMemo(scatterTrees, []);
  const p = useMemo(placements, []);
  return (
    <group name="props">
      <Instanced name="tree-trunks" geometry={geo.trunk} material={mats.vc} items={trees.near} />
      <Instanced name="tree-canopies" geometry={geo.canopy} material={mats.canopy} items={trees.near} />
      <Instanced name="ring-trunks" geometry={geo.trunk} material={mats.vc} items={trees.far} castShadow={false} />
      <Instanced name="ring-canopies" geometry={geo.canopy} material={mats.canopy} items={trees.far} castShadow={false} />
      <Instanced name="benches" geometry={geo.bench} material={mats.vc} items={p.benches} />
      <Instanced name="lamp-posts" geometry={geo.post} material={mats.metal} items={p.lamps} />
      <Instanced name="lamp-glass" geometry={geo.glass} material={mats.glass} items={p.lamps} castShadow={false} />
      <Instanced name="signposts" geometry={geo.sign} material={mats.vc} items={p.signs} />
      <Instanced name="bike-racks" geometry={geo.rack} material={mats.metal} items={p.racks} />
      <Instanced name="hedges" geometry={geo.hedge} material={mats.hedge} items={p.hedges} />
      <Instanced name="flower-mounds" geometry={geo.mound} material={mats.mound} items={p.mounds} castShadow={false} />
      <Instanced name="flowers" geometry={geo.blossom} material={mats.blossom} items={p.blossoms} castShadow={false} />
      <GateSeal />
      <mesh name="main-gate" geometry={geo.gate} material={mats.vc} position={[GATE.pos[0], 0.003, GATE.pos[1]]} rotation={[0, GATE.rot, 0]} castShadow={!PHONE} receiveShadow />
    </group>
  );
}
