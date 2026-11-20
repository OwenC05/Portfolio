import * as THREE from 'three';
import { softCap } from './motion/limit';

/** holo-core from the refinement palette. The robot's own materials stay warm. */
export const HOLO_CORE = '#7FF3FF';

/**
 * Light-shard source markers, in the tray's local frame (APA tray inner radius
 * 117.558 mm). One shard per shown hit: it rises from the tray and fades as the
 * HTML card takes over the motion, then rests as a small marker on the rim.
 */
export const CARD_LAYOUT = {
  radius: 0.088, angles: [-56, -18, 18, 56], baseY: 0.025,
  width: 0.026, height: 0.036, edge: 0.0025, halo: 0.006, rankScale: [1.12, 1, 1, 1],
  restScale: 0.7, lift: 0.006, selectedScale: 1.15,
  rise: { duration: 0.9, height: 0.15, outward: 0.028, stagger: 0.07, fadeIn: 0.12, settle: 0.35 },
  glow: { rest: 0.45, selected: 1.5, flight: 1.8 },
} as const;

/** Additive emissive ring, dashes and a short light curtain just above the tray. */
export const PROJECTOR = {
  y: 0.012, radius: 0.088, band: 0.0045, halo: 0.012, dashRadius: 0.07, dashWidth: 0.0028,
  beamHeight: 0.09, segments: 48, dashes: 3, dashArc: 40, dashSegments: 8,
  /** Curtain rows as fractions of its height, its brightness at the foot, and its ray count. */
  beamRows: [0, 0.1, 0.24, 0.42, 0.66, 1], beamFoot: 0.5, rays: 6,
  /** The curtain's height scale eases into [minBeam, maxBeam]; the rig asks for at most 1.25. */
  minBeam: 0.02, maxBeam: 1.3,
} as const;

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

const linearCore = new THREE.Color(HOLO_CORE);
function tint(white: number, brightness: number, target: number[]) {
  // Vertex colours carry the hue (cyan halo, whiter core); material colour carries brightness.
  target.push(
    (linearCore.r + (1 - linearCore.r) * white) * brightness,
    (linearCore.g + (1 - linearCore.g) * white) * brightness,
    (linearCore.b + (1 - linearCore.b) * white) * brightness,
  );
}

