import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { LOOK } from './look';

/** Static room geometry. Everything the room builder creates stays on this default layer. */
export const ROOM_LAYER = 0;
/** Per-frame content drawn over the cached room: the robot, its contact shadow, 3D hologram pieces. */
export const LIVE_LAYER = 1;
/** Lights and the picking camera see both layers. */
export const ALL_LAYERS_MASK = (1 << ROOM_LAYER) | (1 << LIVE_LAYER);

export type RenderPath = 'post' | 'direct';

/** World-space contact shadow: centre on the surface (y is the surface height), radius and strength. */
export interface ContactShadowState { x: number; y: number; z: number; radius: number; strength: number }

export interface PipelineFrame {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The cached room must be redrawn: camera pose, field of view, size, room styling or shadows changed. */
  roomDirty: boolean;
  /** Room brightness multiplier, 1 = undimmed. The live layer is never dimmed on the post path. */
  dim: number;
  contact: ContactShadowState | null;
}

export interface RenderPipeline {
  readonly path: RenderPath;
  /** Why the direct path is in use ('' while the post chain runs). */
  readonly fallback: string;
  /** Room cache redraws since creation; stays 0 on the direct path. */
  readonly roomRenders: number;
  setSize(width: number, height: number, dpr: number): void;
  /**
   * Renders one frame. Errors from scene passes propagate so the caller can drop an optional
   * attachment; failures of post-only passes switch to the direct path within the call.
   */
  render(frame: PipelineFrame): void;
  dispose(): void;
}

/** A failure inside a post-only pass: the room itself rendered, so the direct path can take over. */
class PostFailure extends Error {
  constructor(readonly stage: string) {
    super(`Studio post-processing failed at ${stage}`);
  }
}

const FULLSCREEN_VERTEX = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const COPY_FRAGMENT = /* glsl */`
uniform sampler2D tColor;
uniform sampler2D tDepth;
varying vec2 vUv;
void main() {
  gl_FragColor = texture2D(tColor, vUv);
  gl_FragDepth = texture2D(tDepth, vUv).r;
}`;

// Restores the cached room's colour and depth, dimmed, with the robot's contact shadow
// reconstructed from that depth so it lies on whatever surface is underneath.
const COMPOSITE_FRAGMENT = /* glsl */`
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform float dim;
uniform mat4 viewInverse;
uniform mat4 projectionInverse;
uniform vec4 contact;
uniform vec2 contactShape;
varying vec2 vUv;
void main() {
  vec4 room = texture2D(tColor, vUv);
  float depth = texture2D(tDepth, vUv).r;
  float shade = 1.0;
  if (contactShape.x > 0.0) {
    vec4 view = projectionInverse * vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
    vec3 world = (viewInverse * vec4(view.xyz / view.w, 1.0)).xyz;
    vec3 normal = cross(dFdx(world), dFdy(world));
    float facing = abs(normal.y) / max(length(normal), 1e-6);
    float reach = 1.0 - smoothstep(0.0, 1.0, length(world.xz - contact.xz) / contact.w);
    float onSurface = 1.0 - smoothstep(contactShape.y * 0.5, contactShape.y, abs(world.y - contact.y));
    shade = 1.0 - contactShape.x * reach * reach * onSurface * smoothstep(0.7, 0.95, facing) * step(depth, 0.99999);
  }
  gl_FragColor = vec4(room.rgb * dim * shade, room.a);
  gl_FragDepth = depth;
}`;

const BLOOM_COMMON = /* glsl */`
uniform sampler2D tInput;
uniform vec2 texel;
varying vec2 vUv;
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 tap(vec2 offset) { return min(texture2D(tInput, vUv + offset * texel).rgb, vec3(64.0)); }
`;

