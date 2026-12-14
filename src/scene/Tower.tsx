import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useFrame } from "@react-three/fiber";
import { useApp } from "../state/store";
import { TOWER } from "./layout";
import { PHONE, merge, part } from "./kit";

const RED = "#D9452B", WHITE = "#F4EEE2";

/** A thin strut between two points (cylinders are built along +y). */
function strut(a: THREE.Vector3, b: THREE.Vector3, r: number, color: string) {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r, r, len, 5);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  const e = new THREE.Euler().setFromQuaternion(q);
  const mid = a.clone().add(b).multiplyScalar(0.5);
  return part(g, color, { p: [mid.x, mid.y, mid.z], r: [e.x, e.y, e.z] });
}

/**
 * Steel lattice radio tower (decision 004: built in code, not Meshy): four tapering legs in red and white bands,
 * X-bracing per section, a platform and a mast, all merged into one draw call.
 */
function latticeGeometry(h: number) {
  const sections = 6, base = 1.6, top = 0.45, parts: THREE.BufferGeometry[] = [];
  const corner = (i: number, y: number) => {
    const half = THREE.MathUtils.lerp(base, top, y / h);
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    return new THREE.Vector3(Math.cos(a) * half * Math.SQRT2, y, Math.sin(a) * half * Math.SQRT2);
  };
  for (let s = 0; s < sections; s++) {
    const y0 = (s / sections) * h, y1 = ((s + 1) / sections) * h, color = s % 2 ? WHITE : RED;
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      parts.push(strut(corner(i, y0), corner(i, y1), 0.09, color));
      parts.push(strut(corner(i, y0), corner(j, y1), 0.035, color));
      parts.push(strut(corner(j, y0), corner(i, y1), 0.035, color));
      parts.push(strut(corner(i, y1), corner(j, y1), 0.04, color));
    }
  }
  parts.push(part(new THREE.CylinderGeometry(0.75, 0.75, 0.08, 12), WHITE, { p: [0, h + 0.04, 0] }));
  parts.push(part(new THREE.CylinderGeometry(0.05, 0.07, 2.2, 6), RED, { p: [0, h + 1.15, 0] }));
  // Concrete footing.
  parts.push(part(new THREE.BoxGeometry(3.8, 0.25, 3.8), "#CFC6B4", { p: [0, 0.125, 0] }));
  return merge(parts);
}

/** Blinks steadily; while the station is on air (store.towerUntil) it blinks fast and throws out halo rings. */
export function Tower() {
  const h = TOWER.height;
  const geo = useMemo(() => latticeGeometry(h), [h]);
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.2 }), []);
  const beacon = useRef<THREE.MeshStandardMaterial>(null);
  const halo = useRef<THREE.Mesh>(null);
  const towerUntil = useApp((s) => s.towerUntil);
  const onAir = useApp((s) => s.onAir);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime, live = onAir || Date.now() < towerUntil;
    const on = live ? 0.5 + 0.5 * Math.sin(t * 9) : Math.sin(t * 2.4) > 0.2 ? 1 : 0.08;
    if (beacon.current) beacon.current.emissiveIntensity = 0.4 + on * 3.2;
    if (halo.current) {
      const k = live ? 1 + ((t * 0.9) % 1) * 3 : 1 + on * 0.4;
      halo.current.scale.setScalar(k);
      (halo.current.material as THREE.MeshBasicMaterial).opacity = live ? 0.55 * (1 - ((t * 0.9) % 1)) : on * 0.35;
    }
  });
  return (
    <group name="radio-tower" position={[TOWER.pos[0], 0, TOWER.pos[1]]}>
      <mesh geometry={geo} material={mat} castShadow={!PHONE} receiveShadow />
      <mesh name="tower-beacon" position={[0, h + 2.35, 0]}>
        <sphereGeometry args={[0.42, 14, 10]} />
        <meshStandardMaterial ref={beacon} color={RED} emissive={RED} emissiveIntensity={2} toneMapped={false} />
      </mesh>
      <mesh ref={halo} position={[0, h + 2.35, 0]}>
        <sphereGeometry args={[1.1, 16, 12]} />
        <meshBasicMaterial color="#FF6A4D" transparent opacity={0.3} depthWrite={false} blending={THREE.AdditiveBlending} />
      </mesh>
    </group>
  );
}
