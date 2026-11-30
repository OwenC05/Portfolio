// Real Three resources/parser; no WebGL context or synthetic cleanup owner.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import ts from 'typescript';
import { realAsset, cardsModule, rigModule, resources, loadTs } from './test-support.mjs';

// Only the gradient canvas is stubbed. The GLB, material swaps, layers and Three resources are real.
function lookModule(three = THREE, ledger = resources, search = '') {
  const document = { createElement() { return { getContext() { return {
    createRadialGradient() { return { addColorStop() {} }; }, fillRect() {},
  }; } }; } };
  return loadTs('./look.ts', { three, './cards': cardsModule, './motion/rig': rigModule, './resources': ledger }, { document, window: { location: { search } } });
}

function outlineHulls(asset) {
  const hulls = [];
  asset.root.traverse((node) => { if (node.name.startsWith('RobotOutlineHull_')) hulls.push(node); });
  return hulls;
}

test('one robot look ignores the location and every former switch', async () => {
  const asset = await realAsset(), scene = new THREE.Scene();
  for (const search of ['', '?robot=current&glow=0&ring=1&eyes=cream&hot=1&face=display&motion=current', '?robot=soft&glints=0']) {
    const look = lookModule(THREE, resources, search);
    assert.deepEqual(Object.keys(look), ['createRobotLook']);
    const effect = look.createRobotLook(asset, scene, 2);
    assert.ok(asset.bindings.get('APA_head').material.isMeshToonMaterial);
    assert.equal(asset.bindings.get('APA_tray').visible, false);
    for (const side of ['L', 'R']) {
      const eye = asset.bindings.get('APA_eye_' + side).material;
      assert.deepEqual(eye.emissive.toArray(), [1, 0.36, 0.05]);
      assert.equal(eye.emissiveIntensity, 0.95);
      assert.equal(asset.bindings.get('APA_highlight_' + side).visible, true);
      assert.equal(asset.bindings.get('APA_pupil_' + side).visible, true);
    }
    assert.deepEqual(scene.children.map((node) => node.name), ['RobotHalo', 'RobotGlowLight', 'HologramTip']);
    const hulls = outlineHulls(asset);
    assert.equal(hulls.length, 6);
    assert.equal(new Set(hulls.map((hull) => hull.name)).size, 6);
    for (const hull of hulls) assert.equal(hull.name, 'RobotOutlineHull_' + hull.parent.name);
    effect.dispose();
  }
  asset.dispose();
});

