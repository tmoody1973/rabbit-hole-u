import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { getState } from "../state/store";
import type { BuildingId } from "../shared/types";
import { placeCard, type Rect } from "./framing";

const box = new THREE.Box3();
const corner = new THREE.Vector3();

/** The building's bounding box on screen, in CSS pixels. */
export function screenRect(scene: THREE.Scene, camera: THREE.Camera, id: BuildingId, w: number, h: number): Rect | null {
  const obj = scene.getObjectByName(`building-${id}`);
  if (!obj) return null;
  box.setFromObject(obj);
  const r = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (let i = 0; i < 8; i++) {
    corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).project(camera);
    const x = ((corner.x + 1) / 2) * w, y = ((1 - corner.y) / 2) * h;
    r.left = Math.min(r.left, x); r.right = Math.max(r.right, x);
    r.top = Math.min(r.top, y); r.bottom = Math.max(r.bottom, y);
  }
  return r;
}

/** Positions the DOM hover card beside the hovered building every frame; lives inside the Canvas for the camera. */
export function CardPlacer() {
  const { scene, camera, size } = useThree();
  useFrame(() => {
    const id = getState().hovered;
    const el = id && document.querySelector<HTMLElement>("[data-hover-card]");
    if (!id || !el) return;
    const r = screenRect(scene, camera, id, size.width, size.height);
    if (!r) return;
    const { x, y } = placeCard(r, el.offsetWidth, el.offsetHeight, size.width, size.height);
    el.style.transform = `translate(${x}px, ${y}px)`;
    el.style.visibility = "visible";
  });
  return null;
}
