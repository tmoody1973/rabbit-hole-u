// @paprika3d/game-fx 0.4.7, written by paprika3d's open tool: ship it with the page; each open rewrites it unless it is newer
import * as THREE from "three";

import { CanvasTexture, type ColorRepresentation, type Texture, BufferGeometry, Points, PointsMaterial, Vector3, Object3D, type Camera, Mesh, MeshBasicMaterial, Box3, DirectionalLight, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry, Scene, ShadowMaterial, type WebGLRenderer, InstancedMesh, type Material, type AnimationClip, Shape, type MeshStandardMaterialParameters } from "three";

// sfx.ts
/** One sound; every field is optional. Times are in seconds, `frequency` in Hz. `shape`: 0 sine, 1 triangle, 2 saw,
    3 tan, 4 noisy sine, 5 square (`shapeCurve` is its duty). `slide` bends pitch (+/- 50 Hz per 0.1 s per unit; keep
    `frequency + 500 * slide * duration` above 0 or the pitch turns back up); `filter` sets a cutoff at 2x its value in Hz
    (ZzFX's scale), negative for low-pass, positive for high-pass. `noise` scrambles the pitch. */
export interface SfxParams {
    volume?: number;
    frequency?: number;
    attack?: number;
    sustain?: number;
    release?: number;
    shape?: number;
    shapeCurve?: number;
    slide?: number;
    deltaSlide?: number;
    pitchJump?: number;
    pitchJumpTime?: number;
    repeatTime?: number;
    noise?: number;
    modulation?: number;
    bitCrush?: number;
    delay?: number;
    sustainVolume?: number;
    decay?: number;
    tremolo?: number;
    filter?: number;
    seed?: number;
}
declare function render(sound: string | SfxParams): Float32Array;
export declare const sfx: {
    /** Every play call in order: `{ name, time, audible }` (time from performance.now(), in ms; audible false when audio
        was locked or unavailable, so nothing played). */
    log: {
        name: string;
        time: number;
        audible: boolean;
    }[];
    render: typeof render;
    /** Adds or replaces a preset, then playable by name. */
    define(name: string, params: SfxParams): void;
    /** Plays a sound, `when` seconds from now (default 0); returns its source node (set `loop`, `playbackRate`, call `stop()`), or undefined when audio is
        unavailable. Never throws for blocked audio; an unknown preset name still throws. */
    play(sound: string | SfxParams, volume?: number, when?: number): AudioBufferSourceNode | undefined;
    /** Numbers for a sound: duration in seconds, peak and rms of the samples (1 is full scale), clipped if peak > 1, and
        hz, the mean pitch from zero crossings (noise reads high; above 22050 Hz a tone aliases and reads wrong). */
    check(sound: string | SfxParams): {
        duration: number;
        peak: number;
        rms: number;
        clipped: boolean;
        hz: number;
    };
    /** The preset names. */
    presets: () => string[];
};

