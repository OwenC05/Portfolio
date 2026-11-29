import * as THREE from 'three';
import type { CardsOwner } from '../cards';
import type { RobotAsset } from '../types';
import { BEATS, CHANNEL, CHANNEL_COUNT, CHANNEL_SPRINGS, type Beat, type BeatStep, type MotionState } from './beats';
import { KNEE, softCap, softRange } from './limit';
import { createBlinkClock, createSaccadeClock } from './noise';
import { RotationSpring, Spring, Vec3Spring } from './spring';

const TAU = Math.PI * 2;
const deg = THREE.MathUtils.degToRad;

/** Every amplitude the motion layer may add on top of the authored poses. */
export const MOTION = {
  /**
   * World units; converted with the placement scale. The room is two units per metre.
   * The bob swings ±bobWorld about a centre lifted by bobWorld, so its trough is the authored height.
   */
  bobWorld: 0.03, bobPeriod: 3.5, bobSecondaryShare: 0.12, bobSecondaryPeriod: 1.9,
  swayRoll: deg(2.5), swayRollPeriod: 6.2, swayYaw: deg(4), swayYawPeriod: 6.8,
  gazeYaw: deg(14), gazePitch: deg(9),
  /** Pupil travel inside the eye disc, eye-local units. */
  pupilX: 0.009, pupilUp: 0.009, pupilDown: 0.006,
  /** Idle head drift that follows the idle saccade, as a share of the gaze clamp. */
  idleHeadShare: 0.3,
  blinkLid: -0.11, blinkSquash: 0.86,
  mittenSplay: deg(3), mittenSwing: deg(4), mittenFloat: 0.0025,
  ribbonSwing: deg(5.5), ribbonFlick: 7,
  /** How far the trailing tray may sit below / above its pose relative to the root, robot-local units. */
  trayLagDown: 0.004, trayLagUp: 0.012,
  thinkTilt: deg(8), thinkPitch: deg(4), thinkYaw: deg(3.5),
  shake: deg(7), bowRoot: deg(9), bowHead: deg(7), bowDip: 0.004, glancePitch: deg(12.5),
  shrugSplay: deg(22), shrugLift: 0.006, glanceClamp: deg(14),
  /** Projector levels are linear HDR multipliers; > 1 crosses the bloom threshold. */
  projector: { closed: 0.16, open: 0.4, attention: 0.32, thinking: 1, presenting: 2, noMatch: 0.28, pulse: 0.6, pulseHz: 1.5 },
  beam: { closed: 0.12, open: 0.3, thinking: 1, presenting: 0.7, noMatch: 0.1 },
  spin: { idle: 0.2, thinking: 2.6, presenting: 0.6 },
} as const;

/**
 * The envelope the rig enforces after springs, gaze, beats and idle life are summed,
 * just before transforms are written: a rotation cap per binding (radians from
 * identity) and per-axis translation room around the authored pose interval. Caps
 * are the measured design maxima rounded up; values ease into them (./limit), so
 * the bound holds by construction whatever springs and retargets do.
 */
export const ENVELOPE = {
  rotation: {
    APA_root: deg(10.5), APA_head: deg(34), APA_body: deg(9), APA_tray: deg(18),
    APA_pupil_L: 0, APA_pupil_R: 0, APA_lid_lower_L: deg(19), APA_lid_lower_R: deg(19),
    APA_mitten_L: deg(47), APA_mitten_R: deg(64), APA_bookmark_ribbon: deg(20),
  } as Readonly<Record<string, number>>,
  /** Lower-lid cap while no blink is active; it widens toward the lid cap only during a blink. */
  lidOpen: deg(8.5),
  /** Outside a blink, at least this share of each pupil's height stays above its lower lid. */
  pupilVisible: 0.5,
  /** Room beyond the authored pose interval, [below xyz, above xyz], robot-local units. */
  translation: {
    APA_root: [[0, 0.007, 0], [0, 0.05, 0]],
    // z: pupils come forward as they ride the eye white's dome (EYE_DOME).
    APA_pupil_L: [[0.0095, 0.0065, 0.006], [0.0095, 0.0095, 0.006]],
    APA_pupil_R: [[0.0095, 0.0065, 0.006], [0.0095, 0.0095, 0.006]],
    // PROTOTYPE: room for the body and hands to float on their own (see SYNC). The neck gap is 0.0186.
    APA_body: [[0, 0.03, 0], [0, 0.012, 0]],
    APA_mitten_L: [[0, 0.03, 0], [0, 0.03, 0]],
    APA_mitten_R: [[0, 0.03, 0], [0, 0.03, 0]],
    APA_tray: [[0, 0.0045, 0], [0, 0.0125, 0]],
  } as Readonly<Record<string, readonly [readonly number[], readonly number[]]>>,
  /** Further room for spring overshoot between authored poses, as a share of each axis's span. */
  overshoot: 0.06,
};

