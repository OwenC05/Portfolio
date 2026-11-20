// CPU-only checks for the render pipeline and assistant framing. No WebGL context: the pipeline
// runs against a renderer stub that records each pass, and every GPU resource it allocates is
// tracked so release on fallback and disposal can be proven.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import * as passModule from 'three/addons/postprocessing/Pass.js';

function loadTs(path, modules, globals = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
  });
  const exports = {};
  vm.runInNewContext(outputText, {
    exports,
    require(name) {
      assert.ok(name in modules, `Unexpected import: ${name}`);
      return modules[name];
    },
    ...globals,
  }, { filename: path });
  return exports;
}

const { LOOK } = loadTs('./render/look.ts', {});
const framing = loadTs('./render/framing.ts', { three: THREE });
const { STUDIO_VIEW, ASSISTANT_VIEW } = loadTs('./view-config.ts', {});

/** Loads the pipeline against a THREE whose GPU-backed classes record creation and disposal. */
function trackedPipeline() {
  const created = [];
  const disposed = new Set();
  const tracked = (Base) => class extends Base {
    constructor(...args) {
      super(...args);
      created.push(this);
      this.addEventListener('dispose', () => disposed.add(this));
    }
  };
  const three = {
    ...THREE,
    WebGLRenderTarget: tracked(THREE.WebGLRenderTarget),
    DepthTexture: tracked(THREE.DepthTexture),
    ShaderMaterial: tracked(THREE.ShaderMaterial),
    MeshBasicMaterial: tracked(THREE.MeshBasicMaterial),
    BufferGeometry: tracked(THREE.BufferGeometry),
  };
  const errors = [];
  const pipelineModule = loadTs('./render/pipeline.ts', { three, 'three/addons/postprocessing/Pass.js': passModule, './look': { LOOK } },
    { console: { error: (...args) => errors.push(args) } });
  return { module: pipelineModule, created, disposed, errors };
}

function stubRenderer(options = {}) {
  const renderer = {
    passes: [],
    target: null,
    toneMappingExposure: 1,
    capabilities: { isWebGL2: true, maxSamples: options.maxSamples ?? 4 },
    extensions: { has: (name) => (options.extensions ?? ['EXT_color_buffer_float']).includes(name) },
    debug: { checkShaderErrors: true, onShaderError: options.previousShaderError ?? null },
    // Like WebGLRenderer.properties: per-object state, where three keeps a material's currentProgram.
    properties: (() => {
      const map = new WeakMap();
      return { get(object) { let value = map.get(object); if (!value) map.set(object, value = {}); return value; } };
    })(),
    setRenderTarget(target) { this.target = target; },
    getRenderTarget() { return this.target; },
    getContext() {
      return { FRAMEBUFFER: 1, FRAMEBUFFER_COMPLETE: 2, NO_ERROR: 0,
        checkFramebufferStatus: () => { options.onCheck?.(); return options.incomplete ? 3 : 2; }, getError: () => options.glError ?? 0,
        getProgramInfoLog: () => 'program', getShaderInfoLog: () => 'shader' };
    },
    render(scene, camera) {
      const pass = { scene: scene.isScene === true, mask: camera.isPerspectiveCamera ? camera.layers.mask : 0, target: this.target,
        material: scene.isScene ? null : scene.material, composite: scene.isScene ? scene.getObjectByName('StudioRoomComposite') ?? null : null,
        displays: scene.isScene ? [...(scene.getObjectByName('StudioDisplayMask')?.children ?? [])] : null,
        exposure: this.toneMappingExposure, autoClear: this.autoClear,
        scissor: this.target?.scissorTest ? this.target.scissor.toArray() : null };
      this.passes.push(pass);
      options.onRender?.(pass, this);
    },
  };
  return renderer;
}

function frame(overrides = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 30);
  camera.layers.mask = 3;
  camera.updateMatrixWorld(true);
  return { scene, camera, roomDirty: true, dim: 1, contact: null, ...overrides };
}

const levels = LOOK.bloom.levels;

/** Reports a link failure for a material's program the way three does: currentProgram is set first. */
function failProgram(renderer, material) {
  const program = {};
  renderer.properties.get(material).currentProgram = { program };
  renderer.debug.onShaderError({ getProgramInfoLog: () => 'p', getShaderInfoLog: () => 's' }, program, {}, {});
}

