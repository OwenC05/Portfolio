// SCRATCH PROTOTYPE (direction round 2). Not production code: no tests, no budgets, URL-driven.
// Restyles the loaded apprentice after validation, adds a warm "come and ask" glow and takes
// the tray ring away. With no flags it shows the direction Owen picked on 29 Nov 2026.
//   ?robot=toon|soft|current   surface treatment (default toon)
//   ?glow=1|0                  halo + rim light (default on)
//   ?ring=0|1                  the brass tray ring under the robot (default off)
//   ?motion=sync|current       the shared-beat idle or the shipped one (read in motion/rig.ts)
//   ?eyes=cream|amber          eye colour (defaults: cream for current, amber otherwise)
//   ?hot=1                     hold the hover/attention level (for stills)
// The shipped robot, for comparison: ?robot=current&glow=0&ring=1&motion=current
import * as THREE from 'three';
import { SYNC, protoFlags } from './motion/rig';
import type { RobotAsset } from './types';

export interface ProtoOptions { variant: 'current' | 'soft' | 'toon'; glow: boolean; ring: boolean; eyes: 'cream' | 'amber'; hot: boolean; glints: boolean; pupils: boolean }

export function readProtoOptions(search: string): ProtoOptions {
  const q = new URLSearchParams(search);
  const variant = (['current', 'soft', 'toon'].includes(q.get('robot') ?? '') ? q.get('robot') : 'toon') as ProtoOptions['variant'];
  return {
    variant,
    glow: q.get('glow') !== '0',
    ring: q.get('ring') === '1',
    eyes: (q.get('eyes') ?? (variant === 'current' ? 'cream' : 'amber')) as ProtoOptions['eyes'],
    hot: q.get('hot') === '1',
    glints: q.get('glints') !== '0' && q.get('face') !== 'display',
    pupils: q.get('face') !== 'display',
  };
}

export interface RobotProto {
  /** Per frame: follows the robot, breathes the glow, eases the hover level. `beatTime` is the motion clock in seconds. */
  update(now: number, head: THREE.Vector3, tray: THREE.Vector3, camera: THREE.Camera, attention: boolean, reducedMotion: boolean, beatTime: number): void;
  dispose(): void;
}

const WARM = new THREE.Color(1.0, 0.5, 0.16);
/** holo-core, as in cards.ts. Cyan belongs to the open Ask hologram only. */
const HOLO = new THREE.Color('#7FF3FF');
/** The point of the body, in APA_body's own space: where the hologram starts now that the ring is gone. */
const BODY_TIP = new THREE.Vector3(0, -0.159, 0);
/** Points measured by the motion trace, per node, in the node's own space. */
const TRACE_POINTS: readonly (readonly [string, number, number, number])[] = [
  ['APA_head', 0, 0, 0], ['APA_head', 0, 0.124, 0],
  ['APA_body', 0, 0, 0], ['APA_body', 0, -0.159, 0],
  ['APA_mitten_L', 0, 0, 0], ['APA_mitten_L', 0, -0.074, 0],
  ['APA_mitten_R', 0, 0, 0], ['APA_mitten_R', 0, -0.074, 0],
  ['APA_bookmark_ribbon', 0.042, 0.002, -0.001],
];

function haloTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(255,255,255,1)');
  gradient.addColorStop(0.28, 'rgba(255,255,255,0.55)');
  gradient.addColorStop(0.6, 'rgba(255,255,255,0.14)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

function toonRamp() {
  const data = new Uint8Array([95, 95, 95, 255, 165, 165, 165, 255, 235, 235, 235, 255]);
  const texture = new THREE.DataTexture(data, 3, 1, THREE.RGBAFormat);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createRobotProto(asset: RobotAsset, scene: THREE.Scene, liveLayer: number, options: ProtoOptions): RobotProto {
  const owned: Array<{ dispose(): void }> = [];
  const hulls: THREE.Mesh[] = [];
  const added: THREE.Object3D[] = [];
  const rim = { strength: { value: 0 }, color: { value: WARM.clone() } };
  const meshes = asset.occluders;
  const byName = (name: string) => meshes.filter((mesh) => (mesh.material as THREE.Material).name === name);
  const each = (name: string, apply: (material: THREE.MeshStandardMaterial) => void) => {
    const seen = new Set<THREE.Material>();
    for (const mesh of byName(name)) {
      const material = mesh.material as THREE.MeshStandardMaterial;
      if (!seen.has(material)) { seen.add(material); apply(material); }
    }
  };
  /** A view-dependent warm edge on the silhouette, shared by every body material. */
  const addRim = (material: THREE.Material, share = 1) => {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.protoRim = rim.strength;
      shader.uniforms.protoRimColor = rim.color;
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float protoRim;\nuniform vec3 protoRimColor;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float protoEdge = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.6);
          totalEmissiveRadiance += protoRimColor * protoEdge * protoRim * ${share.toFixed(2)};`);
    };
    material.customProgramCacheKey = () => `proto-rim-${share}`;
    material.needsUpdate = true;
  };

  // The ring goes first, so the restyles below never see it. Its node stays: the rig holds it at
  // rest as the hologram's anchor. The tray's own lights (projector ring, source shards) go too.
  const tray = asset.bindings.get('APA_tray');
  let projector: THREE.MeshBasicMaterial | null = null;
  if (tray) {
    const found = tray.getObjectByName('AssistantTrayProjector') as THREE.Mesh | undefined;
    projector = found ? (found.material as THREE.MeshBasicMaterial) : null;
  }
  if (!options.ring && tray) {
    const hidden = new THREE.MeshBasicMaterial({ visible: false });
    hidden.name = 'ProtoHidden';
    owned.push(hidden);
    tray.traverse((node) => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      if (mesh.name.startsWith('APA_tray')) mesh.material = hidden;
      else (mesh.material as THREE.Material).visible = false;
    });
  }

  if (options.variant === 'soft') {
    // A matte, painted toy: no gloss, no mirror metal, a warm floor under the shadows.
    each('MAT_APA_porcelain', (m) => { m.color.setRGB(0.72, 0.62, 0.49); m.roughness = 0.95; m.emissive.setRGB(0.8, 0.62, 0.44); m.emissiveIntensity = 0.1; if (options.glow) addRim(m); });
    each('MAT_APA_brass', (m) => { m.color.setRGB(0.66, 0.38, 0.12); m.metalness = 0.05; m.roughness = 0.7; m.emissive.setRGB(0.7, 0.4, 0.12); m.emissiveIntensity = 0.12; if (options.glow) addRim(m, 0.7); });
    each('MAT_APA_tray_emit', (m) => { m.color.setRGB(0.66, 0.38, 0.12); m.metalness = 0.05; m.roughness = 0.75; });
    each('MAT_APA_ink', (m) => { m.color.setRGB(0.028, 0.022, 0.02); m.roughness = 1; });
    each('MAT_APA_ribbon', (m) => { m.color.setRGB(0.62, 0.09, 0.07); m.roughness = 0.9; m.emissive.setRGB(0.62, 0.09, 0.07); m.emissiveIntensity = 0.12; });
  } else if (options.variant === 'toon') {
    const ramp = toonRamp();
    owned.push(ramp);
    const swap = (name: string, colour: [number, number, number], emissive = 0) => {
      const material = new THREE.MeshToonMaterial({ color: new THREE.Color(...colour), gradientMap: ramp });
      material.name = name;
      material.emissive.setRGB(...colour);
      material.emissiveIntensity = emissive;
      owned.push(material);
      if (options.glow && (name === 'MAT_APA_porcelain' || name === 'MAT_APA_brass')) addRim(material, name === 'MAT_APA_brass' ? 0.7 : 1);
      for (const mesh of byName(name)) mesh.material = material;
    };
    swap('MAT_APA_porcelain', [0.74, 0.64, 0.5], 0.14);
    swap('MAT_APA_brass', [0.68, 0.39, 0.12], 0.16);
    swap('MAT_APA_ink', [0.03, 0.024, 0.022]);
    swap('MAT_APA_ribbon', [0.66, 0.1, 0.08], 0.12);
    const outline = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.11, 0.06, 0.03), side: THREE.BackSide });
    outline.name = 'ProtoOutline';
    outline.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', ['#include <begin_vertex>', 'transformed += normalize(normal) * 0.0042;'].join(String.fromCharCode(10)));
    };
    owned.push(outline);
    const outlined = options.ring ? /^APA_(head|body|mitten_[LR]|tray|bookmark_post|bookmark_ribbon)$/ : /^APA_(head|body|mitten_[LR]|bookmark_post|bookmark_ribbon)$/;
    for (const mesh of meshes) {
      if (!outlined.test(mesh.name)) continue;
      const hull = new THREE.Mesh(mesh.geometry, outline);
      hull.name = 'ProtoOutlineHull';
      mesh.add(hull);
      hulls.push(hull);
    }
  }

  if (options.eyes === 'amber') {
    // Lamp eyes: the face reads as a display, and the eyes are the first warm light on it.
    each('MAT_APA_eye_emit', (m) => { m.color.setRGB(0.3, 0.12, 0.03); m.emissive.setRGB(1, 0.36, 0.05); m.emissiveIntensity = 0.95; m.roughness = 1; });
    each('MAT_APA_highlight', (m) => { m.color.setRGB(1, 0.85, 0.6); m.emissive.setRGB(1, 0.8, 0.5); m.emissiveIntensity = 1.6; });
  }
  if (!options.glints) for (const mesh of meshes) if (mesh.name.startsWith('APA_highlight')) mesh.visible = false;
  if (!options.pupils) for (const mesh of meshes) if (mesh.name.startsWith('APA_pupil')) mesh.visible = false;

  /** A camera-facing soft disc on the robot's own layer; additive, so it only ever adds light. */
  let disc: { map: THREE.Texture; geometry: THREE.PlaneGeometry } | null = null;
  const billboard = (name: string, renderOrder: number) => {
    if (!disc) { disc = { map: haloTexture(), geometry: new THREE.PlaneGeometry(1, 1) }; owned.push(disc.map, disc.geometry); }
    const material = new THREE.MeshBasicMaterial({ map: disc.map, color: 0x000000, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: true });
    material.name = name;
    const mesh = new THREE.Mesh(disc.geometry, material);
    mesh.name = name;
    mesh.layers.set(liveLayer);
    mesh.renderOrder = renderOrder;
    mesh.frustumCulled = false;
    scene.add(mesh);
    owned.push(material);
    added.push(mesh);
    return { mesh, material };
  };

  let halo: ReturnType<typeof billboard> | null = null;
  let light: THREE.PointLight | null = null;
  let trayEmit: THREE.MeshStandardMaterial | null = null;
  if (options.glow) {
    halo = billboard('ProtoRobotHalo', -10);
    // Lights only the live layer, so the cached room never has to redraw as it breathes.
    light = new THREE.PointLight(WARM, 0, 1.8, 2);
    light.name = 'ProtoRobotGlowLight';
    light.layers.set(liveLayer);
    scene.add(light);
    added.push(light);
    each('MAT_APA_tray_emit', (m) => { trayEmit = m; m.emissive.copy(WARM); });
  }
  // With the ring gone the hologram starts at the tip of the body: a cyan light there, only while Ask is open.
  const body = asset.bindings.get('APA_body');
  const tipGlow = !options.ring && body && projector ? billboard('ProtoHologramTip', 3) : null;

  const traced = TRACE_POINTS.map(([name, x, y, z]) => ({ node: asset.bindings.get(name), at: new THREE.Vector3(x, y, z) }));
  const spot = new THREE.Vector3();

  const onBeat = protoFlags().sync;
  let level = options.hot ? 1 : 0;
  let last = 0;
  const toCamera = new THREE.Vector3();
  const centre = new THREE.Vector3();
  const tip = new THREE.Vector3();
  return {
    update(now, head, tray, camera, attention, reducedMotion, beatTime) {
      const dt = last ? Math.min((now - last) / 1000, 0.1) : 0;
      last = now;
      const target = options.hot || attention ? 1 : 0;
      level += (target - level) * (reducedMotion ? 1 : 1 - Math.exp(-dt * 7));
      // One breath per idle beat, brightest as the head tops out, so the glow keeps time with the
      // body (see SYNC). The shipped motion keeps its own 4.2 s breath. Still under reduced motion.
      const breath = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(onBeat ? (Math.PI * 2 * beatTime) / SYNC.beat : (now / 1000) * ((Math.PI * 2) / 4.2));
      const idle = 0.62 + 0.38 * breath;
      const amount = idle + (1.9 - idle) * level;
      rim.strength.value = options.glow ? 0.3 * amount : 0;
      // Head to the old tray anchor is still the robot's measure; without the ring the robot ends higher up.
      centre.copy(head).lerp(tray, options.ring ? 0.42 : 0.3);
      toCamera.copy(camera.position).sub(centre).normalize();
      if (halo) {
        const height = head.distanceTo(tray);
        halo.mesh.position.copy(centre).addScaledVector(toCamera, -0.32);
        halo.mesh.quaternion.copy(camera.quaternion);
        halo.mesh.scale.setScalar(height * ((options.ring ? 3.5 : 3.1) + 0.5 * level));
        halo.material.color.copy(WARM).multiplyScalar(0.16 * amount);
      }
      if (light) {
        if (options.ring) light.position.copy(tray).addScaledVector(toCamera.copy(camera.position).sub(tray).normalize(), 0.18);
        else light.position.copy(centre).addScaledVector(toCamera, 0.2);
        light.position.y += options.ring ? 0.05 : -0.08;
        light.intensity = 0.075 * amount;
      }
      if (trayEmit) (trayEmit as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 * amount;
      if (tipGlow && body && projector) {
        // The rig still writes the projector's brightness (closed 0.16, open 0.4, thinking 1 with a
        // pulse, presenting 2). Nothing cyan shows until Ask is open.
        const cyan = Math.min(Math.max((projector.color.r - 0.3) / 0.7, 0), 1.8);
        tipGlow.mesh.visible = cyan > 0.01;
        if (tipGlow.mesh.visible) {
          body.updateWorldMatrix(true, false);
          tip.copy(BODY_TIP).applyMatrix4(body.matrixWorld);
          toCamera.copy(camera.position).sub(tip).normalize();
          tipGlow.mesh.position.copy(tip).addScaledVector(toCamera, 0.06);
          tipGlow.mesh.quaternion.copy(camera.quaternion);
          tipGlow.mesh.scale.setScalar(0.2 + 0.05 * Math.min(cyan, 1));
          tipGlow.material.color.copy(HOLO).multiplyScalar(0.5 * cyan);
        }
      }
      // Measurement only: set window.__protoTrace = [] and each frame appends [ms, x, y, z, ...] for
      // TRACE_POINTS in world units (1 world unit is 500 mm).
      const sink = (window as unknown as { __protoTrace?: number[][] }).__protoTrace;
      if (sink) {
        asset.root.updateMatrixWorld(true);
        const row = [now];
        for (const { node, at } of traced) {
          if (node) spot.copy(at).applyMatrix4(node.matrixWorld); else spot.set(NaN, NaN, NaN);
          row.push(spot.x, spot.y, spot.z);
        }
        sink.push(row);
      }
    },
    dispose() {
      hulls.forEach((hull) => hull.removeFromParent());
      added.forEach((object) => object.removeFromParent());
      for (const item of owned) { try { item.dispose(); } catch { /* scratch */ } }
    },
  };
}
