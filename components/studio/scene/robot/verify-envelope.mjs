// Continuous positional enclosure plus explicitly discrete trajectory observations.
// Every cap comes from the rig: motion/rig.ts eases each summed transform into
// ENVELOPE (motion/limit.ts) just before it is written, so the enclosure holds by
// construction whatever springs, beats and retargets do; the trajectory samples
// check that the implementation keeps that promise.
// Does not certify room clearance, collision freedom or browser appearance.
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import * as THREE from 'three';
import { profile, realAsset, input, presentationModule, presentationModules, cardsModule, rigModule, limitModule, beatsModule, springModule, noiseModule, poseSet, loadTs } from './test-support.mjs';

const { ENVELOPE, MOTION, SYNC, RIBBON_PIVOT, envelopeLimits } = rigModule;
const { CARD_LAYOUT, PROJECTOR, SHARD_BOUNDS } = cardsModule;
const asset = await realAsset();
// Observe the actual spring peaks to align them with the actual idle clock.
// The constructor records references; targets, integration and transform publication run as shipped.
const scalars = [];
class ObservedSpring extends springModule.Spring {
  constructor(...args) { super(...args); scalars.push(this); }
}
const observedRigs = loadTs('./motion/rig.ts', { three: THREE, './beats': beatsModule, './limit': limitModule, './noise': noiseModule,
  './spring': { ...springModule, Spring: ObservedSpring } });
let rig;
const observedPresentation = loadTs('./presentation.ts', { ...presentationModules,
  './motion/rig': { ...observedRigs, createRig(...args) { rig = observedRigs.createRig(...args); return rig; } } });
const p = observedPresentation.createPresentation(asset);
const names = Object.keys(profile.poses);
const bindings = new Map(profile.bindings.map((b) => [b.name, b]));
const moving = profile.bindings.filter((b) => b.moving).map((b) => b.name);
const limits = envelopeLimits(moving, poseSet);
const projector = p.cards[0].parent.getObjectByName('AssistantTrayProjector');
const serializeBox = (box) => ({ min: box.min.toArray(), max: box.max.toArray() });
const identity = new THREE.Quaternion();
const ribbonPivot = new THREE.Vector3(...RIBBON_PIVOT);
// Written by the rig besides the moving bindings: eye scales (blinks) and the ribbon (flutter).
const EYES = ['APA_eye_L', 'APA_eye_R'], RIBBON = 'APA_bookmark_ribbon';
const eyeScale = { min: new THREE.Vector3(1, 1 - MOTION.blinkSquash, 1), max: new THREE.Vector3(1.05, 1, 1) };
const lidCap = ENVELOPE.rotation.APA_lid_lower_L;
/** The proved world box and P2 margins at 8a8b7d1, before the rig envelope (spring-free slerp model). */
const OLD_PROVED = new THREE.Box3(new THREE.Vector3(0.3756824067261831, 2.319820511151667, -0.6183889351451409), new THREE.Vector3(1.2183757618372915, 3.470641877494001, 0.21951369788148173));
const OLD_MARGINS = { typeforge: -1.97, wallLights: -3.42, speaker: -0.72 };
const caps = {};
const bindingBoxes = new Map();

// For every vector v in a box and every rotation R at most theta from identity,
// |Rv-v| <= 2 sin(theta/2)|v|. Expanding each axis by that radius loses correlation
// but is continuous, not an empirical padding around samples. A ball about identity
// of radius < pi/2 is the set the rig's limitRotation eases every quaternion into.
// This is the enclosure method used before the rig envelope (8a8b7d1).
function padRotation(box, theta) {
  assert.ok(theta >= 0 && theta < Math.PI / 2);
  const radius = new THREE.Vector3(Math.max(Math.abs(box.min.x), Math.abs(box.max.x)), Math.max(Math.abs(box.min.y), Math.abs(box.max.y)), Math.max(Math.abs(box.min.z), Math.abs(box.max.z))).length();
  return box.expandByScalar(2 * Math.sin(theta / 2) * radius + 1e-7);
}
/**
 * The same enclosure, exact per level: R^T e ranges over the spherical cap of angle
 * theta about e, so the extreme of e.Rv over the box is the largest
 * |v| cos(max(0, angle(v, e) - theta)) over its corners (e.v is linear in v).
 */