test('post frames: room into the multisampled target, copy into the cache, live layer over it, bloom, then a tone-mapped grade', () => {
  const { module, created } = trackedPipeline();
  const renderer = stubRenderer();
  const pipeline = module.createRenderPipeline(renderer);
  assert.deepEqual([pipeline.path, pipeline.fallback], ['post', '']);
  pipeline.setSize(1440, 900, 1.5);
  const targets = created.filter((object) => object.isWebGLRenderTarget);
  assert.equal(targets.length, 2 + levels + levels - 1, 'one MSAA target, one cache, the bloom chain');
  const [frameTarget, cache] = targets;
  assert.equal(frameTarget.samples, Math.min(LOOK.samples, 4));
  assert.equal(cache.samples, 0, 'only one set of multisampled buffers exists');
  for (const target of [frameTarget, cache]) {
    assert.deepEqual([target.width, target.height], [2160, 1350], 'drawing buffer is floor(css x dpr)');
    assert.equal(target.texture.type, THREE.HalfFloatType);
    assert.ok(target.depthTexture?.isDepthTexture, 'room depth is kept as a texture');
  }
  assert.deepEqual(targets.slice(2, 2 + levels).map((target) => target.width), Array.from({ length: levels }, (_, i) => 2160 >> (i + 1)));

  const request = frame({ dim: 0.55, contact: { x: 1, y: 2, z: 3, radius: 0.4, strength: 0.3 } });
  pipeline.render(request);
  const passes = renderer.passes;
  assert.equal(passes.length, 3 + levels + levels - 1 + 1);
  assert.deepEqual([passes[0].scene, passes[0].mask, passes[0].target], [true, 1, frameTarget], 'room layer into the MSAA target');
  assert.equal(passes[0].composite, null);
  assert.equal(frameTarget.resolveDepthBuffer, false, 'only the room frame resolves depth');
  assert.equal(passes[1].target, cache);
  assert.match(passes[1].material.fragmentShader, /gl_FragDepth/, 'the copy restores depth too');
  assert.deepEqual([passes[2].scene, passes[2].mask, passes[2].target], [true, 2, frameTarget], 'live layer over the restored room');
  const composite = passes[2].composite;
  assert.ok(composite, 'the composite draws in the live pass');
  assert.equal(composite.renderOrder, -1e9);
  assert.equal(composite.layers.mask, 2);
  assert.equal(composite.frustumCulled, false);
  assert.equal(request.scene.children.includes(composite), false, 'and leaves the scene afterwards');
  const uniforms = composite.material.uniforms;
  assert.equal(uniforms.dim.value, 0.55);
  assert.equal(uniforms.tColor.value, cache.texture);
  assert.equal(uniforms.tDepth.value, cache.depthTexture);
  assert.deepEqual(uniforms.contact.value.toArray(), [1, 2, 3, 0.4]);
  assert.deepEqual(uniforms.contactShape.value.toArray(), [0.3, LOOK.contactShadow.band]);
  const grade = passes.at(-1);
  assert.equal(grade.target, null, 'the grade draws to the canvas');
  assert.equal(grade.material.toneMapped, true, 'renderer tone mapping, exposure and sRGB apply to the grade');
  assert.equal(grade.exposure, LOOK.exposure);
  assert.ok(passes.slice(3, -1).every((pass) => pass.material.toneMapped === false), 'bloom stays linear HDR');
  assert.equal(request.camera.layers.mask, 3, 'camera layers restored for picking');
  assert.equal(pipeline.roomRenders, 1);

  renderer.passes.length = 0;
  pipeline.render({ ...request, roomDirty: false, contact: null, dim: 1 });
  assert.equal(renderer.passes.filter((pass) => pass.scene).length, 1, 'a clean cache draws the live layer only');
  assert.equal(renderer.passes[0].mask, 2);
  assert.equal(uniforms.contactShape.value.x, 0, 'no robot, no contact shadow');
  assert.equal(pipeline.roomRenders, 1);
  pipeline.setSize(390, 844, 1.5);
  renderer.passes.length = 0;
  pipeline.render({ ...request, roomDirty: false });
  assert.equal(renderer.passes[0].mask, 1, 'a resize invalidates the cache even when the caller says clean');
  assert.equal(pipeline.roomRenders, 2);
  pipeline.dispose();
});

