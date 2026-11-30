// Compare two source trees on the same clock and inputs. Each loads its own rig and pinned GLB.
// Run: node components/studio/scene/robot/motion/compare-motion.mjs <exported-base> [candidate]
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [base, candidate = '.'] = process.argv.slice(2);
assert.ok(base, 'supply the path to the exported base');
const load = (tree) => import(pathToFileURL(path.resolve(tree, 'components/studio/scene/robot/test-support.mjs')));
const versions = [await load(base), await load(candidate)];
const closed = { panelOpen: false, phase: 'idle', pose: 'idle' };
const open = { phase: 'idle', pose: 'idle' };
const sources = { count: 4 };
const noMatch = { phase: 'answered', pose: 'no-match' };
const cases = [
  ['closed idle', closed], ['Ask idle', open], ['corner gaze', closed],
  ['hop', closed, open], ['think', open, { phase: 'requesting' }], ['present', open, sources],
  ['shrug', open, noMatch], ['shake', noMatch, { ...noMatch, runId: 'next' }],
  ['bow', open, closed], ['nod', sources, { ...sources, selected: 'key-3' }],
];
const frames = 14 * 60;
for (const [name, start, change] of cases) {
  const pair = await Promise.all(versions.map(async ({ realAsset, input, presentationModule }) => {
    const asset = await realAsset(), p = presentationModule.createPresentation(asset);
    p.apply(input(start), false);
    if (name === 'corner gaze') p.setPointer({ x: 1, y: -1 });
    p.advance(0);
    return { asset, p, input };
  }));
  const names = Array.from(pair[0].asset.bindings.keys());
  assert.deepEqual(names, Array.from(pair[1].asset.bindings.keys()));
  let local = 0, world = 0;
  for (let frame = 1; frame <= frames; frame++) {
    for (const { p, input, asset } of pair) {
      if (change && frame === 241) p.apply(input({ ...change, epoch: 2 }), false);
      p.advance(frame * 1000 / 60);
      asset.root.updateMatrixWorld(true);
    }
    for (const binding of names) {
      const [a, b] = pair.map(({ asset }) => asset.bindings.get(binding));
      for (const field of ['position', 'quaternion', 'scale']) {
        const v = a[field].toArray(), w = b[field].toArray();
        for (let k = 0; k < v.length; k++) local = Math.max(local, Math.abs(v[k] - w[k]));
      }
      for (let k = 0; k < 16; k++) world = Math.max(world, Math.abs(a.matrixWorld.elements[k] - b.matrixWorld.elements[k]));
    }
  }
  for (const { p, asset } of pair) { p.dispose(); asset.dispose(); }
  console.log(JSON.stringify({ name, frames, bindings: names.length, maxLocalComponent: local, maxWorldMatrixElement: world }));
  if (!(local <= 1e-6 && world <= 1e-6)) process.exitCode = 1;
}