// tex.ts
type C = ColorRepresentation;
/** mulberry32: a seeded generator of numbers in [0, 1). */
declare const rng: (seed: number) => () => number;
export declare const tex: {
    /** The seeded generator the builders use: `const r = tex.rng(seed); r()` is a number in [0, 1), never Math.random. */
    rng: typeof rng;
    /** Text on a canvas sized to its ink (a sign, a score), bold at `size` px. Transparent unless `background` is given. */
    label(text: string, { size, color, background, font, padding }?: {
        background?: ColorRepresentation | null | undefined;
        color?: ColorRepresentation | undefined;
        font?: string | undefined;
        padding?: number | undefined;
        size?: number | undefined;
    }): CanvasTexture<HTMLCanvasElement>;
    /** A radial blob fading from `color` to transparent: a glow (additive) or a contact shadow (black, normal blending).
        `falloff` (0 to 1, a share of the radius, clamped) is how far out it is still a quarter strength; `opacity` is the alpha at the centre. */
    glow(color?: C, { size, falloff, opacity }?: {
        falloff?: number | undefined;
        opacity?: number | undefined;
        size?: number | undefined;
    }): CanvasTexture<HTMLCanvasElement>;
    /** Tiling noise ramped from `colors[0]` to `colors[1]`: stone, sand, grass, dirt. `scale` is blobs across. */
    noise({ size, scale, colors, octaves, seed }?: {
        colors?: ColorRepresentation[] | undefined;
        octaves?: number | undefined;
        scale?: number | undefined;
        seed?: number | undefined;
        size?: number | undefined;
    }): CanvasTexture<HTMLCanvasElement>;
    /** Tiling wood: `rings` dark bands across (rounded so it tiles), wavy, with fine grain along them. */
    wood({ size, color, rings, seed }?: {
        color?: ColorRepresentation | undefined;
        rings?: number | undefined;
        seed?: number | undefined;
        size?: number | undefined;
    }): CanvasTexture<HTMLCanvasElement>;
    /** A tiling running-bond wall: `rows` (rounded up to even, so the bond tiles) × `cols` bricks, each shaded up to
        `jitter` lighter or darker. tex.normal of it raises the bricks whichever of brick and mortar is lighter. */
    bricks({ size, rows, cols, brick, mortar, jitter, seed }?: {
        brick?: ColorRepresentation | undefined;
        cols?: number | undefined;
        jitter?: number | undefined;
        mortar?: ColorRepresentation | undefined;
        rows?: number | undefined;
        seed?: number | undefined;
        size?: number | undefined;
    }): CanvasTexture<HTMLCanvasElement>;
    /** A tiling facade: `cols` bays × `rows` floors of framed windows on `wall`, a seeded `lit` share of them glowing
        warm, the rest `glass`. Tile it with uv() at the tile's size in metres and a building of any height shows one
        window row per floor: `const map = tex.windows({ cols: 4, rows: 4 }); uv(body.geometry, 12); // 3 m bays and floors`.
        Size walls in whole bays (bay = tile metres / cols) or corner windows are cut, and give each building sharing a
        tile its own uv offset in whole bays (`uv(g, 12, 3 * k)`) so their lit windows don't line up. */
    windows({ size, cols, rows, lit, frame, glass, wall, seed }?: {
        cols?: number | undefined;
        frame?: ColorRepresentation | undefined;
        glass?: ColorRepresentation | undefined;
        lit?: number | undefined;
        rows?: number | undefined;
        seed?: number | undefined;
        size?: number | undefined;
        wall?: ColorRepresentation | undefined;
    }): CanvasTexture<HTMLCanvasElement>;
    /** A dot-matrix / LED display of `text`: `cols` × `rows` dots, lit in `on`, unlit in `off`, on black. Each "\n" line
        gets an equal share of the rows. Pass the texture a previous call returned as `into` to redraw it in place (same
        size, needsUpdate set): a live score display without a new texture per change. */
    dots(text: string, { cols, rows, on, off, dot }?: {
        cols?: number | undefined;
        dot?: number | undefined;
        off?: ColorRepresentation | undefined;
        on?: ColorRepresentation | undefined;
        rows?: number | undefined;
    }, into?: Texture): Texture<unknown, import("three").TextureEventMap>;
    /** A normal map of `texture` (any canvas texture here), its brightness taken as height (`invert`: darkness; bricks
        set it for you): noise and bricks get relief under MeshStandardMaterial. Tiles as the source does; `strength`
        steepens it, the same at any size. */
    normal(texture: Texture, { strength, invert }?: {
        invert?: boolean | undefined;
        strength?: number | undefined;
    }): CanvasTexture<HTMLCanvasElement>;
};

// burst.ts
export type BurstLook = "dot" | "smoke" | "spark" | "flame";
export type BurstPreset = "fire" | "smoke" | "sparks" | "explosion" | "dust" | "magic";
type Stops<T> = T | T[];
export type Emit = {
    count?: number;
    speed?: number;
    life?: number;
    gravity?: number | number[];
    drag?: number;
    color?: Stops<ColorRepresentation>;
    size?: Stops<number>;
    opacity?: Stops<number>;
    spread?: number;
    up?: Vector3 | {
        x: number;
        y: number;
        z: number;
    } | [number, number, number];
    look?: BurstLook;
    additive?: boolean;
    radius?: number;
    spin?: number;
    streak?: number;
    scale?: number;
    preset?: BurstPreset;
    rate?: number;
};
/** A stream: `at` (a Vector3 in the burst's space, read each update, or an Object3D whose world position it follows) and
    `rate` can change any time; `stop()` ends new particles (the live ones finish), `start()` resumes. */
