import * as THREE from 'three';

/**
 * Exact damped-spring step (closed form, after Juckett). It is stable for any
 * frame length, so a long frame never overshoots into NaN, and it allocates
 * nothing: each spring keeps its own cached coefficients.
 */
export interface SpringStep { dt: number; omega: number; zeta: number; pp: number; pv: number; vp: number; vv: number }

export function createStep(): SpringStep {
  return { dt: -1, omega: -1, zeta: -1, pp: 1, pv: 0, vp: 0, vv: 1 };
}

export function computeStep(step: SpringStep, omega: number, zeta: number, dt: number): SpringStep {
  if (step.dt === dt && step.omega === omega && step.zeta === zeta) return step;
  step.dt = dt; step.omega = omega; step.zeta = zeta;
  if (!(dt > 0) || !(omega > 0) || !Number.isFinite(dt) || !Number.isFinite(omega)) {
    step.pp = 1; step.pv = 0; step.vp = 0; step.vv = 1;
    return step;
  }
  const z = Number.isFinite(zeta) ? Math.max(zeta, 0) : 1;
  if (z > 1 + 1e-4) {
    const za = -omega * z, zb = omega * Math.sqrt(z * z - 1);
    const z1 = za - zb, z2 = za + zb;
    const e1 = Math.exp(z1 * dt), e2 = Math.exp(z2 * dt);
    const inv = 1 / (2 * zb);
    const e1Over = e1 * inv, e2Over = e2 * inv;
    const z1e1 = z1 * e1Over, z2e2 = z2 * e2Over;
    step.pp = e1Over * z2 - z2e2 + e2;
    step.pv = -e1Over + e2Over;
    step.vp = (z1e1 - z2e2 + e2) * z2;
    step.vv = -z1e1 + z2e2;
  } else if (z < 1 - 1e-4) {
    const omegaZeta = omega * z, alpha = omega * Math.sqrt(1 - z * z);
    const decay = Math.exp(-omegaZeta * dt), cos = Math.cos(alpha * dt), sin = Math.sin(alpha * dt);
    const decaySin = decay * sin, decayCos = decay * cos;
    const lead = decay * omegaZeta * sin / alpha;
    step.pp = decayCos + lead;
    step.pv = decaySin / alpha;
    step.vp = -decaySin * alpha - omegaZeta * lead;
    step.vv = decayCos - lead;
  } else {
    const decay = Math.exp(-omega * dt), timeDecay = dt * decay, timeDecayOmega = timeDecay * omega;
    step.pp = timeDecayOmega + decay;
    step.pv = timeDecay;
    step.vp = -omega * timeDecayOmega;
    step.vv = -timeDecayOmega + decay;
  }
  return step;
}

/** One scalar spring: value chases target; velocity carries interruptions. */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  omega: number;
  zeta: number;
  private readonly step = createStep();

  constructor(omega: number, zeta: number, value = 0) {
    this.omega = omega; this.zeta = zeta; this.value = value; this.target = value;
  }

  advance(dt: number): number {
    const s = computeStep(this.step, this.omega, this.zeta, dt);
    const offset = this.value - this.target;
    this.value = offset * s.pp + this.velocity * s.pv + this.target;
    this.velocity = offset * s.vp + this.velocity * s.vv;
    return this.value;
  }

  /** Arrive now, with no residual motion. */
  snap(): void { this.value = this.target; this.velocity = 0; }

  /** Jump the value, keeping the target (used to zero offsets on settle). */
  jump(value: number): void { this.value = value; this.velocity = 0; }
}

/** Three components sharing one set of coefficients. */
export class Vec3Spring {
  readonly value = new THREE.Vector3();
  readonly target = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  omega: number;
  zeta: number;
  private readonly step = createStep();

  constructor(omega: number, zeta: number) { this.omega = omega; this.zeta = zeta; }

  advance(dt: number): THREE.Vector3 {
    const s = computeStep(this.step, this.omega, this.zeta, dt);
    const v = this.value, t = this.target, w = this.velocity;
    const ox = v.x - t.x, oy = v.y - t.y, oz = v.z - t.z;
    v.set(ox * s.pp + w.x * s.pv + t.x, oy * s.pp + w.y * s.pv + t.y, oz * s.pp + w.z * s.pv + t.z);
    w.set(ox * s.vp + w.x * s.vv, oy * s.vp + w.y * s.vv, oz * s.vp + w.z * s.vv);
    return v;
  }

  snap(): void { this.value.copy(this.target); this.velocity.set(0, 0, 0); }
}

const inverse = new THREE.Quaternion();
const delta = new THREE.Quaternion();
const rotation = new THREE.Quaternion();

/** Rotation vector (axis * angle) of a unit quaternion, shortest arc. */
export function logQuaternion(q: THREE.Quaternion, out: THREE.Vector3): THREE.Vector3 {
  let { x, y, z, w } = q;
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.sqrt(x * x + y * y + z * z);
  if (s < 1e-9) return out.set(2 * x, 2 * y, 2 * z);
  const k = 2 * Math.atan2(s, w) / s;
  return out.set(x * k, y * k, z * k);
}

/** Unit quaternion for a rotation vector. */
export function expQuaternion(v: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  const angle = Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
  if (angle < 1e-9) return out.set(v.x / 2, v.y / 2, v.z / 2, 1).normalize();
  const k = Math.sin(angle / 2) / angle;
  return out.set(v.x * k, v.y * k, v.z * k, Math.cos(angle / 2));
}

/**
 * Rotation spring in the tangent space of its target: value = exp(offset) * target.
 * The offset vector decays like three scalar springs, so a retarget mid-flight
 * keeps the current rotation and velocity and never takes the long way round.
 */
export class RotationSpring {
  readonly value = new THREE.Quaternion();
  readonly target = new THREE.Quaternion();
  readonly offset = new THREE.Vector3();
  readonly velocity = new THREE.Vector3();
  omega: number;
  zeta: number;
  private readonly step = createStep();

  constructor(omega: number, zeta: number) { this.omega = omega; this.zeta = zeta; }

  setTarget(q: THREE.Quaternion): void {
    inverse.copy(q).invert();
    delta.multiplyQuaternions(this.value, inverse);
    logQuaternion(delta, this.offset);
    this.target.copy(q);
  }

  advance(dt: number): THREE.Quaternion {
    const s = computeStep(this.step, this.omega, this.zeta, dt);
    const o = this.offset, w = this.velocity;
    const ox = o.x, oy = o.y, oz = o.z;
    o.set(ox * s.pp + w.x * s.pv, oy * s.pp + w.y * s.pv, oz * s.pp + w.z * s.pv);
    w.set(ox * s.vp + w.x * s.vv, oy * s.vp + w.y * s.vv, oz * s.vp + w.z * s.vv);
    expQuaternion(o, rotation);
    return this.value.multiplyQuaternions(rotation, this.target).normalize();
  }

  snap(): void {
    this.value.copy(this.target);
    this.offset.set(0, 0, 0);
    this.velocity.set(0, 0, 0);
  }
}