test('every pipeline resource is released on dispose and on fallback; the shader hook is restored', () => {
  const previousShaderError = () => {};
  for (const ending of ['dispose', 'fallback']) {
    const { module, created, disposed } = trackedPipeline();
    let fail = false;
    const renderer = stubRenderer({ previousShaderError, onRender(pass) { if (fail && !pass.scene) throw new Error('post pass'); } });
    const pipeline = module.createRenderPipeline(renderer);
    pipeline.setSize(800, 600, 1);
    const request = frame();
    pipeline.render(request);
    assert.notEqual(renderer.debug.onShaderError, previousShaderError, 'the pipeline watches for shader link failures');
    if (ending === 'fallback') {
      fail = true;
      pipeline.render({ ...request, roomDirty: false });
      assert.deepEqual([pipeline.path, pipeline.fallback], ['direct', 'post']);
      const last = renderer.passes.at(-1);
      assert.deepEqual([last.scene, last.mask, last.target], [true, 3, null], 'the failing frame is drawn directly');
    }
    pipeline.dispose();
    assert.ok(created.length > 0);
    assert.deepEqual(created.filter((object) => !disposed.has(object)), [], `${ending}: nothing left allocated`);
    assert.equal(new Set(created).size, disposed.size);
    assert.equal(renderer.debug.onShaderError, previousShaderError);
    assert.equal(request.scene.children.length, 0);
    assert.doesNotThrow(() => pipeline.dispose());
    renderer.passes.length = 0;
    pipeline.render(request);
    assert.equal(renderer.passes.length, 0, 'a disposed pipeline draws nothing');
  }
});

test('fallback reasons: missing half float or MSAA, incomplete targets, shader link failure and GL errors', () => {
  const cases = [
    [{ extensions: [] }, 'no-half-float', 0],
    [{ extensions: ['EXT_color_buffer_half_float'] }, '', 0],
    [{ maxSamples: 1 }, 'no-msaa', 0],
    [{ incomplete: true }, 'setup', 0],
    [{ glError: 0x0502 }, 'gl-error', 1],
  ];
  for (const [options, reason, roomPasses] of cases) {
    const { module, created, disposed } = trackedPipeline();
    const renderer = stubRenderer(options);
    const pipeline = module.createRenderPipeline(renderer);
    pipeline.setSize(640, 480, 1);
    pipeline.render(frame({ dim: 0.5 }));
    assert.equal(pipeline.fallback, reason, JSON.stringify(options));
    if (!reason) { pipeline.dispose(); continue; }
    assert.equal(pipeline.path, 'direct');
    const last = renderer.passes.at(-1);
    assert.deepEqual([last.scene, last.mask, last.target], [true, 3, null], `${reason}: the room is drawn directly in the same frame`);
    assert.equal(last.exposure, LOOK.exposure * 0.5, `${reason}: direct dim uses exposure`);
    assert.equal(renderer.passes.filter((pass) => pass.scene && pass.mask === 1).length, roomPasses);
    assert.equal(created.filter((object) => !disposed.has(object)).length, 0, `${reason}: post resources released at once`);
    pipeline.dispose();
  }

  const { module, errors } = trackedPipeline();
  const renderer = stubRenderer({
    // The composite is one of the chain's own programs, drawn in the live pass.
    onRender(pass, self) { if (pass.scene && pass.mask === 2) failProgram(self, pass.composite.material); },
  });
  const pipeline = module.createRenderPipeline(renderer);
  pipeline.setSize(640, 480, 1);
  pipeline.render(frame());
  assert.deepEqual([pipeline.path, pipeline.fallback], ['direct', 'shader']);
  assert.equal(errors.length, 1, 'the link failure is logged');
  assert.deepEqual([renderer.passes.at(-1).mask, renderer.passes.at(-1).target], [3, null]);
  pipeline.dispose();
});

test('only the chain\'s own programs are post failures: a room or robot shader failure keeps bloom and grade', () => {
  const { module, errors } = trackedPipeline();
  const renderer = stubRenderer();
  const pipeline = module.createRenderPipeline(renderer);
  pipeline.setSize(640, 480, 1);
  const request = frame();
  const roomMaterial = new THREE.MeshStandardMaterial();
  const robotMaterial = new THREE.MeshStandardMaterial();
  const robot = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), robotMaterial);
  robot.position.set(0, 0, -3);
  robot.layers.set(1);
  request.scene.add(new THREE.Mesh(new THREE.BoxGeometry(), roomMaterial), robot);
  pipeline.render(request);
  const grade = renderer.passes.at(-1).material;
  assert.equal(renderer.passes.at(-1).target, null, 'the grade draws to the canvas');

  for (const [label, material] of [['room', roomMaterial], ['robot', robotMaterial]]) {
    failProgram(renderer, material);
    renderer.passes.length = 0;
    pipeline.render({ ...request, roomDirty: label === 'room' });
    assert.deepEqual([pipeline.path, pipeline.fallback], ['post', ''], `${label}: the post chain stays`);
    assert.equal(renderer.passes.at(-1).material, grade, `${label}: bloom and grade still run`);
    assert.ok(renderer.passes.some((pass) => !pass.scene && pass.material !== grade), `${label}: bloom passes still run`);
  }
  assert.equal(errors.length, 2, 'every link failure is still logged');

  // A failure of the chain's own program falls back, drawing that frame directly.
  failProgram(renderer, grade);
  pipeline.render({ ...request, roomDirty: false });
  assert.deepEqual([pipeline.path, pipeline.fallback], ['direct', 'shader']);
  assert.deepEqual([renderer.passes.at(-1).scene, renderer.passes.at(-1).mask, renderer.passes.at(-1).target], [true, 3, null]);
  assert.equal(errors.length, 3);
  pipeline.dispose();
});