/** The ribbon flutters about the top of its post (APA_bookmark_ribbon local units). */
export const RIBBON_PIVOT: readonly [number, number, number] = [0.0277, 0.0951, -0.0012];

/**
 * PROTOTYPE (direction round 2): one shared beat. Every idle term runs on `beat` or on its
 * double, and each part runs a little behind the one above it: the head leads, the body
 * follows, the hands trail the body and the ribbon comes last. The shipped idle moved the
 * robot as one block on eight unrelated periods. ?motion=current restores it for comparison.
 */
export const SYNC = {
  /** Seconds per float. The slow turn, head tilt and body swing take two beats. */
  beat: 3.5,
  /** Float height per part, as a share of MOTION.bobWorld. */
  headShare: 1, bodyShare: 0.85, handShare: 1.15,
  /** How far behind the head each part runs, in radians of the beat; the hands differ by twice the stagger. */
  bodyLag: 0.55, handLag: 1.15, handStagger: 0.12, ribbonLag: 1.7,
  turn: deg(3.5), headRoll: deg(2.2), headNod: deg(1.2),
  bodyRoll: deg(4), bodyRollLag: 0.5, bodyPitch: deg(2.5),
  /** The body rides this far below its authored height while it floats, so the neck never closes (robot-local units). */
  neck: 0.004,
  handSplay: deg(5), handSplayBias: 0.35, handSwing: deg(4),
  ribbonSwing: deg(6),
  /** Follow-through after a hop, bow or pose change: [omega rad/s, damping ratio]. */
  bodyFollow: [9, 0.5], handFollow: [6.5, 0.42],
  /** How far a part may trail [below, above] its idle path, robot-local units. */
  bodyTrail: [0.014, 0.005], handTrail: [0.014, 0.012],
  /** While Ask is open the parts keep this share of their own motion, so the answer cards hold still. */
  openShare: 0.4,
} as const;

/**
 * The round 2 choices, fixed: the shared-beat idle and no ring. This no longer reads the address
 * bar, so the rig loads in the verifiers' sandbox. The motion lane removes this function and the
 * branches it guards; until then it stays so the look module keeps compiling.
 */
export function protoFlags(): { sync: boolean; ringless: boolean } {
  return { sync: true, ringless: true };
}

const POSE_SPRING = [10, 0.78] as const;
const FACE_SPRING = [16, 0.85] as const;

export interface PoseTransform { position: THREE.Vector3; rotation: THREE.Quaternion }

/** Per binding: rotation cap, and per axis (index 3 * binding + axis) the hard bounds and the knees where easing starts. */
export interface EnvelopeLimits {
  readonly rotation: Float64Array;
  readonly lo: Float64Array; readonly kneeLo: Float64Array; readonly kneeHi: Float64Array; readonly hi: Float64Array;
}

/**
 * The limits the rig enforces for `names`, from ENVELOPE and every authored pose.
 * Throws if an authored pose sits outside the linear (pre-knee) region, so settled poses stay exact.
 */
export function envelopeLimits(names: readonly string[], poseSet: readonly (readonly PoseTransform[])[]): EnvelopeLimits {
  const n = names.length;
  const limits = { rotation: new Float64Array(n), lo: new Float64Array(3 * n), kneeLo: new Float64Array(3 * n), kneeHi: new Float64Array(3 * n), hi: new Float64Array(3 * n) };
  if (poseSet.length === 0 || poseSet.some((pose) => pose.length !== n)) throw new Error('Studio robot: pose set differs');
  const identity = new THREE.Quaternion();
  names.forEach((name, i) => {
    const cap = ENVELOPE.rotation[name];
    if (!(cap >= 0 && cap < Math.PI / 2)) throw new Error(`Studio robot: no motion envelope for ${name}`);
    if (poseSet.some((pose) => pose[i].rotation.angleTo(identity) > KNEE * cap + 1e-9)) throw new Error(`Studio robot: ${name} pose outside its envelope`);
    limits.rotation[i] = cap;
    const room = ENVELOPE.translation[name] ?? [[0, 0, 0], [0, 0, 0]];
    for (let axis = 0; axis < 3; axis++) {
      const values = poseSet.map((pose) => pose[i].position.getComponent(axis));
      const low = Math.min(...values), high = Math.max(...values), spring = ENVELOPE.overshoot * (high - low);
      const below = room[0][axis] + spring, above = room[1][axis] + spring, j = 3 * i + axis;
      limits.lo[j] = low - below; limits.kneeLo[j] = low - KNEE * below;
      limits.kneeHi[j] = high + KNEE * above; limits.hi[j] = high + above;
    }
  });
  return limits;
}