function exactRotation(box, theta) {
  assert.ok(theta >= 0 && theta < Math.PI / 2);
  const corners = [];
  for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z));
  const reach = (axis, sign) => Math.max(...corners.map((v) => {
    const length = v.length();
    return length === 0 ? 0 : length * Math.cos(Math.max(0, Math.acos(THREE.MathUtils.clamp(sign * v.getComponent(axis) / length, -1, 1)) - theta));
  }));
  for (let axis = 0; axis < 3; axis++) { box.min.setComponent(axis, -reach(axis, -1) - 1e-7); box.max.setComponent(axis, reach(axis, 1) + 1e-7); }
  return box;
}
/** Per-axis scale in [lo, hi] (positive): coordinates scale linearly, so the end scales bound every one between. */
function scaleBox(box, lo, hi) {
  return box.setFromPoints([box.min.clone().multiply(lo), box.max.clone().multiply(lo), box.min.clone().multiply(hi), box.max.clone().multiply(hi)]);
}
/** Tray-local enclosure of the projector (any spin, any curtain height the rig can write) and every shard frame. */
function trayLights() {
  const box = new THREE.Box3();
  const shape = projector.geometry.getAttribute('position');
  let reach = 0, low = Infinity, high = -Infinity;
  for (let i = 0; i < shape.count; i++) { reach = Math.max(reach, Math.hypot(shape.getX(i), shape.getZ(i))); low = Math.min(low, shape.getY(i)); high = Math.max(high, shape.getY(i)); }
  const curtain = scaleBox(new THREE.Box3(new THREE.Vector3(-reach, low, -reach), new THREE.Vector3(reach, high, reach)), new THREE.Vector3(1, PROJECTOR.minBeam, 1), new THREE.Vector3(1, PROJECTOR.maxBeam, 1));
  box.union(curtain.translate(new THREE.Vector3(0, PROJECTOR.y, 0)));
  // Shard extrema are separable and linear in radius, height and scale: the 8 corner frames bound every frame.
  p.cards.forEach((card, i) => {
    const { angle, radius, y, scale } = SHARD_BOUNDS[i];
    card.geometry.computeBoundingBox();
    for (const r of radius) for (const h of y) for (const s of scale) {
      box.union(card.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(r * Math.sin(angle), h, r * Math.cos(angle)), identity, new THREE.Vector3().setScalar(s))));
    }
  });
  return box;
}
function bound(name, rotateBox) {
  const binding = bindings.get(name), node = asset.bindings.get(name);
  const box = new THREE.Box3();
  if (rotateBox === exactRotation) bindingBoxes.set(name, box);
  if (node instanceof THREE.Mesh) { node.geometry.computeBoundingBox(); box.copy(node.geometry.boundingBox); }
  for (const child of profile.bindings.filter((child) => child.parent === name)) box.union(bound(child.name, rotateBox));
  if (name === 'APA_tray') box.union(trayLights());
  assert.ok(binding.neutral.scale.every((v) => v === 1));
  if (EYES.includes(name)) scaleBox(box, eyeScale.min, eyeScale.max);
  if (binding.moving) {
    // Rig caps: rotation ball about identity and per-axis translation limits (pose interval plus room).
    caps[name] = ENVELOPE.rotation[name];
    rotateBox(box, caps[name]);
    const i = moving.indexOf(name);
    box.min.add(new THREE.Vector3(limits.lo[3 * i], limits.lo[3 * i + 1], limits.lo[3 * i + 2]));
    box.max.add(new THREE.Vector3(limits.hi[3 * i], limits.hi[3 * i + 1], limits.hi[3 * i + 2]));
    return box;
  }
  const rotation = new THREE.Quaternion().fromArray(binding.neutral.rotationXyzw).normalize(), translation = new THREE.Vector3().fromArray(binding.neutral.translation);
  if (name === RIBBON) {
    // The rig writes R about the pivot (position pivot - R pivot) with R inside the ribbon cap.
    assert.ok(translation.length() === 0 && rotation.angleTo(identity) === 0);
    caps[name] = ENVELOPE.rotation[RIBBON];
    return rotateBox(box.translate(ribbonPivot.clone().negate()), caps[name]).translate(ribbonPivot);
  }
  caps[name] = rotation.angleTo(identity);
  return rotateBox(box, caps[name]).translate(translation);
}
const local = bound('APA_root', padRotation), localExact = bound('APA_root', exactRotation);
asset.root.updateMatrix();
const world = local.clone().applyMatrix4(asset.root.matrix), worldExact = localExact.clone().applyMatrix4(asset.root.matrix);
const view = loadTs('../view-config.ts', {}).STUDIO_VIEW;
const eye = new THREE.Vector3().fromArray(view.eye);
const angular = (box) => {
  const azimuth = [];
  for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) azimuth.push(THREE.MathUtils.radToDeg(Math.atan2(x - eye.x, eye.z - z)));
  const near = Math.hypot(eye.x - THREE.MathUtils.clamp(eye.x, box.min.x, box.max.x), eye.z - THREE.MathUtils.clamp(eye.z, box.min.z, box.max.z));
  return { azimuth: [Math.min(...azimuth), Math.max(...azimuth)], elevation: [THREE.MathUtils.radToDeg(Math.atan2(box.min.y - eye.y, near)), THREE.MathUtils.radToDeg(Math.atan2(box.max.y - eye.y, near))] };
};
const margins = (a) => ({ typeforge: a.azimuth[0] - 16.96, wallLights: 7.88 - a.elevation[1], speaker: a.elevation[0] + 7.42 });
const angles = angular(world), anglesExact = angular(worldExact);