export type BurstStream = {
    at: Vector3 | Object3D;
    rate: number;
    playing: boolean;
    stop(): void;
    start(): void;
};
export declare const BURST_PRESETS: Record<BurstPreset, (Emit & {
    rate?: number;
})[]>;
export declare class Burst extends Points<BufferGeometry, PointsMaterial> {
    alive: number;
    defaults: Required<Omit<Emit, "preset" | "rate" | "additive">>;
    random: () => number;
    /** The pool for the other blending (smoke in a fire pool, fire in a smoke pool), made on first use; its `alive` is its own. */
    other?: Burst;
    readonly additive: boolean;
    private p;
    private own;
    private preset?;
    private streams;
    private k;
    private mean;
    private gpu?;
    constructor(o?: BurstPreset | (Emit & {
        max?: number;
        seed?: number;
    }));
    /** WebGLRenderer: per-sprite size, rotation, stretch and atlas cell in three's points shader. */
    private glsl;
    /** WebGPURenderer: a Sprite drawn `alive` times in a PointsNodeMaterial, reading the same arrays, takes over drawing;
        the Points stays for the API and the bounds. */
    private webgpu;
    /** The layers an emit or stream runs: a preset's, each under the burst's own options and this call's. */
    private resolve;
    private plan;
    private pool;
    /** Starts `count` particles at `at` (past the pool's `max`, the rest are dropped), or a preset's by name:
        `emit(p, "explosion")`, `emit(p, { preset: "sparks", color: 0x66ccff })`. Speed and life vary by up to half. */
    emit(at: Vector3, o?: Emit | BurstPreset): void;
    /** Emits `rate` particles a second (a preset's rate by default, else 30) from `at` until stopped, each update; a
        moving `at` spreads them along its path. Returns the handle to move, re-rate or stop it. */
    stream(at: Vector3 | Object3D, o?: Emit | BurstPreset): BurstStream;
    /** Starts `n` particles, the k-th already `dt * (k + 0.5) / n` seconds old along the path from `from` to `at`. */
    private spawn;
    /** Ages, moves and slows particle `i` by `dt`; false when it has died. */
    private step;
    /** Writes particle `i`'s colour, opacity, size, rotation, cell and velocity at its age into the drawn buffers. */
    private write;
    /** Runs the streams, then moves, ages and recolours every particle; a dead one takes the last live one's slot. Keeps
        the geometry's box on the live particles (empty when none is), so look sees where they are. */
    update(dt: number): void;
}
export declare const burst: (o?: ConstructorParameters<typeof Burst>[0]) => Burst;
/** A seeded shake that decays by `decay` per second. Call `update(dt)` after placing the object each frame. */
export declare function shake(o: Object3D, { seed, decay }?: {
    decay?: number | undefined;
    seed?: number | undefined;
}): {
    kick(strength: number): void;
    update(dt: number): void;
};

// trail.ts
export type TrailOptions = {
    length?: number;
    width?: number;
    color?: ColorRepresentation;
    opacity?: number;
    additive?: boolean;
    from?: [number, number, number];
    to?: [number, number, number];
    camera?: Camera;
};
export declare class Trail extends Mesh<BufferGeometry, MeshBasicMaterial> {
    readonly target: Object3D;
    readonly o: TrailOptions;
    /** Samples taken so far, up to `length`. */
    filled: number;
    private h;
    constructor(target: Object3D, o?: TrailOptions);
    /** Takes one sample of the object's place (after it moved this frame) and rebuilds the ribbon. */
    update(): void;
}
export declare const trail: (target: Object3D, o?: TrailOptions) => Trail;