test('a resize revalidates the reallocated targets: an incomplete target or a GL error takes the direct path in that frame', () => {
  for (const [failure, reason] of [[{ incomplete: true }, 'setup'], [{ glError: 0x0505 }, 'gl-error']]) {
    const { module, created, disposed } = trackedPipeline();
    let checks = 0;
    const options = { onCheck: () => { checks++; } };
    const renderer = stubRenderer(options);
    const pipeline = module.createRenderPipeline(renderer);
    pipeline.setSize(640, 480, 1);
    const request = frame();
    pipeline.render(request);
    const targets = 2 + levels + (levels - 1);
    assert.equal(checks, targets, 'the first allocation is checked once');

    // The same size reallocates nothing, so nothing is checked again.
    pipeline.setSize(640, 480, 1);
    pipeline.render({ ...request, roomDirty: false });
    pipeline.render({ ...request, roomDirty: false });
    assert.equal(checks, targets);
    assert.equal(pipeline.path, 'post');

    // A GL error that is not after an allocation is not checked; one after a resize is.
    Object.assign(options, failure);
    if (failure.glError) {
      pipeline.render({ ...request, roomDirty: false });
      assert.equal(pipeline.path, 'post', 'GL errors are read only on the first frame of an allocation');
    }
    pipeline.setSize(800, 600, 1);
    renderer.passes.length = 0;
    pipeline.render({ ...request, roomDirty: false, dim: 0.5 });
    assert.ok(checks > targets, `${reason}: the new allocation is checked`);
    assert.deepEqual([pipeline.path, pipeline.fallback], ['direct', reason]);
    const last = renderer.passes.at(-1);
    assert.deepEqual([last.scene, last.mask, last.target, last.exposure], [true, 3, null, LOOK.exposure * 0.5],
      `${reason}: the frame is drawn directly, not left black`);
    assert.equal(created.filter((object) => !disposed.has(object)).length, 0, `${reason}: post resources released at once`);
    pipeline.dispose();
  }

  // A resize whose targets are complete keeps the post chain.
  const { module } = trackedPipeline();
  const renderer = stubRenderer();
  const pipeline = module.createRenderPipeline(renderer);
  pipeline.setSize(640, 480, 1);
  pipeline.render(frame());
  pipeline.setSize(390, 844, 1.5);
  pipeline.render(frame());
  assert.deepEqual([pipeline.path, pipeline.fallback], ['post', '']);
  pipeline.dispose();
});

test('scene-pass errors stay with the caller (robot retry) and never leave the camera on one layer', () => {
  const { module } = trackedPipeline();
  let failLive = false;
  const renderer = stubRenderer({ onRender(pass) { if (failLive && pass.scene && pass.mask === 2) throw new Error('robot draw'); } });
  const pipeline = module.createRenderPipeline(renderer);
  pipeline.setSize(640, 480, 1);
  const request = frame();
  pipeline.render(request);
  failLive = true;
  assert.throws(() => pipeline.render({ ...request, roomDirty: false }), /robot draw/);
  assert.equal(request.camera.layers.mask, 3);
  assert.equal(request.scene.children.length, 0, 'the composite is removed even when the live pass throws');
  assert.equal(pipeline.path, 'post', 'a scene failure is not a post failure');
  failLive = false;
  pipeline.render({ ...request, roomDirty: true });
  assert.equal(pipeline.path, 'post');
  pipeline.dispose();
});