// The eye rule. Outside a blink the rig holds each lower lid within ENVELOPE.lidOpen
// of identity, and each pupil at or above its lowest height; over that whole
// decoupled range at least ENVELOPE.pupilVisible of the pupil's height stays above
// the lid's highest point. A blink widens the lid cap toward the full lid cap in
// proportion to the blink, so lids cross the pupil only while a blink is active.
const eyeParts = {};
for (const side of ['L', 'R']) {
  const pupil = asset.bindings.get(`APA_pupil_${side}`), eyeNode = asset.bindings.get(`APA_eye_${side}`), lid = asset.bindings.get(`APA_lid_lower_${side}`);
  assert.equal(bindings.get(pupil.name).parent, eyeNode.name);
  assert.equal(bindings.get(lid.name).parent, bindings.get(eyeNode.name).parent);
  assert.equal(ENVELOPE.rotation[pupil.name], 0);
  for (const name of names) assert.deepEqual(profile.poses[name][lid.name].translation, bindings.get(lid.name).neutral.translation);
  assert.deepEqual(bindings.get(eyeNode.name).neutral.rotationXyzw, [0, 0, 0, 1]);
  pupil.geometry.computeBoundingBox();
  const shape = lid.geometry.getAttribute('position'), points = [];
  for (let i = 0; i < shape.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(shape, i));
  const height = pupil.geometry.boundingBox.max.y - pupil.geometry.boundingBox.min.y;
  const lowestPupilTop = limits.lo[3 * moving.indexOf(pupil.name) + 1] + eyeNode.position.y + pupil.geometry.boundingBox.max.y;
  const lidTop = (theta) => Math.max(...points.map((v) => lid.position.y + v.y + 2 * Math.sin(theta / 2) * v.length()));
  const share = (lowestPupilTop - lidTop(ENVELOPE.lidOpen)) / height;
  assert.ok(share >= ENVELOPE.pupilVisible, `outside a blink at least ${ENVELOPE.pupilVisible} of pupil ${side} shows (${share})`);
  eyeParts[side] = { pupil, eye: eyeNode, lid, points, height, continuousVisibleShare: share, fullLidCapShare: (lowestPupilTop - lidTop(lidCap)) / height };
}

const sampled = new THREE.Box3(), scratch = new THREE.Vector3(), expectedRibbon = new THREE.Vector3();
const lives = { samples: 0, blinkSamples: 0, blinkSamplesPastLidOpen: 0, maxOpenLidDegrees: 0, minObservedVisibleShare: Infinity, maxQuaternionError: 0 };
const constant = profile.bindings.filter((b) => !b.moving && !EYES.includes(b.name) && b.name !== RIBBON);
const observedBoxes = new Map(profile.bindings.map(({ name }) => [name, new THREE.Box3()]));
const childrenFirst = [];
asset.bindings.get('APA_root').traverse((node) => { if (bindings.has(node.name)) childrenFirst.unshift(node); });
assert.equal(childrenFirst.length, bindingBoxes.size);
const lightBox = new THREE.Box3();
for (const mesh of [projector, ...p.cards]) mesh.geometry.computeBoundingBox();

function checkBindingBoxes() {
  for (const node of childrenFirst) {
    const box = observedBoxes.get(node.name);
    if (node.isMesh) box.copy(node.geometry.boundingBox); else box.makeEmpty();
  }
  const tray = observedBoxes.get('APA_tray');
  for (const mesh of [projector, ...p.cards.filter((card) => card.visible)]) {
    tray.union(lightBox.copy(mesh.geometry.boundingBox).applyMatrix4(mesh.matrix));
  }
  for (const node of childrenFirst) {
    const actual = observedBoxes.get(node.name).applyMatrix4(node.matrix);
    assert.ok(!actual.isEmpty() && bindingBoxes.get(node.name).containsBox(actual), node.name + ' subtree in its parent-frame box');
    observedBoxes.get(node.parent?.name)?.union(actual);
  }
}

