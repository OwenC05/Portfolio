// Real Three resources/parser; no WebGL context or synthetic cleanup owner.
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { realAsset, cardsModule } from './test-support.mjs';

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

// The owner holds one shared shard geometry, the projector geometry, four shard materials
// (each shard's brightness is its own) and the projector material, on five meshes.
const RESOURCE_FAULTS = ['shardGeometry', 'projectorGeometry', 'material0', 'material1', 'material2', 'material3', 'projectorMaterial'];
for (const fault of ['none', 'card0', 'card1', 'card2', 'card3', 'projector', ...RESOURCE_FAULTS, 'all']) {
  test(`G2 cleanup: card owner completes independent releases once with ${fault} throwing`, () => {
    const tray = new THREE.Group(), owned = cardsModule.createCards(tray);
    const meshes = [...owned.cards, owned.projector];
    const resources = [owned.cards[0].geometry, owned.projector.geometry, ...owned.cards.map((card) => card.material), owned.projector.material];
    assert.equal(new Set(resources).size, RESOURCE_FAULTS.length, 'every owned resource is distinct');
    assert.ok(owned.cards.every((card) => card.geometry === resources[0]), 'shards share one geometry');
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
    assert.ok(parents.every((parent) => parent === null));
    assert.equal(tray.children.length, 0);
  });
}
