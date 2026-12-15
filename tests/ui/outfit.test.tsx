// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import * as THREE from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { COLOR_HEX } from "../../src/panels/merch";
import { bakePrint, printFor } from "../../src/scene/outfit";
import { resetStore, setOutfit, setOutfitColor } from "../../src/state/store";

const shared = vi.hoisted(() => ({ gl: null as unknown }));
vi.mock("@react-three/fiber", () => ({ useThree: (sel: (s: { gl: unknown }) => unknown) => sel({ gl: shared.gl }) }));
vi.mock("@react-three/drei", async () => {
  const T = await import("three");
  const make = () => Object.assign(new T.Texture(), { image: { width: 8, height: 8 } });
  const textures = { ink: make(), light: make(), seal: make() };
  return { useTexture: Object.assign(() => textures, { preload: () => {} }) };
});

// The renderer is faked: what matters is what the bake is asked to draw and what is released afterwards.
const draws: THREE.Scene[] = [];
const fakeGl = () => ({
  toneMapping: THREE.ACESFilmicToneMapping,
  getRenderTarget: () => null,
  setRenderTarget: () => {},
  render: (scene: THREE.Scene) => void draws.push(scene),
}) as unknown as THREE.WebGLRenderer;
const tex = (w: number, h: number) => ({ image: { width: w, height: h } }) as unknown as THREE.Texture;
const sweater = () => new THREE.SkinnedMesh(new THREE.BoxGeometry(1, 2, 1));
const paintOf = (scene: THREE.Scene) => (scene.children[1] as THREE.Mesh).material as THREE.ShaderMaterial;
const linear = (hex: string) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };

beforeEach(() => { draws.length = 0; shared.gl = fakeGl(); resetStore(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("printFor (K3, K5)", () => {
  it("puts the seal on the default teal when no sweater is worn, whatever colour is stored", () => {
    expect(printFor(null, "brick")).toEqual({ decal: "seal", color: "teal" });
    expect(printFor("cap", "cream")).toEqual({ decal: "seal", color: "teal" });
    expect(printFor("mug", "ink")).toEqual({ decal: "seal", color: "teal" });
  });
  it("ink lettering on teal, brick and cream; the light colourway on ink cloth", () => {
    expect(printFor("crewneck", "cream")).toEqual({ decal: "ink", color: "cream" });
    expect(printFor("hoodie", "brick")).toEqual({ decal: "ink", color: "brick" });
    expect(printFor("tee", "ink")).toEqual({ decal: "light", color: "ink" });
  });
  it("falls back to teal when storage holds a colour that is not one of the four", () => {
    expect(printFor("crewneck", "fuchsia" as never)).toEqual({ decal: "ink", color: "teal" });
  });
});

describe("bakePrint", () => {
  it("paints the requested sweater colour and scale into the shader", () => {
    bakePrint(fakeGl(), sweater(), tex(64, 64), tex(100, 50), { color: "brick", scale: 0.5 });
    const u = paintOf(draws[0]!).uniforms;
    const [r, g, b] = linear(COLOR_HEX.brick);
    expect(u.tint!.value.toArray()).toEqual([r, g, b]);
    expect(u.dsize!.value.x).toBeCloseTo(1 * 0.19 * 0.5, 5); // box is 1 wide
    expect(u.dsize!.value.y).toBeCloseTo(u.dsize!.value.x * 0.5, 5); // keeps the decal's aspect
  });
  it("uses the baked map's own teal for the default and gives a different tint per colour", () => {
    bakePrint(fakeGl(), sweater(), tex(8, 8), tex(8, 8));
    bakePrint(fakeGl(), sweater(), tex(8, 8), tex(8, 8), { color: "cream" });
    const [a, b] = draws.map((s) => paintOf(s).uniforms.tint!.value.toArray());
    expect(a).toEqual([0.03, 0.2, 0.22]);
    expect(b).not.toEqual(a);
  });
  it("hands back the render target to the caller and releases its own temporaries; renderer state is restored", () => {
    const gl = fakeGl();
    const dispose = vi.spyOn(THREE.ShaderMaterial.prototype, "dispose");
    const geo = vi.spyOn(THREE.PlaneGeometry.prototype, "dispose");
    const rt = bakePrint(gl, sweater(), tex(8, 8), tex(8, 8));
    expect(rt).toBeInstanceOf(THREE.WebGLRenderTarget);
    expect(dispose).toHaveBeenCalledTimes(2); // copy + paint materials
    expect(geo).toHaveBeenCalledTimes(1);
    expect(gl.toneMapping).toBe(THREE.ACESFilmicToneMapping);
  });
});

describe("useOutfit", () => {
  const setup = async () => {
    const { useOutfit } = await import("../../src/scene/useOutfit");
    const sk = sweater();
    sk.material = new THREE.MeshStandardMaterial();
    const cap = new THREE.Object3D(), tote = new THREE.Object3D();
    const props = { sk, base: tex(8, 8), cap, tote };
    return { useOutfit, props, sk, cap, tote };
  };

  it("shows the cap or tote prop and the baked map for the worn outfit, and rebakes on a colour change", async () => {
    const { useOutfit, props, sk, cap, tote } = await setup();
    renderHook(() => useOutfit(props));
    expect(cap.visible || tote.visible).toBe(false);
    const first = (sk.material as THREE.MeshStandardMaterial).map;
    expect(first).toBeTruthy();
    act(() => setOutfit("cap"));
    expect(cap.visible).toBe(true);
    act(() => setOutfit("tote"));
    expect([cap.visible, tote.visible]).toEqual([false, true]);
    act(() => { setOutfit("crewneck"); setOutfitColor("cream"); });
    expect(paintOf(draws.at(-1)!).uniforms.tint!.value.toArray()).toEqual(linear(COLOR_HEX.cream));
  });
  it("disposes the previous render target on every change and on unmount", async () => {
    const { useOutfit, props } = await setup();
    const dispose = vi.spyOn(THREE.WebGLRenderTarget.prototype, "dispose");
    const { unmount } = renderHook(() => useOutfit(props));
    const baked = draws.length;
    expect(dispose).toHaveBeenCalledTimes(0);
    act(() => setOutfit("hoodie"));
    expect(draws.length).toBe(baked + 1);
    expect(dispose).toHaveBeenCalledTimes(1);
    unmount();
    expect(dispose).toHaveBeenCalledTimes(2);
  });
  it("a bad stored colour bakes as teal instead of throwing", async () => {
    const { useOutfit, props } = await setup();
    setOutfit("crewneck");
    setOutfitColor("fuchsia" as never);
    renderHook(() => useOutfit(props));
    expect(paintOf(draws.at(-1)!).uniforms.tint!.value.toArray()).toEqual([0.03, 0.2, 0.22]);
  });
});

describe("cap.glb (review: cap try-on)", () => {
  it("ships a lit, textured, opaque cap: base colour texture, no dark factor, no emissive, own material", async () => {
    const { readFileSync } = await import("node:fs");
    const d = readFileSync("public/models/cap.glb");
    const json = JSON.parse(d.subarray(20, 20 + d.readUInt32LE(12)).toString("utf8"));
    expect(json.materials).toHaveLength(1);
    const m = json.materials[0];
    expect(m.pbrMetallicRoughness.baseColorTexture).toBeDefined(); // a missing map renders white or, with a dark factor, black
    expect(m.pbrMetallicRoughness.baseColorFactor ?? [1, 1, 1, 1]).toEqual([1, 1, 1, 1]);
    expect(m.alphaMode ?? "OPAQUE").toBe("OPAQUE");
    expect(m.emissiveFactor).toBeUndefined();
    expect(json.images).toHaveLength(1);
  });
});