// stage.ts
export type StageOptions = {
    env?: ColorRepresentation | false;
    exposure?: number;
    key?: number;
    shadow?: boolean;
    ground?: ColorRepresentation | false;
    background?: ColorRepresentation | null;
    fit?: Object3D | Box3;
};
export declare function stage(container?: HTMLElement, o?: StageOptions): {
    renderer: WebGLRenderer;
    scene: Scene<THREE.Object3DEventMap>;
    camera: PerspectiveCamera;
    key: DirectionalLight;
    ground: Mesh<PlaneGeometry, MeshStandardMaterial | ShadowMaterial, THREE.Object3DEventMap> | null;
    fit: (content: Object3D | Box3, margin?: number) => Vector3;
};

// uv.ts
/** Box-projected UVs on `g`, one texture repeat per `metresPerRepeat` units, e.g. `uv(boolean("difference", a, b), 1)`. */
export declare function uv<G extends BufferGeometry>(g: G, metresPerRepeat?: number, offset?: number): G;

// place.ts
/** `ry` yaw and `rx`, `rz` tilt in radians; `s` the scale, `sx` and `sz` its stretch along x and z. */
export type Point = {
    x: number;
    y: number;
    z: number;
    ry: number;
    s: number;
    rx: number;
    rz: number;
    sx: number;
    sz: number;
};
export type Field = {
    area: number[];
    heightAt(x: number, z: number): number;
    normalAt(x: number, z: number): Vector3;
    geometry(segments: number): PlaneGeometry;
};
/** A `size` x `size` height field centred on the origin: `octaves` of seeded value noise, the first `height` high with
    features `scale` wide (halving each octave), lifted by `base`, minus Gaussian `basins` [x, z, radius, depth].
    `geometry(segments)` also makes `heightAt` (and `normalAt`) interpolate that mesh's triangles inside its square. */
export declare function field(size: number, { seed, octaves, height, scale, base, basins }?: {
    base?: number | undefined;
    basins?: number[][] | undefined;
    height?: number | undefined;
    octaves?: number | undefined;
    scale?: number | undefined;
    seed?: number | undefined;
}): Field;
export type PlaceOptions = {
    area?: number[];
    seed?: number;
    on?: Field;
    minHeight?: number;
    maxHeight?: number;
    maxSlope?: number;
    avoid?: (x: number, z: number) => boolean;
    spacing?: number;
    jitter?: number;
    edge?: boolean;
    scale?: number[];
    tilt?: number;
    stretch?: number;
    rotate?: boolean | number;
};
/** `n` random points that pass every rule (fewer, with a console error, when 30 tries per point do not find them), or an [nx, nz] grid of points
    spanning `area` with its corners on the area's corners (one point on an axis sits at the middle). `y` is `on`'s height,
    else 0. `area` defaults to `on`'s, else [-10, -10, 10, 10]. */
export declare function place(n: number | number[], o?: PlaceOptions): Point[];
/** One InstancedMesh named `name`, an instance per point, each moved to it, turned by `rx`, `ry`, `rz` and scaled by `s` (times `sx`, `sz` along x and z). */
export declare function instances(geometry: BufferGeometry, material: Material | Material[], points: Point[], name: string): InstancedMesh;

// picture.ts
export type PictureView = {
    position: number[];
    lookAt?: number[];
    /** vertical field of view in degrees; three's default (50) when left out */ fov?: number;
    /** the picture's size in pixels, which `at`, `ground` and `px` count in; a 1 × 1 picture when left out */ size?: [number, number];
};
/** The picture's camera and its pixel maps, from the pose in `v` (the pose is kept, so moving `camera` later changes none of them). */
export declare function picture(v: PictureView): {
    camera: PerspectiveCamera;
    /** the world point under picture pixel (px, py), `depth` metres in front of the camera along its view direction */
    at(px: number, py: number, depth: number): Vector3;
    /** the world point under picture pixel (px, py) on the horizontal plane at height `y` (the ground), or null above the horizon */
    ground(px: number, py: number, y?: number): Vector3 | null;
    /** the picture pixel [px, py] under a world point, or null behind the camera */
    px(point: Vector3 | number[]): number[] | null;
    /** sets `cam` (the picture's camera unless given) to show the whole picture's frame on a canvas of width × height: the
     * picture's own view at its aspect, otherwise the same frame with room beside or above it; call it again on resize */
    fit(width: number, height: number, cam?: PerspectiveCamera): PerspectiveCamera;
};

