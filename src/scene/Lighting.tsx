import { PHONE } from "./kit";

export const SKY = "#EFE6CF"; // warm afternoon haze; also the fog colour, so the world fades out instead of ending

/**
 * Warm afternoon key from the west-southwest with soft shadows, a sky/grass hemisphere fill, and light fog (decision
 * 001: full-bleed world to a hazy horizon).
 */
export function Lighting() {
  return (
    <>
      <color attach="background" args={[SKY]} />
      <fog attach="fog" args={[SKY, 85, 210]} />
      <hemisphereLight args={["#FFF4DC", "#6C8A3C", 1.15]} />
      <directionalLight
        name="sun"
        color="#FFE2B8"
        intensity={2.6}
        position={[-38, 52, 26]}
        castShadow={!PHONE}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-radius={3}
        shadow-camera-left={-52}
        shadow-camera-right={52}
        shadow-camera-top={46}
        shadow-camera-bottom={-46}
        shadow-camera-near={10}
        shadow-camera-far={160}
      />
      {/* Cool rim from the northeast keeps the shaded faces readable. */}
      <directionalLight color="#CFE0FF" intensity={0.45} position={[30, 25, -40]} />
    </>
  );
}
