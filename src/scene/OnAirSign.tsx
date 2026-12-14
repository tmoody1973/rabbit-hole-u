import { useMemo } from "react";
import * as THREE from "three";

/** Rounded rectangle path from arcs; `roundRect` throws on Safari < 16 and Firefox < 112. */
export function roundedRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.moveTo(x + r, y);
  g.lineTo(x + w - r, y);
  g.quadraticCurveTo(x + w, y, x + w, y + r);
  g.lineTo(x + w, y + h - r);
  g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  g.lineTo(x + r, y + h);
  g.quadraticCurveTo(x, y + h, x, y + h - r);
  g.lineTo(x, y + r);
  g.quadraticCurveTo(x, y, x + r, y);
  g.closePath();
}

/** "ON AIR" lamp box for the radio station's front: a tiny canvas texture on an unlit plane so it glows red. */
function signTexture() {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 70;
  const g = cv.getContext("2d")!;
  g.fillStyle = "#2A1511";
  g.beginPath();
  roundedRect(g, 0, 0, 256, 70, 30);
  g.fill();
  g.strokeStyle = "#F4EEE2";
  g.lineWidth = 4;
  g.beginPath();
  roundedRect(g, 6, 6, 244, 58, 24);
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