// Threshold with a soft knee (brightest channel, linear HDR) and a Karis-weighted 4x4 average,
// so single bright pixels do not sparkle as the robot moves.
const PREFILTER_FRAGMENT = BLOOM_COMMON + /* glsl */`
uniform vec2 curve;
void main() {
  vec3 a = tap(vec2(-1.0, -1.0));
  vec3 b = tap(vec2(1.0, -1.0));
  vec3 c = tap(vec2(-1.0, 1.0));
  vec3 d = tap(vec2(1.0, 1.0));
  float wa = 1.0 / (1.0 + luma(a));
  float wb = 1.0 / (1.0 + luma(b));
  float wc = 1.0 / (1.0 + luma(c));
  float wd = 1.0 / (1.0 + luma(d));
  vec3 color = max((a * wa + b * wb + c * wc + d * wd) / (wa + wb + wc + wd), vec3(0.0));
  float brightness = max(color.r, max(color.g, color.b));
  float soft = clamp(brightness - curve.x + curve.y, 0.0, 2.0 * curve.y);
  soft = soft * soft / (4.0 * curve.y + 1e-5);
  float contribution = max(soft, brightness - curve.x) / max(brightness, 1e-5);
  gl_FragColor = vec4(color * contribution, 1.0);
}`;

// Dual-filter downsample.
const DOWN_FRAGMENT = BLOOM_COMMON + /* glsl */`
void main() {
  vec3 sum = tap(vec2(0.0)) * 4.0;
  sum += tap(vec2(-1.0, -1.0));
  sum += tap(vec2(1.0, 1.0));
  sum += tap(vec2(1.0, -1.0));
  sum += tap(vec2(-1.0, 1.0));
  gl_FragColor = vec4(sum / 8.0, 1.0);
}`;

// Dual-filter tent upsample of the coarser level, added to this level's downsample.
const UP_FRAGMENT = BLOOM_COMMON + /* glsl */`
uniform sampler2D tFine;
uniform float radius;
void main() {
  vec3 sum = tap(vec2(-1.0, 0.0)) + tap(vec2(1.0, 0.0)) + tap(vec2(0.0, -1.0)) + tap(vec2(0.0, 1.0));
  sum += (tap(vec2(-0.5, -0.5)) + tap(vec2(0.5, -0.5)) + tap(vec2(-0.5, 0.5)) + tap(vec2(0.5, 0.5))) * 2.0;
  gl_FragColor = vec4(texture2D(tFine, vUv).rgb + sum / 12.0 * radius, 1.0);
}`;

// Bloom, vignette, filmic curve and sRGB output come from the renderer's own chunks, so the
// tone mapping and colour space match the direct path exactly. Alpha 0 marks display-referred
// pixels (see markDisplays), which skip the curve as they do on the direct path. Grain is static.
const GRADE_FRAGMENT = /* glsl */`
uniform sampler2D tScene;
uniform sampler2D tBloom;
uniform float bloomStrength;
uniform vec3 vignette;
uniform float aspect;
uniform float grain;
varying vec2 vUv;
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
void main() {
  vec4 scene = texture2D(tScene, vUv);
  vec3 color = scene.rgb + texture2D(tBloom, vUv).rgb * bloomStrength;
  vec2 offset = (vUv - 0.5) * vec2(aspect, 1.0);
  float distanceFromCentre = length(offset) / length(vec2(aspect, 1.0) * 0.5);
  color *= 1.0 - vignette.x * smoothstep(vignette.y, vignette.y + vignette.z, distanceFromCentre);
  gl_FragColor = vec4(max(color, vec3(0.0)), 1.0);
  vec3 display = min(gl_FragColor.rgb, vec3(1.0));
  #include <tonemapping_fragment>
  gl_FragColor.rgb = mix(display, gl_FragColor.rgb, clamp(scene.a, 0.0, 1.0));
  #include <colorspace_fragment>
  gl_FragColor.rgb += (hash(gl_FragCoord.xy) - 0.5) * grain;
}`;

function passMaterial(fragmentShader: string, uniforms: Record<string, THREE.IUniform>, overrides: Partial<THREE.ShaderMaterialParameters> = {}) {
  return new THREE.ShaderMaterial({
    vertexShader: FULLSCREEN_VERTEX, fragmentShader, uniforms,
    depthTest: false, depthWrite: false, toneMapped: false, ...overrides,
  });
}

