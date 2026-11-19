import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const bytes = readFileSync(new URL('../../../../public/studio/assistant-apprentice-v03.glb', import.meta.url));
export const profile = JSON.parse(readFileSync(new URL('./runtime-profile.json', import.meta.url)));
export function loadTs(file, modules, globals = {}, transform = (source) => source) {
  const code = ts.transpileModule(transform(readFileSync(new URL(file, import.meta.url), 'utf8')), {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, require(name) { assert.ok(name in modules, `Unexpected import ${name}`); return modules[name]; },
    AbortController, DOMException, crypto, ...globals }, { filename: file });
  return exports;
}
export const resources = loadTs('./resources.ts', { three: THREE });
export const limitModule = loadTs('./motion/limit.ts', {});
export const cardsModule = loadTs('./cards.ts', { three: THREE, './motion/limit': limitModule });
export const springModule = loadTs('./motion/spring.ts', { three: THREE });
export const noiseModule = loadTs('./motion/noise.ts', {});
export const beatsModule = loadTs('./motion/beats.ts', {});
export const rigModule = loadTs('./motion/rig.ts', { three: THREE, './beats': beatsModule, './limit': limitModule, './noise': noiseModule, './spring': springModule });
export const presentationModules = { three: THREE, './runtime-profile.json': profile, './cards': cardsModule, './motion/beats': beatsModule, './motion/rig': rigModule };
export const presentationModule = loadTs('./presentation.ts', presentationModules);
/** Every authored pose as the presentation hands it to the rig: one transform per moving binding. */
export const poseSet = Object.values(profile.poses).map((nodes) => profile.bindings.filter((binding) => binding.moving).map((binding) => ({
  position: new THREE.Vector3().fromArray(nodes[binding.name].translation), rotation: new THREE.Quaternion().fromArray(nodes[binding.name].rotationXyzw).normalize(),
})));
/**
 * The real presentation over a recording rig: which pose it targets, which beats it fires and
 * when it settles, read exactly, with no spring maths in the way. `rig.time` is the rig clock.
 */
export function recordingPresentation() {
  const log = { poses: [], beats: [], settles: 0, states: [], pointer: [] };
  let names = [];
  const poseName = (transforms) => Object.keys(profile.poses).find((name) => names.every((binding, i) => {
    const trs = profile.poses[name][binding];
    // Component-wise: angleTo goes through acos, which is too coarse near identity.
    return transforms[i].position.distanceTo(new THREE.Vector3().fromArray(trs.translation)) < 1e-12
      && Math.abs(Math.abs(transforms[i].rotation.dot(new THREE.Quaternion().fromArray(trs.rotationXyzw).normalize())) - 1) < 1e-12;
  })) ?? 'unknown';
  const rig = {
    time: 0,
    // Records changes of target; re-targeting the same pose (apply, then settle) is one entry.
    setPose(transforms) { const name = poseName(transforms); if (log.poses.at(-1) !== name) log.poses.push(name); },
    setState(state) { log.states.push(state); },
    trigger(beat, gain) { log.beats.push(beat === 'selection' ? [beat, gain] : beat); },
    launchShard() {}, restShard() {}, setSelection() {},
    setPointer(x, y, active) { log.pointer.push([x, y, active]); },
    advance(dt) { rig.time += dt; },
    settle() { log.settles++; },
    readAnchors() {}, dispose() {},
  };
  const rigStub = { MOTION: rigModule.MOTION, createRig(asset, owner, movingNames) { names = movingNames; return rig; } };
  const presenter = loadTs('./presentation.ts', { ...presentationModules, './motion/rig': rigStub });
  return { presenter, log, rig };
}
export function loaderModule(globals = {}, transform, Loader = GLTFLoader) {
  return loadTs('./load-robot.ts', { three: THREE, 'three/addons/loaders/GLTFLoader.js': { GLTFLoader: Loader }, './runtime-profile.json': profile, './resources': resources }, {
    fetch: async () => ({ ok: true, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }), ...globals,
  }, transform);
}
export async function realAsset() { return loaderModule().loadRobot(new AbortController().signal); }
export function input({ count = 0, phase = count ? 'retrieved' : 'requesting', pose = count ? 'sources' : 'attention', runId = 'run-a', selected = null, epoch = 1, panelOpen = true, revision = 1, attentionRequested = false } = {}) {
  const hits = Object.freeze(Array.from({ length: count }, (_, i) => Object.freeze({ key: `key-${i}`, rank: i + 1, hit: Object.freeze({}) })));
  return Object.freeze({ panelOpen, presentationEpoch: epoch, attentionRequested,
    snapshot: Object.freeze({ run: Object.freeze({ runId, revision, phase, hits, selectedKey: selected }), count, pose,
      tray: count ? 'hits' : pose === 'no-match' ? 'empty' : ['error', 'cancelled', 'idle'].includes(phase) ? 'hidden' : 'waiting',
      result: count ? 'sources' : pose === 'no-match' ? 'no-match' : 'pending' }) });
}