export interface MotionRig {
  readonly time: number;
  setPose(transforms: readonly PoseTransform[]): void;
  setState(state: MotionState): void;
  trigger(beat: Beat, gain?: number): void;
  launchShard(index: number, delay: number): void;
  restShard(index: number): void;
  setSelection(index: number, value: number, snap?: boolean): void;
  setPointer(x: number, y: number, active: boolean): void;
  advance(dt: number): void;
  /** Zero every offset, snap every spring to its target and write exact poses. */
  settle(): void;
  readAnchors(head: THREE.Vector3, tray: THREE.Vector3): void;
  dispose(): void;
}

interface Slot { steps: readonly BeatStep[] | null; start: number; index: number; gain: number }

/**
 * Each eye white is a dome tilted to follow the visor. Eye-local, its front surface is about
 * z = c + tilt·x − curve·(x² + (y − crownY)²), with the tilt falling outward: −tilt for the
 * left eye and +tilt for the right (measured on the asset; verify-envelope checks the result
 * against the meshes). The pupil is a disc of `pupilRadius` just in front of it. The authored
 * poses slide each pupil along that surface, but gaze moves it flat across eye-local x and y,
 * which sank the pupil looking inward behind its own eye white until only a crescent showed.
 */
export const EYE_DOME = { tilt: 0.36, curve: 4.5, crownY: 0.007, pupilRadius: 0.0151, soften: 0.002 };

/**
 * How far forward a pupil centred at (x, y) must sit, up to a constant, to stay in front of
 * its eye white: the surface under its centre, plus the rise of the curved surface under the
 * edge of the disc nearest the crown (2·curve·r·distance), softened at the crown.
 */
export function domeDepth(x: number, y: number, side: -1 | 1) {
  const { tilt, curve, crownY, pupilRadius, soften } = EYE_DOME, dy = y - crownY;
  return side * tilt * x - curve * (x * x + dy * dy) + 2 * curve * pupilRadius * Math.sqrt(x * x + dy * dy + soften * soften);
}

function clamp(value: number, limit: number) {
  return value > limit ? limit : value < -limit ? -limit : value;
}

function centreOf(mesh: THREE.Object3D | undefined, out: THREE.Vector3) {
  const geometry = mesh instanceof THREE.Mesh ? mesh.geometry : null;
  const position = geometry?.getAttribute('position');
  if (!position) return out.set(0, 0, 0);
  return new THREE.Box3().setFromBufferAttribute(position as THREE.BufferAttribute).getCenter(out);
}

/**
 * Transform-only animator: springs for pose targets, seeded idle life,
 * pointer gaze and beat channels. All scratch objects are allocated here,
 * once; advance() allocates nothing.
 */
