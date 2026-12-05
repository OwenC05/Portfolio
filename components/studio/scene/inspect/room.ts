import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import type { PipelineFrame } from '../render/pipeline';
import type { StudioModel } from '../types';
import type { InspectProjection } from '@/lib/studio-contract';
import { createBlueprintFaces } from '../screens/blueprint';
import { projectInspectRoom } from './anchors';

const vertex = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

// Work in display luminance: lit seams and the lettering have edges even on a flat surface.
// A second difference in depth finds dark silhouettes without outlining sloping flat surfaces.
const drawing = /* glsl */`
uniform sampler2D photo;
uniform sampler2D depthMap;
uniform vec2 stepUv;
uniform vec2 cssSize;
varying vec2 vUv;
vec2 sampleRoom(vec2 offset) {
  vec2 uv = vUv + offset * stepUv;
  vec3 c = texture2D(photo, uv).rgb;
  float y = dot(c, vec3(.2126, .7152, .0722));
  return vec2(pow(y / (.32 + y), .62), texture2D(depthMap, uv).r);
}
void main() {
  vec2 centre = sampleRoom(vec2(0.0));
  vec2 left = sampleRoom(vec2(-1., 0.)), right = sampleRoom(vec2(1., 0.));
  vec2 up = sampleRoom(vec2(0., 1.)), down = sampleRoom(vec2(0., -1.));
  vec2 gradient = vec2(right.x - left.x, up.x - down.x);
  float depthChange = abs(left.y + right.y - 2. * centre.y) + abs(up.y + down.y - 2. * centre.y);
  float contour = smoothstep(.018, .31, depthChange / max(.0001, 1. - centre.y));
  float ink = max(smoothstep(.025, .38, length(gradient)), .68 * contour);
  vec3 paper = vec3(1., .92, .79) * max(.012, centre.x * .32 - .027);
  // Leave the light fixtures dark inside the contour, including the five wall triangles.
  vec3 radiance = texture2D(photo, vUv).rgb;
  float emitter = max(max(radiance.r, radiance.g), radiance.b);
  paper *= 1. - .93 * smoothstep(.75, 1., emitter);
  vec3 colour = 1. - (1. - paper) * (1. - vec3(1., .77, .51) * ink * .93);
  vec2 pixel = vec2(vUv.x, 1. - vUv.y) * cssSize;
  vec2 grid = 1. - smoothstep(vec2(.25), vec2(1.1), mod(pixel, 24.));
  colour = mix(colour, vec3(1., .725, .408), .055 * max(grid.x, grid.y));
  gl_FragColor = vec4(pow(colour, vec3(2.2)), 0.);
}`;

// Devices on the direct path can still keep a basic RGBA8 room and its depth.
// Restore them first, then render the normal live layer into the canvas.
const directComposite = /* glsl */`
uniform sampler2D photo;
uniform sampler2D ink;
uniform sampler2D depthMap;
uniform float amount;
varying vec2 vUv;
void main() {
  gl_FragColor = vec4(texture2D(photo, vUv).rgb, 1.);
  #include <tonemapping_fragment>
  gl_FragColor.rgb = mix(gl_FragColor.rgb, texture2D(ink, vUv).rgb, amount);
  #include <colorspace_fragment>
  gl_FragDepth = texture2D(depthMap, vUv).r;
}`;

export class InspectRoom {
  mix = 0;
  draws = 0;
  private from = 0;
  private to = 0;
  private start: number | null = null;
  private valid = false;
  private directValid = false;
  private readonly quad = new FullScreenQuad();
  private readonly inkPass = new THREE.ShaderMaterial({
    vertexShader: vertex, fragmentShader: drawing, depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: {
      photo: { value: null }, depthMap: { value: null }, stepUv: { value: new THREE.Vector2() }, cssSize: { value: new THREE.Vector2() },
    },
  });
  private ink: THREE.WebGLRenderTarget | null = null;
  private room: THREE.WebGLRenderTarget | null = null;
  private directPass: THREE.ShaderMaterial | null = null;

  private readonly faces: ReturnType<typeof createBlueprintFaces>;
  private projection: InspectProjection | null = null;

