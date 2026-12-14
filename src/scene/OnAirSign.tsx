import { useMemo } from "react";
import * as THREE from "three";

/** "ON AIR" lamp box for the radio station's front: a tiny canvas texture on an unlit plane so it glows red. */
function signTexture() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 70;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#2A1511";
  g.beginPath();
  g.roundRect(0, 0, 256, 70, 30);
  g.fill();
  g.strokeStyle = "#F4EEE2";
  g.lineWidth = 4;
  g.beginPath();
  g.roundRect(6, 6, 244, 58, 24);
  g.stroke();
  g.fillStyle = "#FF5A3C";
  g.font = "bold 44px 'Space Grotesk', system-ui, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("ON AIR", 128, 37);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export const ON_AIR = { pos: [0.2, 6.9, 4.7] as [number, number, number], size: [7, 1.9] as [number, number] };

export function OnAirSign() {
  const map = useMemo(signTexture, []);
  return (
    <mesh name="on-air-sign" position={ON_AIR.pos}>
      <planeGeometry args={ON_AIR.size} />
      <meshBasicMaterial map={map} toneMapped={false} />
    </mesh>
  );
}
