import { useMemo } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import type { BuildingId } from "../shared/types";
import { BLOCKS, BUILDINGS, PATHS, RESERVOIR, STADIUM, STEP_SCALE, pathBox } from "./layout";
import { Instanced, flatRect, merge, part, rng, shaderTime, type Item } from "./kit";

// Layer heights above the grass: path edging, forecourt paving, path paving.
const Y_EDGE = 0.002, Y_COURT = 0.026, Y_PATH = 0.034;
const PAVING = "#ECD9B4", EDGING = "#C9AE83", COURT = "#E4CDA2";

/** Soft mottled grass so the lawn is not one flat colour. */
function grassTexture() {
  const size = 256, cv = document.createElement("canvas");
  cv.width = cv.height = size;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#8bb24c";
  g.fillRect(0, 0, size, size);
  const r = rng(7);
  for (let i = 0; i < 260; i++) {
    const x = r() * size, y = r() * size, rad = 4 + r() * 22;
    const light = r() > 0.5;
    // Wrapped copies so the tile repeats without seams: translate the whole blob (gradient included) by a tile.
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        if (x + dx + rad < 0 || x + dx - rad > size || y + dy + rad < 0 || y + dy - rad > size) continue;
        g.save();
        g.translate(dx, dy);
        const grad = g.createRadialGradient(x, y, 0, x, y, rad);
        grad.addColorStop(0, light ? "rgba(178,206,98,0.35)" : "rgba(92,132,48,0.3)");
        grad.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = grad;
        g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
        g.restore();
      }
    }
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(26, 26);
  t.anisotropy = 4;
  return t;
}

function pathGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  // Each walk sits a hair above the last so crossings never share a plane.
  PATHS.forEach((p, i) => {
    const { center: [x, z], size: [len, w], rot } = pathBox(p);
    // Wide spacing and the orbit near plane (6) keep crossings and caps from z-fighting at camera distances near 90.
    const ye = Y_EDGE + i * 0.0006, yp = Y_PATH + i * 0.002;
    // One capsule per walk: round ends so walks meet without notches, and no face overlaps its own walk.
    const walk = (width: number, y: number, color: string) => {
      const g = new THREE.ShapeGeometry(new THREE.Shape(capsule(len + width, width / 2).getPoints(10)));
      g.rotateX(-Math.PI / 2);
      g.rotateY(rot);
      g.translate(x, y, z);
      parts.push(part(g, color));
    };
    walk(w + 0.35, ye, EDGING);
    walk(w, yp, PAVING);
  });
  // Paved forecourt under each building, sized for its largest step plus a margin.
  (Object.keys(BUILDINGS) as BuildingId[]).forEach((id, i) => {
    const b = BUILDINGS[id], k = STEP_SCALE[2];
    parts.push(part(flatRect(b.footprint[0] * k + 1.6, b.footprint[1] * k + 1.2, b.pos[0], b.pos[1], b.rot, Y_COURT + i * 0.001), COURT));
  });
  return merge(parts);
}

function capsule(len: number, r: number): THREE.Path {
  const a = len / 2 - r, s = new THREE.Path();
  s.moveTo(-a, -r);
  s.lineTo(a, -r);
  s.absarc(a, 0, r, -Math.PI / 2, Math.PI / 2, false);
  s.lineTo(-a, r);
  s.absarc(-a, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false);
  return s;
}
function ring(len: number, rOut: number, rIn: number): THREE.Shape {
  const s = new THREE.Shape(capsule(len, rOut).getPoints(24));
  s.holes.push(capsule(len - 2 * (rOut - rIn), rIn));
  return s;
}

/** The stadium oval behind the trophy case: red track, white lanes, striped infield. */
function stadiumGeometry() {
  const [L, D] = STADIUM.size, R = D / 2, flat = { r: [-Math.PI / 2, 0, 0] as [number, number, number] };
  const at = (y: number) => ({ ...flat, p: [STADIUM.pos[0], y, STADIUM.pos[1]] as [number, number, number] });
  const parts = [
    part(new THREE.ShapeGeometry(ring(L, R, R - 1.7), 24), "#C95A3F", at(0.02)),
    part(new THREE.ShapeGeometry(ring(L - 2 * 0.55, R - 0.55, R - 0.62), 24), "#F6EFE2", at(0.026)),
    part(new THREE.ShapeGeometry(ring(L - 2 * 1.1, R - 1.1, R - 1.17), 24), "#F6EFE2", at(0.026)),
    part(new THREE.ShapeGeometry(new THREE.Shape(capsule(L - 3.4, R - 1.7).getPoints(24))), "#78A845", at(0.014)),
  ];
  for (let i = -3; i <= 3; i++) {
    parts.push(part(flatRect(0.12, D - 4.2, STADIUM.pos[0] + i * 1.3, STADIUM.pos[1], 0, 0.024), "#F6EFE2"));
  }
  return merge(parts);
}