function hdrTarget(samples: number, withDepth: boolean) {
  return new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType, format: THREE.RGBAFormat, samples,
    minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    depthBuffer: withDepth, stencilBuffer: false,
    depthTexture: withDepth ? new THREE.DepthTexture(1, 1) : null,
  });
}

/** Decides whether the post chain can run, before allocating anything. Empty string means yes. */
function unsupportedReason(renderer: THREE.WebGLRenderer) {
  const extensions = renderer.extensions as THREE.WebGLExtensions | undefined;
  const capabilities = renderer.capabilities as THREE.WebGLCapabilities | undefined;
  if (!extensions?.has || !capabilities) return 'unsupported';
  if (!extensions.has('EXT_color_buffer_float') && !extensions.has('EXT_color_buffer_half_float')) return 'no-half-float';
  if (Math.min(LOOK.samples, capabilities.maxSamples ?? 0) < 2) return 'no-msaa';
  return '';
}

/**
 * The room renders into a cached HDR target (MSAA, half float, depth texture) only when it
 * changes. Every frame restores that colour and depth with one full-screen pass, draws the live
 * layer depth-tested against it, then blooms and grades to the canvas. The cache costs one
 * multisampled target: the room is drawn into the frame target and its resolved colour and
 * depth are copied into a plain target, so only one set of multisampled buffers exists.
 */