function observe() {
  asset.root.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const mesh of [...asset.occluders, ...p.cards.filter((card) => card.visible), projector]) {
    mesh.geometry.computeBoundingBox();
    box.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld));
  }
  checkBindingBoxes();
  assert.ok(world.containsBox(box), 'implemented trajectory must remain inside the continuous enclosure');
  assert.ok(worldExact.containsBox(box), 'implemented trajectory must remain inside the exact-per-level enclosure');
  assert.ok(OLD_PROVED.containsBox(box), 'sampled motion must remain inside the old proved box');
  moving.forEach((name, i) => {
    const node = asset.bindings.get(name);
    assert.ok(node.quaternion.angleTo(identity) <= caps[name] + 1e-9, `${name} rotation cap`);
    for (let k = 0; k < 3; k++) {
      const v = node.position.getComponent(k);
      assert.ok(v >= limits.lo[3 * i + k] - 1e-12 && v <= limits.hi[3 * i + k] + 1e-12, `${name} translation limit`);
    }
    assert.deepEqual(node.scale.toArray(), [1, 1, 1]);
    lives.maxQuaternionError = Math.max(lives.maxQuaternionError, Math.abs(node.quaternion.length() - 1));
  });
  for (const b of constant) {
    const node = asset.bindings.get(b.name);
    assert.deepEqual([...node.position.toArray(), ...node.quaternion.toArray(), ...node.scale.toArray()], [...b.neutral.translation, ...b.neutral.rotationXyzw, ...b.neutral.scale], `${b.name} stays at neutral`);
  }
  const tray = asset.bindings.get('APA_tray'), trayRest = bindings.get(tray.name).neutral;
  assert.deepEqual(tray.position.toArray(), trayRest.translation, 'ringless anchor at rest');
  assert.deepEqual(tray.quaternion.toArray(), trayRest.rotationXyzw, 'ringless anchor upright');
  const ribbon = asset.bindings.get(RIBBON);
  assert.deepEqual(ribbon.scale.toArray(), [1, 1, 1]);
  assert.ok(ribbon.quaternion.angleTo(identity) <= caps[RIBBON] + 1e-9, 'ribbon cap');
  expectedRibbon.copy(ribbonPivot).applyQuaternion(ribbon.quaternion).negate().add(ribbonPivot);
  assert.ok(ribbon.position.distanceTo(expectedRibbon) < 1e-12, 'ribbon turns about its pivot');
  assert.ok(projector.scale.x === 1 && projector.scale.z === 1 && projector.scale.y >= PROJECTOR.minBeam && projector.scale.y <= PROJECTOR.maxBeam, 'curtain height');
  assert.deepEqual([projector.position.toArray(), projector.rotation.x, projector.rotation.z], [[0, PROJECTOR.y, 0], 0, 0], 'projector spins about the tray axis only');
  p.cards.forEach((card, i) => {
    if (!card.visible) return;
    const { angle, radius, y, scale } = SHARD_BOUNDS[i], r = Math.hypot(card.position.x, card.position.z);
    assert.ok(r >= radius[0] - 1e-12 && r <= radius[1] + 1e-12 && Math.abs(Math.atan2(card.position.x, card.position.z) - angle) < 1e-12, 'shard radius');
    assert.ok(card.position.y >= y[0] - 1e-12 && card.position.y <= y[1] + 1e-12 && card.scale.x >= scale[0] - 1e-12 && card.scale.x <= scale[1] + 1e-12, 'shard height and scale');
    assert.ok(card.scale.x === card.scale.y && card.scale.y === card.scale.z && card.quaternion.angleTo(identity) === 0);
  });
  for (const part of Object.values(eyeParts)) {
    const rest = bindings.get(part.eye.name).neutral;
    assert.deepEqual(part.eye.position.toArray(), rest.translation);
    assert.deepEqual(part.eye.quaternion.toArray(), rest.rotationXyzw);
    const s = part.eye.scale, blink = (1 - s.y) / MOTION.blinkSquash, lidAngle = part.lid.quaternion.angleTo(identity);
    assert.ok(s.x >= eyeScale.min.x && s.x <= eyeScale.max.x && s.y >= eyeScale.min.y - 1e-12 && s.y <= 1 && s.z === 1, 'eye scale');
    assert.ok(lidAngle <= ENVELOPE.lidOpen + (lidCap - ENVELOPE.lidOpen) * blink + 1e-9, 'lids rise past lidOpen only with a blink');
    if (s.y < 1) { lives.blinkSamples++; if (lidAngle > ENVELOPE.lidOpen) lives.blinkSamplesPastLidOpen++; continue; }
    lives.maxOpenLidDegrees = Math.max(lives.maxOpenLidDegrees, THREE.MathUtils.radToDeg(lidAngle));
    let top = -Infinity;
    for (const v of part.points) top = Math.max(top, scratch.copy(v).applyQuaternion(part.lid.quaternion).y);
    const share = (part.eye.position.y + part.pupil.position.y + part.pupil.geometry.boundingBox.max.y - part.lid.position.y - top) / part.height;
    assert.ok(share >= ENVELOPE.pupilVisible, `open eye shows ${share} of its pupil`);
    lives.minObservedVisibleShare = Math.min(lives.minObservedVisibleShare, share);
  }
  sampled.union(box); lives.samples++;
}

