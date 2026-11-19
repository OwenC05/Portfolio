// Measures how far the spring/idle/beat motion leaves the enclosure that
// components/studio/scene/robot/verify-envelope.mjs proves for the old
// non-overshooting slerp model. It runs that test's own scenario driver with its
// two motion assertions turned into counters, then adds 20 s of idle life and
// beats per state at the four pointer extremes. Diagnostic only: sampled, not a proof.
//
//   node design/studio-refinement/build-v01/motion/envelope-excess.mjs
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const robot = new URL('../../../../components/studio/scene/robot/', import.meta.url);
const three = pathToFileURL(createRequire(fileURLToPath(robot)).resolve('three')).href.replace(/three\.cjs$/, 'three.module.js');
const DONE = '__envelope_excess_done__';
let source = readFileSync(new URL('verify-envelope.mjs', robot), 'utf8');
const patch = (from, to) => {
  if (!source.includes(from)) throw new Error(`verify-envelope.mjs changed; cannot find: ${from}`);
  source = source.replace(from, to);
};
patch("from './test-support.mjs'", `from '${new URL('test-support.mjs', robot).href}'`);
patch("from 'three';", `from '${three}';`);
patch('let samples = 0, maxQuaternionError = 0;', 'let samples = 0, maxQuaternionError = 0, outside = 0; const observed = {};');
patch("assert.ok(world.containsBox(box), 'implemented retarget trajectory must remain inside continuous enclosure');", 'if (!world.containsBox(box)) outside++;');
patch('assert.ok(angle <= maxAngles[binding.name] + 1e-6);', 'observed[binding.name] = Math.max(observed[binding.name] ?? 0, angle);');
patch('// Independent all-combinations eye vertical separation', `
const chainSamples = samples, chainOutside = outside;
for (const [pose, count, phase] of [['idle', 0, 'idle'], ['attention', 0, 'requesting'], ['sources', 4, 'retrieved'], ['no-match', 0, 'retrieved']]) {
  for (const [x, y] of [[-1, 1], [1, -1], [1, 1], [-1, -1]]) {
    p.apply(input({ count, pose, phase, selected: count ? 'key-3' : null, panelOpen: pose !== 'idle', epoch: ++epoch }), false);
    p.setPointer({ x, y });
    for (let i = 0; i < 1200; i++) { clock += 1000 / 60; p.advance(clock); if (i % 3 === 0) observe(); }
  }
}
const angular = (box) => {
  const azimuth = [];
  for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) azimuth.push(THREE.MathUtils.radToDeg(Math.atan2(x - eye.x, eye.z - z)));
  const near = Math.hypot(eye.x - THREE.MathUtils.clamp(eye.x, box.min.x, box.max.x), eye.z - THREE.MathUtils.clamp(eye.z, box.min.z, box.max.z));
  return { azimuth: [Math.min(...azimuth), Math.max(...azimuth)], elevation: [THREE.MathUtils.radToDeg(Math.atan2(box.min.y - eye.y, near)), THREE.MathUtils.radToDeg(Math.atan2(box.max.y - eye.y, near))] };
};
const margins = (a) => ({ typeforge: +(a.azimuth[0] - 16.96).toFixed(2), wallLights: +(7.88 - a.elevation[1]).toFixed(2), speaker: +(a.elevation[0] + 7.42).toFixed(2) });
const degrees = (radians) => +THREE.MathUtils.radToDeg(radians).toFixed(2);
globalThis.${DONE} = {
  samples, interruptionChain: { samples: chainSamples, outsideProvedWorldBox: chainOutside }, outsideProvedWorldBox: outside,
  bindingsOverProvedCap: Object.fromEntries(Object.entries(observed).filter(([name, angle]) => angle > maxAngles[name] + 1e-6)
    .map(([name, angle]) => [name, { provedCapDeg: degrees(maxAngles[name]), observedDeg: degrees(angle) }])),
  provedWorld: serializeBox(world), sampledWorld: serializeBox(sampled),
  sampledBeyondProved: { min: world.min.clone().sub(sampled.min).toArray().map((v) => +Math.max(0, v).toFixed(4)), max: sampled.max.clone().sub(world.max).toArray().map((v) => +Math.max(0, v).toFixed(4)) },
  p2NeighbourMarginsDeg: { provedBox: margins(angles), sampledBox: margins(angular(sampled)) },
};
p.dispose(); asset.dispose();
throw new Error('${DONE}');
// Independent all-combinations eye vertical separation`);

const file = join(tmpdir(), `envelope-excess-${process.pid}.mjs`);
writeFileSync(file, source);
try {
  await import(pathToFileURL(file).href);
} catch (error) {
  if (error?.message !== DONE) throw error;
  console.log(JSON.stringify(globalThis[DONE], null, 2));
} finally {
  rmSync(file, { force: true });
}
