import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { useKeyboardControls } from "@react-three/drei";
import type { BuildingId } from "../shared/types";
import { doorAt, doorsFor, obstacles, resolveMove, WALK_BOUNDS } from "./collision";
import { BUILDINGS, GATE, type Step, type V2 } from "./layout";
import { getState, select, setView, useApp } from "../state/store";
import { approachPoint, routeTo } from "./route";

export const WALK_SPEED = 2.4; // units per second: the yard crossed in about nine seconds. The walk clip has a short stride, so its feet set the pace.
const TURN = 2.2; // rad/s, Walk with Tabs
const RADIUS = 0.4;
const EYE = 1.75;
const FOLLOW = { dist: 6.2, height: 3.3, look: 1.3 };
const FOV = { orbit: 36, walk: 55, first: 70 } as const;
const NEAR = { orbit: 6, walk: 0.6, first: 0.2 } as const; // far planes stay sharp for the layered ground decals

export const KEY_MAP = [
  { name: "forward", keys: ["KeyW", "ArrowUp", "w", "W"] },
  { name: "back", keys: ["KeyS", "ArrowDown", "s", "S"] },
  { name: "left", keys: ["KeyA", "ArrowLeft", "a", "A"] },
  { name: "right", keys: ["KeyD", "ArrowRight", "d", "D"] },
];

const spawn: V2 = [GATE.pos[0] - 2, GATE.pos[1]];
const towardLibrary = Math.atan2(BUILDINGS.library.door[0] - spawn[0], BUILDINGS.library.door[1] - spawn[1]);

/**
 * Where Tabs is and what the player is asking for. Mutable on purpose, like `cameraStatus`: it is read and
 * written every frame by the scene and the DOM stick, which React state would only slow down.
 * `heading` is rotation.y of Tabs: forward is (sin h, cos h) on the ground (x east, z south).
 */
export const walk = {
  pos: spawn,
  heading: towardLibrary,
  pitch: 0,
  moving: false,
  speed: 0,
  /** On-screen stick: x right, y forward, each -1..1. */
  stick: [0, 0] as V2,
  /** Bumped when Tabs reaches a door; Tabs waves. */
  wave: 0,
  atDoor: null as BuildingId | null,
  /** "Walk there with Tabs": the building asked for, and the waypoints still to go (autopilot). */
  request: null as BuildingId | null,
  /** Walking the trail (U5): arriving at a door must not open the building and close the Workshop panel. */
  quiet: false,
  goal: null as BuildingId | null,
  route: [] as V2[],
};