test('display-referred meshes (opaque, toneMapped: false) keep their authored colour on the post path', () => {
  const { module, created, disposed } = trackedPipeline();
  let failRoom = false;
  const renderer = stubRenderer({ onRender(pass) { if (failRoom && pass.scene && pass.mask === 1) throw new Error('room draw'); } });
  const pipeline = module.createRenderPipeline(renderer);
  pipeline.setSize(640, 480, 1);
  const request = frame();
  const plane = new THREE.PlaneGeometry(1, 1);
  const add = (name, material, configure = () => {}) => {
    const mesh = new THREE.Mesh(plane, material);
    mesh.name = name;
    configure(mesh);
    request.scene.add(mesh);
    return mesh;
  };
  const screen = add('screen', new THREE.MeshBasicMaterial({ toneMapped: false, side: THREE.DoubleSide }), (mesh) => mesh.position.set(0, 1, -2));
  const border = add('border', new THREE.MeshBasicMaterial({ toneMapped: false }));
  add('lit wall', new THREE.MeshStandardMaterial());
  add('decal', new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.75 }));
  add('hidden screen', new THREE.MeshBasicMaterial({ toneMapped: false }), (mesh) => { mesh.visible = false; });
  add('switched-off screen', new THREE.MeshBasicMaterial({ toneMapped: false, visible: false }));
  add('multi', [new THREE.MeshBasicMaterial({ toneMapped: false })]);
  add('additive', new THREE.MeshBasicMaterial({ toneMapped: false, blending: THREE.AdditiveBlending }));
  const card = add('live card', new THREE.MeshBasicMaterial({ toneMapped: false }), (mesh) => mesh.layers.set(1));
  request.scene.updateMatrixWorld(true);

  pipeline.render(request);
  const [room, , live] = renderer.passes;
  assert.deepEqual([room.mask, live.mask], [1, 2]);
  const proxyOf = (pass, mesh) => pass.displays.find((proxy) => proxy.geometry === mesh.geometry && proxy.matrixWorld === mesh.matrixWorld);
  assert.equal(room.displays.length, 2, 'only visible, opaque, single-material, normally blended room meshes are marked');
  const screenProxy = proxyOf(room, screen);
  assert.ok(screenProxy && proxyOf(room, border), 'proxies share the geometry and the world matrix by reference');
  assert.equal(screenProxy.matrixWorldAutoUpdate, false, 'a proxy never writes the shared world matrix');
  assert.equal(screenProxy.renderOrder, 1e9, 'drawn after the opaque room');
  assert.equal(screenProxy.layers.mask, screen.layers.mask);
  const mask = screenProxy.material;
  assert.equal(mask.side, THREE.DoubleSide, 'same faces as the original');
  assert.equal(proxyOf(room, border).material.side, THREE.FrontSide);
  assert.deepEqual([mask.depthWrite, mask.depthFunc, mask.polygonOffset, mask.polygonOffsetFactor < 0], [false, THREE.LessEqualDepth, true, true]);
  assert.deepEqual([mask.blending, mask.blendSrc, mask.blendDst, mask.blendSrcAlpha, mask.blendDstAlpha],
    [THREE.CustomBlending, THREE.ZeroFactor, THREE.OneFactor, THREE.ZeroFactor, THREE.ZeroFactor], 'colour as drawn, alpha 0');
  assert.deepEqual(live.displays.map((proxy) => proxy.geometry === card.geometry && proxy.matrixWorld === card.matrixWorld), [true],
    'the live pass marks its own display meshes, and never the composite');
  assert.equal(request.scene.getObjectByName('StudioDisplayMask'), undefined, 'proxies leave the scene after each pass');
  assert.equal(request.scene.getObjectByName('StudioDisplayMaskProxy'), undefined);

  const grade = renderer.passes.at(-1).material;
  assert.match(grade.fragmentShader, /mix\(display, gl_FragColor\.rgb, clamp\(scene\.a, 0\.0, 1\.0\)\)/, 'alpha 0 skips the filmic curve');
  assert.ok(grade.fragmentShader.indexOf('mix(display') > grade.fragmentShader.indexOf('<tonemapping_fragment>')
    && grade.fragmentShader.indexOf('mix(display') < grade.fragmentShader.indexOf('<colorspace_fragment>'), 'and both share the sRGB output');

  renderer.passes.length = 0;
  pipeline.render({ ...request, roomDirty: true });
  assert.equal(proxyOf(renderer.passes[0], screen), screenProxy, 'proxies are reused between room renders');
  failRoom = true;
  assert.throws(() => pipeline.render({ ...request, roomDirty: true }), /room draw/);
  assert.equal(request.scene.getObjectByName('StudioDisplayMask'), undefined, 'and removed when a scene pass throws');
  assert.equal(request.camera.layers.mask, 3);
  failRoom = false;

  const masks = created.filter((object) => object.isMeshBasicMaterial);
  assert.equal(masks.length, 2, 'one mask material per side in use');
  pipeline.dispose();
  assert.deepEqual(masks.filter((material) => !disposed.has(material)), [], 'mask materials are released with the pipeline');
  assert.equal(request.scene.children.length, 9, 'only the caller\'s meshes remain');
});