// bake.ts
/** `object` and its children as a GLB; the root keeps its world transform, so a baked piece loads where it stood. */
export declare function bake(object: Object3D, o?: {
    animations?: AnimationClip[];
}): Promise<ArrayBuffer>;

// handoff.ts
/** What a GLB from three.js keeps and loses on the way to a game engine, kept in its `asset.extras.paprika3d`. */
export interface Manifest {
    version: 1;
    three: string;
    units: string;
    objects: {
        name: string;
        kind: string;
        count?: number;
    }[];
    animations: {
        name: string;
        seconds: number;
    }[];
    post: {
        toneMapping?: number;
        exposure?: number;
        bloom?: {
            strength: number;
            radius: number;
            threshold: number;
        };
        fog?: {
            color: string;
            density?: number;
            near?: number;
            far?: number;
        };
    };
    dropped: {
        what: string;
        where: string[];
        unreal: string;
    }[];
}
type Pass = {
    constructor: {
        name: string;
    };
    strength?: number;
    radius?: number;
    threshold?: number;
    enabled?: boolean;
};
interface HandoffOptions {
    animations?: AnimationClip[];
    /** the page's renderer, for its tone mapping and exposure */
    renderer?: {
        toneMapping?: number;
        toneMappingExposure?: number;
    };
    /** the page's EffectComposer (or its passes), for bloom and the passes no engine file can carry */
    composer?: {
        passes: Pass[];
    } | Pass[];
}
/** `root` (a scene or subtree) as GLB bytes for a game engine to import, with a manifest in `asset.extras.paprika3d`: each
    named object, the animations, the renderer's look (tone mapping, exposure, bloom, fog) and what the file cannot carry
    with the engine feature that replaces it. Logs one line of what was dropped, so `eval { save }`'s reply says it. */
export declare function handoff(root: Object3D, o?: HandoffOptions): Promise<ArrayBuffer>;
/** The Unreal Editor Python that imports a `handoff` GLB into the open level (see the threejs-to-unreal skill). */
export declare const unrealScript: () => Blob;

// trace.ts
/** Signed area of a ring in picture pixels: positive for an outline, negative for a hole (as `contours` returns them). */
export declare const ringArea: (p: number[][]) => number;
/** Closed outlines of the set pixels (over 127) of a w × h mask, along pixel edges, simplified to within `simplify` px
    (Douglas–Peucker; 0 keeps every corner). Outlines run clockwise on screen, holes the other way; pixels touching only at
    a corner are separate pieces. */
export declare function contours(mask: ArrayLike<number>, w: number, h: number, simplify?: number): number[][][];
/** `contours`' rings as Shapes: each outline a Shape, each hole on the smallest outline around it, in picture pixels × `scale`,
    y turned up when `flipY` (so the picture stands upright in the xy plane). */
export declare function shapesOf(rings: number[][][], { scale, flipY }?: {
    flipY?: boolean | undefined;
    scale?: number | undefined;
}): Shape[];
type Src = string | HTMLImageElement | HTMLCanvasElement;
/** The outlines of one colour in a picture as Shapes (with holes), in picture pixels × `scale`, y up: the pixels within
    `tolerance` (RGB distance) of `colour`, or with no colour every pixel off the background (the commonest corner colour);
    `invert` swaps the two. Rings under `minArea` px² are dropped. `mask` is the mask used, white on black, to check. */
export declare function trace(src: Src, { colour, tolerance, invert, simplify, minArea, scale }?: {
    colour?: number | string;
    tolerance?: number;
    invert?: boolean;
    simplify?: number;
    minArea?: number;
    scale?: number;
}): Promise<{
    shapes: Shape[];
    mask: HTMLCanvasElement;
    width: number;
    height: number;
}>;
/** A picture's brightness as heights over a `size`-wide area centred on the origin (its depth by the picture's aspect,
    the picture's top toward -z): black at `base`, white at `base + height`, bilinear between pixels. A Field, as
    `field` returns, so `place({ on })` scatters on it and `geometry(segments)` is its mesh; once it has run, `heightAt`
    (and `normalAt`) follow that mesh's triangles inside its area, as `field`'s do. */