function projectorGeometry() {
  const p = PROJECTOR, positions: number[] = [], colors: number[] = [], index: number[] = [];
  const vertex = (x: number, y: number, z: number, white: number, brightness: number) => {
    positions.push(x, y, z); tint(white, brightness, colors); return positions.length / 3 - 1;
  };
  const ring = (radius: number, y: number, white: number, brightness: number) => {
    const first = positions.length / 3;
    for (let i = 0; i < p.segments; i++) {
      const a = (i / p.segments) * Math.PI * 2;
      vertex(Math.sin(a) * radius, y, Math.cos(a) * radius, white, brightness);
    }
    return first;
  };
  const band = (inner: number, outer: number) => {
    for (let i = 0; i < p.segments; i++) {
      const j = (i + 1) % p.segments;
      index.push(inner + i, outer + i, outer + j, inner + i, outer + j, inner + j);
    }
  };
  // Faint lens inside the ring.
  const centre = vertex(0, 0, 0, 0, 0.05);
  const lens = ring(p.radius - p.halo, 0, 0, 0.16);
  for (let i = 0; i < p.segments; i++) index.push(centre, lens + i, lens + (i + 1) % p.segments);
  // Soft ring: halo, white-hot core, halo.
  const r0 = ring(p.radius - p.halo, 0, 0, 0.16), r1 = ring(p.radius - p.band, 0, 0.45, 1);
  const r2 = ring(p.radius + p.band, 0, 0.45, 1), r3 = ring(p.radius + p.halo, 0, 0, 0);
  band(r0, r1); band(r1, r2); band(r2, r3);
  // Rotating dashes on an inner track: they read as "working" when the projector spins.
  for (let d = 0; d < p.dashes; d++) {
    const start = (d / p.dashes) * Math.PI * 2, arc = THREE.MathUtils.degToRad(p.dashArc), rows: number[] = [];
    for (let i = 0; i <= p.dashSegments; i++) {
      const u = i / p.dashSegments, a = start + arc * u, taper = Math.sin(Math.PI * u);
      for (const [offset, white, brightness] of [[-2, 0, 0], [0, 0.3, 0.85 * taper], [2, 0, 0]] as const) {
        const radius = p.dashRadius + offset * p.dashWidth;
        rows.push(vertex(Math.sin(a) * radius, 0, Math.cos(a) * radius, white, brightness));
      }
    }
    for (let i = 0; i < p.dashSegments; i++) for (let k = 0; k < 2; k++) {
      const a = rows[i * 3 + k], b = rows[i * 3 + k + 1], c = rows[(i + 1) * 3 + k], e = rows[(i + 1) * 3 + k + 1];
      index.push(a, c, e, a, e, b);
    }
  }
  // Light curtain rising from the ring; its height is the mesh's y scale. A cubic falloff over
  // several rows keeps the light at the foot and leaves the upper half nearly clear, and faint
  // rays around the rim break the shell up, so it reads as a beam rather than a frosted solid.
  const ray = (a: number) => 0.55 + 0.45 * (0.5 + 0.5 * Math.cos(a * p.rays)) ** 3;
  let below = -1;
  for (const t of p.beamRows) {
    const fade = (1 - t) ** 3, first = positions.length / 3;
    for (let i = 0; i < p.segments; i++) {
      const a = (i / p.segments) * Math.PI * 2;
      vertex(Math.sin(a) * p.radius, p.beamHeight * t, Math.cos(a) * p.radius, 0.25 * fade, p.beamFoot * fade * ray(a));
    }
    if (below >= 0) band(below, first);
    below = first;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

function shardGeometry() {
  const { width, height, edge, halo } = CARD_LAYOUT, positions: number[] = [], colors: number[] = [], index: number[] = [];
  const rect = (hx: number, hy: number, white: number, brightness: number) => {
    const first = positions.length / 3;
    for (const [x, y] of [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]]) { positions.push(x, y, 0); tint(white, brightness, colors); }
    return first;
  };
  const band = (inner: number, outer: number) => {
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      index.push(inner + i, outer + i, outer + j, inner + i, outer + j, inner + j);
    }
  };
  const fill = rect(width / 2 - edge, height / 2 - edge, 0, 0.22);
  index.push(fill, fill + 1, fill + 2, fill, fill + 2, fill + 3);
  const inner = rect(width / 2 - edge, height / 2 - edge, 0.35, 1);
  const outer = rect(width / 2, height / 2, 0.35, 1);
  const glow = rect(width / 2 + halo, height / 2 + halo, 0, 0);
  band(inner, outer); band(outer, glow);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeBoundingSphere();
  return geometry;
}

function lightMaterial(name: string) {
  const material = new THREE.MeshBasicMaterial({
    color: 0x000000, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: true,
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
  const projectorMaterial = lightMaterial('AssistantTrayProjector');
  const projectorShape = projectorGeometry();
  const projector = new THREE.Mesh(projectorShape, projectorMaterial);
  projector.name = 'AssistantTrayProjector';
  projector.position.y = PROJECTOR.y;
  projector.renderOrder = 1;
  tray.add(projector);
  const shard = shardGeometry();
  const materials = CARD_LAYOUT.angles.map((_, i) => lightMaterial(`AssistantSourceShard${i + 1}`));
  const frame: ShardFrame = { x: 0, y: 0, z: 0, scale: 1, glow: 0 };
  const cards = CARD_LAYOUT.angles.map((_, i) => {
    const mesh = new THREE.Mesh(shard, materials[i]);
    mesh.name = `AssistantSourceMark${i + 1}`;
    mesh.renderOrder = 2;
    mesh.visible = false;
    shardFrame(i, Infinity, 0, frame);
    mesh.position.set(frame.x, frame.y, frame.z);
    mesh.scale.setScalar(frame.scale);
    materials[i].color.setScalar(frame.glow);
    tray.add(mesh);
    return mesh;
  });
  let disposed = false;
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
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const mesh of [...cards, projector]) {
        try { mesh.removeFromParent(); } catch { /* Continue independent releases. */ }
      }
      for (const resource of [shard, projectorShape, ...materials, projectorMaterial]) {
        try { resource.dispose(); } catch { /* Continue independent releases. */ }
      }
    },
  };
}
