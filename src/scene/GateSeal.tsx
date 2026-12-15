import { useTexture } from "@react-three/drei";
import { GATE } from "./layout";
import { PHONE } from "./kit";

const SIGN_Y = 4.15; // the teal board on the main gate (Props.tsx gateGeometry)

/** K5: the seal as a medallion on both faces of the main gate's sign. */
export function GateSeal() {
  const map = useTexture("/textures/seal.png");
  const face = (z: number, ry: number) => (
    <mesh position={[0, SIGN_Y, z]} rotation={[0, ry, 0]} castShadow={!PHONE}>
      <circleGeometry args={[0.36, 32]} />
      <meshStandardMaterial map={map} roughness={0.8} />
    </mesh>
  );
  return (
    <group name="gate-seal" position={[GATE.pos[0], 0.003, GATE.pos[1]]} rotation={[0, GATE.rot, 0]}>
      {face(0.05, 0)}
      {face(-0.05, Math.PI)}
    </group>
  );
}

useTexture.preload("/textures/seal.png");