test('live-only look follows the head beat, eases attention, and holds a fixed reduced-motion level', async () => {
  let allocations = 0;
  const three = { ...THREE };
  for (const key of ['Color', 'Vector2', 'Vector3', 'Quaternion', 'Matrix4', 'Mesh', 'PointLight', 'Texture', 'PlaneGeometry']) {
    three[key] = class extends THREE[key] { constructor(...args) { super(...args); allocations++; } };
  }
  const asset = await realAsset(), scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const tray = asset.bindings.get('APA_tray'), cards = cardsModule.createCards(tray);
  const look = lookModule(three), liveLayer = 3;
  const effect = look.createRobotLook(asset, scene, liveLayer);
  const halo = scene.getObjectByName('RobotHalo'), light = scene.getObjectByName('RobotGlowLight');
  const tip = scene.getObjectByName('HologramTip'), hulls = outlineHulls(asset);
  assert.equal(hulls.length, 6);
  for (const hull of hulls) assert.equal(hull.geometry, hull.parent.geometry, 'hulls borrow the imported geometry');
  // r187 collects a light if the camera sees its layer. Lights do not filter individual receiver meshes.
  for (const obj of [...hulls, halo, tip, light]) {
    assert.equal(obj.layers.mask, 1 << liveLayer);
    camera.layers.set(0); assert.equal(obj.layers.test(camera.layers), false);
    camera.layers.set(liveLayer); assert.equal(obj.layers.test(camera.layers), true);
    camera.layers.enable(0); assert.equal(obj.layers.test(camera.layers), true, 'a combined camera also collects the live light');
  }
  const head = new THREE.Vector3(0.1, 1, 0.4), anchor = new THREE.Vector3(0.2, 0.2, 0.3);
  camera.position.set(1, 2, 3);
  const shader = { uniforms: {}, fragmentShader: '#include <common>\n#include <emissivemap_fragment>' };
  const porcelain = asset.bindings.get('APA_head').material;
  assert.ok(porcelain.isMeshToonMaterial);
  assert.equal(porcelain.gradientMap.magFilter, THREE.NearestFilter);
  assert.deepEqual(Array.from(porcelain.gradientMap.image.data), [95, 95, 95, 255, 165, 165, 165, 255, 235, 235, 235, 255]);
  assert.deepEqual(porcelain.color.toArray(), [0.74, 0.64, 0.5]);
  assert.deepEqual(asset.bindings.get('APA_eye_L').material.emissive.toArray(), [1, 0.36, 0.05]);
  porcelain.onBeforeCompile(shader);
  assert.match(shader.fragmentShader, /totalEmissiveRadiance \+= rimColor \* edge \* rim/);
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-10, `${a} != ${b}`);
  const before = allocations, beat = rigModule.SYNC.beat;
  let now = 500;
  const frame = (t, attention, reduced, amount) => {
    effect.update(now, head, anchor, camera, attention, reduced, t);
    close(light.intensity, 0.075 * amount);
    close(halo.material.color.r, 0.16 * amount);
    close(shader.uniforms.rim.value, 0.3 * amount);
    now += 40;
  };
  for (let cycle = 0; cycle < 3; cycle++) {
    for (const [fraction, amount] of [[0, 0.81], [0.25, 1], [0.5, 0.81], [0.75, 0.62]]) {
      frame((cycle + fraction) * beat, false, false, amount);
    }
  }
  const first = 1 - Math.exp(-0.04 * 7);
  frame(beat / 4, true, false, 1 + 0.9 * first);
  frame(beat / 4, false, false, 1 + 0.9 * first * (1 - first));
  for (let i = 0; i < 40; i++) frame(i / 7, i % 2 === 0, true, 0.81);
  cards.writeProjector(0.16, 0, 0); frame(0, false, false, 0.81); assert.equal(tip.visible, false);
  cards.writeProjector(2, 1, 0); frame(0, false, false, 0.81); assert.equal(tip.visible, true);
  const body = asset.bindings.get('APA_body');
  const expected = body.localToWorld(new THREE.Vector3(0, -0.159, 0));
  expected.addScaledVector(camera.position.clone().sub(expected).normalize(), 0.06);
  close(tip.position.distanceTo(expected), 0);
  for (let i = 0; i < 1000; i++) effect.update(now + i, head, anchor, camera, Boolean(i % 2), false, i / 60);
  assert.equal(allocations, before, 'no Three constructors in the idle, attention, Ask or reduced-motion updates');
  effect.dispose(); cards.dispose(); asset.dispose();
});

test('the per-frame look has no object, collection, closure or iterator allocations', () => {
  let inspected = false;
  loadTs('./look.ts', { three: THREE, './cards': cardsModule, './motion/rig': rigModule, './resources': resources }, {}, (source) => {
    const file = ts.createSourceFile('look.ts', source, ts.ScriptTarget.Latest, true);
    function inspect(node) {
      if (ts.isMethodDeclaration(node) && node.name.getText(file) === 'update') {
        inspected = true;
        function visit(child) {
          const allocates = ts.isNewExpression(child) || ts.isArrayLiteralExpression(child) || ts.isObjectLiteralExpression(child)
            || ts.isArrowFunction(child) || ts.isFunctionExpression(child) || ts.isForOfStatement(child) || ts.isSpreadElement(child)
            || (ts.isCallExpression(child) && ts.isPropertyAccessExpression(child.expression)
              && ['clone', 'toArray', 'map', 'filter', 'slice', 'concat', 'from'].includes(child.expression.name.text));
          assert.equal(allocates, false, child.getText(file));
          ts.forEachChild(child, visit);
        }
        visit(node.body);
      } else ts.forEachChild(node, inspect);
    }
    inspect(file);
    return source;
  });
  assert.ok(inspected);
});

function countsFor(values) {
  const counts = new Map();
  for (const value of values) if (!counts.has(value)) {
    counts.set(value, 0);
    value.addEventListener('dispose', () => counts.set(value, counts.get(value) + 1));
  }
  return counts;
}

