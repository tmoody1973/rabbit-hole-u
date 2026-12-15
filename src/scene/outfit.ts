import * as THREE from "three";
import { COLOR_HEX } from "../panels/merch";
import type { MerchId, Outfit, SweaterColor } from "../state/store";

/**
 * Tabs's chest print, baked into the sweater's base colour map in UV space so it follows skinning.
 * Ported from spikes/tabs/index.html (bakePrint); the numbers are the spike's.
 * Decal placement in the mesh's bind-pose space, as fractions of its bounding box.
 * `maxY` is the top edge of paintable sweater (below the headphones); `teal` is the sweater colour in linear space,
 * used to hide the cream chest patch under the print.
 */
const PRINT = { cx: 0.545, cy: 0.355, w: 0.19, minNormalZ: 0.25, maxY: 0.415, pad: [1.8, 1.15] as [number, number], teal: [0.03, 0.2, 0.22] as [number, number, number] };

/** Items that show as a chest print. The cap and tote are props (see Tabs.tsx); mug and sticker are shelf-only. */
export const PRINTED: ReadonlySet<MerchId | null> = new Set<MerchId>(["crewneck", "hoodie", "tee"]);

/** Which print goes on Tabs and in which sweater colour (K3, K5). Without a worn sweater: the seal on the default teal. */
export type DecalKind = "ink" | "light" | "seal";
const COLORS: readonly SweaterColor[] = ["teal", "brick", "cream", "ink"];
export function printFor(outfit: Outfit, color: SweaterColor): { decal: DecalKind; color: SweaterColor } {
  if (!PRINTED.has(outfit)) return { decal: "seal", color: "teal" };
  const c = COLORS.includes(color) ? color : "teal"; // storage can hold anything
  // Ink lettering reads on teal, brick and cream; ink cloth needs the light colourway.
  return { decal: c === "ink" ? "light" : "ink", color: c };
}

const VERT = `varying vec2 vUv; varying vec3 vPos; varying vec3 vN;
  void main(){ vUv = uv; vPos = position; vN = normal; gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0); }`;
const FRAG = `uniform sampler2D map, decal; uniform vec2 center, dsize; uniform float minNz, maxY; uniform vec2 pad; uniform vec3 teal, tint;
  varying vec2 vUv; varying vec3 vPos; varying vec3 vN;
  void main(){
    vec4 base = texture2D(map, vUv);
    // Recolour the sweater: teal texels take the tint, keeping the cloth's light and dark (clamped so cream does not blow out).
    if (base.g > base.r * 1.6 && base.b > base.r * 1.6) {
      float k = clamp(dot(base.rgb, vec3(0.2126, 0.7152, 0.0722)) / dot(teal, vec3(0.2126, 0.7152, 0.0722)), 0.55, 1.2);
      base.rgb = tint * k;
    }
    vec2 d = (vPos.xy - center) / dsize + 0.5;
    bool front = normalize(vN).z > minNz && vPos.y < maxY;
    vec2 e = (d - 0.5) / pad + 0.5;
    if (front && all(greaterThan(e, vec2(0.0))) && all(lessThan(e, vec2(1.0))) && base.r > 0.1) base.rgb = tint;
    if (front && d.x > 0.0 && d.x < 1.0 && d.y > 0.0 && d.y < 1.0) {
      vec4 p = texture2D(decal, d);
      base.rgb = mix(base.rgb, p.rgb, p.a);
    }
    gl_FragColor = base;
  }`;

/** Linear-space sweater colour (three converts the hex out of sRGB). The default teal is the baked map's own. */
const tintOf = (c: SweaterColor) => {
  if (c === "teal") return new THREE.Vector3(...PRINT.teal);
  const k = new THREE.Color(COLOR_HEX[c]);
  return new THREE.Vector3(k.r, k.g, k.b);
};

/** Render the sweater map with the decal on it. The caller owns (and must dispose) the returned render target. */
export function bakePrint(
  gl: THREE.WebGLRenderer,
  mesh: THREE.SkinnedMesh,
  base: THREE.Texture,
  decal: THREE.Texture,
  { color = "teal", scale = 1 }: { color?: SweaterColor; scale?: number } = {},
): THREE.WebGLRenderTarget {
  const { width, height } = base.image as { width: number; height: number };
  const rt = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace });
  mesh.geometry.computeBoundingBox();
  const bb = mesh.geometry.boundingBox!, size = bb.getSize(new THREE.Vector3());
  const w = size.x * PRINT.w * scale, h = w * ((decal.image as { height: number }).height / (decal.image as { width: number }).width);
  const copy = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { map: { value: base } },
    vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader: "uniform sampler2D map; varying vec2 vUv; void main(){ gl_FragColor = texture2D(map, vUv); }",
    depthTest: false, depthWrite: false,
  }));
  const paint = new THREE.Mesh(mesh.geometry, new THREE.ShaderMaterial({
    uniforms: {
      map: { value: base }, decal: { value: decal },
      center: { value: new THREE.Vector2(bb.min.x + size.x * PRINT.cx, bb.min.y + size.y * PRINT.cy) },
      dsize: { value: new THREE.Vector2(w, h) }, minNz: { value: PRINT.minNormalZ },
      maxY: { value: bb.min.y + size.y * PRINT.maxY }, pad: { value: new THREE.Vector2(...PRINT.pad) },
      teal: { value: new THREE.Vector3(...PRINT.teal) }, tint: { value: tintOf(color) },
    },
    vertexShader: VERT, fragmentShader: FRAG, side: THREE.DoubleSide, depthTest: false, depthWrite: false,
  }));
  const bake = new THREE.Scene();
  bake.add(copy, paint);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prev = { tm: gl.toneMapping, rt: gl.getRenderTarget() };
  gl.toneMapping = THREE.NoToneMapping;
  gl.setRenderTarget(rt);
  gl.render(bake, cam);
  gl.setRenderTarget(prev.rt);
  gl.toneMapping = prev.tm;
  rt.texture.flipY = false;
  copy.geometry.dispose();
  (copy.material as THREE.Material).dispose();
  (paint.material as THREE.Material).dispose();
  return rt;
}