export declare function heightfield(src: Src, opts: {
    size: number;
    height: number;
    base?: number;
}): Promise<Field>;
/** heightfield's pure core, on a picture's RGBA pixels. */
export declare function heightsOf({ data, w, h }: {
    data: ArrayLike<number>;
    w: number;
    h: number;
}, { size, height, base }: {
    size: number;
    height: number;
    base?: number;
}): Field;

// water.ts
export type WaterPreset = "pond" | "lake" | "ocean" | "storm";
export type WaterOptions = {
    preset?: WaterPreset;
    size?: number;
    segments?: number;
    wavelength?: number;
    amplitude?: number;
    waves?: number;
    choppy?: number;
    spread?: number;
    speed?: number;
    wind?: [number, number];
    color?: ColorRepresentation;
    deep?: ColorRepresentation;
    foam?: ColorRepresentation | null;
    seed?: number;
    material?: MeshStandardMaterialParameters;
    /** The ground under the water: its world y at (x, z), a fx `field`, or a texture over the water's square whose red
        channel is the ground's height in metres above the water's rest level (negative below it; u along +x, v along -z). */
    shore?: ((x: number, z: number) => number) | Pick<Field, "heightAt"> | Texture;
    shallow?: ColorRepresentation;
    shoreDepth?: number;
    shoreFoam?: number;
    /** A current in metres per second: one [vx, vz] for all the water, a function of world (x, z), a texture over the
        water's square (red vx, green vz; u along +x, v along -z; a DataTexture, which the CPU reads too), or a curve the
        water runs along at `speed` (1.5 by default): a three.js Curve, its points' x, z (a Vector2's x, y). */
    flow?: [number, number] | ((x: number, z: number) => [number, number]) | Texture | {
        along: FlowCurve;
        speed?: number;
    };
    /** Splashes and wakes that disturb() makes: true, or a `size`-metre patch centred on the water (its size by default) of
        `cells` per side (128), losing `damping` of their height a second (0.25), spreading at `speed` m/s (2). */
    ripples?: boolean | {
        size?: number;
        cells?: number;
        damping?: number;
        speed?: number;
    };
};
type FlowCurve = {
    getSpacedPoints(divisions?: number): {
        x: number;
        y: number;
        z?: number;
    }[];
};
export type Water = Mesh<PlaneGeometry, MeshStandardMaterial> & {
    /** Sets the waves' time in seconds; call once a frame with the game's clock. */
    update(t: number): void;
    time: number;
    /** World y of the visible surface above world (x, z) at time `t` (the last `update` by default). */
    height(x: number, z: number, t?: number): number;
    /** The visible surface's world normal above (x, z). */
    normal(x: number, z: number, t?: number, out?: Vector3): Vector3;
    /** The current at world (x, z): [vx, vz] in metres per second, [0, 0] with no `flow`. */
    current(x: number, z: number): [number, number];
    /** Puts `object`'s y on the surface (plus `lift`) and returns that height; with a `flow`, first moves its x, z with the
        current over the time since its last float (`drift` the share of the current, 0 to hold it in place). */
    float(object: {
        position: Vector3;
    }, lift?: number, t?: number, drift?: number): number;
    /** With `ripples`: pulls the water within `radius` metres of world (x, z) to `strength` metres above its rest (below
        when negative), smoothly to the rim. Once is a splash; each tick at a moving hull is its wake. */
    disturb(x: number, z: number, radius?: number, strength?: number): void;
};
/** A Gerstner wave surface; see the file's header. Keep it unrotated and unscaled (move it freely): the waves run in its
    own x, z plane. Its look is a MeshStandardMaterial, so `scene.environment` (fx's `stage`) gives it reflections. */
export declare function water(options?: WaterOptions): Water;