let epoch = 0, clock = 0;
const poseInput = (name, selected = 'key-0') => input({ count: 4, pose: name === 'neutral' ? 'idle' : name, selected, epoch: ++epoch });
// All 125 ordered endpoint -> partial second -> third scenarios. The real
// runtime is sampled; the pair/interruption fractions are labelled discrete.
for (const a of names) for (const b of names) for (const c of names) for (const interruption of [0.17, 0.49, 0.83]) {
  // Dismissal is a close action in runtime, so drive it through that path.
  const apply = (name, settle = false) => {
    if (name === 'dismissal') {
      p.apply(poseInput('attention'), false, settle);
      p.apply(input({ panelOpen: false, epoch: ++epoch }), false, settle);
    } else p.apply(poseInput(name), false, settle);
  };
  apply(a, true);
  if (a === 'dismissal') {
    p.apply(poseInput('attention'), false, true);
    p.apply(input({ panelOpen: false, epoch: ++epoch }), false);
    p.advance(clock); clock += 250; p.advance(clock);
  }
  observe();
  apply(b); p.advance(clock); clock += 250 * interruption; p.advance(clock); observe();
  apply(c); p.advance(clock);
  for (let step = 0; step < 9; step++) { clock += 35; p.advance(clock); observe(); }
  clock += 300; p.advance(clock); observe();
}
// Long deterministic repeated-interruption chain exercises reachable states
// beyond one interrupted pair, selection changes and dismissal invalidation.
let seed = 0x674a07a5;
for (let i = 0; i < 500; i++) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const pose = names[seed % 4];
  p.apply(poseInput(pose, `key-${seed % 4}`), false);
  p.advance(clock); clock += 5 + seed % 160; p.advance(clock); observe();
}
// Idle life, blinks and beats: 20 s per state with the pointer held at each corner.
for (const [pose, count, phase] of [['idle', 0, 'idle'], ['attention', 0, 'requesting'], ['sources', 4, 'retrieved'], ['no-match', 0, 'retrieved']]) {
  for (const [x, y] of [[-1, 1], [1, -1], [1, 1], [-1, -1]]) {
    p.apply(input({ count, pose, phase, selected: count ? 'key-3' : null, panelOpen: pose !== 'idle', epoch: ++epoch }), false);
    p.setPointer({ x, y });
    for (let i = 0; i < 1200; i++) { clock += 1000 / 60; p.advance(clock); if (i % 3 === 0) observe(); }
  }
}
p.setPointer(null);
assert.ok(lives.blinkSamples > 0 && lives.blinkSamplesPastLidOpen > 0, 'the drive includes blinks that cross the open-lid cap');