/** Send Tabs to a building's door in the walking view; it opens the building on arrival (U4). */
export function walkTo(id: BuildingId, quiet = false) {
  walk.quiet = quiet;
  walk.request = id;
  walk.goal = null;
  walk.route = [];
  setView("walk");
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const typing = () => {
  const a = document.activeElement as HTMLElement | null;
  return !!a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA" || a.isContentEditable);
};

/** Movement, collision, door trigger, keyboard and the third-person camera for both walking views (X2 to X5). */
export function WalkControls({ steps }: { steps: Record<BuildingId, Step> }) {
  const view = useApp((s) => s.view);
  const { camera } = useThree();
  const [, keys] = useKeyboardControls();
  const stepKey = Object.values(steps).join("");
  const boxes = useMemo(() => obstacles(steps), [stepKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const doors = useMemo(() => doorsFor(steps), [stepKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Escape returns to orbit from either walking view. (Pointer lock swallows the key; FirstPerson covers that.)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && getState().view !== "orbit") setView("orbit"); // an open panel claims the key first
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Lens and clip planes for the mode; the orbit rig takes the camera back on exit.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    if (view !== "orbit") cam.fov = FOV[view]; // CameraRig sets the orbit lens from the viewport aspect
    cam.near = NEAR[view];
    cam.updateProjectionMatrix();
    walk.stick = [0, 0];
    walk.moving = false;
    if (view === "orbit") { walk.goal = null; walk.route = []; walk.request = null; }
    return () => void (cam.rotation.order = "XYZ");
  }, [view, camera]);

  useFrame((_, dt) => {
    if (view === "orbit") return;
    // A long frame still moves Tabs the real distance; resolveMove cuts the move into short steps, so it cannot tunnel.
    const step = Math.min(dt, 0.25);
    const k = keys();
    const held = typing() ? { forward: false, back: false, left: false, right: false } : k;
    let fwd = clamp((held.forward ? 1 : 0) - (held.back ? 1 : 0) + walk.stick[1]);
    let side = clamp((held.right ? 1 : 0) - (held.left ? 1 : 0) + walk.stick[0]);

    // Autopilot: any key or stick input takes the wheel back.
    if (walk.request && view === "walk") {
      walk.goal = walk.request;
      walk.request = null;
      walk.route = routeTo(walk.pos, approachPoint(walk.goal, doors[walk.goal]), boxes, WALK_BOUNDS);
    }
    if (walk.goal && (fwd || side)) { walk.goal = null; walk.route = []; }
    if (walk.goal) {
      while (walk.route.length && Math.hypot(walk.route[0][0] - walk.pos[0], walk.route[0][1] - walk.pos[1]) < 0.45) walk.route.shift();
      if (walk.route.length) {
        const [tx, tz] = walk.route[0];
        const diff = wrapAngle(Math.atan2(tx - walk.pos[0], tz - walk.pos[1]) - walk.heading);
        walk.heading += Math.max(-TURN * 2.5 * step, Math.min(TURN * 2.5 * step, diff));
        fwd = Math.abs(diff) < 0.9 ? 1 : 0;
        side = 0;
      } else {
        // Arrived. The door trigger usually fired on the way in; cover a goal that was already underfoot.
        if (!walk.quiet && getState().selected !== walk.goal) { select(walk.goal); walk.wave += 1; }
        walk.goal = null;
      }
    }

    let dx = 0, dz = 0;
    if (view === "walk") {
      walk.heading -= side * TURN * step; // right turns clockwise seen from above
      dx = Math.sin(walk.heading) * fwd;
      dz = Math.cos(walk.heading) * fwd;
    } else {
      // First person: heading is the look yaw, set by FirstPerson; the keys strafe.
      dx = Math.sin(walk.heading) * fwd - Math.cos(walk.heading) * side;
      dz = Math.cos(walk.heading) * fwd + Math.sin(walk.heading) * side;
    }
    const len = Math.hypot(dx, dz);
    if (len > 1) { dx /= len; dz /= len; }
    const pace = WALK_SPEED * (view === "walk" && fwd < 0 ? 0.55 : 1);
    const from = walk.pos;
    const to: V2 = [from[0] + dx * pace * step, from[1] + dz * pace * step];
    const next = len > 0.01 ? resolveMove(from, to, boxes, WALK_BOUNDS, RADIUS) : from;
    const travelled = Math.hypot(next[0] - from[0], next[1] - from[1]) / step;
    walk.pos = next;
    walk.speed = pace * Math.min(1, len);
    // Walking only counts when Tabs actually gets somewhere: pressing into a wall stands still.
    walk.moving = len > 0.01 && travelled > 0.25 * walk.speed;

    const id = doorAt(next, doors);
    if (id && id !== walk.atDoor) {
      walk.atDoor = id;
      if (!walk.quiet) select(id);
      walk.wave += 1;
    } else if (!id) walk.atDoor = null;

    if (view === "walk") followCamera(camera, step);
    else {
      camera.position.set(next[0], EYE, next[1]);
      look_euler.set(walk.pitch, walk.heading + Math.PI, 0, "YXZ");
      camera.quaternion.setFromEuler(look_euler);
    }
  });
  return null;
}

const look_euler = new THREE.Euler();
const clamp = (v: number) => Math.max(-1, Math.min(1, v));
const want = new THREE.Vector3(), look = new THREE.Vector3();
/** Behind and above Tabs, easing so a turn swings the view round instead of snapping it. */
function followCamera(camera: THREE.Camera, step: number) {
  const [x, z] = walk.pos;
  want.set(x - Math.sin(walk.heading) * FOLLOW.dist, FOLLOW.height, z - Math.cos(walk.heading) * FOLLOW.dist);
  want.x = THREE.MathUtils.clamp(want.x, -40, 40);
  want.z = THREE.MathUtils.clamp(want.z, -34, 38);
  camera.position.lerp(want, 1 - Math.exp(-6 * step));
  look.set(x, FOLLOW.look, z);
  camera.lookAt(look);
}

/** What `window.__game.observe()` reports about Tabs. */
export const walkStatus = () => ({
  pos: [...walk.pos], heading: walk.heading, moving: walk.moving, speed: walk.speed, door: walk.atDoor,
});