test('G2 cleanup: root detach failure still drains every imported identity once', async () => {
  const asset = await realAsset();
  new THREE.Group().add(asset.root);
  const counts = countsFor(asset.occluders.flatMap((mesh) => [mesh.geometry, mesh.material]));
  let detached = 0;
  const fault = () => { detached++; throw new Error('root detach failure'); };
  asset.root.addEventListener('removed', fault);
  assert.throws(() => asset.dispose(), /root detach failure/);
  const firstObserved = [...counts.values()];
  asset.dispose(); asset.dispose();
  assert.equal(detached, 1); assert.equal(asset.root.parent, null);
  const observed = [...counts.values()];
  // Release the private fixture if the candidate failed the assertion contract.
  asset.root.removeEventListener('removed', fault); asset.dispose();
  assert.equal(counts.size, 28);
  assert.deepEqual(firstObserved, Array(28).fill(1));
  assert.deepEqual(observed, Array(28).fill(1));
});

// The projector frame and four shared shard frames each have finite point bounds and no faces.
const RESOURCE_FAULTS = ['shardGeometry', 'projectorGeometry', 'material0', 'material1', 'material2', 'material3', 'projectorMaterial'];
for (const fault of ['none', 'card0', 'card1', 'card2', 'card3', 'projector', ...RESOURCE_FAULTS, 'all']) {
  test(`G2 cleanup: card owner completes independent releases once with ${fault} throwing`, () => {
    const tray = new THREE.Group(), owned = cardsModule.createCards(tray);
    const meshes = [...owned.cards, owned.projector];
    const resources = [owned.cards[0].geometry, owned.projector.geometry, ...owned.cards.map((card) => card.material), owned.projector.material];
    assert.equal(new Set(resources).size, RESOURCE_FAULTS.length, 'every owned resource is distinct');
    assert.ok(owned.cards.every((mesh) => mesh.geometry === resources[0]));
    for (const mesh of meshes) {
      assert.equal(mesh.material.visible, false);
      assert.deepEqual([...mesh.geometry.getAttribute('position').array], [0, 0, 0]);
      assert.equal(mesh.geometry.index.count, 0);
    }
    const nodeDisposals = countsFor(meshes);
    const counts = countsFor(resources), detachCounts = meshes.map(() => 0);
    const throwers = [];
    meshes.forEach((mesh, i) => {
      const name = i < 4 ? `card${i}` : 'projector';
      const callback = () => { detachCounts[i]++; if (fault === name || fault === 'all') throw new Error(`detach ${name}`); };
      mesh.addEventListener('removed', callback); throwers.push([mesh, 'removed', callback]);
    });
    resources.forEach((resource, i) => {
      if (fault !== RESOURCE_FAULTS[i] && fault !== 'all') return;
      const callback = () => { throw new Error(`dispose ${RESOURCE_FAULTS[i]}`); };
      resource.addEventListener('dispose', callback); throwers.push([resource, 'dispose', callback]);
    });
    let error;
    try { owned.dispose(); owned.dispose(); owned.dispose(); } catch (caught) { error = caught; }
    const observed = [...counts.values()], parents = meshes.map((mesh) => mesh.parent);
    // Fixture recovery is outside the candidate owner and after observations.
    for (const [target, event, callback] of throwers) target.removeEventListener(event, callback);
    meshes.forEach((mesh) => mesh.removeFromParent());
    for (const resource of resources) if (counts.get(resource) === 0) resource.dispose();
    assert.equal(error, undefined);
    assert.deepEqual(observed, RESOURCE_FAULTS.map(() => 1));
    assert.deepEqual(detachCounts, [1, 1, 1, 1, 1]);
    assert.deepEqual([...nodeDisposals.values()], [1, 1, 1, 1, 1]);
    assert.ok(parents.every((parent) => parent === null));
    assert.equal(tray.children.length, 0);
  });
}