// Measure each beat's spring peak first, then replay the identical gesture with that
// peak on the head's crest. A simultaneous authored root-height change excites both
// followers, even on a head-only gesture. Also align each follower's own overshoot.
const priorSamples = lives.samples, priorBox = sampled.clone();
const findSpring = ([omega, zeta]) => {
  const matches = scalars.filter((s) => s.omega === omega && s.zeta === zeta);
  assert.equal(matches.length, 1, 'unambiguous probe of the live spring');
  return matches[0];
};
const bodyFollow = findSpring(SYNC.bodyFollow), handFollow = findSpring(SYNC.handFollow);
const error = (s) => s.value - s.target;
const { CHANNEL, CHANNEL_SPRINGS } = beatsModule;
const channelPeak = (index) => {
  const spring = findSpring(CHANNEL_SPRINGS[index]);
  return () => Math.abs(spring.value);
};
const drives = [
  ['summoned', 'attention', channelPeak(CHANNEL.lift)],
  ['thinking', 'attention', channelPeak(CHANNEL.nod)],
  ['presenting', 'sources', channelPeak(CHANNEL.mittens)],
  ['no-match', 'no-match', channelPeak(CHANNEL.shrug)],
  ['no-match', 'no-match', channelPeak(CHANNEL.shake)],
  ['goodbye', 'dismissal', channelPeak(CHANNEL.bow)],
  ['selection', 'sources', channelPeak(CHANNEL.nod)],
  ['summoned', 'attention', () => error(bodyFollow)],
  ['summoned', 'attention', () => error(handFollow)],
];
const rates = [15, 30, 60, 120, 240], corners = [[1, 1], [-1, -1], [1, -1], [-1, 1]];
let coincidences = 0, worstPeakRatio = 1;
for (const hz of rates) for (const [index, [beat, pose, readPeak]] of drives.entries()) {
  const dt = 1 / hz, [x, y] = corners[(index + rates.indexOf(hz)) % corners.length];
  const state = input({ panelOpen: pose !== 'dismissal', phase: beat === 'thinking' ? 'requesting' : 'answered',
    pose, count: pose === 'sources' ? 4 : 0 });
  function prepare() {
    p.apply(state, false, true); p.setPointer({ x, y });
    rig.setPose(poseSet[names.indexOf(pose === 'attention' ? 'dismissal' : 'attention')]);
    rig.settle(); p.advance(clock);
  }
  function trigger() {
    rig.setPose(poseSet[names.indexOf(pose)]);
    rig.trigger(beat, x * MOTION.glanceClamp);
  }
  const tick = () => p.advance(clock += 1000 * dt);
  prepare(); trigger();
  let peak = 0, at = 0;
  const frames = Math.ceil(1.5 * hz);
  for (let i = 1; i <= frames; i++) {
    tick(); const value = readPeak();
    if (value > peak) { peak = value; at = i; }
  }
  assert.ok(peak > 1e-4 && at > 0, 'calibration reaches a nonzero peak');
  prepare();
  const crest = SYNC.beat * (Math.ceil((p.time + 4 * SYNC.beat + at * dt) / SYNC.beat - 0.25) + 0.25);
  const start = crest - at * dt;
  while (start - p.time > 1e-9) p.advance(clock += 1000 * Math.min(dt, start - p.time));
  trigger();
  let bodyMin = 0, bodyMax = 0, handMin = 0, handMax = 0;
  for (let i = 1; i <= frames; i++) {
    tick(); observe();
    bodyMin = Math.min(bodyMin, error(bodyFollow)); bodyMax = Math.max(bodyMax, error(bodyFollow));
    handMin = Math.min(handMin, error(handFollow)); handMax = Math.max(handMax, error(handFollow));
    if (i === at) {
      assert.ok(Math.abs(p.time - crest) < 1e-8, 'peak frame coincides with the head float crest');
      const ratio = readPeak() / peak;
      assert.ok(Math.abs(ratio - 1) < 1e-8, `${beat} at ${hz} Hz: ${ratio} of calibrated peak at idle crest`);
      worstPeakRatio = Math.min(worstPeakRatio, ratio); coincidences++;
    }
  }
  assert.ok(bodyMin < -1e-5 && bodyMax > 1e-5 && handMin < -1e-5 && handMax > 1e-5, 'both followers pass their moving targets');
  // Retarget in flight, stall for 30 s, then take one ordinary frame.
  rig.trigger('summoned'); tick(); observe();
  const held = p.time; p.advance(clock += 30000); observe();
  assert.ok(Math.abs(p.time - held - 0.1) < 1e-10, 'stalled frame is capped');
  tick(); observe();
}
assert.equal(coincidences, rates.length * drives.length);
// Change frame length every update and traverse 241 distinct steps, including both endpoints.
const variableFrames = 241;
for (let i = 0; i < variableFrames; i++) {
  if (i % 30 === 0) {
    const [beat, pose] = drives[i / 30];
    rig.setPose(poseSet[names.indexOf(pose)]); rig.trigger(beat, MOTION.glanceClamp);
    const [x, y] = corners[(i / 30) % corners.length]; p.setPointer({ x, y });
  }
  const fraction = (i * 73 % variableFrames) / (variableFrames - 1);
  p.advance(clock += 1000 * (1 / 240 + fraction * (1 / 15 - 1 / 240))); observe();
}

