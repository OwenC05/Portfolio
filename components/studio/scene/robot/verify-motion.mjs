// Motion layer on the real pinned GLB: springs, seeded noise, beats, idle life, pointer gaze,
// reduced motion, settle, anchors, the tray projector, disposal and the frame budget.
// CPU only, no WebGL: browser frames live in design/studio-refinement/build-v01/motion.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as THREE from 'three';
import {
  profile, realAsset, input, loadTs, cardsModule, springModule, noiseModule, beatsModule, rigModule,
  presentationModule, presentationModules, recordingPresentation, limitModule, poseSet,
} from './test-support.mjs';

const { Spring, Vec3Spring, RotationSpring } = springModule;
const { createBlinkClock, createSaccadeClock, blinkCurve, BLINK, SACCADE } = noiseModule;
const { readMotionState, beatsBetween } = beatsModule;
const { MOTION, ENVELOPE, SYNC } = rigModule;
const deg = THREE.MathUtils.degToRad;
const toDeg = THREE.MathUtils.radToDeg;
const FRAME = 1000 / 60;
const MOVING = profile.bindings.filter((binding) => binding.moving).map((binding) => binding.name);

const posed = (name, pose) => {
  const trs = profile.poses[pose][name];
  return { position: new THREE.Vector3().fromArray(trs.translation), rotation: new THREE.Quaternion().fromArray(trs.rotationXyzw).normalize() };
};
/** A node's rotation relative to its authored pose, as Euler angles (YXZ: x down, y yaw, z roll). */
const offsetEuler = (asset, name, pose, order = 'YXZ') => new THREE.Euler()
  .setFromQuaternion(posed(name, pose).rotation.invert().multiply(asset.bindings.get(name).quaternion), order);