function Reservoir() {
  const { water, rim, rocks, pads } = useMemo(() => {
    const [rx, rz] = RESERVOIR.radii, [cx, cz] = RESERVOIR.pos;
    const water = new THREE.CircleGeometry(1, 64);
    water.rotateX(-Math.PI / 2);
    const rim = water.clone();
    const r = rng(11);
    const rocks: Item[] = Array.from({ length: 46 }, (_, i) => {
      const a = (i / 46) * Math.PI * 2 + r() * 0.08, k = 1.02 + r() * 0.06;
      const s = 0.55 + r() * 0.7;
      return {
        p: [cx + Math.cos(a) * rx * k, 0.1, cz + Math.sin(a) * rz * k], r: r() * 6,
        s: [s * 1.3, s * 0.8, s], color: ["#B8AE9C", "#C9BFAa", "#A89F8E", "#D2C6AE"][i % 4],
      };
    });
    const pads: Item[] = Array.from({ length: 14 }, () => {
      const a = r() * Math.PI * 2, d = 0.35 + r() * 0.5;
      return { p: [cx + Math.cos(a) * rx * d, 0.06, cz + Math.sin(a) * rz * d], r: r() * 6, s: 0.4 + r() * 0.35, color: r() > 0.7 ? "#9CCB5A" : "#5E9A3E" };
    });
    return { water, rim, rocks, pads };
  }, []);
  const mats = useMemo(() => ({
    water: new THREE.MeshStandardMaterial({ color: "#3E92B4", roughness: 0.08, metalness: 0.1 }),
    rim: new THREE.MeshStandardMaterial({ color: "#8FC6C6", roughness: 0.6 }),
    rock: new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }),
    pad: new THREE.MeshStandardMaterial({ roughness: 0.7 }),
  }), []);
  const rockGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 0), []);
  const padGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(1, 1, 0.05, 14, 1, false, 0.4, Math.PI * 2 - 0.4);
    return g;
  }, []);
  // Slow shimmer: nudge the water's roughness so highlights breathe.
  useFrame(() => void (mats.water.roughness = 0.08 + Math.sin(shaderTime.value * 0.6) * 0.03));
  const [rx, rz] = RESERVOIR.radii, [cx, cz] = RESERVOIR.pos;
  return (
    <group name="reservoir">
      <mesh geometry={rim} material={mats.rim} position={[cx, 0.02, cz]} scale={[rx + 0.6, 1, rz + 0.6]} receiveShadow />
      <mesh name="water" geometry={water} material={mats.water} position={[cx, 0.04, cz]} scale={[rx - 0.3, 1, rz - 0.3]} receiveShadow />
      <Instanced name="rocks" geometry={rockGeo} material={mats.rock} items={rocks} />
      <Instanced name="lily-pads" geometry={padGeo} material={mats.pad} items={pads} castShadow={false} />
    </group>
  );
}

/** Fifteen plain blocks for the surrounding buildings: walls, a cornice band and a flat slate roof. */
function Blocks() {
  const { geo, items } = useMemo(() => {
    const geo = merge([
      part(new THREE.BoxGeometry(1, 1, 1), "#ffffff", { p: [0, 0.5, 0] }),
      part(new THREE.BoxGeometry(1.04, 0.06, 1.04), "#F3E6CC", { p: [0, 0.94, 0] }),
      part(new THREE.BoxGeometry(1.02, 0.05, 1.02), "#5A676D", { p: [0, 1.03, 0] }),
    ]);
    const tones = ["#C99178", "#B98468", "#DCCDB2", "#CDA88C"];
    const items: Item[] = BLOCKS.map((b, i) => ({ p: [b.pos[0], 0, b.pos[1]], r: b.rot, s: [b.size[0], b.size[2], b.size[1]], color: tones[i % 4] }));
    return { geo, items };
  }, []);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), []);
  return <Instanced name="blocks" geometry={geo} material={mat} items={items} />;
}

export function Ground() {
  const grass = useMemo(grassTexture, []);
  const paths = useMemo(pathGeometry, []);
  const stadium = useMemo(stadiumGeometry, []);
  const flatMat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), []);
  return (
    <group name="ground">
      <mesh name="grass" rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[520, 520]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>
      <mesh name="paths" geometry={paths} material={flatMat} receiveShadow />
      <mesh name="stadium" geometry={stadium} material={flatMat} receiveShadow />
      <Reservoir />
      <Blocks />
    </group>
  );
}
