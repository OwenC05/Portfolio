import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

type XYZ = readonly [number, number, number];

/** One ownership ledger also covers failures halfway through scene construction. */
export class SceneResources {
  readonly geometries = new Set<THREE.BufferGeometry>();
  readonly materials = new Set<THREE.Material>();
  readonly textures = new Set<THREE.Texture>();
  readonly instances = new Set<THREE.InstancedMesh>();

  geometry<T extends THREE.BufferGeometry>(value: T): T {
    this.geometries.add(value);
    return value;
  }

  material<T extends THREE.Material>(value: T): T {
    this.materials.add(value);
    return value;
  }

  texture<T extends THREE.Texture>(value: T): T {
    this.textures.add(value);
    return value;
  }

  dispose() {
    let firstError: unknown;
    let failed = false;
    const release = <T extends { dispose(): void }>(entries: Set<T>) => {
      const owned = Array.from(entries);
      entries.clear();
      owned.forEach((value) => {
        try { value.dispose(); } catch (error) {
          if (!failed) firstError = error;
          failed = true;
        }
      });
    };
    release(this.instances);
    release(this.geometries);
    release(this.materials);
    release(this.textures);
    // Preserve error evidence after all independent resources have had their release attempt.
    if (failed) throw firstError;
  }
}

export function makePrimitives(resources: SceneResources) {
  const box = resources.geometry(new THREE.BoxGeometry(1, 1, 1));
  const rounded = resources.geometry(new RoundedBoxGeometry(1, 1, 1, 2, 0.07));
  const cylinder = resources.geometry(new THREE.CylinderGeometry(1, 1, 1, 24));
  const sphere = resources.geometry(new THREE.SphereGeometry(1, 16, 10));
  const torus = resources.geometry(new THREE.TorusGeometry(1, 0.09, 8, 32));
  const plane = resources.geometry(new THREE.PlaneGeometry(1, 1));
  const orientation = new THREE.Vector3(0, 1, 0);

  function roundedBox(size: XYZ, radius: number) {
    return resources.geometry(new RoundedBoxGeometry(...size, 2, radius));
  }

  function mesh(
    parent: THREE.Object3D,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    position: XYZ,
    scale: XYZ,
    rotation: XYZ = [0, 0, 0],
    shadow = true,
  ) {
    const item = new THREE.Mesh(geometry, material);
    item.position.set(...position);
    item.scale.set(...scale);
    item.rotation.set(...rotation);
    item.castShadow = shadow;
    item.receiveShadow = true;
    parent.add(item);
    return item;
  }

  function rod(parent: THREE.Object3D, material: THREE.Material, from: XYZ, to: XYZ, radius = 0.025) {
    const start = new THREE.Vector3(...from);
    const end = new THREE.Vector3(...to);
    const delta = end.sub(start);
    const item = mesh(parent, cylinder, material, [0, 0, 0], [radius, delta.length(), radius]);
    item.position.copy(start).addScaledVector(delta, 0.5);
    item.quaternion.setFromUnitVectors(orientation, delta.normalize());
    return item;
  }

  return { box, rounded, roundedBox, cylinder, sphere, torus, plane, mesh, rod };
}

/** Differently sized rounded boxes can share a draw by baking their static vertex data once. */
function mergeRoundedBoxes(batch: THREE.Mesh[], resources: SceneResources) {
  const count = batch.reduce((sum, mesh) => sum + mesh.geometry.attributes.position.count, 0);
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const uvs = new Float32Array(count * 2);
  const normalMatrix = new THREE.Matrix3();
  let offset = 0;
  for (const mesh of batch) {
    const { position, normal, uv } = mesh.geometry.attributes;
    positions.set(position.clone().applyMatrix4(mesh.matrixWorld).array, offset * 3);
    normals.set(normal.clone().applyNormalMatrix(normalMatrix.getNormalMatrix(mesh.matrixWorld)).array, offset * 3);
    uvs.set(uv.array, offset * 2);
    offset += position.count;
  }
  return resources.geometry(new THREE.BufferGeometry())
    .setAttribute('position', new THREE.BufferAttribute(positions, 3))
    .setAttribute('normal', new THREE.BufferAttribute(normals, 3))
    .setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
}

/** Bake static meshes into material/geometry batches, including repeated keys and rack parts. */
export function instanceStaticMeshes(scene: THREE.Scene, resources: SceneResources) {
  scene.updateMatrixWorld(true);
  const batches = new Map<string, THREE.Mesh[]>();
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.userData.interactive || Array.isArray(object.material)) return;
    const geometry = object.geometry;
    const shape = geometry instanceof RoundedBoxGeometry && !geometry.index ? 'rounded-box' : geometry.uuid;
    const key = `${shape}:${object.material.uuid}:${object.castShadow}:${object.receiveShadow}`;
    const batch = batches.get(key) ?? [];
    batch.push(object);
    batches.set(key, batch);
  });
  batches.forEach((batch) => {
    if (batch.length < 2) return;
    const first = batch[0];
    let combined: THREE.Mesh;
    if (batch.every((item) => item.geometry === first.geometry)) {
      const instanced = new THREE.InstancedMesh(first.geometry, first.material, batch.length);
      batch.forEach((item, index) => instanced.setMatrixAt(index, item.matrixWorld));
      instanced.instanceMatrix.needsUpdate = true;
      instanced.computeBoundingSphere();
      resources.instances.add(instanced);
      combined = instanced;
    } else {
      combined = new THREE.Mesh(mergeRoundedBoxes(batch, resources), first.material);
    }
    combined.castShadow = first.castShadow;
    combined.receiveShadow = first.receiveShadow;
    batch.forEach((item) => item.removeFromParent());
    scene.add(combined);
  });
}