test('look teardown restores the GLB and independently releases every owned identity through faults and remounts', async () => {
  const asset = await realAsset(), scene = new THREE.Scene(), tray = asset.bindings.get('APA_tray');
  const cards = cardsModule.createCards(tray), look = lookModule();
  const originals = new Map(asset.occluders.map((mesh) => [mesh, mesh.material]));
  const imported = countsFor([...originals.values(), ...asset.occluders.map((mesh) => mesh.geometry)]);
  const frameResources = countsFor([cards.projector.geometry, cards.cards[0].geometry, cards.projector.material, ...cards.cards.map((card) => card.material)]);
  const faults = ['none', ...Array.from({ length: 9 }, (_, i) => 'remove' + i),
    ...Array.from({ length: 21 }, (_, i) => 'dispose' + i), 'all'];
  let prior = new Set();
  for (const fault of faults) {
    const effect = look.createRobotLook(asset, scene, 2);
    const hulls = outlineHulls(asset);
    const [halo, light, tip] = scene.children;
    assert.ok(halo.isMesh && light.isPointLight && tip.isMesh);
    const nodes = [...hulls, halo, light, tip];
    const paints = new Set([...originals].filter(([mesh, original]) => mesh.material !== original).map(([mesh]) => mesh.material));
    const ramp = asset.bindings.get('APA_head').material.gradientMap;
    assert.equal(paints.size, 6, 'four toon paints and two private lamp-eye materials');
    assert.equal(tray.visible, false);
    assert.equal(hulls.length, 6);
    assert.equal(halo.geometry, tip.geometry); assert.equal(halo.material.map, tip.material.map);
    const resources = [...paints, hulls[0].material, halo.material, tip.material, ramp, halo.material.map, halo.geometry];
    const all = [...nodes, ...resources];
    assert.equal(new Set(all).size, 21, 'nine nodes and twelve graphics resources');
    assert.ok(all.every((value) => !prior.has(value) && !imported.has(value) && !frameResources.has(value)));
    prior = new Set(all);
    const disposals = countsFor(all), removes = new Map(), listeners = [];
    const watch = (obj, event, key, count) => {
      const cb = () => {
        if (count) removes.set(obj, 1 + (removes.get(obj) ?? 0));
        if (fault === key || fault === 'all') throw new Error(key);
      };
      obj.addEventListener(event, cb); listeners.push([obj, event, cb]);
    };
    nodes.forEach((obj, j) => watch(obj, 'removed', 'remove' + j, true));
    all.forEach((obj, j) => watch(obj, 'dispose', 'dispose' + j, false));
    effect.dispose(); effect.dispose();
    for (const [obj, event, cb] of listeners) obj.removeEventListener(event, cb);
    assert.deepEqual([...disposals.values()], Array(21).fill(1), fault);
    assert.ok(nodes.every((obj) => obj.parent === null && removes.get(obj) === 1), fault);
    assert.ok([...originals].every(([mesh, original]) => mesh.material === original), fault);
    assert.ok([...imported.values(), ...frameResources.values()].every((n) => n === 0), fault);
    assert.equal(scene.children.length, 0); assert.equal(tray.visible, true);
  }
  cards.dispose(); asset.dispose(); asset.dispose();
  assert.deepEqual([...imported.values()], Array(28).fill(1));
  assert.deepEqual([...frameResources.values()], Array(7).fill(1));
});

test('an attachment failure rolls back the partial look and the same asset can mount again', async () => {
  const counts = new Map();
  class RecordingOwner extends resources.RobotResources {
    own(value) {
      assert.equal(counts.has(value), false);
      counts.set(value, 0); value.addEventListener('dispose', () => counts.set(value, counts.get(value) + 1));
      return super.own(value);
    }
  }
  const asset = await realAsset(), scene = new THREE.Scene(), tray = asset.bindings.get('APA_tray');
  const original = asset.occluders.map((mesh) => mesh.material);
  const look = lookModule(THREE, { RobotResources: RecordingOwner });
  const fail = ({ child }) => { if (child.name === 'HologramTip') throw new Error('lost while attaching tip'); };
  scene.addEventListener('childadded', fail);
  assert.throws(() => look.createRobotLook(asset, scene, 3), /lost while attaching tip/);
  assert.equal(counts.size, 21); assert.ok([...counts.values()].every((n) => n === 1));
  assert.equal(scene.children.length, 0); assert.equal(tray.visible, true);
  assert.ok(asset.occluders.every((mesh, i) => mesh.material === original[i]));
  scene.removeEventListener('childadded', fail);
  const fresh = look.createRobotLook(asset, scene, 3);
  fresh.update(0, new THREE.Vector3(), new THREE.Vector3(), new THREE.Camera(), false, false, 0);
  assert.equal(scene.getObjectByName('HologramTip').visible, false, 'a bare asset has no active projector');
  fresh.dispose(); fresh.dispose(); asset.dispose();
  assert.equal(counts.size, 42); assert.ok([...counts.values()].every((n) => n === 1));
});
