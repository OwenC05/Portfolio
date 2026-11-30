import * as THREE from 'three';
import { HOLO_CORE } from './cards';
import { SYNC } from './motion/rig';
import { RobotResources } from './resources';
import type { RobotAsset } from './types';

const CHOSEN_LOOK = Object.freeze({
  variant: 'toon', glow: true, ring: false, eyes: 'amber', hot: false, glints: true, pupils: true,
} as const);
export type ProtoOptions = typeof CHOSEN_LOOK;

export function readProtoOptions(_search: string): ProtoOptions {
  return CHOSEN_LOOK;
}

export interface RobotProto {
  /** `beatTime` is the presentation's motion clock in seconds. */
  update(now: number, head: THREE.Vector3, tray: THREE.Vector3, camera: THREE.Camera, attention: boolean, reducedMotion: boolean, beatTime: number): void;
  dispose(): void;
}

const WARM = new THREE.Color(1, 0.5, 0.16);
const TIP_COLOUR = new THREE.Color(HOLO_CORE);
const UNLIT_DISC = 0x000000;
const DISC_MASK_STOPS = [
  [0, 'rgba(255,255,255,1)'], [0.28, 'rgba(255,255,255,0.55)'],
  [0.6, 'rgba(255,255,255,0.14)'], [1, 'rgba(255,255,255,0)'],
] as const;
const BODY_TIP = new THREE.Vector3(0, -0.159, 0);
const GLOW = {
  idleMin: 0.62, idleRange: 0.38, attention: 1.9, ease: 7, maxStep: 0.1,
  rim: 0.3, halo: 0.16, light: 0.075, centreShare: 0.3,
  diameter: 3.1, attentionGrowth: 0.5, haloBehind: 0.32, lightForward: 0.2, lightDrop: 0.08,
  lightDistance: 1.8, lightDecay: 2,
} as const;
const TIP = { threshold: 0.3, range: 0.7, max: 1.8, visible: 0.01, forward: 0.06, size: 0.2, growth: 0.05, gain: 0.5 } as const;
const OUTLINE_WIDTH = 0.0042;
const OUTLINED = /^APA_(head|body|mitten_[LR]|bookmark_post|bookmark_ribbon)$/;
interface Paint { colour: [number, number, number]; emissive: number; rim: number }
const PAINT: Readonly<Record<string, Paint>> = {
  MAT_APA_porcelain: { colour: [0.74, 0.64, 0.5], emissive: 0.14, rim: 1 },
  MAT_APA_brass: { colour: [0.68, 0.39, 0.12], emissive: 0.16, rim: 0.7 },
  MAT_APA_ink: { colour: [0.03, 0.024, 0.022], emissive: 0, rim: 0 },
  MAT_APA_ribbon: { colour: [0.66, 0.1, 0.08], emissive: 0.12, rim: 0 },
};

function haloTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  for (const [stop, colour] of DISC_MASK_STOPS) gradient.addColorStop(stop, colour);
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