export function createRenderPipeline(renderer: THREE.WebGLRenderer): RenderPipeline {
  let path: RenderPath = 'direct';
  let fallback = unsupportedReason(renderer);
  let roomRenders = 0;
  let disposed = false;
  let cacheValid = false;
  let validated = false;
  let shaderFailed = false;
  let pixelWidth = 1;
  let pixelHeight = 1;
  let post: ReturnType<typeof createPost> | null = null;
  const previousShaderError = renderer.debug?.onShaderError ?? null;

  function createPost() {
    const samples = Math.min(LOOK.samples, renderer.capabilities.maxSamples);
    const frameTarget = hdrTarget(samples, true);
    const cache = hdrTarget(0, true);
    const levels = Math.max(1, Math.round(LOOK.bloom.levels));
    const down = Array.from({ length: levels }, () => hdrTarget(0, false));
    const up = Array.from({ length: levels - 1 }, () => hdrTarget(0, false));
    const copy = passMaterial(COPY_FRAGMENT, { tColor: { value: null }, tDepth: { value: null } },
      { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth });
    const prefilter = passMaterial(PREFILTER_FRAGMENT, { tInput: { value: null }, texel: { value: new THREE.Vector2() }, curve: { value: new THREE.Vector2() } });
    const downsample = passMaterial(DOWN_FRAGMENT, { tInput: { value: null }, texel: { value: new THREE.Vector2() } });
    const upsample = passMaterial(UP_FRAGMENT, { tInput: { value: null }, tFine: { value: null }, texel: { value: new THREE.Vector2() }, radius: { value: 1 } });
    const grade = passMaterial(GRADE_FRAGMENT, {
      tScene: { value: null }, tBloom: { value: null }, bloomStrength: { value: 0 },
      vignette: { value: new THREE.Vector3() }, aspect: { value: 1 }, grain: { value: 0 },
    }, { toneMapped: true });
    const compositeGeometry = new THREE.BufferGeometry();
    compositeGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    compositeGeometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    const compositeMaterial = passMaterial(COMPOSITE_FRAGMENT, {
      tColor: { value: cache.texture }, tDepth: { value: cache.depthTexture }, dim: { value: 1 },
      viewInverse: { value: new THREE.Matrix4() }, projectionInverse: { value: new THREE.Matrix4() },
      contact: { value: new THREE.Vector4(0, 0, 0, 1) }, contactShape: { value: new THREE.Vector2() },
    }, { depthTest: true, depthWrite: true, depthFunc: THREE.AlwaysDepth, side: THREE.DoubleSide });
    // Part of the live layer: it draws first in the same pass as the robot, so the multisampled
    // buffer is never resolved between the restored room and the live content. It joins the
    // scene only for that pass, so picking and scene traversals never meet a clip-space triangle.
    const composite = new THREE.Mesh(compositeGeometry, compositeMaterial);
    composite.name = 'StudioRoomComposite';
    composite.frustumCulled = false;
    composite.renderOrder = -1e9;
    composite.layers.set(LIVE_LAYER);
    composite.matrixAutoUpdate = false;
    const displayGroup = new THREE.Group();
    displayGroup.name = 'StudioDisplayMask';
    displayGroup.matrixAutoUpdate = false;
    displayGroup.matrixWorldAutoUpdate = false;
    const quad = new FullScreenQuad();
    return {
      frameTarget, cache, down, up, copy, prefilter, downsample, upsample, grade, composite, compositeGeometry, compositeMaterial, quad,
      displayGroup, displayMasks: new Map<THREE.Side, THREE.MeshBasicMaterial>(), displayProxies: new WeakMap<THREE.Mesh, THREE.Mesh>(),
    };
  }

  /** Leaves colour as drawn and sets alpha to 0 where the display mesh is the visible surface. */
  function displayMask(side: THREE.Side) {
    const p = post!;
    let material = p.displayMasks.get(side);
    if (!material) {
      material = new THREE.MeshBasicMaterial({
        side, toneMapped: false, depthWrite: false, depthFunc: THREE.LessEqualDepth,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor,
      });
      p.displayMasks.set(side, material);
    }
    return material;
  }

  /**
   * Opaque materials with toneMapped: false hold display-referred colour (the screens, their
   * borders, the window view). The direct path leaves them out of the filmic curve; the post chain
   * tone-maps the whole frame, so before a scene pass every such mesh the camera can see gets a
   * proxy, drawn after the opaque pass with the mesh's own geometry and world matrix, that marks
   * its visible pixels with alpha 0 for the grade. Transparent ones (decals on room surfaces)
   * stay on the curve, as do instanced and skinned meshes. The proxies join the scene for that
   * pass only, like the composite.
   */
  function markDisplays(scene: THREE.Scene, camera: THREE.Camera) {
    const p = post!;
    const group = p.displayGroup;
    group.clear();
    scene.traverseVisible((object) => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || (mesh as THREE.SkinnedMesh).isSkinnedMesh) return;
      if (!mesh.layers.test(camera.layers)) return;
      const material = mesh.material;
      if (Array.isArray(material) || material.toneMapped || material.transparent || !material.visible || !material.colorWrite
        || material.blending !== THREE.NormalBlending) return;
      let proxy = p.displayProxies.get(mesh);
      if (!proxy) {
        proxy = new THREE.Mesh();
        proxy.name = 'StudioDisplayMaskProxy';
        proxy.matrixAutoUpdate = false;
        // Shares the mesh's world matrix by reference, so it must never write to it.
        proxy.matrixWorldAutoUpdate = false;
        proxy.renderOrder = 1e9;
        p.displayProxies.set(mesh, proxy);
      }
      proxy.matrixWorld = mesh.matrixWorld;
      proxy.geometry = mesh.geometry;
      proxy.material = displayMask(material.side);
      proxy.frustumCulled = mesh.frustumCulled;
      proxy.layers.mask = mesh.layers.mask;
      group.add(proxy);
    });
    if (group.children.length > 0) scene.add(group);
  }

  function releasePost() {
    const owned = post;
    post = null;
    cacheValid = false;
    if (!owned) return;
    const release = (dispose: () => void) => { try { dispose(); } catch { /* Continue independent releases. */ } };
    release(() => owned.composite.removeFromParent());
    release(() => owned.displayGroup.removeFromParent());
    release(() => owned.displayGroup.clear());
    for (const target of [owned.frameTarget, owned.cache, ...owned.down, ...owned.up]) {
      release(() => target.depthTexture?.dispose());
      release(() => target.dispose());
    }
    for (const material of [owned.copy, owned.prefilter, owned.downsample, owned.upsample, owned.grade, owned.compositeMaterial,
      ...Array.from(owned.displayMasks.values())]) release(() => material.dispose());
    release(() => owned.compositeGeometry.dispose());
    release(() => owned.quad.dispose());
  }

  function fallBack(reason: string) {
    fallback = reason;
    path = 'direct';
    releasePost();
  }

  if (!fallback) {
    try {
      post = createPost();
      path = 'post';
      if (renderer.debug) {
        renderer.debug.onShaderError = (gl, program, vertexShader, fragmentShader) => {
          shaderFailed = true;
          console.error('Studio renderer: shader program failed to link', gl.getProgramInfoLog(program),
            gl.getShaderInfoLog(vertexShader), gl.getShaderInfoLog(fragmentShader));
        };
      }
    } catch {
      fallBack('allocation');
    }
  }

  function sizeTargets() {
    if (!post) return;
    post.frameTarget.setSize(pixelWidth, pixelHeight);
    post.cache.setSize(pixelWidth, pixelHeight);
    post.down.forEach((target, i) => target.setSize(Math.max(1, pixelWidth >> (i + 1)), Math.max(1, pixelHeight >> (i + 1))));
    post.up.forEach((target, i) => target.setSize(post!.down[i].width, post!.down[i].height));
    cacheValid = false;
  }

  /** One synchronous completeness check per allocation; incomplete targets would draw nothing. */
  function validate() {
    if (validated || !post) return;
    const gl = renderer.getContext();
    for (const target of [post.frameTarget, post.cache, ...post.down, ...post.up]) {
      renderer.setRenderTarget(target);
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('Incomplete post target');
    }
    renderer.setRenderTarget(null);
    gl.getError();
    validated = true;
  }

  function renderDirect(frame: PipelineFrame) {
    renderer.setRenderTarget(null);
    // Without a cache, dimming falls back to exposure and applies to the robot as well.
    renderer.toneMappingExposure = LOOK.exposure * frame.dim;
    renderer.render(frame.scene, frame.camera);
  }

  function bloom(source: THREE.Texture) {
    const p = post!;
    let input = source;
    let inputWidth = pixelWidth;
    let inputHeight = pixelHeight;
    p.down.forEach((target, i) => {
      const material = i === 0 ? p.prefilter : p.downsample;
      material.uniforms.tInput.value = input;
      (material.uniforms.texel.value as THREE.Vector2).set(1 / inputWidth, 1 / inputHeight);
      if (i === 0) (material.uniforms.curve.value as THREE.Vector2).set(LOOK.bloom.threshold, Math.max(1e-4, LOOK.bloom.knee));
      p.quad.material = material;
      renderer.setRenderTarget(target);
      p.quad.render(renderer);
      input = target.texture;
      inputWidth = target.width;
      inputHeight = target.height;
    });
    for (let i = p.up.length - 1; i >= 0; i--) {
      const coarse = i === p.up.length - 1 ? p.down[i + 1] : p.up[i + 1];
      p.upsample.uniforms.tInput.value = coarse.texture;
      p.upsample.uniforms.tFine.value = p.down[i].texture;
      p.upsample.uniforms.radius.value = LOOK.bloom.radius;
      (p.upsample.uniforms.texel.value as THREE.Vector2).set(1 / coarse.width, 1 / coarse.height);
      p.quad.material = p.upsample;
      renderer.setRenderTarget(p.up[i]);
      p.quad.render(renderer);
    }
    return (p.up[0] ?? p.down[0]).texture;
  }

  function renderPost(frame: PipelineFrame) {
    const p = post!;
    const { scene, camera } = frame;
    validate();
    const mask = camera.layers.mask;
    try {
      if (frame.roomDirty || !cacheValid) {
        p.frameTarget.resolveDepthBuffer = true;
        camera.layers.set(ROOM_LAYER);
        markDisplays(scene, camera);
        renderer.setRenderTarget(p.frameTarget);
        renderer.render(scene, camera);
        p.displayGroup.removeFromParent();
        if (disposed || !post) return;
        try {
          p.copy.uniforms.tColor.value = p.frameTarget.texture;
          p.copy.uniforms.tDepth.value = p.frameTarget.depthTexture;
          p.quad.material = p.copy;
          renderer.setRenderTarget(p.cache);
          p.quad.render(renderer);
        } catch { throw new PostFailure('copy'); }
        cacheValid = true;
        roomRenders++;
      }
      p.frameTarget.resolveDepthBuffer = false;
      const uniforms = p.compositeMaterial.uniforms;
      uniforms.dim.value = frame.dim;
      uniforms.viewInverse.value = camera.matrixWorld;
      uniforms.projectionInverse.value = camera.projectionMatrixInverse;
      const contact = frame.contact;
      if (contact && contact.strength > 0 && contact.radius > 0) {
        (uniforms.contact.value as THREE.Vector4).set(contact.x, contact.y, contact.z, contact.radius);
        (uniforms.contactShape.value as THREE.Vector2).set(contact.strength, LOOK.contactShadow.band);
      } else (uniforms.contactShape.value as THREE.Vector2).set(0, LOOK.contactShadow.band);
      camera.layers.set(LIVE_LAYER);
      markDisplays(scene, camera);
      scene.add(p.composite);
      renderer.setRenderTarget(p.frameTarget);
      renderer.render(scene, camera);
      if (disposed || !post) return;
    } finally {
      p.composite.removeFromParent();
      p.displayGroup.removeFromParent();
      camera.layers.mask = mask;
    }
    try {
      const strength = LOOK.bloom.strength;
      const bloomTexture = strength > 0 ? bloom(p.frameTarget.texture) : p.frameTarget.texture;
      let weights = 0;
      for (let i = 0; i < p.down.length; i++) weights += Math.pow(LOOK.bloom.radius, i);
      const grade = p.grade.uniforms;
      grade.tScene.value = p.frameTarget.texture;
      grade.tBloom.value = bloomTexture;
      grade.bloomStrength.value = strength > 0 ? strength / Math.max(weights, 1e-4) : 0;
      (grade.vignette.value as THREE.Vector3).set(LOOK.vignette.strength, LOOK.vignette.radius, Math.max(1e-4, LOOK.vignette.softness));
      grade.aspect.value = pixelWidth / Math.max(1, pixelHeight);
      grade.grain.value = LOOK.grain;
      renderer.toneMappingExposure = LOOK.exposure;
      p.quad.material = p.grade;
      renderer.setRenderTarget(null);
      p.quad.render(renderer);
    } catch { throw new PostFailure('post'); }
  }

  return {
    get path() { return path; },
    get fallback() { return fallback; },
    get roomRenders() { return roomRenders; },
    setSize(width, height, dpr) {
      // Matches WebGLRenderer.setSize: the drawing buffer is floor(css * ratio).
      pixelWidth = Math.max(1, Math.floor(width * dpr));
      pixelHeight = Math.max(1, Math.floor(height * dpr));
      sizeTargets();
    },
    render(frame) {
      if (disposed) return;
      if (path === 'post' && post) {
        const firstFrame = !validated;
        try {
          renderPost(frame);
          if (disposed) return;
          if (shaderFailed) throw new PostFailure('shader');
          if (firstFrame) {
            const gl = renderer.getContext();
            if (gl.getError() !== gl.NO_ERROR) throw new PostFailure('gl-error');
          }
          return;
        } catch (error) {
          if (disposed) return;
          // Scene passes keep their error for the caller; the room never stays blank because
          // of a post-only failure, which redraws directly within the same frame.
          if (!(error instanceof PostFailure) && validated) throw error;
          fallBack(error instanceof PostFailure ? error.stage : 'setup');
        }
      }
      renderDirect(frame);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      releasePost();
      if (renderer.debug) renderer.debug.onShaderError = previousShaderError;
    },
  };
}