const visibleCards = cardsModule.createCards(new THREE.Group());
const cardTriangles = visibleCards.cards.reduce((sum, card) => sum + (card.geometry.index?.count ?? card.geometry.getAttribute('position').count) / 3, 0);
let cardSupportRadius = 0;
for (const card of visibleCards.cards) for (const scale of [1, CARD_LAYOUT.selectedScale]) {
  card.scale.setScalar(scale); card.updateMatrix();
  const vertices = card.geometry.getAttribute('position');
  for (let i = 0; i < vertices.count; i++) {
    const point = new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(card.matrix);
    cardSupportRadius = Math.max(cardSupportRadius, Math.hypot(point.x, point.z));
  }
}
assert.ok(cardSupportRadius < 0.11755819618701935);

// Pupils on their eye whites (CPU, real meshes). Outside a blink, every pupil stays entirely
// inside its own eye white: each sampled point of the disc lies over the white's footprint and
// in front of its surface, for the idle, thinking, presenting and no-match states across the
// whole gaze range. The whites are domes tilted to follow the visor, so a pupil moved flat
// across one sank behind it; the rig now carries it along the surface (EYE_DOME).
const pupilRadius = rigModule.EYE_DOME.pupilRadius - 0.0001;
const eyeRay = new THREE.Raycaster(), eyeDown = new THREE.Vector3(0, 0, -1), eyeFrom = new THREE.Vector3();
const frontOf = (geometry) => {
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  return (x, y) => { eyeRay.set(eyeFrom.set(x, y, 1), eyeDown); const hit = eyeRay.intersectObject(mesh)[0]; return hit ? hit.point.z : null; };
};
const eyeSurfaces = Object.fromEntries(['L', 'R'].map((side) => {
  const white = frontOf(asset.bindings.get(`APA_eye_${side}`).geometry), disc = frontOf(asset.bindings.get(`APA_pupil_${side}`).geometry);
  const points = [[0, 0, disc(0, 0)]];
  for (let k = 0; k < 24; k++) for (const s of [0.99, 0.6]) {
    const a = (k / 24) * Math.PI * 2, x = s * pupilRadius * Math.cos(a), y = s * pupilRadius * Math.sin(a);
    points.push([x, y, disc(x, y)]);
  }
  assert.ok(points.every((pt) => pt[2] !== null), `pupil ${side} sampled across its disc`);
  return [side, { white, points }];
}));
const pupilMargin = { L: Infinity, R: Infinity };
for (const state of [input({ phase: 'idle', pose: 'idle' }), input({ phase: 'requesting' }), input({ count: 4 }), input({ phase: 'answered', pose: 'no-match' })]) {
  for (const pointer of [null, ...[[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]].map(([x, y]) => ({ x, y }))]) {
    const eyeAsset = await realAsset(), eyeP = presentationModule.createPresentation(eyeAsset);
    eyeP.apply(state, false); if (pointer) eyeP.setPointer(pointer);
    for (let frame = 1, now = 0; frame <= 300; frame++) {
      now += 1000 / 60; eyeP.advance(now);
      if (frame % 10) continue;
      for (const side of ['L', 'R']) {
        if (eyeAsset.bindings.get(`APA_eye_${side}`).scale.y < 1) continue; // a blink
        const at = eyeAsset.bindings.get(`APA_pupil_${side}`).position, { white, points } = eyeSurfaces[side];
        for (const [x, y, z] of points) {
          const surface = white(at.x + x, at.y + y);
          assert.ok(surface !== null, `pupil ${side} stays over its eye white (${at.x.toFixed(4)}, ${at.y.toFixed(4)})`);
          pupilMargin[side] = Math.min(pupilMargin[side], at.z + z - surface);
        }
      }
    }
    eyeP.dispose();
  }
}
assert.ok(pupilMargin.L > 0 && pupilMargin.R > 0, `pupils stay in front of their eye whites (${pupilMargin.L}, ${pupilMargin.R})`);
const round = (value, digits = 4) => +value.toFixed(digits);
const degrees = (value) => round(THREE.MathUtils.radToDeg(value), 2);
const report = { candidate: profile.sha256,
  method: 'rig-enforced identity-centred rotation caps (< pi/2) and per-axis translation limits, eye-scale, curtain and shard bounds, recursive rotational displacement bounds (placedWorldUnits: the 8a8b7d1 padding; exactPerLevelWorldUnits: exact rotated-box extremes per level)',
  assumptions: ['imported scales exactly one; eye scale and curtain height only as the rig writes them', 'the rig eases every summed transform into ENVELOPE before it is written (motion/limit.ts)',
    'arbitrary finite retarget count, beats and spring states', 'card layout, shard bounds and projector exactly cards.ts', 'wrapper applied once'],
  envelope: { knee: limitModule.KNEE, rotationCapsDegrees: Object.fromEntries(Object.entries(caps).filter(([, v]) => v > 0).map(([k, v]) => [k, degrees(v)])),
    lidOpenDegrees: degrees(ENVELOPE.lidOpen), pupilVisible: ENVELOPE.pupilVisible, beamScale: [PROJECTOR.minBeam, PROJECTOR.maxBeam] },
  localMetres: serializeBox(local), placedWorldUnits: serializeBox(world), maxAnglesRadians: caps,
  exactPerLevelWorldUnits: serializeBox(worldExact),
  oldProvedWorldUnits: serializeBox(OLD_PROVED),
  growthWorldUnits: { min: OLD_PROVED.min.clone().sub(world.min).toArray().map((v) => round(v)), max: world.max.clone().sub(OLD_PROVED.max).toArray().map((v) => round(v)) },
  exactPerLevelGrowthWorldUnits: { min: OLD_PROVED.min.clone().sub(worldExact.min).toArray().map((v) => round(v)), max: worldExact.max.clone().sub(OLD_PROVED.max).toArray().map((v) => round(v)) },
  approximateP2NeighbourComparison: { method: 'conservative world AABB angular enclosure versus approximate P2 neighbour angles; not silhouette intersection', eye: view.eye, angularDegrees: angles,
    marginsDegrees: margins(angles), exactPerLevelMarginsDegrees: margins(anglesExact), oldProvedMarginsDegrees: OLD_MARGINS,
    sampledMarginsDegrees: Object.fromEntries(Object.entries(margins(angular(sampled))).map(([k, v]) => [k, round(v, 2)])) },
  discreteSamples: lives.samples, sampledWorldMeshAabbUnion: serializeBox(sampled), sampledInsideOldProved: OLD_PROVED.containsBox(sampled),
  sharedBeatStress: { ratesHz: rates, variableFrames, checkedBindingBoxes: bindingBoxes.size, coincidences, minPeakRatio: worstPeakRatio, additionalSamples: lives.samples - priorSamples,
    originalDriveSamples: priorSamples, originalDriveWorldMeshAabbUnion: serializeBox(priorBox) },
  lowestPointWorldUnits: { sampled: round(sampled.min.y), oldProved: round(OLD_PROVED.min.y), newProved: round(world.min.y), exactPerLevel: round(worldExact.min.y) },
  maxQuaternionLengthError: lives.maxQuaternionError,
  eyeRule: { rule: 'outside a blink each lower lid stays within lidOpen, so at least pupilVisible of each pupil shows; a blink widens the lid cap toward the full lid cap in proportion to the blink',
    continuousVisibleShare: Object.fromEntries(Object.entries(eyeParts).map(([side, part]) => [side, round(part.continuousVisibleShare, 3)])),
    openLowerEdgeMarginMetres: Object.fromEntries(Object.entries(eyeParts).map(([side, part]) => [side, (part.continuousVisibleShare - 1) * part.height])),
    visibleShareAtFullLidCap: Object.fromEntries(Object.entries(eyeParts).map(([side, part]) => [side, round(part.fullLidCapShare, 3)])),
    observedMinVisibleShare: round(lives.minObservedVisibleShare, 3), maxOpenLidDegrees: round(lives.maxOpenLidDegrees, 2),
    sampledPupilFrontMarginMetres: pupilMargin,
    blinkSamples: lives.blinkSamples, blinkSamplesPastLidOpen: lives.blinkSamplesPastLidOpen },
  cards: { maxVisible: visibleCards.cards.length, geometries: new Set([...visibleCards.cards, visibleCards.projector].map((mesh) => mesh.geometry)).size,
    materials: new Set([...visibleCards.cards, visibleCards.projector].map((mesh) => mesh.material)).size, trianglesAtFour: cardTriangles, maxPrimaryDraws: visibleCards.cards.length + 1,
    supportRadiusMetres: cardSupportRadius, trayInnerRadiusMetres: 0.11755819618701935, radialMarginMetres: 0.11755819618701935 - cardSupportRadius },
  imported: { primaryDraws: 21, triangles: profile.triangles, geometries: 21, materials: 7 },
  doesNotProve: ['continuous mesh nonintersection', 'room or wall-light clearance', 'final placement', 'browser draw counts', 'mobile performance', 'appearance acceptance'] };
visibleCards.dispose(); p.dispose(); asset.dispose();
if (process.argv.includes('--write')) writeFileSync(new URL('../../../../design/assistant/robot/integration/scene-implementation/envelope.json', import.meta.url), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));