test('between room renders the live pass and its resolve touch only where live content is or was', () => {
  const { module } = trackedPipeline();
  const renderer = stubRenderer();
  renderer.autoClear = true;
  const pipeline = module.createRenderPipeline(renderer);
  pipeline.setSize(640, 480, 1);
  const request = frame();
  const robot = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.4, 0.4), new THREE.MeshStandardMaterial());
  robot.layers.set(1);
  robot.position.set(0, 0, -5);
  request.scene.add(robot);
  const livePass = () => renderer.passes.find((pass) => pass.scene && pass.mask === 2);
  const draw = (overrides = {}) => { renderer.passes.length = 0; pipeline.render({ ...request, roomDirty: false, ...overrides }); return livePass(); };
  /** Drawing-buffer pixels of a world point, GL origin at the bottom left. */
  const pixel = (point) => { const ndc = point.clone().project(request.camera); return [(ndc.x + 1) * 320, (ndc.y + 1) * 240]; };
  const covers = (scissor, mesh) => {
    const box = new THREE.Box3().setFromObject(mesh);
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) {
      const [px, py] = pixel(new THREE.Vector3(x, y, z));
      if (px < scissor[0] || py < scissor[1] || px > scissor[0] + scissor[2] || py > scissor[1] + scissor[3]) return false;
    }
    return true;
  };

  pipeline.render(request);
  const [room, copy] = renderer.passes;
  assert.deepEqual([room.autoClear, room.scissor], [true, null], 'the room pass clears and draws everything');
  assert.equal(copy.autoClear, false, 'full-screen passes overwrite their target without clearing it');
  assert.equal(livePass().scissor, null, 'a room render is followed by a whole live frame');
  assert.ok(renderer.passes.slice(3).every((pass) => pass.autoClear === false && pass.scissor === null), 'bloom and grade cover their targets');
  assert.equal(renderer.autoClear, true, 'the renderer setting is restored');

  const first = draw().scissor;
  assert.ok(first, 'a clean cache updates only a rectangle');
  assert.ok(covers(first, robot), 'which covers the live content');
  assert.ok(first[2] * first[3] < 0.1 * 640 * 480, 'and is small');
  assert.equal(renderer.autoClear, true);
  // The bloom prefilter (half resolution) updates the same rectangle, halved and padded; the
  // smaller levels and the grade always cover their whole targets.
  const after = () => renderer.passes.slice(renderer.passes.indexOf(livePass()) + 1);
  const [prefilter, ...rest] = after();
  assert.equal(prefilter.target.width, 320);
  const half = prefilter.scissor;
  assert.ok(half, 'the prefilter is scissored');
  assert.ok(half[0] <= Math.floor(first[0] / 2) - 2 && half[1] <= Math.floor(first[1] / 2) - 2, 'padded below');
  assert.ok(half[0] + half[2] >= Math.ceil((first[0] + first[2]) / 2) + 2 && half[1] + half[3] >= Math.ceil((first[1] + first[3]) / 2) + 2, 'padded above');
  assert.ok(rest.length > 0 && rest.every((pass) => pass.scissor === null), 'other bloom levels and the grade are whole');
  const threshold = LOOK.bloom.threshold;
  LOOK.bloom.threshold = threshold + 0.5;
  try {
    draw();
    assert.equal(after()[0].scissor, null, 'a new threshold redraws the whole prefilter');
    draw();
    assert.ok(after()[0].scissor, 'then updates rectangles again');
  } finally { LOOK.bloom.threshold = threshold; }
  draw();
  assert.equal(after()[0].scissor, null, 'and again after the threshold is restored');
  const strength = LOOK.bloom.strength;
  LOOK.bloom.strength = 0;
  try { draw(); } finally { LOOK.bloom.strength = strength; }
  draw();
  assert.equal(after()[0].scissor, null, 'bloom switched back on redraws the whole prefilter');

  robot.position.x = 1;
  const moved = draw().scissor;
  assert.ok(covers(moved, robot), 'covers the new position');
  assert.ok(moved[0] <= first[0] && moved[0] + moved[2] >= first[0] + first[2], 'and the vacated one, which is restored to the room');

  assert.equal(draw({ dim: 0.55 }).scissor, null, 'a dim change redraws the whole frame');
  assert.equal(after()[0].scissor, null, 'including the prefilter');
  const contact = { x: -1.5, y: -1, z: -5, radius: 0.3, strength: 0.5 };
  const shaded = draw({ dim: 0.55, contact }).scissor;
  const [cx, cy] = pixel(new THREE.Vector3(contact.x, contact.y, contact.z));
  assert.ok(cx >= shaded[0] && cy >= shaded[1] && cx <= shaded[0] + shaded[2] && cy <= shaded[1] + shaded[3], 'the contact shadow is live content');

  robot.removeFromParent();
  draw({ dim: 0.55 });
  const restored = draw({ dim: 0.55 }).scissor;
  assert.deepEqual(restored, [0, 0, 0, 0], 'once the vacated area is restored nothing is redrawn');

  const points = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -3], 3)));
  points.layers.set(1);
  request.scene.add(points);
  assert.equal(draw({ dim: 0.55 }).scissor, null, 'content without bounds redraws the whole frame');
  points.removeFromParent();
  draw({ dim: 0.55 });
  const near = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), new THREE.MeshStandardMaterial());
  near.layers.set(1);
  near.position.set(0, 0, -0.12);
  request.scene.add(near);
  assert.equal(draw({ dim: 0.55 }).scissor, null, 'content reaching the near plane redraws the whole frame');
  near.position.set(0, 0, -1.2);
  near.scale.setScalar(4);
  draw({ dim: 0.55 });
  assert.equal(draw({ dim: 0.55 }).scissor, null, 'content covering most of the frame redraws the whole frame');
  near.removeFromParent();
  draw({ dim: 0.55 });
  pipeline.setSize(800, 600, 1);
  renderer.passes.length = 0;
  pipeline.render({ ...request, roomDirty: false, dim: 0.55 });
  assert.equal(livePass().scissor, null, 'a resize redraws the whole frame');
  assert.equal(after()[0].scissor, null, 'including the prefilter');
  pipeline.dispose();
});

