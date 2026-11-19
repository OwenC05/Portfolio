import * as THREE from 'three';

/** Camera orientation in degrees, using view-config.ts conventions: yaw 0 faces -Z, +yaw looks +X, +pitch looks up. */
export interface ViewAngles { yaw: number; pitch: number }

const RAD = Math.PI / 180;

/** World-space forward vector for a yaw/pitch pair (degrees). */
export function forwardFor(yaw: number, pitch: number, out: THREE.Vector3) {
  const heading = yaw * RAD;
  const elevation = pitch * RAD;
  return out.set(Math.sin(heading) * Math.cos(elevation), Math.sin(elevation), -Math.cos(heading) * Math.cos(elevation));
}

/**
 * Solves the yaw and pitch (degrees, no roll) that place a world point at a given normalised
 * device coordinate for a fixed eye, vertical field of view and aspect. The eye never moves,
 * so framing is purely rotational. Returns null when the point is too close to the eye or the
 * requested offset cannot be reached without roll.
 *
 * Camera rotation is R = Ry(-yaw) * Rx(pitch). The point must lie along R * (a, b, -1), where
 * a and b are the requested NDC offsets scaled by the frustum's half-extents. Pitch alone sets
 * that ray's elevation (monotonic over the solved range, so bisection is exact), then yaw is
 * the remaining heading difference.
 */
export function solveFraming(eye: readonly number[], point: readonly number[], fov: number, aspect: number, ndcX: number, ndcY: number): ViewAngles | null {
  const dx = point[0] - eye[0];
  const dy = point[1] - eye[1];
  const dz = point[2] - eye[2];
  const horizontal = Math.hypot(dx, dz);
  if (!(horizontal > 1e-6) || !(fov > 0 && fov < 180) || !(aspect > 0)) return null;
  const halfHeight = Math.tan((fov * RAD) / 2);
  const a = ndcX * halfHeight * aspect;
  const b = ndcY * halfHeight;
  const target = Math.atan2(dy, horizontal);
  const elevation = (theta: number) => Math.atan2(b * Math.cos(theta) + Math.sin(theta), Math.hypot(a, b * Math.sin(theta) - Math.cos(theta)));
  let low = -80 * RAD;
  let high = 80 * RAD;
  if (target < elevation(low) || target > elevation(high)) return null;
  for (let i = 0; i < 60; i++) {
    const middle = (low + high) / 2;
    if (elevation(middle) < target) low = middle; else high = middle;
  }
  const pitch = (low + high) / 2;
  const localHeading = Math.atan2(a, Math.cos(pitch) - b * Math.sin(pitch));
  const worldHeading = Math.atan2(dx, -dz);
  return { yaw: (worldHeading - localHeading) / RAD, pitch: pitch / RAD };
}

/** Symmetric ease for a 0..1 progress value; continuous in value when a transition reverses. */
export function easeInOut(t: number) {
  const x = THREE.MathUtils.clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}
