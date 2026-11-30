import * as THREE from 'three';
import { softCap } from './motion/limit';

/** holo-core from the refinement palette. The robot's own materials stay warm. */
export const HOLO_CORE = '#FFD696';
const UNLIT_FRAME = 0x000000;

// The presentation still schedules four source frames and records their pose, rank and brightness.
export const CARD_LAYOUT = {
  radius: 0.088, angles: [-56, -18, 18, 56], baseY: 0.025, rankScale: [1.12, 1, 1, 1],
  restScale: 0.7, lift: 0.006, selectedScale: 1.15,
  rise: { duration: 0.9, height: 0.15, outward: 0.028, stagger: 0.07, fadeIn: 0.12, settle: 0.35 },
  glow: { rest: 0.45, selected: 1.5, flight: 1.8 },
} as const;

export const PROJECTOR = { y: 0.012, minBeam: 0.02, maxBeam: 1.3 } as const;

export interface ShardFrame { x: number; y: number; z: number; scale: number; glow: number }

/**
 * The box every shard frame stays in, flight and rest alike, tray-local: radius
 * along the shard's own angle, height and uniform scale. Derived from CARD_LAYOUT.
 */
export function shardBounds(index: number) {
  const rank = CARD_LAYOUT.rankScale[index] ?? 1, { rise } = CARD_LAYOUT;
  return {
    angle: THREE.MathUtils.degToRad(CARD_LAYOUT.angles[index] ?? 0),
    radius: [CARD_LAYOUT.radius, CARD_LAYOUT.radius + rise.outward] as const,
    y: [CARD_LAYOUT.baseY, CARD_LAYOUT.baseY + Math.max(rise.height, CARD_LAYOUT.lift)] as const,
    scale: [rank * Math.min(0.75, CARD_LAYOUT.restScale), rank * Math.max(1, CARD_LAYOUT.restScale * CARD_LAYOUT.selectedScale)] as const,
  };
}

/** shardBounds for each shard, computed once. */
export const SHARD_BOUNDS = CARD_LAYOUT.angles.map((_, i) => shardBounds(i));

// Indexed, not destructured: array destructuring would allocate an iterator per call.
const within = (value: number, range: readonly [number, number]) => (value < range[0] ? range[0] : value > range[1] ? range[1] : value);

function smooth(t: number) {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
}

/**
 * Where shard `index` is, `age` seconds after its hit arrived (negative while it
 * waits its stagger; Infinity once at rest), with selection 0..1. Pure; writes `out`.
 */
export function shardFrame(index: number, age: number, selection: number, out: ShardFrame): ShardFrame {
  const { rise, glow } = CARD_LAYOUT;
  const angle = THREE.MathUtils.degToRad(CARD_LAYOUT.angles[index]);
  const rank = CARD_LAYOUT.rankScale[index] ?? 1;
  const sin = Math.sin(angle), cos = Math.cos(angle);
  if (age >= 0 && age < rise.duration) {
    const t = age / rise.duration, bounds = SHARD_BOUNDS[index];
    const eased = 1 - (1 - t) ** 3;
    const radius = within(CARD_LAYOUT.radius + rise.outward * eased, bounds.radius);
    out.x = radius * sin; out.z = radius * cos;
    out.y = within(CARD_LAYOUT.baseY + rise.height * eased, bounds.y);
    out.scale = within(rank * (1 - 0.25 * t), bounds.scale);
    out.glow = glow.flight * (t < rise.fadeIn ? t / rise.fadeIn : 1 - smooth((t - rise.fadeIn) / (1 - rise.fadeIn)));
    return out;
  }
  const s = Math.min(Math.max(Number.isFinite(selection) ? selection : 0, 0), 1), bounds = SHARD_BOUNDS[index];
  out.x = CARD_LAYOUT.radius * sin; out.z = CARD_LAYOUT.radius * cos;
  out.y = within(CARD_LAYOUT.baseY + s * CARD_LAYOUT.lift, bounds.y);
  out.scale = within(rank * CARD_LAYOUT.restScale * (1 + s * (CARD_LAYOUT.selectedScale - 1)), bounds.scale);
  const arrive = age < 0 ? 0 : age === Infinity ? 1 : smooth((age - rise.duration) / rise.settle);
  out.glow = arrive * (glow.rest + s * (glow.selected - glow.rest));
  return out;
}

// The rig and picker consume Mesh frames, and the motion envelope reads their local bounds.
// A single origin gives the frame finite bounds; the empty index can never submit a triangle.
function frameGeometry() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3));
  geometry.setIndex([]);
  return geometry;
}

function frameMaterial(name: string) {
  const material = new THREE.MeshBasicMaterial({
    visible: false, color: UNLIT_FRAME, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  material.name = name;
  return material;
}

export interface CardsOwner {
  readonly cards: THREE.Mesh[];
  readonly projector: THREE.Mesh;
  /** level and beam are linear HDR multipliers; spin is radians about the tray axis. */
  writeProjector(level: number, beam: number, spin: number): void;
  writeShard(index: number, age: number, selection: number): void;
  dispose(): void;
}

export function createCards(tray: THREE.Object3D): CardsOwner {
  const projectorFrame = frameGeometry(), shard = frameGeometry();
  const projectorMaterial = frameMaterial('AssistantTrayProjector');
  const projector = new THREE.Mesh(projectorFrame, projectorMaterial);
  projector.name = 'AssistantTrayProjector';
  projector.position.y = PROJECTOR.y;

  const materials = CARD_LAYOUT.angles.map((_, i) => frameMaterial(`AssistantSourceShard${i + 1}`));
  const frame: ShardFrame = { x: 0, y: 0, z: 0, scale: 1, glow: 0 };
  const cards = CARD_LAYOUT.angles.map((_, i) => {
    const mesh = new THREE.Mesh(shard, materials[i]);
    mesh.name = `AssistantSourceMark${i + 1}`;
    mesh.visible = false;
    shardFrame(i, Infinity, 0, frame);
    mesh.position.set(frame.x, frame.y, frame.z);
    mesh.scale.setScalar(frame.scale);
    materials[i].color.setScalar(frame.glow);
    return mesh;
  });
  let disposed = false;
  const nodes = [projector, ...cards];
  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const node of nodes) {
      try { node.removeFromParent(); } catch { /* Continue independent releases. */ }
      try { node.dispose(); } catch { /* r187 nodes have a separate disposal event. */ }
    }
    for (const resource of [projectorFrame, shard, ...materials, projectorMaterial]) {
      try { resource.dispose(); } catch { /* Continue independent releases. */ }
    }
  }
  try {
    tray.add(...nodes);
  } catch (error) {
    dispose();
    throw error;
  }
  return {
    cards, projector,
    writeProjector(level, beam, spin) {
      const l = Number.isFinite(level) ? Math.max(level, 0) : 0;
      projectorMaterial.color.setScalar(l);
      const b = Number.isFinite(beam) ? beam : 0;
      projector.scale.set(1, PROJECTOR.minBeam + softCap(Math.max(b - PROJECTOR.minBeam, 0), PROJECTOR.maxBeam - PROJECTOR.minBeam), 1);
      projector.rotation.y = Number.isFinite(spin) ? spin % (Math.PI * 2) : 0;
    },
    writeShard(index, age, selection) {
      const mesh = cards[index];
      if (!mesh) return;
      shardFrame(index, age, selection, frame);
      mesh.position.set(frame.x, frame.y, frame.z);
      mesh.scale.setScalar(frame.scale);
      materials[index].color.setScalar(frame.glow);
    },
    dispose,
  };
}