function addRim(material: THREE.MeshToonMaterial, strength: { value: number }, share: number) {
  material.onBeforeCompile = (shader) => {
    shader.uniforms.protoRim = strength;
    shader.uniforms.protoRimColor = { value: WARM };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float protoRim;\nuniform vec3 protoRimColor;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float protoEdge = pow(1.0 - saturate(dot(normalize(normal), normalize(vViewPosition))), 2.6);
        totalEmissiveRadiance += protoRimColor * protoEdge * protoRim * ${share.toFixed(2)};`);
  };
  material.customProgramCacheKey = () => `proto-rim-${share}`;
}

export function createRobotProto(asset: RobotAsset, scene: THREE.Scene, liveLayer: number, _options: ProtoOptions): RobotProto {
  const owned = new RobotResources();
  const added: THREE.Object3D[] = [];
  const originals = new Map<THREE.Mesh, THREE.Material>();
  const tray = asset.bindings.get('APA_tray')!;
  const body = asset.bindings.get('APA_body')!;
  const trayVisible = tray.visible;
  const rim = { value: 0 };
  let disposed = false;

  function attach<T extends THREE.Object3D>(parent: THREE.Object3D, object: T): T {
    owned.own(object);
    added.push(object);
    object.layers.set(liveLayer);
    parent.add(object);
    return object;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    for (const object of added) {
      try { object.removeFromParent(); } catch { /* A listener cannot strand the other nodes. */ }
    }
    added.length = 0;
    // The parser ledger keeps the original materials and all hull geometry alive, even while swapped out.
    originals.forEach((original, mesh) => { mesh.material = original; });
    originals.clear();
    tray.visible = trayVisible;
    owned.dispose();
  }

  try {
    // APA_tray and its imported mesh bounds still supply the rig's screen anchor.
    tray.visible = false;
    const ramp = owned.own(toonRamp());
    const replacements = new Map<THREE.Material, THREE.Material>();
    const outline = owned.own(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.11, 0.06, 0.03), side: THREE.BackSide }));
    outline.name = 'ProtoOutline';
    outline.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${OUTLINE_WIDTH};`);
    };
    for (const mesh of asset.occluders) {
      if (mesh === tray || mesh.parent === tray) continue;
      const source = mesh.material as THREE.MeshStandardMaterial;
      let replacement = replacements.get(source);
      if (!replacement) {
        const paint = PAINT[source.name];
        if (paint) {
          const toon = owned.own(new THREE.MeshToonMaterial({ color: new THREE.Color(...paint.colour), gradientMap: ramp }));
          toon.emissive.copy(toon.color);
          toon.emissiveIntensity = paint.emissive;
          if (paint.rim) addRim(toon, rim, paint.rim);
          replacement = toon;
        } else if (source.name === 'MAT_APA_eye_emit' || source.name === 'MAT_APA_highlight') {
          const eye = owned.own(source.clone());
          if (source.name === 'MAT_APA_eye_emit') {
            eye.color.setRGB(0.3, 0.12, 0.03);
            eye.emissive.setRGB(1, 0.36, 0.05);
            eye.emissiveIntensity = 0.95;
            eye.roughness = 1;
          } else {
            eye.color.setRGB(1, 0.85, 0.6);
            eye.emissive.setRGB(1, 0.8, 0.5);
            eye.emissiveIntensity = 1.6;
          }
          replacement = eye;
        }
        if (replacement) {
          replacement.name = source.name;
          replacements.set(source, replacement);
        }
      }
      if (replacement) {
        originals.set(mesh, source);
        mesh.material = replacement;
      }
      if (OUTLINED.test(mesh.name)) {
        const hull = new THREE.Mesh(mesh.geometry, outline);
        hull.name = 'ProtoOutlineHull';
        attach(mesh, hull);
      }
    }

    const map = owned.own(haloTexture());
    const plane = owned.own(new THREE.PlaneGeometry(1, 1));
    const billboard = (name: string, order: number) => {
      const material = owned.own(new THREE.MeshBasicMaterial({
        map, color: UNLIT_DISC, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: true,
      }));
      const mesh = new THREE.Mesh(plane, material);
      mesh.name = material.name = name;
      mesh.renderOrder = order;
      mesh.frustumCulled = false;
      return attach(scene, mesh);
    };
    const halo = billboard('ProtoRobotHalo', -10);
    // r187 gathers lights by camera mask. The cached room and live robot use separate camera passes.
    const light = new THREE.PointLight(WARM, 0, GLOW.lightDistance, GLOW.lightDecay);
    light.name = 'ProtoRobotGlowLight';
    attach(scene, light);
    const tip = billboard('ProtoHologramTip', 3);
    tip.visible = false;
    const projector = tray.getObjectByName('AssistantTrayProjector') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | undefined;
    const centre = new THREE.Vector3(), toCamera = new THREE.Vector3();
    const clock = { last: NaN, level: 0 };
    return {
      update(now, head, anchor, camera, attention, reducedMotion, beatTime) {
        if (disposed) return;
        const dt = Number.isFinite(clock.last) ? Math.min(Math.max(0, (now - clock.last) / 1000), GLOW.maxStep) : 0;
        clock.last = now;
        if (reducedMotion) clock.level = 0;
        else clock.level += (Number(attention) - clock.level) * (1 - Math.exp(-dt * GLOW.ease));
        const breath = reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin((2 * Math.PI * beatTime) / SYNC.beat);
        const idle = GLOW.idleMin + GLOW.idleRange * breath;
        const amount = idle + (GLOW.attention - idle) * clock.level;
        rim.value = GLOW.rim * amount;
        centre.copy(head).lerp(anchor, GLOW.centreShare);
        toCamera.copy(camera.position).sub(centre).normalize();
        halo.position.copy(centre).addScaledVector(toCamera, -GLOW.haloBehind);
        halo.quaternion.copy(camera.quaternion);
        halo.scale.setScalar(head.distanceTo(anchor) * (GLOW.diameter + GLOW.attentionGrowth * clock.level));
        halo.material.color.copy(WARM).multiplyScalar(GLOW.halo * amount);
        light.position.copy(centre).addScaledVector(toCamera, GLOW.lightForward);
        light.position.y -= GLOW.lightDrop;
        light.intensity = GLOW.light * amount;

        const level = projector?.material.color.r ?? 0;
        const intensity = Math.min(Math.max((level - TIP.threshold) / TIP.range, 0), TIP.max);
        tip.visible = intensity > TIP.visible;
        if (tip.visible) {
          body.localToWorld(tip.position.copy(BODY_TIP));
          toCamera.copy(camera.position).sub(tip.position).normalize();
          tip.position.addScaledVector(toCamera, TIP.forward);
          tip.quaternion.copy(camera.quaternion);
          tip.scale.setScalar(TIP.size + TIP.growth * Math.min(intensity, 1));
          tip.material.color.copy(TIP_COLOUR).multiplyScalar(TIP.gain * intensity);
        }
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