// post.ts
export type PostOptions = {
    bloom?: boolean | number | {
        strength?: number;
        radius?: number;
        threshold?: number;
    };
    dof?: boolean | {
        focus?: number | Object3D;
        range?: number;
        blur?: number;
    };
    ao?: boolean | number | {
        radius?: number;
        intensity?: number;
    };
    motion?: boolean | number;
    grade?: boolean | {
        contrast?: number;
        saturation?: number;
        brightness?: number;
        tint?: ColorRepresentation;
    };
    vignette?: boolean | number;
    outline?: {
        objects?: Object3D[];
        color?: ColorRepresentation;
        thickness?: number;
        hidden?: boolean | ColorRepresentation;
    };
    aa?: boolean | "smaa" | "fxaa";
    pixelate?: number | {
        size?: number;
        normalEdges?: number;
        depthEdges?: number;
    };
    toon?: boolean | {
        levels?: number;
        edges?: boolean;
    };
    lut?: string | any;
    input?: any;
    addons?: Record<string, any>;
};
export type Post = {
    /** Draws one frame: the scene through the effects. Call it where the game called `renderer.render(scene, camera)`. */
    render(): void;
    /** Resolves once the passes have loaded and `render` draws through them (or `error` says why it never will). */
    ready: Promise<Post>;
    /** "pipeline" (TSL RenderPipeline), "composer" (EffectComposer), or null while loading or after an error. */
    backend: "pipeline" | "composer" | null;
    error: string | null;
    enabled: boolean;
    /** Depth of field's focus: metres from the camera, or an object it keeps sharp (followed every frame). */
    focus: number | Object3D;
    /** The objects `outline` draws round; assign a new list to change them (works before `ready` too). */
    outline: {
        objects: Object3D[];
    };
    /** The three.js objects behind each effect (BloomNode or UnrealBloomPass, ...), to tune further. */
    passes: Record<string, any>;
    dispose(): void;
};
/** Post-processing for `renderer`'s view of `scene`; see the file's header. */
export declare function post(renderer: any, scene: Scene, camera: Camera, options?: PostOptions): Post;

// foliage.ts
export type FoliageKind = "grass" | "leaves" | "needles";
export type SowOptions = {
    on?: Field;
    area?: number[];
    density?: number;
    seed?: number;
    minHeight?: number;
    maxHeight?: number;
    maxSlope?: number;
    avoid?: (x: number, z: number) => boolean;
    scale?: number[];
};
export type FoliageOptions = SowOptions & {
    kind?: FoliageKind;
    points?: Point[];
    size?: [number, number];
    color?: ColorRepresentation;
    tip?: ColorRepresentation;
    wind?: [number, number];
    strength?: number;
    speed?: number;
    backlight?: number;
    sun?: Object3D | [number, number, number];
    sunColor?: ColorRepresentation;
    fade?: [number, number] | null;
    material?: MeshStandardMaterialParameters;
};
export type Foliage = InstancedMesh & {
    kind: FoliageKind;
    points: Point[];
    time: number;
    /** Sets the wind's time in seconds (and re-reads `sun`); call once a frame with the game's clock. */
    update(t: number): void;
    /** [dx, dz] metres the top of a card standing at world x, z leans at time t (default the last update). */
    sway(x: number, z: number, t?: number): [number, number];
    /** Draws the first `share` (0..1) of the cards; the points are in random order, so any share is spread evenly. */
    thin(share: number): void;
};
/** Seeded points `density` per square metre over `area`, on `on`'s drawn surface, keeping those that pass the rules, in
    random order (so a prefix is an even thinning), each with a random yaw, a slight tilt and a scale in `scale`. */
export declare function sow({ on, density, seed, minHeight, maxHeight, maxSlope, avoid, scale, ...o }?: SowOptions): Point[];
/** `n` seeded leaf-card points for a tree crown or a bush: in the shell of an ellipsoid of `radius` [rx, ry, rz] around
    `at`, each turned at random (`shape: "round"`, broadleaf), or for a conifer (`shape: "cone"`, with `needles`) in
    drooping tiers on a cone from `radius[0]` wide at `at.y - radius[1]` to its tip at `at.y + radius[1]`, each card's top
    pointing out along its branch. */
export declare function crown(n: number, { at, radius, seed, scale, shape }?: {
    at?: number[];
    radius?: number[];
    seed?: number;
    scale?: number[];
    shape?: "round" | "cone";
}): Point[];
/** Instanced, wind-swayed, alpha-cut grass (default), leaf or conifer-needle cards at `points` (default `sow(options)`), seeded. */
export declare function foliage(options?: FoliageOptions): Foliage;