const offsetPosition = (asset, name, pose) => asset.bindings.get(name).position.clone().sub(posed(name, pose).position);
const projectorOf = (p) => p.cards[0].parent.getObjectByName('AssistantTrayProjector');
const transforms = (asset) => Array.from(asset.bindings.values(), (node) => [...node.position.toArray(), ...node.quaternion.toArray(), ...node.scale.toArray()]).flat();
const edges = (previous, next) => Array.from(beatsBetween(previous, next));
const peak = (values) => values.reduce((best, v) => (Math.abs(v) > Math.abs(best) ? v : best), 0);
const near = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected} (±${tolerance})`);
function assertTrayRest(asset) {
  const tray = asset.bindings.get('APA_tray'), rest = profile.poses.neutral.APA_tray;
  assert.deepEqual(tray.position.toArray(), rest.translation, 'tray anchor position');
  assert.deepEqual(tray.quaternion.toArray(), rest.rotationXyzw, 'tray anchor rotation');
  assert.deepEqual(tray.scale.toArray(), rest.scale, 'tray anchor scale');
}
function assertPose(asset, pose, message = pose) {
  for (const name of MOVING) {
    if (name === 'APA_tray') { assertTrayRest(asset); continue; }
    const node = asset.bindings.get(name), expected = posed(name, pose);
    assert.ok(node.position.distanceTo(expected.position) < 1e-12, `${message}: ${name} position`);
    assert.ok(1 - Math.abs(node.quaternion.dot(expected.rotation)) < 1e-12, `${message}: ${name} rotation`);
  }
  for (const eye of ['APA_eye_L', 'APA_eye_R']) assert.deepEqual(asset.bindings.get(eye).scale.toArray(), [1, 1, 1], `${message}: ${eye} open`);
  const ribbon = asset.bindings.get('APA_bookmark_ribbon');
  assert.deepEqual([...ribbon.position.toArray(), ...ribbon.quaternion.toArray()], [0, 0, 0, 0, 0, 0, 1], `${message}: ribbon at rest`);
}
function camera() {
  const view = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 30);
  view.position.set(-0.7, 2.8, 3.4); view.lookAt(0.8, 2.8, -0.2); view.updateMatrixWorld(true);
  return view;
}
async function scene(options) {
  const asset = await realAsset();
  return { asset, p: presentationModule.createPresentation(asset, options) };
}
/** Advance at 60 fps for `ms`, updating world matrices as a renderer would. */
function run(p, asset, from, ms, each) {
  let now = from;
  while (now < from + ms - 1e-9) { now += FRAME; p.advance(now); asset.root.updateMatrixWorld(true); each?.(now); }
  return now;
}

// ---------------------------------------------------------------- springs

test('springs converge without NaN for any frame length, damping or retarget, exactly for any step', () => {
  for (const [omega, zeta] of [[10, 0.78], [16, 0.85], [24, 0.55], [14, 0.3], [6.5, 0.9], [2.6, 1], [5, 1], [8, 1.6], SYNC.bodyFollow, SYNC.handFollow]) {
    for (const dt of [1 / 240, 1 / 60, 1 / 30, 1 / 15, 0.1, 0.5, 5]) {
      const s = new Spring(omega, zeta), v = new Vec3Spring(omega, zeta);
      s.target = 1; s.velocity = 3; v.target.set(1, -2, 0.5); v.velocity.set(-4, 0, 9);
      for (let t = 0; t < 8; t += dt) {
        s.advance(dt); v.advance(dt);
        assert.ok([s.value, s.velocity, ...v.value.toArray(), ...v.velocity.toArray()].every(Number.isFinite), `${omega}/${zeta}/${dt}`);
      }
      assert.ok(Math.abs(s.value - 1) < 1e-4 && v.value.distanceTo(v.target) < 1e-4, `${omega}/${zeta}/${dt} converges`);
    }
    // Closed form: one step of h equals two steps of h/2.
    const a = new Spring(omega, zeta), b = new Spring(omega, zeta);
    a.target = b.target = 1; a.advance(0.1); b.advance(0.05); b.advance(0.05);
    assert.ok(Math.abs(a.value - b.value) < 1e-12 && Math.abs(a.velocity - b.velocity) < 1e-10, 'exact integrator');
  }
  const s = new Spring(10, 0.78); s.target = 1;
  for (const dt of [0, -1, NaN, Infinity]) { s.advance(dt); assert.equal(s.value, 0, `invalid dt ${dt} is a no-op`); }
  // Pose springs (zeta 0.78) overshoot a step by e^(-pi zeta / sqrt(1 - zeta^2)), about 2 %.
  let top = 0; for (let i = 0; i < 300; i++) top = Math.max(top, s.advance(1 / 60));
  assert.ok(top > 1 && top < 1 + Math.exp(-Math.PI * 0.78 / Math.sqrt(1 - 0.78 ** 2)) + 1e-9, `overshoot ${top}`);
  s.velocity = 5; s.snap(); assert.deepEqual([s.value, s.velocity], [1, 0], 'snap leaves no residual motion');
});

test('rotation springs stay unit, take the short way round and keep the current rotation on retarget', () => {
  const r = new RotationSpring(10, 0.78);
  const yaw = (degrees) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), deg(degrees));
  r.setTarget(yaw(350)); // the same rotation as -10 degrees, written the long way
  let widest = 0;
  for (let i = 0; i < 240; i++) {
    r.advance(1 / 60);
    assert.ok(Math.abs(r.value.length() - 1) < 1e-12 && r.value.toArray().every(Number.isFinite));
    widest = Math.max(widest, r.value.angleTo(new THREE.Quaternion()));
  }
  assert.ok(widest < deg(10.5), `short way round: widest ${toDeg(widest)} deg`);
  assert.ok(r.value.angleTo(yaw(-10)) < 1e-4);
  r.setTarget(new THREE.Quaternion().setFromEuler(new THREE.Euler(deg(170), deg(-40), deg(60))));
  for (let i = 0; i < 9; i++) r.advance(1 / 60);
  const before = r.value.clone();
  r.setTarget(yaw(90));
  assert.ok(1 - Math.abs(r.value.dot(before)) < 1e-15, 'retarget keeps the current rotation');
  r.advance(1 / 60);
  assert.ok(r.value.angleTo(before) < deg(10), 'and stays continuous');
  for (let i = 0; i < 400; i++) r.advance(1 / 60);
  assert.ok(r.value.angleTo(yaw(90)) < 1e-6);
});

// ---------------------------------------------------------------- noise

test('blink schedule is seeded and deterministic: starts 2.5-6 s apart, each blink 140 ms', () => {
  const a = createBlinkClock(7), b = createBlinkClock(7), c = createBlinkClock(8);
  const starts = [], spans = [];
  let previous = 0, open = 0, top = 0;
  for (let ms = 0; ms <= 120000; ms++) {
    const t = ms / 1000, value = a.sample(t);
    assert.equal(value, b.sample(t), 'same seed, same schedule');
    if (value > 0 && previous === 0) { starts.push(t); open = ms; }
    if (value === 0 && previous > 0) spans.push(ms - open);
    top = Math.max(top, value); previous = value;
  }
  const other = []; let last = 0;
  for (let ms = 0; ms <= 120000; ms++) { const v = c.sample(ms / 1000); if (v > 0 && last === 0) other.push(ms / 1000); last = v; }
  assert.notDeepEqual(other, starts, 'another seed, another schedule');
  assert.ok(starts.length >= 20 && starts.length <= 48, `${starts.length} blinks in 120 s`);
  for (let i = 1; i < starts.length; i++) {
    const gap = starts[i] - starts[i - 1];
    assert.ok(gap >= BLINK.minInterval - 0.002 && gap <= BLINK.maxInterval + 0.002, `gap ${gap}`);
  }
  assert.ok(spans.every((span) => span >= 138 && span <= 140), `spans ${spans}`);
  assert.ok(top > 0.99, 'lids close fully');
  assert.deepEqual([blinkCurve(0), blinkCurve(1), blinkCurve(BLINK.closeShare), blinkCurve(NaN)], [0, 0, 1, 0]);
  assert.equal(BLINK.duration, 0.14);
});

test('idle saccades are seeded, hold 0.9-2.8 s and stay inside a small radius', () => {
  const a = createSaccadeClock(11), b = createSaccadeClock(11);
  const looks = [], changes = [];
  for (let ms = 0; ms <= 60000; ms += 5) {
    a.sample(ms / 1000); b.sample(ms / 1000);
    assert.deepEqual([a.x, a.y], [b.x, b.y]);
    assert.ok(Math.hypot(a.x, a.y / SACCADE.verticalScale) <= SACCADE.radius + 1e-12);
    const key = `${a.x},${a.y}`;
    if (looks.at(-1) !== key) { looks.push(key); changes.push(ms / 1000); }
  }
  for (let i = 2; i < changes.length; i++) assert.ok(changes[i] - changes[i - 1] >= SACCADE.minHold - 0.01, 'holds at least 0.9 s');
  assert.ok(looks.length > 20, 'keeps looking around');
  assert.ok(looks.slice(1).includes('0,0'), 'returns to the visitor');
});

// ---------------------------------------------------------------- beats

test('beats are edges of the real assistant state', () => {
  const state = (options) => readMotionState(input(options));
  const closed = state({ panelOpen: false }), open = state({ phase: 'idle', pose: 'idle' });
  assert.deepEqual(edges(null, open), [], 'adoption fires nothing');
  assert.deepEqual(edges(closed, open), ['summoned']);
  const requesting = state({ phase: 'requesting' }), retrieving = state({ phase: 'retrieving' });
  assert.deepEqual(edges(open, requesting), ['thinking']);
  assert.deepEqual(edges(requesting, retrieving), [], 'still thinking');
  const hits = state({ count: 4 });
  assert.deepEqual(edges(retrieving, hits), ['presenting']);
  assert.deepEqual(edges(hits, state({ count: 4, phase: 'done', revision: 2 })), [], 'done keeps presenting');
  const selected = state({ count: 4, selected: 'key-3' });
  assert.equal(selected.selected, 3);
  assert.deepEqual(edges(hits, selected), ['selection']);
  assert.deepEqual(edges(selected, selected), []);
  assert.deepEqual(edges(selected, state({ count: 4, selected: 'key-0' })), ['selection']);
  assert.equal(state({ count: 4, selected: 'foreign' }).selected, -1);
  assert.deepEqual(edges(hits, state({ count: 2, runId: 'run-b' })), ['presenting'], 'a new run presents again');
  const noMatch = state({ phase: 'answered', pose: 'no-match', runId: 'run-c' });
  assert.deepEqual(edges(hits, noMatch), ['no-match']);
  assert.deepEqual(edges(noMatch, noMatch), []);
  assert.deepEqual(edges(hits, closed), ['goodbye']);
  assert.equal(state({ count: 4, phase: 'error' }).presenting, false, 'hidden phases never present');
  assert.equal(state({ phase: 'generating' }).thinking, true, 'a future answer stream reads as thinking');
  assert.equal(state({ panelOpen: false, attentionRequested: true }).attention, true);
  assert.equal(state({ panelOpen: false, phase: 'requesting' }).thinking, false, 'a closed panel never thinks');
});

test('the presentation fires one beat per edge, glances toward the selected source and forwards a clamped pointer', async () => {
  const { presenter, log } = recordingPresentation();
  const asset = await realAsset(), p = presenter.createPresentation(asset);
  p.apply(input({ panelOpen: false }), false);
  p.apply(input({ phase: 'idle', pose: 'idle' }), false);
  p.apply(input({ phase: 'requesting' }), false);
  p.apply(input({ phase: 'retrieving', revision: 2 }), false);
  p.apply(input({ count: 4 }), false);
  p.apply(input({ count: 4, selected: 'key-3' }), false);
  p.apply(input({ count: 4, selected: 'key-0' }), false);
  p.apply(input({ count: 4, selected: 'key-1' }), false);
  p.apply(input({ phase: 'answered', pose: 'no-match', runId: 'run-b' }), false);
  p.apply(input({ panelOpen: false, epoch: 2 }), false);
  p.apply(input({ phase: 'idle', pose: 'idle', epoch: 3 }), true);
  const round = (beat) => (Array.isArray(beat) ? [beat[0], +beat[1].toFixed(9)] : beat);
  assert.deepEqual(log.beats.map(round),
    ['summoned', 'thinking', 'presenting', ['selection', +deg(14).toFixed(9)], ['selection', +(-deg(14)).toFixed(9)],
      ['selection', +(-deg(0.4 * 18)).toFixed(9)], 'no-match', 'goodbye'],
    'glances are clamped to the gaze limit; reduced motion fires nothing');
  p.setPointer({ x: 3, y: -7 }); p.setPointer({ x: 0.25, y: 0.5 }); p.setPointer(null); p.setPointer({ x: NaN, y: 0 });
  assert.deepEqual(log.pointer, [[1, -1, true], [0.25, 0.5, true], [0, 0, false], [0, 0, false]]);
  p.dispose(); asset.dispose();
});

// ---------------------------------------------------------------- idle life on the real robot

test('shared beat: head leads each float, the ribbon follows, and turn and lean repeat on the second beat', async () => {
  assert.deepEqual({ ...rigModule.protoFlags() }, { sync: true, ringless: true });
  await checkIdle(false);
});

test('Ask keeps the shared float, turn and ribbon; each local head, body and hand articulation keeps openShare', async () => {
  await checkIdle(true);
});

async function checkIdle(open) {
  const { asset, p } = await scene();
  const pose = open ? 'attention' : 'neutral', share = open ? SYNC.openShare : 1;
  const y = (name) => offsetPosition(asset, name, pose).y;
  const angles = (name, order) => offsetEuler(asset, name, pose, order);
  const localBob = MOTION.bobWorld / asset.root.scale.y;
  const beatFrames = 210; // Owner's 3.5 s at 60 Hz. Also guards an unintended change to SYNC.beat.
  assert.equal(SYNC.beat, beatFrames / 60);
  p.apply(input({ panelOpen: open, phase: 'idle', pose: 'idle' }), false);
  p.setPointer({ x: 0, y: 0 }); // Hold gaze still; the real blink clock keeps running.
  assert.equal(p.advance(0), true); assertPose(asset, pose, 'first frame after adoption');
  const reference = [], tolerance = 1e-10;
  let previous = transforms(asset);
  let wholeRepeats = 0;
  for (let frame = 1; frame <= 8 * beatFrames; frame++) {
    assert.equal(p.advance(frame * FRAME), true, 'visible idle requests each frame');
    if (frame <= 240) {
      const current = transforms(asset);
      assert.notDeepEqual(current, previous, 'idle moves on every waking frame');
      previous = current;
    }
    if (frame <= 4 * beatFrames) continue; // Fully ease in before measuring four beats.
    const phase = 2 * Math.PI * (frame / 60) / SYNC.beat;
    const float = (size, lag) => localBob * size * (1 + Math.sin(phase - lag));
    const head = float(SYNC.headShare, 0), body = float(SYNC.bodyShare, SYNC.bodyLag);
    // The root carries the head. Descendant translations are measured in their parent frames.
    near(y('APA_root') + y('APA_head'), head, tolerance, 'head float');
    near(y('APA_body'), share * (body - head - SYNC.neck), tolerance, 'body float behind head');
    near(angles('APA_root').y, SYNC.turn * Math.sin(phase / 2 + 2.1), tolerance, 'two-beat turn');
    near(angles('APA_root').z, 0, tolerance, 'root stays level');
    const h = angles('APA_head'), b = angles('APA_body', 'XYZ');
    near(h.z, share * SYNC.headRoll * Math.sin(phase / 2), tolerance, 'two-beat head lean');
    near(h.x, -share * SYNC.headNod * Math.sin(phase - 0.3), tolerance, 'head nod');
    near(b.z, share * SYNC.bodyRoll * Math.sin(phase / 2 - SYNC.bodyRollLag), tolerance, 'two-beat body lean');
    near(b.x, share * SYNC.bodyPitch * Math.cos(phase - SYNC.bodyLag), tolerance, 'body pitch');
    for (const [name, side] of [['APA_mitten_L', 1], ['APA_mitten_R', -1]]) {
      const lag = SYNC.handLag + side * SYNC.handStagger, hand = angles(name, 'XYZ');
      near(y(name), share * (float(SYNC.handShare, lag) - body), tolerance, name + ' float behind body');
      near(hand.x, share * SYNC.handSwing * Math.cos(phase - lag), tolerance, name + ' swing');
      near(hand.z, side * share * SYNC.handSplay * (SYNC.handSplayBias + Math.sin(phase - lag - 0.6)), tolerance, name + ' splay');
    }
    const ribbon = asset.bindings.get('APA_bookmark_ribbon').rotation;
    near(ribbon.x, SYNC.ribbonSwing * 0.5 * Math.cos(phase - SYNC.ribbonLag), tolerance, 'ribbon phase');
    near(ribbon.z, SYNC.ribbonSwing * (Math.sin(phase - SYNC.ribbonLag) + 0.3 * Math.sin(2 * phase - 2.2)), tolerance, 'ribbon fundamental and harmonic');
    assertTrayRest(asset);
    const values = transforms(asset), blinking = asset.bindings.get('APA_eye_L').scale.y < 1;
    if (reference.length < 2 * beatFrames) reference.push({ values, blinking });
    else {
      const before = reference[(frame - 1) % (2 * beatFrames)];
      if (!before.blinking && !blinking) {
        values.forEach((v, i) => near(v, before.values[i], tolerance, 'whole pose two beats later'));
        wholeRepeats++;
      }
    }
  }
  assert.ok(wholeRepeats > 1.7 * beatFrames, 'all bindings compared at matching phases outside independent blinks');
  p.dispose(); asset.dispose();
}

test('idle eyes blink and saccade on their own seeded clocks', async () => {
  const { asset, p } = await scene();
  p.apply(input({ panelOpen: false }), false); p.advance(0);
  const now = run(p, asset, 0, 4000), pupils = [];
  let blinks = 0, closed = false;
  run(p, asset, now, 14000, () => {
    pupils.push(offsetPosition(asset, 'APA_pupil_L', 'neutral'));
    const blink = asset.bindings.get('APA_eye_L').scale.y < 0.5;
    if (blink && !closed) blinks++;
    closed = blink;
  });
  assert.ok(blinks >= 2 && blinks <= 6, `${blinks} blinks in 14 s`);
  const px = pupils.map((v) => v.x), py = pupils.map((v) => v.y);
  assert.ok(Math.max(...px) - Math.min(...px) > 0.004, 'idle saccades move the pupils');
  assert.ok(px.every((x) => Math.abs(x) <= MOTION.pupilX + 1e-6) && py.every((y) => y <= MOTION.pupilUp + 1e-6 && y >= -MOTION.pupilDown - 1e-6), 'pupils stay inside the eye');
  const twin = await scene(), other = await scene({ seed: 99 });
  for (const s of [twin, other]) { s.p.apply(input({ panelOpen: false }), false); s.p.advance(0); run(s.p, s.asset, 0, 18000); }
  assert.deepEqual(transforms(twin.asset), transforms(asset), 'deterministic');
  assert.notDeepEqual(transforms(other.asset), transforms(asset), 'seeded');
  for (const s of [{ p, asset }, twin, other]) { s.p.dispose(); s.asset.dispose(); }
});

// ---------------------------------------------------------------- pointer gaze

test('pointer gaze: ±14° yaw and ±9° pitch, pupils lead the head, out-of-range input clamps, null returns to idle', async () => {
  const { asset, p } = await scene(), centre = await scene();
  const state = input({ phase: 'idle', pose: 'idle' });
  p.apply(state, false); centre.p.apply(state, false);
  centre.p.setPointer({ x: 0, y: 0 }); // No camera on this twin: exactly zero commanded gaze.
  let now = run(p, asset, 0, 3000);
  run(centre.p, centre.asset, 0, 3000);
  const head = () => offsetEuler(asset, 'APA_head', 'attention');
  const gaze = () => {
    const own = offsetEuler(centre.asset, 'APA_head', 'attention'), total = head();
    return { yaw: total.y - own.y, pitch: own.x - total.x };
  };
  // Without a render camera NDC maps straight onto the limits.
  p.setPointer({ x: 1, y: 1 }); now = run(p, asset, now, 2500, (time) => centre.p.advance(time));
  // Attention already turns the head; the composite angle can enter the 34° cap's soft knee.
  near(gaze().yaw, deg(14), deg(0.1), 'full right from attention');
  near(gaze().pitch, deg(9), deg(0.1), 'full up from attention');
  // With the render camera the head aims along the pointer ray, still clamped.
  projectorOf(p).onBeforeRender(null, null, camera());
  for (const [x, y] of [[1, 1], [-1, -1], [1, -1], [-1, 1], [0.2, 0.1]]) {
    p.setPointer({ x, y });
    let yaw = 0, pitch = 0;
    now = run(p, asset, now, 2500, (time) => {
      centre.p.advance(time);
      const g = gaze(); yaw = Math.max(yaw, Math.abs(g.yaw)); pitch = Math.max(pitch, Math.abs(g.pitch));
    });
    // A full reversal spans twice the clamped target. The zeta=0.9 spring overshoots
    // a step by exp(-pi*zeta/sqrt(1-zeta²)); the idle nod is an independent offset.
    const reversal = 1 + 2 * Math.exp(-Math.PI * 0.9 / Math.sqrt(1 - 0.9 ** 2));
    assert.ok(yaw <= deg(14) * reversal + 1e-8 && pitch <= deg(9) * reversal + 1e-8, `(${x}, ${y}): gaze yaw ${toDeg(yaw)}, pitch ${toDeg(pitch)}`);
    if (Math.abs(x) === 1) assert.equal(Math.sign(head().y), Math.sign(x), 'turns toward the pointer side');
  }
  // Pupils lead: shortly after a jump the eyes are further along than the head.
  p.setPointer({ x: -1, y: 0 }); now = run(p, asset, now, 2500);
  p.setPointer({ x: 1, y: 0 }); now = run(p, asset, now, 4 * FRAME);
  const pupil = offsetPosition(asset, 'APA_pupil_L', 'attention').x / MOTION.pupilX, headShare = head().y / MOTION.gazeYaw;
  assert.ok(pupil > 0.5 && pupil > headShare + 0.4, `pupils ${pupil} lead head ${headShare}`);
  // Null returns to idle gaze.
  p.setPointer(null); now = run(p, asset, now, 3500);
  let idle = 0; now = run(p, asset, now, 3000, () => { idle = Math.max(idle, Math.abs(head().y)); });
  assert.ok(idle <= MOTION.gazeYaw * MOTION.idleHeadShare * SACCADE.radius * 1.05, `idle head yaw ${toDeg(idle)} deg`);
  // Out-of-range input is the edge of the frame.
  const a = await scene(), b = await scene();
  for (const [s, ndc] of [[a, { x: 40, y: -40 }], [b, { x: 1, y: -1 }]]) {
    s.p.apply(input({ phase: 'idle', pose: 'idle' }), false); s.p.setPointer(ndc); run(s.p, s.asset, 0, 3000);
  }
  assert.deepEqual(transforms(a.asset), transforms(b.asset));
  // On the neutral pose the composite stays below the envelope knee. Subtract an
  // otherwise identical centred pointer to read the two settled gaze endpoints.
  for (const s of [a, b]) s.p.apply(input({ panelOpen: false }), false, true);
  b.p.setPointer({ x: 0, y: 0 });
  now = 0;
  for (const sign of [-1, 1]) {
    a.p.setPointer({ x: sign, y: sign });
    now = run(a.p, a.asset, now, 8000, (time) => b.p.advance(time));
    const full = offsetEuler(a.asset, 'APA_head', 'neutral'), zero = offsetEuler(b.asset, 'APA_head', 'neutral');
    near(full.y - zero.y, sign * deg(14), 1e-7, 'settled yaw contribution');
    near(zero.x - full.x, sign * deg(9), 1e-7, 'settled pitch contribution');
  }
  for (const s of [{ p, asset }, a, b, centre]) { s.p.dispose(); s.asset.dispose(); }
});

// ---------------------------------------------------------------- reduced motion and settle

test('reduced motion: still and exact, pointer and beats ignored, live toggling both ways', async () => {
  const { asset, p } = await scene();
  // Real reduced-motion output from git archive 6f11d6e, in profile binding order.
  // The removed ring has its own exact neutral transform assertion in every state.
  for (const [state, digest] of [
    [input({ panelOpen: false }), '562ecefbdee4228e6ad60895c62eca25019dd71e01036fafdb883751d8234522'],
    [input({ phase: 'idle', pose: 'idle' }), '4c7b9decefe8446249e78bfe9f09c0d8559150199da5a1a4a2f8f8595bae8c84'],
    [input({ count: 4 }), '3a669ec7ad215a319894ede9f430b4f75fc8e4d9c3061c871783717c4c99f8af'],
    [input({ phase: 'answered', pose: 'no-match' }), '19abcb26ca0304d6a9ccdeca7143e39e9b9d68d9919efa22b2345be6c928eaf0'],
  ]) {
    p.apply(state, true); assertTrayRest(asset);
    const rows = profile.bindings.filter(({ name }) => name !== 'APA_tray').map(({ name }) => {
      const n = asset.bindings.get(name);
      return [name, ...n.position.toArray(), ...n.quaternion.toArray(), ...n.scale.toArray()];
    });
    assert.equal(createHash('sha256').update(JSON.stringify(rows)).digest('hex'), digest, '6f11d6e reduced ' + state.snapshot.pose);
    const before = transforms(asset), clock = p.time;
    for (let frame = 0; frame < 120; frame++) {
      p.setPointer({ x: frame % 2 ? 1 : -1, y: 1 }); assert.equal(p.advance(frame * FRAME), false);
      assert.deepEqual(transforms(asset), before); assert.equal(p.time, clock);
    }
  }
  p.apply(input({ count: 4 }), true); assertPose(asset, 'sources');
  const still = transforms(asset);
  p.setPointer({ x: 1, y: 1 });
  let now = 0;
  for (let i = 0; i < 120; i++) { now += FRAME; assert.equal(p.advance(now), false); }
  assert.deepEqual(transforms(asset), still, 'nothing moves');
  p.apply(input({ phase: 'answered', pose: 'no-match', runId: 'run-b' }), true); assertPose(asset, 'no-match', 'beats become settled poses');
  p.apply(input({ panelOpen: false, epoch: 2 }), true); assertPose(asset, 'neutral', 'closing goes straight to neutral');
  for (let i = 0; i < 60; i++) { now += FRAME; assert.equal(p.advance(now), false); }
  assertPose(asset, 'neutral');
  // OFF: idle eases in from the settled pose.
  p.apply(input({ panelOpen: false, epoch: 2 }), false);
  now += FRAME; assert.equal(p.advance(now), true); assertPose(asset, 'neutral', 'clock-sync frame');
  now = run(p, asset, now, 1500);
  assert.notDeepEqual(transforms(asset), still);
  // ON mid-beat and mid-gaze: exact at once.
  p.apply(input({ count: 4, runId: 'run-c', epoch: 3 }), false); now = run(p, asset, now, 250);
  p.apply(input({ count: 4, runId: 'run-c', epoch: 3 }), true); assertPose(asset, 'sources', 'ON mid-beat');
  assert.equal(p.advance(now + FRAME), false);
  p.dispose(); asset.dispose();
});

test('settle() snaps every spring with no residual motion, mid-beat and mid-gaze', async () => {
  const { asset, p } = await scene();
  p.apply(input({ panelOpen: false }), false);
  p.apply(input({ phase: 'idle', pose: 'idle' }), false);
  p.setPointer({ x: 0.8, y: -0.6 });
  let now = run(p, asset, 0, 1200);
  p.apply(input({ phase: 'answered', pose: 'no-match', runId: 'run-b' }), false);
  now = run(p, asset, now, 500); // mid shake and shrug
  assert.ok(Math.abs(offsetEuler(asset, 'APA_head', 'no-match').y) > deg(1), 'moving before the settle');
  p.settle(); assertPose(asset, 'no-match', 'settle');
  assert.equal(p.advance(now += FRAME), true); assertPose(asset, 'no-match', 'first frame after settle');
  p.advance(now += FRAME);
  const head = asset.bindings.get('APA_head').quaternion.angleTo(posed('APA_head', 'no-match').rotation);
  assert.ok(head < deg(0.05), `no residual velocity: ${toDeg(head)} deg after one frame`);
  assert.equal(p.advance(NaN), false); assertPose(asset, 'no-match', 'a non-finite clock settles');
  p.dispose(); asset.dispose();
});

test('settle clears every spring velocity, including the body and hand follow-through', async () => {
  const scalar = [], vector = [], rotation = [];
  const record = (Base, instances) => class extends Base {
    constructor(...args) { super(...args); instances.push(this); }
  };
  const springs = { ...springModule, Spring: record(Spring, scalar), Vec3Spring: record(Vec3Spring, vector), RotationSpring: record(RotationSpring, rotation) };
  const rigs = loadTs('./motion/rig.ts', { three: THREE, './beats': beatsModule, './limit': limitModule, './noise': noiseModule, './spring': springs });
  const presentation = loadTs('./presentation.ts', { ...presentationModules, './motion/rig': rigs });
  const asset = await realAsset(), p = presentation.createPresentation(asset);
  p.apply(input({ panelOpen: false }), false); p.advance(0);
  p.setPointer({ x: 1, y: -1 });
  p.apply(input({ count: 4, selected: 'key-1' }), false);
  run(p, asset, 0, 100);
  const followers = [SYNC.bodyFollow, SYNC.handFollow].map(([omega, zeta]) => {
    const matches = scalar.filter((s) => s.omega === omega && s.zeta === zeta);
    assert.equal(matches.length, 1);
    assert.ok(Math.abs(matches[0].velocity) > 1e-4, 'follow spring moving before settle');
    return matches[0];
  });
  assert.ok(vector.some((s) => s.velocity.length() > 0) && rotation.some((s) => s.velocity.length() > 0));
  p.settle(); assertPose(asset, 'sources');
  const rootY = posed('APA_root', 'sources').position.y;
  for (const s of followers) { assert.equal(s.value, rootY); assert.equal(s.target, rootY); }
  for (const s of scalar) {
    assert.equal(s.velocity, 0);
    assert.ok(s.value === 0 || s.value === s.target, 'scalar offset cleared or snapped to its state');
  }
  for (const s of [...vector, ...rotation]) { assert.equal(s.velocity.length(), 0); assert.deepEqual(s.value.toArray(), s.target.toArray()); }
  for (const s of rotation) assert.equal(s.offset.length(), 0);
  p.advance(30100); assertPose(asset, 'sources', 'resynchronised clock');
  p.dispose(); asset.dispose();
});

// ---------------------------------------------------------------- beats on the real rig

test('the published motion clock holds phase on suspension and caps a 30 s stall at 100 ms', async () => {
  const { asset, p } = await scene();
  const state = input({ panelOpen: false }), head = asset.bindings.get('APA_head');
  p.apply(state, false);
  const point = new THREE.Vector3(), restY = head.getWorldPosition(point).y;
  const headHeight = () => head.getWorldPosition(point).y - restY;
  const expected = (life) => life * MOTION.bobWorld * SYNC.headShare * (1 + Math.sin(2 * Math.PI * p.time / SYNC.beat));
  p.advance(0);
  // An exact crest after four beats ties the glow's peak phase to the published head height.
  let now = run(p, asset, 0, SYNC.beat * 4000);
  for (let i = 0; i < SYNC.beat * 120 / 4; i++) {
    now += 1000 / 120; p.advance(now);
    near(headHeight(), expected(1), 1e-10, 'head height from public clock');
  }
  near(headHeight(), 2 * MOTION.bobWorld * SYNC.headShare, 1e-10, 'glow crest is the top of the float');
  const held = p.time;
  p.settle(); assert.equal(p.time, held);
  now += 30000; p.advance(now); assert.equal(p.time, held); near(headHeight(), 0, 1e-12, 'first frame at rest');
  const life = new Spring(2.6, 1); life.target = 1;
  for (const [gap, counted] of [[FRAME, 1 / 60], [30000, 0.1], [FRAME, 1 / 60]]) {
    const before = p.time;
    now += gap; p.advance(now);
    near(p.time - before, counted, 1e-12, 'bounded elapsed seconds');
    near(headHeight(), expected(life.advance(counted)), 1e-10, 'glow and waking head keep the same phase');
  }
  p.apply(state, true); const reduced = p.time;
  assert.equal(p.advance(now + 30000), false); assert.equal(p.time, reduced);
  p.dispose(); asset.dispose();
});

test('30 and 60 Hz agree on all published bindings through the complete beat sequence', async (t) => {
  const a = await scene(), b = await scene();
  const states = [
    { panelOpen: false, phase: 'idle', pose: 'idle' }, { phase: 'idle', pose: 'idle' },
    { phase: 'requesting' }, { count: 4 }, { count: 4, selected: 'key-0' },
    { phase: 'answered', pose: 'no-match' }, { panelOpen: false },
  ];
  for (const { p } of [a, b]) { p.apply(input(states[0]), false); p.setPointer({ x: 1, y: -1 }); p.advance(0); }
  let maxBody = 0, maxHand = 0, maxPosition = 0, maxAngle = 0, maxScale = 0;
  for (let frame = 1; frame <= 9 * 30; frame++) {
    a.p.advance(frame * 1000 / 30);
    b.p.advance((2 * frame - 1) * 1000 / 60); b.p.advance(2 * frame * 1000 / 60);
    for (const [name, node] of a.asset.bindings) {
      const other = b.asset.bindings.get(name);
      const distance = node.position.distanceTo(other.position);
      maxPosition = Math.max(maxPosition, distance);
      if (name === 'APA_body') maxBody = Math.max(maxBody, distance);
      if (name === 'APA_mitten_L' || name === 'APA_mitten_R') maxHand = Math.max(maxHand, distance);
      maxAngle = Math.max(maxAngle, node.quaternion.angleTo(other.quaternion));
      maxScale = Math.max(maxScale, node.scale.distanceTo(other.scale));
    }
    const next = states[frame / 30];
    if (next) for (const { p } of [a, b]) p.apply(input({ ...next, epoch: frame / 30 + 1 }), false);
  }
  t.diagnostic(`30/60 Hz: body ${maxBody} m, hands ${maxHand} m, all ${maxPosition} m / ${toDeg(maxAngle)} deg / ${maxScale} scale`);
  assert.ok(maxBody <= 0.0011 && maxHand <= 0.0015, 'local body and hand follow-through');
  assert.ok(maxPosition <= 0.0043 && maxAngle <= deg(4.8) && maxScale <= 1e-9, 'all binding transforms');
  for (const { p, asset } of [a, b]) { p.dispose(); asset.dispose(); }
});

/** Two real rigs with the same seed and settled start, idle eased in. Their difference isolates a beat. */
async function twinRigs(pose, states) {
  const make = async (state) => {
    const asset = await realAsset(), owner = cardsModule.createCards(asset.bindings.get('APA_tray'));
    const rig = rigModule.createRig(asset, owner, MOVING, poseSet);
    rig.setPose(MOVING.map((name) => posed(name, pose))); rig.setState(state); rig.settle();
    for (let i = 0; i < 180; i++) rig.advance(1 / 60);
    return { asset, owner, rig };
  };
  const pair = [await make(states[0]), await make(states[1] ?? states[0])];
  return {
    pair,
    /** Steps both rigs at 60 fps; returns probe(first) - probe(second) per frame. */
    trace(seconds, probe) {
      const out = [];
      for (let i = 0; i < seconds * 60; i++) { for (const s of pair) s.rig.advance(1 / 60); out.push(probe(pair[0]) - probe(pair[1])); }
      return out;
    },
    release() { for (const s of pair) { s.rig.dispose(); s.owner.dispose(); s.asset.dispose(); } },
  };
}

test('published body and hand offsets follow the sprung hop and bow in order', async () => {
  for (const beat of ['summoned', 'goodbye']) {
    const t = await twinRigs('attention', [readMotionState(input({ phase: 'idle', pose: 'idle' }))]);
    const [animated, idle] = t.pair, body = new Spring(...SYNC.bodyFollow), hand = new Spring(...SYNC.handFollow);
    const differenceY = (name) => animated.asset.bindings.get(name).position.y - idle.asset.bindings.get(name).position.y;
    const trail = (value, [down, up]) => limitModule.softRange(value, -down, -limitModule.KNEE * down, limitModule.KNEE * up, up);
    animated.rig.trigger(beat);
    let bodyPeak = 0, handPeak = 0;
    for (let i = 0; i < 90; i++) {
      animated.rig.advance(1 / 60); idle.rig.advance(1 / 60);
      body.target = differenceY('APA_root'); body.advance(1 / 60);
      hand.target = body.value; hand.advance(1 / 60);
      const b = trail(body.value - body.target, SYNC.bodyTrail), h = trail(hand.value - hand.target, SYNC.handTrail);
      near(differenceY('APA_body'), b, 1e-10, beat + ' body trails root');
      for (const name of ['APA_mitten_L', 'APA_mitten_R']) near(differenceY(name), h, 1e-10, beat + ' hand trails body');
      bodyPeak = Math.max(bodyPeak, Math.abs(b)); handPeak = Math.max(handPeak, Math.abs(h));
    }
    assert.ok(bodyPeak > 0.00025 && handPeak > 0.00025, 'both offsets were exercised');
    t.release();
  }
});

test('beats move the real robot: hop, think, present, shrug and shake, bow, nod toward the source', async () => {
  const open = readMotionState(input({ phase: 'idle', pose: 'idle' }));
  const thinking = readMotionState(input({ phase: 'requesting' }));
  const presenting = readMotionState(input({ count: 4 }));
  const noMatch = readMotionState(input({ phase: 'answered', pose: 'no-match' }));
  const closed = readMotionState(input({ panelOpen: false }));

  let t = await twinRigs('attention', [open]);
  t.pair[0].rig.trigger('summoned');
  const hop = t.trace(1.5, (s) => s.asset.bindings.get('APA_root').position.y);
  assert.ok(peak(hop) > 0.01 && Math.abs(hop.at(-1)) < 1e-3, `summoned: hop ${peak(hop)}`);
  t.release();

  t = await twinRigs('attention', [thinking, open]);
  t.pair[0].rig.trigger('thinking');
  const level = [];
  const tilt = t.trace(2, (s) => { if (s === t.pair[0]) level.push(s.owner.projector.material.color.r); return offsetEuler(s.asset, 'APA_head', 'attention').z; });
  assert.ok(Math.abs(tilt.at(-1) - MOTION.thinkTilt) < deg(0.5), `thinking: head tilt ${toDeg(tilt.at(-1))} deg`);
  const eyes = offsetPosition(t.pair[0].asset, 'APA_pupil_L', 'attention');
  assert.ok(eyes.y > 0.7 * MOTION.pupilUp && eyes.x > 0.6 * MOTION.pupilX, 'thinking: eyes up and to one side');
  const pulse = level.slice(60);
  assert.ok(Math.max(...pulse) > 1.3 && Math.min(...pulse) < 0.7, `thinking: projector pulses ${Math.min(...pulse)}..${Math.max(...pulse)}`);
  t.release();

  t = await twinRigs('sources', [presenting]);
  t.pair[0].rig.trigger('presenting');
  const splay = t.trace(1, (s) => {
    assertTrayRest(s.asset);
    return offsetEuler(s.asset, 'APA_mitten_L', 'sources', 'XYZ').z;
  });
  assert.ok(peak(splay) > deg(5), `presenting: mittens open ${toDeg(peak(splay))} deg`);
  const steady = []; for (let i = 0; i < 60; i++) { t.pair[0].rig.advance(1 / 60); steady.push(t.pair[0].owner.projector.material.color.r); }
  assert.ok(Math.min(...steady) > 1.9 && Math.max(...steady) - Math.min(...steady) < 0.02, 'presenting: projector bright past bloom and steady');
  t.release();

  t = await twinRigs('no-match', [noMatch]);
  t.pair[0].rig.trigger('no-match');
  const shrug = [];
  const shake = t.trace(1.4, (s) => { if (s === t.pair[0]) shrug.push(offsetEuler(s.asset, 'APA_mitten_L', 'no-match', 'XYZ').z); return offsetEuler(s.asset, 'APA_head', 'no-match').y; });
  let flips = 0, sign = 0;
  for (const v of shake) if (Math.abs(v) > deg(2)) { const next = Math.sign(v); if (sign && next !== sign) flips++; sign = next; }
  assert.ok(flips >= 3, `no-match: two head shakes (${flips} reversals)`);
  assert.ok(Math.max(...shrug) > deg(12), 'no-match: shrug');
  t.release();

  t = await twinRigs('dismissal', [closed]);
  t.pair[0].rig.trigger('goodbye');
  const bow = t.trace(2.5, (s) => offsetEuler(s.asset, 'APA_root', 'dismissal').x);
  assert.ok(peak(bow) > deg(5) && Math.abs(bow.at(-1)) < deg(0.5), `goodbye: bow ${toDeg(peak(bow))} deg, then upright`);
  t.release();

  for (const gain of [deg(14), -deg(14)]) {
    t = await twinRigs('sources', [presenting]);
    t.pair[0].rig.trigger('selection', gain);
    const nod = [];
    const glance = t.trace(1, (s) => { if (s === t.pair[0]) nod.push(offsetEuler(s.asset, 'APA_head', 'sources').x - offsetEuler(t.pair[1].asset, 'APA_head', 'sources').x); return offsetEuler(s.asset, 'APA_head', 'sources').y; });
    assert.ok(Math.sign(peak(glance)) === Math.sign(gain) && Math.abs(peak(glance)) > deg(10), `selection: looks toward the source ${toDeg(peak(glance))} deg`);
    assert.ok(peak(nod) > deg(1), `selection: nods ${toDeg(peak(nod))} deg`);
    t.release();
  }
});

// ---------------------------------------------------------------- projector and shards

test('tray projector and shards: faint idle, pulsing thinking, bright steady presenting; shards rise, fade and rest', async () => {
  const { asset, p } = await scene();
  const emission = asset.occluders.map((mesh) => [...mesh.material.emissive.toArray(), mesh.material.emissiveIntensity]);
  const projector = projectorOf(p), tray = asset.bindings.get('APA_tray');
  assert.equal(tray.children.filter((child) => child.name.startsWith('Assistant')).length, 5, 'five meshes: projector and four shards');
  for (const mesh of [projector, ...p.cards]) {
    assert.ok(mesh.material.blending === THREE.AdditiveBlending && mesh.material.transparent && !mesh.material.depthWrite && mesh.material.toneMapped);
  }
  assert.equal(new Set(p.cards.map((card) => card.geometry)).size, 1, 'shards share one geometry');
  const level = () => projector.material.color.r;
  p.apply(input({ panelOpen: false }), false); let now = run(p, asset, 0, 2000);
  assert.ok(level() <= MOTION.projector.closed + 1e-6 && projector.visible, `closed: faint ${level()}`);
  p.apply(input({ phase: 'idle', pose: 'idle' }), false); now = run(p, asset, now, 2000);
  assert.ok(Math.abs(level() - MOTION.projector.open) < 0.01 && level() < 1, 'open: faint');
  p.apply(input({ phase: 'requesting' }), false); now = run(p, asset, now, 1000);
  const thinking = []; now = run(p, asset, now, 1500, () => thinking.push(level()));
  assert.ok(Math.max(...thinking) > 1.3 && Math.min(...thinking) < 0.7, 'thinking: pulses across the bloom threshold');
  assert.equal(p.cards.filter((card) => card.visible).length, 0, 'no shards while thinking');
  // Hits arrive: four shards rise in a stagger, flare past bloom, fade, then rest on the rim.
  p.apply(input({ count: 4 }), false);
  assert.equal(p.cards.filter((card) => card.visible).length, 4);
  assert.deepEqual(Array.from(p.cards, (card) => card.userData.rank), [1, 2, 3, 4]);
  const rest = (i) => cardsModule.shardFrame(i, Infinity, 0, { x: 0, y: 0, z: 0, scale: 1, glow: 0 });
  now = run(p, asset, now, 100);
  assert.ok(p.cards[0].position.y > rest(0).y + 0.01, 'first shard rising');
  assert.ok(p.cards[3].position.y === rest(3).y && p.cards[3].material.color.r === 0, 'last shard still waits its stagger');
  let flight = 0; now = run(p, asset, now, 400, () => { flight = Math.max(flight, p.cards[1].material.color.r); });
  assert.ok(flight > 1, `shards flare past bloom in flight (${flight})`);
  now = run(p, asset, now, 1500);
  p.cards.forEach((card, i) => {
    assert.deepEqual([card.position.x, card.position.y, card.position.z, card.scale.x], [rest(i).x, rest(i).y, rest(i).z, rest(i).scale], `shard ${i} at rest`);
    assert.ok(Math.abs(card.material.color.r - rest(i).glow) < 1e-9);
  });
  const presenting = []; now = run(p, asset, now, 1000, () => presenting.push(level()));
  assert.ok(Math.min(...presenting) > 1.9 && Math.max(...presenting) - Math.min(...presenting) < 0.02, 'presenting: bright and steady');
  // Visibility follows shown hits only; userData holds identity, never source text.
  p.apply(input({ count: 2, runId: 'run-b' }), false);
  assert.deepEqual(Array.from(p.cards, (card) => card.visible), [true, true, false, false]);
  assert.deepEqual(Array.from(p.cards.slice(0, 2), (card) => ({ ...card.userData })), [
    { identity: '["run-b","key-0"]', runId: 'run-b', key: 'key-0', rank: 1 }, { identity: '["run-b","key-1"]', runId: 'run-b', key: 'key-1', rank: 2 }]);
  for (const phase of ['requesting', 'retrieving', 'cancelled', 'error', 'idle']) {
    p.apply(input({ count: 2, runId: 'run-b' }), false); p.apply(input({ phase }), false);
    assert.equal(p.cards.filter((card) => card.visible).length, 0, phase);
  }
  p.apply(input({ count: 4 }), false); p.apply(input({ count: 4, panelOpen: false }), false);
  assert.equal(p.cards.filter((card) => card.visible).length, 0, 'closed');
  run(p, asset, now, 500);
  assert.deepEqual(asset.occluders.map((mesh) => [...mesh.material.emissive.toArray(), mesh.material.emissiveIntensity]), emission, 'robot materials untouched');
  p.dispose(); asset.dispose();
});

// ---------------------------------------------------------------- anchors, advance contract, disposal

test('readAnchors writes the visor centre and tray centre in world space', async () => {
  const { asset, p } = await scene();
  p.apply(input({ count: 4 }), false);
  const head = new THREE.Vector3(NaN), tray = new THREE.Vector3(NaN);
  const expected = (name) => {
    asset.root.updateMatrixWorld(true);
    const mesh = asset.bindings.get(name); mesh.geometry.computeBoundingBox();
    return mesh.geometry.boundingBox.getCenter(new THREE.Vector3()).applyMatrix4(mesh.matrixWorld);
  };
  let now = 0;
  for (const ms of [0, 700, 1900]) {
    now = run(p, asset, now, ms);
    assert.equal(p.readAnchors(head, tray), undefined);
    assert.ok(head.distanceTo(expected('APA_face')) < 1e-9, `visor centre after ${now} ms`);
    assert.ok(tray.distanceTo(expected('APA_tray')) < 1e-9, `tray centre after ${now} ms`);
  }
  const pivot = asset.bindings.get('APA_head').getWorldPosition(new THREE.Vector3());
  assert.ok(head.distanceTo(pivot) > 0.02, 'the visor centre, not the head pivot');
  const before = head.clone(); run(p, asset, now, 1200); p.readAnchors(head, tray);
  assert.ok(head.distanceTo(before) > 1e-4, 'anchors follow the motion');
  p.dispose(); asset.dispose();
});

test('advance(): false before data, while reduced and after disposal; true while anything moves', async () => {
  const { asset, p } = await scene();
  assert.equal(p.advance(0), false, 'no data yet');
  p.apply(input({ panelOpen: false }), false);
  assert.equal(p.advance(16), true);
  p.apply(input({ panelOpen: false }), true); assert.equal(p.advance(32), false);
  p.apply(input({ panelOpen: false }), false); assert.equal(p.advance(48), true);
  p.dispose();
  assert.equal(p.advance(64), false);
  assert.doesNotThrow(() => { p.apply(input({ count: 4 }), false); p.setPointer({ x: 0, y: 0 }); p.settle(); p.dispose(); });
  asset.dispose();
});

test('dispose releases the projector and shard geometries and materials once and leaves the robot alone', async () => {
  const { asset, p } = await scene();
  p.apply(input({ count: 4 }), false); run(p, asset, 0, 300);
  const tray = asset.bindings.get('APA_tray'), owned = [...p.cards, projectorOf(p)];
  const resources = [...new Set(owned.flatMap((mesh) => [mesh.geometry, mesh.material]))];
  assert.equal(resources.length, 7, '2 geometries and 5 materials');
  const robot = [...new Set(asset.occluders.flatMap((mesh) => [mesh.geometry, mesh.material]))];
  const counts = new Map([...resources, ...robot].map((resource) => [resource, 0]));
  for (const resource of counts.keys()) resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1));
  p.dispose(); p.dispose();
  assert.ok(resources.every((resource) => counts.get(resource) === 1), 'owned resources disposed once');
  assert.ok(robot.every((resource) => counts.get(resource) === 0), 'robot resources belong to the asset owner');
  assert.equal(tray.children.filter((child) => child.name.startsWith('Assistant')).length, 0);
  assert.ok(owned.every((mesh) => mesh.parent === null));
  asset.dispose();
});

// ---------------------------------------------------------------- allocation and budget

// ---------------------------------------------------------------- envelope

test('soft limits: identity below the knee, smooth through it, never past the limit', () => {
  const { softCap, softRange, KNEE } = limitModule;
  for (const limit of [deg(8.5), 0.004, 1.28]) {
    const knee = KNEE * limit, h = limit * 1e-6;
    for (const v of [0, 0.3 * limit, knee]) assert.equal(softCap(v, limit), v, 'identity up to the knee');
    // Value, slope and curvature match at the knee: no visible corner where easing starts.
    const slope = (softCap(knee + h, limit) - knee) / h;
    assert.ok(Math.abs(slope - 1) < 1e-4, `slope ${slope} at the knee`);
    const curvature = (softCap(knee + 2 * h, limit) - 2 * softCap(knee + h, limit) + knee) / (h * h);
    assert.ok(Math.abs(curvature) * limit < 1e-2, `curvature ${curvature} at the knee`);
    let previous = -Infinity;
    for (let i = 0; i <= 4000; i++) {
      const v = (i / 400) * limit, out = softCap(v, limit);
      assert.ok(out >= previous && out <= limit, `monotone and capped at ${v}`);
      previous = out;
    }
    for (const v of [1e3 * limit, 1e12, Infinity]) assert.ok(softCap(v, limit) <= limit);
    assert.ok(softCap(knee + 0.5 * (limit - knee), limit) < knee + 0.5 * (limit - knee), 'eases before the limit, not at it');
  }
  assert.equal(softCap(NaN, 1), 0); assert.equal(softCap(5, 0), 0); assert.equal(softCap(-1, 0), 0);
  const [lo, kneeLo, kneeHi, hi] = [-0.01, -0.008, 0.02, 0.025];
  for (const v of [kneeLo, 0, kneeHi]) assert.equal(softRange(v, lo, kneeLo, kneeHi, hi), v);
  let previous = -Infinity;
  for (let i = -4000; i <= 4000; i++) {
    const out = softRange(i * 1e-5, lo, kneeLo, kneeHi, hi);
    assert.ok(out >= previous && out >= lo && out <= hi);
    previous = out;
  }
  for (const v of [-1e12, -Infinity]) assert.ok(softRange(v, lo, kneeLo, kneeHi, hi) >= lo);
  for (const v of [1e12, Infinity]) assert.ok(softRange(v, lo, kneeLo, kneeHi, hi) <= hi);
  assert.equal(softRange(NaN, lo, kneeLo, kneeHi, hi), kneeLo);
  for (const v of [-1, 0.3, 0.3000001, 7]) assert.equal(softRange(v, 0.3, 0.3, 0.3, 0.3), 0.3, 'a fixed axis stays exactly fixed');
});

/** Drives a rig at wild targets, every beat at once and live blinks; counts envelope breaches. */
async function wildRun(rigs) {
  const asset = await realAsset(), owner = cardsModule.createCards(asset.bindings.get('APA_tray'));
  const rig = rigs.createRig(asset, owner, MOVING, poseSet);
  const limits = rigModule.envelopeLimits(MOVING, poseSet), identity = new THREE.Quaternion();
  const axis = new THREE.Vector3(1, 0.4, -0.3).normalize();
  const wild = MOVING.map((name, i) => ({
    position: posed(name, 'neutral').position.clone().addScalar(i % 2 ? 0.05 : -0.05),
    rotation: new THREE.Quaternion().setFromAxisAngle(axis, deg(i % 2 ? 80 : -80)),
  }));
  rig.setState(readMotionState(input({ phase: 'requesting' })));
  rig.setPointer(1, -1, true);
  const eye = asset.bindings.get('APA_eye_L'), lid = asset.bindings.get('APA_lid_lower_L');
  const lidCap = ENVELOPE.rotation.APA_lid_lower_L, out = { breaches: 0, open: 0, blink: 0, beyondOpen: 0, deepest: 0 };
  for (let i = 0; i < 60 * 20; i++) {
    if (i % 90 === 0) {
      rig.setPose(i % 180 ? poseSet[(i / 90) % poseSet.length] : wild);
      for (const beat of ['summoned', 'goodbye', 'no-match', 'presenting', 'selection', 'thinking']) rig.trigger(beat, 9);
    }
    rig.advance(1 / 60);
    MOVING.forEach((name, b) => {
      const node = asset.bindings.get(name), angle = node.quaternion.angleTo(identity);
      if (angle > limits.rotation[b] + 1e-9) out.breaches++;
      if (limits.rotation[b] > 0) out.deepest = Math.max(out.deepest, angle / limits.rotation[b]);
      for (let k = 0; k < 3; k++) {
        const v = node.position.getComponent(k), j = 3 * b + k;
        if (!(v >= limits.lo[j] - 1e-12 && v <= limits.hi[j] + 1e-12)) out.breaches++;
      }
    });
    const blink = (1 - eye.scale.y) / MOTION.blinkSquash, angle = lid.quaternion.angleTo(identity);
    // The eye rule: outside a blink the lower lid stays within lidOpen; only a live blink widens it.
    if (angle > ENVELOPE.lidOpen + (lidCap - ENVELOPE.lidOpen) * blink + 1e-9) out.breaches++;
    if (blink > 0) { out.blink++; if (angle > ENVELOPE.lidOpen) out.beyondOpen++; } else out.open++;
  }
  rig.dispose(); owner.dispose(); asset.dispose();
  return out;
}

test('the rig holds every binding inside its envelope whatever targets, beats and blinks ask; only blinks lift lids past lidOpen', async () => {
  const run = await wildRun(rigModule);
  assert.equal(run.breaches, 0);
  assert.ok(run.deepest > limitModule.KNEE && run.deepest <= 1 + 1e-9, `wild targets reach into the soft zone (${run.deepest})`);
  assert.ok(run.open > 0 && run.blink > 0 && run.beyondOpen > 0, `blinks cross the open-lid cap (${run.beyondOpen}/${run.blink} blink frames)`);
  // Sensitivity: the same drive without the envelope pass breaches.
  const unclamped = loadTs('./motion/rig.ts', { three: THREE, './beats': beatsModule, './limit': limitModule, './noise': noiseModule, './spring': springModule }, {},
    (source) => source.replace('    enforce(blink);\n', ''));
  assert.ok((await wildRun(unclamped)).breaches > 0, 'the drive is strong enough to need the envelope');
  // Authored poses sit in the linear zone, so settled poses stay exact; a pose past the knee is refused.
  assert.throws(() => rigModule.envelopeLimits(MOVING, [...poseSet, MOVING.map((name) => ({ position: posed(name, 'neutral').position, rotation: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), deg(40)) }))]),
    /outside its envelope/);
});

test('projector curtain and shard flight stay inside explicit bounds; shard timing and colour are unchanged', () => {
  const { PROJECTOR, SHARD_BOUNDS, CARD_LAYOUT, HOLO_CORE } = cardsModule;
  const owned = cardsModule.createCards(new THREE.Group());
  for (const beam of [-5, 0, 0.02, 0.5, 1, 1.25, 3, 1e9, Infinity, NaN]) {
    owned.writeProjector(1, beam, 0);
    assert.ok(owned.projector.scale.y >= PROJECTOR.minBeam && owned.projector.scale.y <= PROJECTOR.maxBeam, `beam ${beam}`);
  }
  for (const beam of [0.12, 0.4, 1]) { owned.writeProjector(1, beam, 0); assert.ok(Math.abs(owned.projector.scale.y - beam) < 1e-12, 'unchanged below the knee'); }
  assert.equal(owned.cards.length, 4);
  owned.cards.forEach((card, i) => {
    const bounds = SHARD_BOUNDS[i];
    for (let age = -0.2; age < 2; age += 0.005) for (const selection of [-1, 0, 0.5, 1, 2, NaN]) {
      owned.writeShard(i, age, selection);
      const radius = Math.hypot(card.position.x, card.position.z);
      assert.ok(radius >= bounds.radius[0] - 1e-12 && radius <= bounds.radius[1] + 1e-12);
      assert.ok(Math.abs(Math.atan2(card.position.x, card.position.z) - bounds.angle) < 1e-12);
      assert.ok(card.position.y >= bounds.y[0] - 1e-12 && card.position.y <= bounds.y[1] + 1e-12);
      assert.ok(card.scale.x >= bounds.scale[0] - 1e-12 && card.scale.x <= bounds.scale[1] + 1e-12);
    }
  });
  // The UI lane hands off 180 ms after hits arrive, matched to these values.
  assert.deepEqual([CARD_LAYOUT.rise.duration, CARD_LAYOUT.rise.stagger, CARD_LAYOUT.rise.fadeIn, HOLO_CORE], [0.9, 0.07, 0.12, '#7FF3FF']);
  owned.dispose();
});

test('advance(), setPointer() and readAnchors() create no Three objects in any state', async () => {
  const created = { count: 0 };
  const three = { ...THREE };
  for (const name of ['Vector2', 'Vector3', 'Vector4', 'Quaternion', 'Euler', 'Matrix3', 'Matrix4', 'Box3', 'Sphere', 'Color', 'Ray', 'Plane']) {
    const Base = THREE[name];
    three[name] = class extends Base { constructor(...args) { super(...args); created.count++; } };
  }
  const spring = loadTs('./motion/spring.ts', { three });
  const rig = loadTs('./motion/rig.ts', { three, './beats': beatsModule, './limit': limitModule, './noise': noiseModule, './spring': spring });
  const cards = loadTs('./cards.ts', { three, './motion/limit': limitModule });
  const counted = loadTs('./presentation.ts', { ...presentationModules, three, './cards': cards, './motion/rig': rig });
  const asset = await realAsset(), p = counted.createPresentation(asset);
  const head = new THREE.Vector3(), tray = new THREE.Vector3(), ndc = { x: 0, y: 0 };
  p.apply(input({ panelOpen: false }), false);
  assert.ok(created.count > 0, 'the probe sees construction');
  projectorOf(p).onBeforeRender(null, null, camera());
  const states = [input({ panelOpen: false }), input({ phase: 'idle', pose: 'idle' }), input({ phase: 'requesting' }), input({ count: 4 }),
    input({ count: 4, selected: 'key-2' }), input({ phase: 'answered', pose: 'no-match', runId: 'run-b' }), input({ panelOpen: false, epoch: 2 })];
  let now = 0;
  for (const state of states) {
    p.apply(state, false);
    const before = created.count;
    for (let i = 0; i < 120; i++) {
      now += FRAME; ndc.x = Math.sin(i / 9); ndc.y = 0.5 * Math.cos(i / 13);
      p.setPointer(i % 40 < 30 ? ndc : null); p.advance(now); asset.root.updateMatrixWorld(true); p.readAnchors(head, tray);
    }
    assert.equal(created.count, before, `no Three objects per frame (${state.panelOpen ? state.snapshot.run.phase : 'closed'})`);
  }
  p.dispose(); asset.dispose();
});

test('advance() stays inside its frame budget: 1 ms mean by default, the plan\'s 0.3 ms with MOTION_STRICT_BUDGET=1 (worst realistic state, CPU)', async (t) => {
  const { benchMotion } = await import('./motion/bench-motion.mjs');
  const { timing } = await benchMotion({ frames: 6000, warmup: 2000, gcFrames: 0 });
  t.diagnostic(`advance(): mean ${timing.meanMs.toFixed(4)} ms, p50 ${timing.p50Ms.toFixed(4)} ms, p99 ${timing.p99Ms.toFixed(4)} ms`);
  // CPU timing is noisy on a busy machine or a shared runner, so by default this only catches
  // gross regressions. Measure the plan's 0.3 ms budget on a quiet machine with MOTION_STRICT_BUDGET=1.
  const budgetMs = process.env.MOTION_STRICT_BUDGET === '1' ? 0.3 : 1;
  assert.ok(timing.meanMs < budgetMs, `mean ${timing.meanMs} ms against ${budgetMs} ms`);
});