test('precompile warms programs for the target of the scene passes, restores the target and swallows failures', () => {
  const { module } = trackedPipeline();
  const calls = [];
  const renderer = Object.assign(stubRenderer(), { compile(scene, camera) { calls.push({ target: this.target, scene, camera }); if (this.failCompile) throw new Error('bad'); } });
  const pipeline = module.createRenderPipeline(renderer);
  pipeline.setSize(64, 48, 1);
  const request = frame();
  pipeline.render(request);
  const outside = { name: 'outside' };
  renderer.setRenderTarget(outside);
  pipeline.precompile(request.scene, request.camera);
  assert.equal(calls.length, 1);
  assert.ok(calls[0].target.samples > 0 && calls[0].target.texture.type === THREE.HalfFloatType, 'the multisampled HDR frame target');
  assert.deepEqual([calls[0].scene, calls[0].camera], [request.scene, request.camera]);
  assert.equal(renderer.target, outside, 'restored');
  renderer.failCompile = true;
  assert.doesNotThrow(() => pipeline.precompile(request.scene, request.camera));
  assert.equal(renderer.target, outside, 'restored after a failure');
  pipeline.dispose();
  pipeline.precompile(request.scene, request.camera);
  assert.equal(calls.length, 2, 'nothing after dispose');

  const direct = Object.assign(stubRenderer({ extensions: [] }), { compile(scene) { calls.push({ target: this.target, scene }); } });
  const directPipeline = module.createRenderPipeline(direct);
  directPipeline.precompile(request.scene, request.camera);
  assert.equal(calls.at(-1).target, null, 'the canvas on the direct path');
  assert.doesNotThrow(() => module.createRenderPipeline(stubRenderer()).precompile(request.scene, request.camera), 'renderers without compile');
});

test('probePostSupport answers like unsupportedReason from a throwaway context it releases; failures answer false', () => {
  const { module } = trackedPipeline();
  const probe = ({ extensions = ['EXT_color_buffer_float'], maxSamples = 4, context = true, throws = false } = {}) => {
    const record = { lost: 0, types: [] };
    const gl = {
      MAX_SAMPLES: 0x8D57,
      getExtension(name) {
        if (name === 'WEBGL_lose_context') return { loseContext: () => { record.lost++; } };
        if (throws) throw new Error('lost');
        return extensions.includes(name) ? {} : null;
      },
      getParameter: (value) => (value === 0x8D57 ? maxSamples : null),
    };
    const document = { createElement: (tag) => ({ tag, getContext: (type) => { record.types.push(type); return context ? gl : null; } }) };
    return { result: module.probePostSupport(document), ...record };
  };
  assert.deepEqual(probe(), { result: true, lost: 1, types: ['webgl2'] });
  assert.equal(probe({ extensions: ['EXT_color_buffer_half_float'] }).result, true);
  assert.deepEqual(probe({ extensions: [] }), { result: false, lost: 1, types: ['webgl2'] });
  assert.equal(probe({ maxSamples: 1 }).result, false);
  assert.equal(probe({ maxSamples: 2 }).result, true);
  assert.deepEqual(probe({ context: false }), { result: false, lost: 0, types: ['webgl2'] });
  assert.deepEqual(probe({ throws: true }), { result: false, lost: 1, types: ['webgl2'] }, 'released even when a query throws');
  assert.equal(module.probePostSupport(undefined), false);
  assert.equal(module.probePostSupport({ createElement: () => { throw new Error('no DOM'); } }), false);
});

