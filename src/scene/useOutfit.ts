import { useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { useTexture } from "@react-three/drei";
import { useApp } from "../state/store";
import { bakePrint, printFor, type DecalKind } from "./outfit";

const DECALS: Record<DecalKind, string> = {
  ink: "/textures/crewneck-ink.png", // ink lettering for teal, brick and cream sweaters
  light: "/textures/crewneck-light.png", // teal lettering for the ink sweater
  seal: "/textures/seal.png", // K5: the seal on the default sweater
};
const SEAL_SCALE = 0.7; // the seal is square, so it prints smaller than the wide crewneck art

/**
 * The scene side of the bookstore's Try it on (K3, K5): reads the outfit from the store and applies it to Tabs.
 * Sweater colour and chest print are baked into the base colour map (so they follow skinning); the cap and tote are
 * props shown or hidden. Runs in an effect on the store change, so it lands in the next frame (under one second).
 */
export function useOutfit({ sk, base, cap, tote }: { sk: THREE.SkinnedMesh | null; base: THREE.Texture | null; cap: THREE.Object3D; tote: THREE.Object3D }) {
  const gl = useThree((s) => s.gl);
  const outfit = useApp((s) => s.outfit);
  const outfitColor = useApp((s) => s.outfitColor);
  const textures = useTexture(DECALS);

  useEffect(() => {
    cap.visible = outfit === "cap";
    tote.visible = outfit === "tote";
    if (!sk || !base) return;
    const { decal, color } = printFor(outfit, outfitColor);
    const tex = textures[decal];
    tex.colorSpace = THREE.SRGBColorSpace;
    const rt = bakePrint(gl, sk, base, tex, { color, scale: decal === "seal" ? SEAL_SCALE : 1 });
    (sk.material as THREE.MeshStandardMaterial).map = rt.texture;
    return () => rt.dispose();
  }, [outfit, outfitColor, sk, base, gl, textures, cap, tote]);
}

useTexture.preload(Object.values(DECALS));
