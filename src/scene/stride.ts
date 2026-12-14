import * as THREE from "three";

/**
 * Ground speed (world units per second, at the model's current scale) at which a walk clip's planted foot
 * does not slide: the speed the foot travels backward relative to the hips while it is on the ground.
 * Play the clip at `timeScale = pace / strideSpeed` and the feet stay put at that pace (X3).
 * The model must face +z with no parent rotation. Returns null if the rig has no Mixamo foot or hips.
 */
export function strideSpeed(model: THREE.Object3D, clip: THREE.AnimationClip): number | null {
  const foot = model.getObjectByName("mixamorigLeftFoot"), hips = model.getObjectByName("mixamorigHips");
  if (!foot || !hips) return null;
  const mixer = new THREE.AnimationMixer(model);
  mixer.clipAction(clip).play();
  const N = 72, dt = clip.duration / N;
  const f = new THREE.Vector3(), h = new THREE.Vector3();
  const y: number[] = [], z: number[] = [];
  for (let i = 0; i < N; i++) {
    mixer.setTime(i * dt);
    model.updateMatrixWorld(true);
    foot.getWorldPosition(f);
    hips.getWorldPosition(h);
    y.push(f.y);
    z.push(f.z - h.z);
  }
  mixer.stopAllAction();
  mixer.uncacheRoot(model);
  const lo = Math.min(...y), hi = Math.max(...y);
  const speeds: number[] = [];
  for (let i = 0; i < N; i++) {
    const j = (i + 1) % N;
    if (y[i] <= lo + 0.25 * (hi - lo) && y[j] <= lo + 0.25 * (hi - lo)) speeds.push(-(z[j] - z[i]) / dt);
  }
  if (!speeds.length) return null;
  speeds.sort((a, b) => a - b);
  const med = speeds[Math.floor(speeds.length / 2)];
  return med > 0.05 ? med : null;
}