test('framing: solveFraming places a point exactly at the requested screen position for any eye, FOV and aspect', () => {
  const camera = new THREE.PerspectiveCamera();
  const forward = new THREE.Vector3();
  const cases = [
    [STUDIO_VIEW.eye, ASSISTANT_VIEW.focus, 40, 1440 / 900, 0.24, 0.2],
    [STUDIO_VIEW.eye, ASSISTANT_VIEW.focus, 48, 390 / 844, 0, 0.56],
    [[0, 0, 0], [3, -1, -4], 70, 0.5, -0.8, 0.9],
    [[1, 2, 3], [-4, 2.5, 3.2], 30, 2.4, 0.5, -0.5],
  ];
  for (const [eye, point, fov, aspect, ndcX, ndcY] of cases) {
    const solved = framing.solveFraming(eye, point, fov, aspect, ndcX, ndcY);
    assert.ok(solved, JSON.stringify({ eye, point }));
    camera.fov = fov; camera.aspect = aspect; camera.updateProjectionMatrix();
    camera.position.fromArray(eye);
    camera.lookAt(camera.position.clone().add(framing.forwardFor(solved.yaw, solved.pitch, forward)));
    camera.updateMatrixWorld(true);
    const projected = new THREE.Vector3(...point).project(camera);
    assert.ok(Math.abs(projected.x - ndcX) < 1e-9 && Math.abs(projected.y - ndcY) < 1e-9, `${projected.x}, ${projected.y} vs ${ndcX}, ${ndcY}`);
  }
  assert.equal(framing.solveFraming([0, 0, 0], [0, 5, 0], 50, 1, 0, 0), null, 'straight up cannot be framed without roll');
  assert.equal(framing.solveFraming([0, 0, 0], [0, 0, -1], 0, 1, 0, 0), null);
});

test('framing: the art-directed views are reachable inside the visitor bounds at both reference sizes', () => {
  for (const [layout, width, height] of [['desktop', 1440, 900], ['phone', 390, 844]]) {
    const view = ASSISTANT_VIEW[layout];
    const solved = framing.solveFraming(STUDIO_VIEW.eye, ASSISTANT_VIEW.focus, view.fov, width / height, view.headX * 2 - 1, 1 - view.headY * 2);
    assert.ok(solved, layout);
    assert.ok(solved.yaw >= STUDIO_VIEW.yawBounds[0] && solved.yaw <= STUDIO_VIEW.yawBounds[1], `${layout} yaw ${solved.yaw} within bounds`);
    assert.ok(solved.pitch >= STUDIO_VIEW.pitchBounds[0] && solved.pitch <= STUDIO_VIEW.pitchBounds[1], `${layout} pitch ${solved.pitch} within bounds`);
  }
  assert.deepEqual(framing.forwardFor(90, 0, new THREE.Vector3()).toArray().map((value) => Math.round(value * 1e9) / 1e9 + 0), [1, 0, 0], '+yaw looks +X');
  assert.equal(framing.easeInOut(0), 0); assert.equal(framing.easeInOut(1), 1); assert.equal(framing.easeInOut(0.5), 0.5);
  assert.equal(framing.easeInOut(-1), 0); assert.equal(framing.easeInOut(2), 1);
  for (let t = 0; t < 1; t += 0.05) assert.ok(framing.easeInOut(t + 0.05) >= framing.easeInOut(t), 'monotonic');
});

test('LOOK keeps every tunable in one object with values inside their documented ranges', () => {
  assert.ok(['aces', 'agx'].includes(LOOK.toneMapping));
  assert.ok(LOOK.exposure > 0);
  assert.ok(LOOK.bloom.threshold >= 1, 'bloom starts at linear 1.0 or above: only emissives and practicals glow');
  assert.ok(LOOK.bloom.strength >= 0 && LOOK.bloom.radius >= 0 && LOOK.bloom.radius <= 1 && LOOK.bloom.levels >= 1);
  assert.ok(LOOK.vignette.strength >= 0 && LOOK.vignette.strength <= 1);
  assert.ok(LOOK.grain >= 0 && LOOK.grain < 0.05, 'grain stays subtle');
  assert.ok(LOOK.dim > 0 && LOOK.dim <= 1);
  assert.ok(LOOK.transitions.assistantMs > 0);
  assert.ok(LOOK.contactShadow.fadeHeight > 0 && LOOK.contactShadow.strength <= 1);
  assert.ok(LOOK.samples >= 2);
  const pipelineSource = readFileSync(new URL('./render/pipeline.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(pipelineSource, /\btime\b|uTime|performance\.now|Date\.now/i, 'no animated uniform: grain and vignette never shimmer');
});