export function createRig(asset: RobotAsset, owner: CardsOwner, names: readonly string[], poseSet: readonly (readonly PoseTransform[])[], seed = 0x5eed): MotionRig {
  const node = (name: string) => {
    const value = asset.bindings.get(name);
    if (!value) throw new Error(`Studio robot: missing ${name}`);
    return value;
  };
  const moving = names.map(node);
  const at = (name: string) => names.indexOf(name);
  const ROOT = at('APA_root'), HEAD = at('APA_head'), BODY = at('APA_body'), TRAY = at('APA_tray');
  const PUPIL_L = at('APA_pupil_L'), PUPIL_R = at('APA_pupil_R'), LID_L = at('APA_lid_lower_L'), LID_R = at('APA_lid_lower_R');
  const MITTEN_L = at('APA_mitten_L'), MITTEN_R = at('APA_mitten_R');
  if ([ROOT, HEAD, BODY, TRAY, PUPIL_L, PUPIL_R, LID_L, LID_R, MITTEN_L, MITTEN_R].some((i) => i < 0)) throw new Error('Studio robot: moving set differs');
  const eyeL = node('APA_eye_L'), eyeR = node('APA_eye_R'), ribbon = node('APA_bookmark_ribbon');
  const face = node('APA_face'), trayMesh = node('APA_tray');
  const visorCentre = centreOf(face, new THREE.Vector3());
  const trayCentre = centreOf(trayMesh, new THREE.Vector3());
  // The ribbon hangs from the top of its post; flutter pivots there.
  const ribbonPivot = new THREE.Vector3(...RIBBON_PIVOT);
  const limits = envelopeLimits(names, poseSet);
  const ribbonCap = ENVELOPE.rotation.APA_bookmark_ribbon;
  const placementScale = asset.root.scale.y > 0 ? asset.root.scale.y : 1;
  const bob = MOTION.bobWorld / placementScale;

  const tuning = (i: number) => (i === PUPIL_L || i === PUPIL_R || i === LID_L || i === LID_R ? FACE_SPRING : POSE_SPRING);
  const position = moving.map((_, i) => new Vec3Spring(tuning(i)[0], tuning(i)[1]));
  const rotation = moving.map((_, i) => new RotationSpring(tuning(i)[0], tuning(i)[1]));
  moving.forEach((object, i) => {
    position[i].value.copy(object.position); position[i].target.copy(object.position);
    rotation[i].value.copy(object.quaternion); rotation[i].target.copy(object.quaternion);
  });
  const channel = CHANNEL_SPRINGS.map(([omega, zeta]) => new Spring(omega, zeta));
  if (channel.length !== CHANNEL_COUNT) throw new Error('Studio robot: channel table differs');
  const life = new Spring(2.6, 1);
  const tilt = new Spring(5, 0.85), think = new Spring(6, 0.9);
  const level = new Spring(7, 1, MOTION.projector.closed), beam = new Spring(5, 1, MOTION.beam.closed);
  const pulse = new Spring(6, 1), spinRate = new Spring(4, 1, MOTION.spin.idle);
  const gazeYaw = new Spring(6.5, 0.9), gazePitch = new Spring(6.5, 0.9);
  const pupilX = new Spring(30, 0.82), pupilY = new Spring(30, 0.82);
  const lagY = new Spring(5.5, 0.55), lagRoll = new Spring(5, 0.6), lagYaw = new Spring(5, 0.6);
  const ribbonSpring = new Spring(10, 0.22);
  // PROTOTYPE (see SYNC): follow-through springs, the calm level while Ask is open, and the tray's rest pose.
  const { sync, ringless } = protoFlags();
  const followBody = new Spring(SYNC.bodyFollow[0], SYNC.bodyFollow[1]), followHand = new Spring(SYNC.handFollow[0], SYNC.handFollow[1]);
  const calm = new Spring(4, 1);
  const restTray = moving[TRAY].position.clone(), restTrayTurn = moving[TRAY].quaternion.clone();
  const shardAge = [Infinity, Infinity, Infinity, Infinity];
  const selection = [0, 1, 2, 3].map(() => new Spring(20, 1));
  const slots: Slot[] = [0, 1, 2, 3].map(() => ({ steps: null, start: 0, index: 0, gain: 1 }));
  const zeroed = [tilt, think, pulse, gazeYaw, gazePitch, pupilX, pupilY, lagY, lagRoll, lagYaw, ribbonSpring];
  const blinks = createBlinkClock(seed);
  const saccades = createSaccadeClock(seed ^ 0x9e3779b9);

  // Per-frame scalars live on one object: V8 updates double fields in place, where
  // closure variables would box a new heap number on every write.
  const m = { time: 0, spin: 0, pointerX: 0, pointerY: 0, pointerActive: false, bobY: 0, swayRoll: 0, swayYaw: 0, rootY: 0, lastHeadMotion: 0, lastLift: 0, kick: 0 };
  let camera: THREE.Camera | null = null;
  let disposed = false;
  // Scratch, reused every frame.
  const euler = new THREE.Euler();
  const offset = new THREE.Quaternion();
  const cameraPosition = new THREE.Vector3(), headWorld = new THREE.Vector3(), ray = new THREE.Vector3(), aim = new THREE.Vector3();
  const inverse = new THREE.Matrix4();

  owner.projector.onBeforeRender = (_renderer, _scene, renderCamera) => { if (!disposed) camera = renderCamera; };

  function rotate(object: THREE.Object3D, base: THREE.Quaternion, x: number, y: number, z: number, order: THREE.EulerOrder) {
    euler.set(x, y, z, order);
    offset.setFromEuler(euler);
    object.quaternion.multiplyQuaternions(base, offset);
  }

  /** Holds q within `cap` radians of identity: unchanged below the knee, eased toward the cap above it. */
  function limitRotation(q: THREE.Quaternion, cap: number) {
    const w = Math.abs(q.w);
    if (w >= Math.cos(0.5 * KNEE * cap)) return;
    const half = Math.acos(Math.min(w, 1));
    const angle = softCap(2 * half, cap);
    if (!(angle > 0) || !(half > 0)) { q.identity(); return; }
    // Same axis, shorter angle; the sign keeps the short-way representation.
    const k = (q.w < 0 ? -1 : 1) * Math.sin(0.5 * angle) / Math.sin(half);
    q.set(q.x * k, q.y * k, q.z * k, Math.cos(0.5 * angle));
  }

  /**
   * The envelope pass: every moving binding's summed rotation and translation eased
   * into its limits. Lower lids use the open-lid cap, widened toward the lid cap
   * only while a blink is active (blink > 0).
   */
  function enforce(blink: number) {
    const lidCap = ENVELOPE.lidOpen + (limits.rotation[LID_L] - ENVELOPE.lidOpen) * blink;
    for (let i = 0; i < moving.length; i++) {
      const object = moving[i], p = object.position, j = 3 * i;
      limitRotation(object.quaternion, i === LID_L || i === LID_R ? lidCap : limits.rotation[i]);
      p.x = softRange(p.x, limits.lo[j], limits.kneeLo[j], limits.kneeHi[j], limits.hi[j]);
      p.y = softRange(p.y, limits.lo[j + 1], limits.kneeLo[j + 1], limits.kneeHi[j + 1], limits.hi[j + 1]);
      p.z = softRange(p.z, limits.lo[j + 2], limits.kneeLo[j + 2], limits.kneeHi[j + 2], limits.hi[j + 2]);
    }
  }

  function runTimelines() {
    for (let s = 0; s < slots.length; s++) {
      const slot = slots[s], steps = slot.steps;
      if (!steps) continue;
      while (slot.index < steps.length && m.time >= slot.start + steps[slot.index].at) {
        const step = steps[slot.index++], spring = channel[step.channel], gain = step.scaled ? slot.gain : 1;
        if (step.target !== undefined) spring.target = step.target * gain;
        if (step.impulse !== undefined) spring.velocity += step.impulse * gain;
      }
      if (slot.index >= steps.length) slot.steps = null;
    }
  }

  /** Pointer to head angles. With the last render camera the head looks along the pointer ray; otherwise NDC maps directly. */
  function pointerAim() {
    if (!camera) { aim.set(m.pointerX, m.pointerY, 0); return; }
    const head = moving[HEAD], root = moving[ROOT];
    cameraPosition.setFromMatrixPosition(camera.matrixWorld);
    headWorld.setFromMatrixPosition(head.matrixWorld);
    ray.set(m.pointerX, m.pointerY, 0.5).unproject(camera).sub(cameraPosition).normalize();
    const distance = cameraPosition.distanceTo(headWorld);
    // A point halfway along the pointer ray: the cursor reads as being "between" visitor and robot.
    aim.copy(cameraPosition).addScaledVector(ray, distance * 0.5).applyMatrix4(inverse.copy(root.matrixWorld).invert());
    const dx = aim.x - position[HEAD].value.x, dy = aim.y - position[HEAD].value.y, dz = aim.z - position[HEAD].value.z;
    const yaw = Math.atan2(dx, dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
    if (!Number.isFinite(yaw) || !Number.isFinite(pitch)) { aim.set(m.pointerX, m.pointerY, 0); return; }
    aim.set(clamp(yaw / MOTION.gazeYaw, 1), clamp(pitch / MOTION.gazePitch, 1), 0);
  }

  function write() {
    const L = life.value;
    const t = m.time;
    const blink = L > 0 ? Math.min(Math.max(blinks.sample(t), 0), 1) * Math.min(L * 4, 1) : 0;
    const c = channel;
    const bow = c[CHANNEL.bow].value, shrug = c[CHANNEL.shrug].value;
    // PROTOTYPE: the shared beat. `own` is how much each part moves by itself: nothing in the
    // shipped idle, and less while Ask is open.
    const phi = (TAU * t) / SYNC.beat, slow = 0.5 * phi;
    const own = sync ? L * (1 - (1 - SYNC.openShare) * calm.value) : 0;

    const root = moving[ROOT];
    root.position.copy(position[ROOT].value); root.position.y += m.rootY;
    rotate(root, rotation[ROOT].value, MOTION.bowRoot * bow, m.swayYaw, m.swayRoll, 'YXZ');

    const w = think.value, glancePitch = c[CHANNEL.glancePitch].value;
    const headYaw = gazeYaw.value + c[CHANNEL.glanceYaw].value + MOTION.shake * c[CHANNEL.shake].value + MOTION.thinkYaw * w;
    const headDown = -gazePitch.value + c[CHANNEL.nod].value + MOTION.glancePitch * glancePitch + MOTION.bowHead * bow - MOTION.thinkPitch * w;
    const headRoll = tilt.value + 0.05 * shrug + own * SYNC.headRoll * Math.sin(slow);
    const head = moving[HEAD];
    head.position.copy(position[HEAD].value);
    rotate(head, rotation[HEAD].value, headDown - own * SYNC.headNod * Math.sin(phi - 0.3), headYaw, headRoll, 'YXZ');

    const px = pupilX.value, py = pupilY.value;
    const pupilOffsetY = py >= 0 ? py * MOTION.pupilUp : py * MOTION.pupilDown;
    for (let k = 0; k < 2; k++) {
      const i = k === 0 ? PUPIL_L : PUPIL_R, side = k === 0 ? -1 : 1, pose = position[i].value;
      const p = moving[i].position.copy(pose);
      p.x += px * MOTION.pupilX; p.y += pupilOffsetY;
      // Ride the eye white: come forward with its surface from where the pose put the pupil.
      p.z += domeDepth(p.x, p.y, side) - domeDepth(pose.x, pose.y, side);
      moving[i].quaternion.copy(rotation[i].value);
    }
    const lidRaise = c[CHANNEL.smile].value + MOTION.blinkLid * blink;
    for (let k = 0; k < 2; k++) {
      const i = k === 0 ? LID_L : LID_R;
      moving[i].position.copy(position[i].value);
      rotate(moving[i], rotation[i].value, lidRaise, 0, 0, 'XYZ');
    }
    const squash = 1 - MOTION.blinkSquash * blink;
    eyeL.scale.set(1 + 0.05 * blink, squash, 1); eyeR.scale.set(1 + 0.05 * blink, squash, 1);

    const body = moving[BODY];
    // PROTOTYPE: the body floats a little behind the head and swings under it like a pendant.
    // Offsets are relative to the root, which carries the head's float.
    const headFloat = bob * SYNC.headShare * (1 + Math.sin(phi)), bodyFloat = bob * SYNC.bodyShare * (1 + Math.sin(phi - SYNC.bodyLag));
    body.position.copy(position[BODY].value);
    body.position.y += own * (bodyFloat - headFloat - SYNC.neck)
      + (sync ? softRange(followBody.value - m.kick, -SYNC.bodyTrail[0], -KNEE * SYNC.bodyTrail[0], KNEE * SYNC.bodyTrail[1], SYNC.bodyTrail[1]) : 0);
    rotate(body, rotation[BODY].value, own * SYNC.bodyPitch * Math.cos(phi - SYNC.bodyLag), 0, own * SYNC.bodyRoll * Math.sin(slow - SYNC.bodyRollLag), 'XYZ');

    const splay = c[CHANNEL.mittens].value + MOTION.shrugSplay * shrug;
    // PROTOTYPE: the hands trail the body on the same beat, a touch apart from each other. They
    // open as they arrive at the top and tuck as they sink; their swing follows their speed.
    const handL = phi - SYNC.handLag - SYNC.handStagger, handR = phi - SYNC.handLag + SYNC.handStagger;
    const handTrail = sync ? softRange(followHand.value - followBody.value, -SYNC.handTrail[0], -KNEE * SYNC.handTrail[0], KNEE * SYNC.handTrail[1], SYNC.handTrail[1]) : 0;
    const driftL = sync ? own * SYNC.handSplay * (SYNC.handSplayBias + Math.sin(handL - 0.6)) : L * MOTION.mittenSplay * Math.sin((TAU * t) / 4.3);
    const driftR = sync ? own * SYNC.handSplay * (SYNC.handSplayBias + Math.sin(handR - 0.6)) : L * MOTION.mittenSplay * Math.sin((TAU * t) / 4.9 + 1.7);
    const swingL = sync ? own * SYNC.handSwing * Math.cos(handL) : L * MOTION.mittenSwing * Math.sin((TAU * t) / 5.1 + 0.4);
    const swingR = sync ? own * SYNC.handSwing * Math.cos(handR) : L * MOTION.mittenSwing * Math.sin((TAU * t) / 5.7 + 2.3);
    const mittenL = moving[MITTEN_L], mittenR = moving[MITTEN_R];
    mittenL.position.copy(position[MITTEN_L].value); mittenL.position.y += sync ? own * (bob * SYNC.handShare * (1 + Math.sin(handL)) - bodyFloat) + handTrail : L * MOTION.mittenFloat * Math.sin((TAU * t) / MOTION.bobPeriod - 0.9);
    mittenR.position.copy(position[MITTEN_R].value); mittenR.position.y += sync ? own * (bob * SYNC.handShare * (1 + Math.sin(handR)) - bodyFloat) + handTrail : L * MOTION.mittenFloat * Math.sin((TAU * t) / MOTION.bobPeriod - 1.2);
    rotate(mittenL, rotation[MITTEN_L].value, swingL - 0.25 * shrug, 0, driftL + splay, 'XYZ');
    rotate(mittenR, rotation[MITTEN_R].value, swingR - 0.25 * shrug, 0, -driftR - splay, 'XYZ');

    // The tray trails the body: its offset is the lagged root motion minus the current one.
    const tray = moving[TRAY];
    // PROTOTYPE: with the ring gone this node is only the hologram's anchor, so it holds its rest pose.
    tray.position.copy(ringless ? restTray : position[TRAY].value);
    if (!ringless) tray.position.y += softRange(lagY.value - m.rootY, -MOTION.trayLagDown, -KNEE * MOTION.trayLagDown, KNEE * MOTION.trayLagUp, MOTION.trayLagUp);
    if (ringless) tray.quaternion.copy(restTrayTurn);
    else rotate(tray, rotation[TRAY].value, c[CHANNEL.trayTilt].value, lagYaw.value - m.swayYaw, lagRoll.value - m.swayRoll, 'XYZ');

    // Ribbon flutter about its top attachment, eased into its cap before the pivot offset is derived.
    // PROTOTYPE: the ribbon is the last link, one wave per beat behind the head, instead of a free flutter.
    const flutterZ = (sync ? L * SYNC.ribbonSwing * (Math.sin(phi - SYNC.ribbonLag) + 0.3 * Math.sin(2 * phi - 2.2))
      : L * MOTION.ribbonSwing * (Math.sin((TAU * t) / 1.25) + 0.45 * Math.sin((TAU * t) / 0.57 + 1.1))) + ribbonSpring.value;
    const flutterX = (sync ? L * SYNC.ribbonSwing * 0.5 * Math.cos(phi - SYNC.ribbonLag) : L * MOTION.ribbonSwing * 0.6 * Math.sin((TAU * t) / 1.6 + 0.5)) + 0.4 * ribbonSpring.value;
    euler.set(flutterX, 0, flutterZ, 'XYZ');
    ribbon.quaternion.setFromEuler(euler);
    limitRotation(ribbon.quaternion, ribbonCap);
    ribbon.position.copy(ribbonPivot).applyQuaternion(ribbon.quaternion).negate().add(ribbonPivot);

    const pulseWave = 1 + MOTION.projector.pulse * pulse.value * Math.sin(TAU * MOTION.projector.pulseHz * t);
    owner.writeProjector(level.value * pulseWave, beam.value * (1 + 0.25 * pulse.value * Math.sin(TAU * MOTION.projector.pulseHz * t + 0.8)), m.spin);
    for (let i = 0; i < 4; i++) if (owner.cards[i].visible) owner.writeShard(i, shardAge[i], selection[i].value);
    enforce(blink);
  }

  const rig: MotionRig = {
    get time() { return m.time; },
    setPose(transforms) {
      transforms.forEach((transform, i) => {
        position[i].target.copy(transform.position);
        rotation[i].setTarget(transform.rotation);
      });
    },
    setState(state) {
      tilt.target = state.thinking ? MOTION.thinkTilt : 0;
      think.target = state.thinking ? 1 : 0;
      pulse.target = state.thinking ? 1 : 0;
      calm.target = state.open ? 1 : 0;
      const p = MOTION.projector, b = MOTION.beam;
      level.target = state.presenting ? p.presenting : state.thinking ? p.thinking : state.noMatch ? p.noMatch
        : state.open ? p.open : state.attention ? p.attention : p.closed;
      beam.target = state.presenting ? b.presenting : state.thinking ? b.thinking : state.noMatch ? b.noMatch : state.open ? b.open : b.closed;
      spinRate.target = state.thinking ? MOTION.spin.thinking : state.presenting ? MOTION.spin.presenting : MOTION.spin.idle;
    },
    trigger(beat, gain = 1) {
      const steps = BEATS[beat];
      let slot = slots.find((item) => item.steps === steps) ?? slots.find((item) => !item.steps);
      if (!slot) slot = slots.reduce((oldest, item) => (item.start < oldest.start ? item : oldest));
      slot.steps = steps; slot.start = m.time; slot.index = 0; slot.gain = Number.isFinite(gain) ? gain : 0;
    },
    launchShard(index, delay) { shardAge[index] = -Math.max(delay, 0); },
    restShard(index) { shardAge[index] = Infinity; },
    setSelection(index, value, snap = false) {
      selection[index].target = value;
      if (snap) selection[index].snap();
    },
    setPointer(x, y, active) { m.pointerX = x; m.pointerY = y; m.pointerActive = active; },
    advance(dt) {
      if (disposed) return;
      const step = Number.isFinite(dt) && dt > 0 ? dt : 0;
      m.time += step;
      life.target = 1;
      life.advance(step);
      runTimelines();
      for (let i = 0; i < channel.length; i++) channel[i].advance(step);
      tilt.advance(step); think.advance(step); level.advance(step); beam.advance(step); pulse.advance(step);
      m.spin += spinRate.advance(step) * step * life.value;
      for (let i = 0; i < 4; i++) { if (shardAge[i] !== Infinity) shardAge[i] += step; selection[i].advance(step); }

      // Gaze: pointer when present, idle saccades otherwise; pupils lead the head.
      saccades.sample(m.time);
      let headX: number, headY: number, eyeX: number, eyeY: number;
      if (m.pointerActive) {
        pointerAim();
        headX = aim.x; headY = aim.y;
        eyeX = clamp(0.45 * aim.x + 0.9 * (aim.x - gazeYaw.value / MOTION.gazeYaw), 1);
        eyeY = clamp(0.45 * aim.y + 0.9 * (aim.y - gazePitch.value / MOTION.gazePitch), 1);
      } else {
        headX = saccades.x * MOTION.idleHeadShare; headY = saccades.y * MOTION.idleHeadShare;
        eyeX = saccades.x; eyeY = saccades.y;
      }
      const w = think.value;
      headX *= 1 - 0.6 * w; headY *= 1 - 0.6 * w;
      eyeX += (0.75 - eyeX) * w; eyeY += (0.9 - eyeY) * w;
      const glance = clamp(channel[CHANNEL.glancePitch].value, 1);
      eyeY += (-1 - eyeY) * Math.max(glance, 0);
      eyeX = clamp(eyeX + channel[CHANNEL.glanceYaw].value / MOTION.glanceClamp * 0.8, 1);
      gazeYaw.target = clamp(headX, 1) * MOTION.gazeYaw * life.value;
      gazePitch.target = clamp(headY, 1) * MOTION.gazePitch * life.value;
      pupilX.target = clamp(eyeX, 1) * life.value; pupilY.target = clamp(eyeY, 1) * life.value;
      gazeYaw.advance(step); gazePitch.advance(step); pupilX.advance(step); pupilY.advance(step);

      for (let i = 0; i < moving.length; i++) { position[i].advance(step); rotation[i].advance(step); }

      // Idle life, scaled by the life weight so it eases in after a settle.
      const L = life.value, liftNow = channel[CHANNEL.lift].value;
      // Lifted bob: ±bob about +bob, so the trough sits at the authored height and never below it.
      m.bobY = L * bob * (1 + (1 - MOTION.bobSecondaryShare) * Math.sin((TAU * m.time) / MOTION.bobPeriod)
        + MOTION.bobSecondaryShare * Math.sin((TAU * m.time) / MOTION.bobSecondaryPeriod + 1.3));
      m.swayRoll = L * MOTION.swayRoll * Math.sin((TAU * m.time) / MOTION.swayRollPeriod + 0.7);
      m.swayYaw = L * MOTION.swayYaw * Math.sin((TAU * m.time) / MOTION.swayYawPeriod + 2.1);
      if (sync) {
        // PROTOTYPE: the head leads on the shared beat and the root carries it. The roll moves to
        // the head and body (see write), and the slow turn runs on the double beat.
        m.bobY = L * bob * SYNC.headShare * (1 + Math.sin((TAU * m.time) / SYNC.beat));
        m.swayRoll = 0;
        m.swayYaw = L * SYNC.turn * Math.sin((Math.PI * m.time) / SYNC.beat + 2.1);
      }
      m.rootY = m.bobY + liftNow + MOTION.shrugLift * channel[CHANNEL.shrug].value - MOTION.bowDip * channel[CHANNEL.bow].value;
      // PROTOTYPE follow-through: the body trails every hop, bow and pose change of the root, and the hands trail the body.
      m.kick = position[ROOT].value.y + m.rootY - m.bobY;
      followBody.target = m.kick; followBody.advance(step);
      followHand.target = followBody.value; followHand.advance(step);
      calm.advance(step);
      // Secondary motion: the tray lags the root, the ribbon flicks against head motion.
      lagY.target = m.rootY; lagRoll.target = m.swayRoll; lagYaw.target = m.swayYaw;
      lagY.advance(step); lagRoll.advance(step); lagYaw.advance(step);
      const headMotion = gazeYaw.value + channel[CHANNEL.shake].value * MOTION.shake + channel[CHANNEL.glanceYaw].value + tilt.value;
      if (step > 0) ribbonSpring.velocity -= (headMotion - m.lastHeadMotion) * MOTION.ribbonFlick + (liftNow - m.lastLift) * MOTION.ribbonFlick * 6;
      m.lastHeadMotion = headMotion; m.lastLift = liftNow;
      ribbonSpring.advance(step);
      write();
    },
    settle() {
      if (disposed) return;
      for (const slot of slots) slot.steps = null;
      for (const spring of channel) { spring.target = 0; spring.snap(); }
      life.jump(0);
      for (const spring of zeroed) spring.jump(0);
      m.bobY = 0; m.swayRoll = 0; m.swayYaw = 0; m.rootY = 0;
      level.snap(); beam.snap(); spinRate.snap();
      for (let i = 0; i < moving.length; i++) { position[i].snap(); rotation[i].snap(); }
      m.kick = position[ROOT].value.y; followBody.target = m.kick; followBody.snap(); followHand.target = m.kick; followHand.snap(); calm.snap();
      for (let i = 0; i < 4; i++) { shardAge[i] = Infinity; selection[i].snap(); }
      m.lastHeadMotion = 0; m.lastLift = 0;
      write();
      // write() leaves exact poses: every offset is zero once life and channels are zero.
      eyeL.scale.set(1, 1, 1); eyeR.scale.set(1, 1, 1);
      ribbon.position.set(0, 0, 0); ribbon.quaternion.identity();
      for (let i = 0; i < moving.length; i++) { moving[i].position.copy(position[i].value); moving[i].quaternion.copy(rotation[i].value); }
    },
    readAnchors(headOut, trayOut) {
      face.updateWorldMatrix(true, false);
      headOut.copy(visorCentre).applyMatrix4(face.matrixWorld);
      trayMesh.updateWorldMatrix(true, false);
      trayOut.copy(trayCentre).applyMatrix4(trayMesh.matrixWorld);
    },
    dispose() {
      disposed = true;
      camera = null;
      owner.projector.onBeforeRender = () => {};
    },
  };
  return rig;
}