  constructor(private readonly durationMs: number, host: HTMLElement, private readonly model: StudioModel, wake: () => void) {
    this.faces = createBlueprintFaces(host, model.targets, wake);
  }

  project(camera: THREE.PerspectiveCamera, width: number, height: number, publish: (value: InspectProjection) => void) {
    if (this.projection?.width === width && this.projection.height === height) return;
    this.projection = projectInspectRoom(this.model, camera, width, height);
    publish(this.projection);
  }

  get moving() { return this.mix !== this.to; }

  setActive(active: boolean, instant: boolean) {
    this.faces.show(active);
    if (!active) this.projection = null;
    const target = active ? 1 : 0;
    if (target !== this.to || instant) {
      this.from = this.mix;
      this.to = target;
      this.start = null;
      if (instant) this.mix = target;
    }
  }

  advance(now: number) {
    if (!this.moving) return;
    this.start ??= now;
    const duration = this.durationMs * Math.abs(this.to - this.from);
    const t = Math.min(1, Math.max(0, (now - this.start) / duration));
    this.mix = t === 1 ? this.to : this.from + (this.to - this.from) * t * t * (3 - 2 * t);
  }

  invalidate() { this.valid = this.directValid = false; }

  texture(renderer: THREE.WebGLRenderer, source: THREE.WebGLRenderTarget) {
    if (!this.ink) this.ink = new THREE.WebGLRenderTarget(1, 1, {
      type: source.texture.type, depthBuffer: false, generateMipmaps: false,
    });
    if (this.valid && this.ink.width === source.width && this.ink.height === source.height) return this.ink.texture;
    this.ink.setSize(source.width, source.height);
    const dpr = renderer.getPixelRatio();
    const u = this.inkPass.uniforms;
    u.photo.value = source.texture;
    u.depthMap.value = source.depthTexture;
    u.stepUv.value.set(.85 * dpr / source.width, .85 * dpr / source.height);
    u.cssSize.value.set(source.width / dpr, source.height / dpr);
    this.quad.material = this.inkPass;
    renderer.setRenderTarget(this.ink);
    this.quad.render(renderer);
    this.valid = true;
    this.draws++;
    return this.ink.texture;
  }

  renderDirect(renderer: THREE.WebGLRenderer, frame: PipelineFrame, width: number, height: number) {
    if (!this.room) {
      this.room = new THREE.WebGLRenderTarget(1, 1, { depthTexture: new THREE.DepthTexture(1, 1), generateMipmaps: false });
      this.directPass = new THREE.ShaderMaterial({
        vertexShader: vertex, fragmentShader: directComposite, depthFunc: THREE.AlwaysDepth,
        uniforms: { photo: { value: this.room.texture }, depthMap: { value: this.room.depthTexture }, ink: { value: null }, amount: { value: 0 } },
      });
    }
    const room = this.room;
    const { camera, scene } = frame;
    const mask = camera.layers.mask, clear = renderer.autoClear, background = scene.background;
    try {
      if (frame.roomDirty || !this.directValid || room.width !== width || room.height !== height) {
        room.setSize(width, height);
        camera.layers.set(0);
        renderer.autoClear = true;
        renderer.setRenderTarget(room);
        renderer.render(scene, camera);
        this.directValid = true;
        this.valid = false;
      }
      const pass = this.directPass!;
      pass.uniforms.ink.value = this.texture(renderer, room);
      pass.uniforms.amount.value = this.mix;
      this.quad.material = pass;
      renderer.setRenderTarget(null);
      renderer.autoClear = true;
      this.quad.render(renderer);
      renderer.autoClear = false;
      scene.background = null;
      camera.layers.set(1);
      renderer.render(scene, camera);
    } finally {
      scene.background = background;
      camera.layers.mask = mask;
      renderer.autoClear = clear;
    }
  }

  dispose() {
    this.faces.dispose();
    this.ink?.dispose();
    this.room?.depthTexture?.dispose();
    this.room?.dispose();
    this.directPass?.dispose();
    this.inkPass.dispose();
    this.quad.dispose();
  }
}
