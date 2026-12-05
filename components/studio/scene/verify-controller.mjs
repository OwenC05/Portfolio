// CPU-only lifecycle/picking checks. This deliberately supplies no WebGL context.
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as passModule from 'three/addons/postprocessing/Pass.js';
import * as robotTest from './robot/test-support.mjs';

function loadTs(path, modules, globals = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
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

const contract = loadTs('../../../lib/studio-contract.ts', {});
const layoutRule = loadTs('../../../lib/studio-layout.ts', {});
const picking = loadTs('./picking.ts', { three: THREE, '@/lib/studio-contract': contract });
// Deliberately synthetic mechanics fixture, not production art/framing values.
const fixtureView = {
  eye: [0, 2, 5], desktopFov: 60, mobileFov: 60,
  desktopHome: { yaw: 0, pitch: 0 }, mobileHome: { yaw: -5, pitch: -3 },
  yawBounds: [-45, 70], pitchBounds: [-20, 15], near: 0.1, far: 40,
};
const resourceModule = loadTs('./resources.ts', { three: THREE, 'three/addons/geometries/RoundedBoxGeometry.js': { RoundedBoxGeometry } });
// The real render pipeline runs against the renderer shim below: render targets, layers and
// passes are CPU objects, so cache invalidation and pass order are testable without WebGL.
const lookModule = loadTs('./render/look.ts', {});
const framingModule = loadTs('./render/framing.ts', { three: THREE });
const pipelineModule = loadTs('./render/pipeline.ts', { three: THREE, 'three/addons/postprocessing/Pass.js': passModule, './look': lookModule }, { console });
const viewConfig = loadTs('./view-config.ts', {});
const assistantView = viewConfig.ASSISTANT_VIEW;

class TrackedTarget extends EventTarget {
  listeners = new Map();
  listenerOptions = new Map();
  addEventListener(type, callback, options) {
    const handlers = this.listeners.get(type) ?? new Set();
    handlers.add(callback);
    // Native signal removal need not call this override. Keep the recording set in sync on abort.
    options?.signal?.addEventListener('abort', () => handlers.delete(callback), { once: true });
    this.listeners.set(type, handlers);
    this.listenerOptions.set(type, options);
    super.addEventListener(type, callback, options);
  }
  removeEventListener(type, callback, options) {
    this.listeners.get(type)?.delete(callback);
    super.removeEventListener(type, callback, options);
  }
  get listenerCount() { return [...this.listeners.values()].reduce((sum, handlers) => sum + handlers.size, 0); }
}

function harness(options = {}) {
  const view = options.realModel ? viewConfig.STUDIO_VIEW : fixtureView;
  const frames = new Map();
  let nextFrame = 0;
  const window = new TrackedTarget();
  Object.assign(window, {
    performance: { now: () => options.wallNow?.() ?? nowMs },
    innerWidth: options.mobile ? 390 : 1440,
    devicePixelRatio: 3,
    location: { get search() { throw new Error('The controller must not read look options from the address bar'); } },
    requestAnimationFrame(callback) { frames.set(++nextFrame, callback); return nextFrame; },
    cancelAnimationFrame(id) { frames.delete(id); },
    ...(options.matchMedia ? { matchMedia: options.matchMedia } : {}),
  });
  const document = new TrackedTarget();
  Object.assign(document, { hidden: false, defaultView: window });
  const rect = { left: 113, top: 79, width: options.mobile ? 390 : 900, height: 620 };
  const host = { ownerDocument: document, children: [], getBoundingClientRect: () => ({ ...rect }), appendChild(canvas) { this.children.push(canvas); } };
  let canvas;
  let sceneCanvasPending = false;
  const probes = [];
  document.createElement = (tag) => {
    assert.equal(tag, 'canvas');
    if (!sceneCanvasPending) {
      // The controller's throwaway capability probe, answering from the same options as the renderer shim.
      const probe = { lost: 0, context: null };
      probe.getContext = (type) => {
        assert.equal(type, 'webgl2');
        if (options.noProbeContext) return null;
        return probe.context ??= {
          MAX_SAMPLES: 0x8D57,
          getExtension: (name) => name === 'WEBGL_lose_context' ? { loseContext: () => { probe.lost++; } }
            : /^EXT_color_buffer_(half_)?float$/.test(name) && !options.noHalfFloat ? {} : null,
          getParameter: (value) => value === 0x8D57 ? options.maxSamples ?? 4 : null,
        };
      };
      probes.push(probe);
      return probe;
    }
    sceneCanvasPending = false;
    canvas = new TrackedTarget();
    Object.assign(canvas, {
      style: {}, dataset: {}, attributes: {}, captured: new Set(), captureCalls: [], releaseCalls: [],
      setPointerCapture(id) { this.captured.add(id); this.captureCalls.push(id); },
      hasPointerCapture(id) { return this.captured.has(id); },
      releasePointerCapture(id) { this.captured.delete(id); this.releaseCalls.push(id); },
      setAttribute(name, value) { this.attributes[name] = value; },
      getBoundingClientRect: () => ({ ...rect }),
      remove() { host.children = host.children.filter((child) => child !== canvas); },
    });
    return canvas;
  };
  const observers = [];
  class Observer {
    disconnected = false;
    constructor(callback) { this.callback = callback; observers.push(this); }
    observe(target) { this.target = target; }
    disconnect() { this.disconnected = true; }
  }
  const disposedResources = [];
  const ownedResources = [];
  function track(resource) {
    ownedResources.push(resource);
    resource.addEventListener('dispose', () => disposedResources.push(resource));
    return resource;
  }
  let builtModel;
  let buildCount = 0;
  let ledger;
  const attachedPilots = [];
  const createStudio = (resources, pilotRoot) => {
    attachedPilots.push(pilotRoot);
    ledger = resources;
    buildCount++;
    if (options.realModel) {
      // Geometry and instancing are real; Canvas2D painting is intentionally inert.
      const gradient = { addColorStop() {} };
      const context = new Proxy({ createLinearGradient: () => gradient, createRadialGradient: () => gradient }, {
        get(target, key) { return target[key] ?? (() => {}); },
      });
      const textures = loadTs('./textures.ts', { three: THREE }, {
        document: { createElement: () => ({ getContext: () => context }) },
      });
      const builder = loadTs('./build-studio.ts', { three: THREE, './resources': resourceModule, './textures': textures, './view-config': { STUDIO_VIEW: view } });
      builtModel = builder.createStudio(resources, pilotRoot);
      for (const ledger of [resources.geometries, resources.materials, resources.textures, resources.instances]) ledger.forEach(track);
      builtModel.scene.traverse((object) => { if (object instanceof THREE.Light && object.castShadow) builtModel.light = object; });
      return builtModel;
    }
    const geometry = resources.geometry(track(new THREE.PlaneGeometry(1.2, 1.2)));
    const material = resources.material(track(new THREE.MeshBasicMaterial()));
    resources.texture(track(new THREE.Texture()));
    const instance = track(new THREE.InstancedMesh(geometry, material, 1));
    resources.instances.add(instance);
    if (options.ledgerFailure) {
      resources.geometry(track(new THREE.BoxGeometry()));
      const failing = options.ledgerFailure === 'instances' ? instance : geometry;
      failing.addEventListener('dispose', () => { throw new Error('Injected ledger release failure'); });
    }
    if (options.modelFailure) throw new Error('Injected partial model failure');
    const scene = new THREE.Scene();
    const targets = [...contract.PROJECT_IDS, 'studio'].map((id, index) => {
      const surface = new THREE.Mesh(geometry, material);
      surface.position.set(index === 3 ? 0 : index * 0.8 - 0.8, index === 3 ? 3.7 : 2, 0);
      surface.userData.projectId = id;
      scene.add(surface);
      return { id, surface, border: resources.material(track(new THREE.MeshBasicMaterial())) };
    });
    const light = new THREE.DirectionalLight();
    light.castShadow = true;
    scene.add(light);
    if (options.extraShadowLight) { const extra = new THREE.SpotLight(); extra.castShadow = true; scene.add(extra); }
    // Blocker fixtures below explicitly register live opaque meshes.
    builtModel = { scene, targets, light, occluders: [] };
    return builtModel;
  };
  const renderers = [];
  // CPU stand-in for WebGLRenderer. It models what the pipeline relies on (render targets,
  // camera layers, capability queries) and records every pass. `camera` is the last perspective
  // camera drawn; renderCount and robotFrames count passes that can see the live layer, which is
  // exactly one per frame on either path.
  class Renderer {
    shadowMap = {};
    info = { autoReset: true, render: { calls: 0, triangles: 0 }, memory: { geometries: 0, textures: 0 }, resets: 0, reset() { this.resets++; } };
    capabilities = { isWebGL2: true, maxSamples: options.maxSamples ?? 4 };
    extensions = { has: () => !options.noHalfFloat };
    debug = { checkShaderErrors: true, onShaderError: null };
    passes = [];
    target = null;
    renderCount = 0;
    shadowPasses = 0;
    disposeCount = 0;
    lossCount = 0;
    constructor(parameters) {
      this.parameters = parameters;
      if (options.rendererFailure) throw new Error('Injected constructor failure');
      renderers.push(this);
    }
    compiles = [];
    setClearColor() {}
    compile(scene, camera, targetScene) {
      const materials = new Set();
      scene.traverse((object) => { if (object.material) materials.add(object.material); });
      this.compiles.push({ target: this.target, scene, camera, targetScene, materials, renderCount: this.renderCount });
      return materials;
    }
    setPixelRatio(value) { this.dpr = value; }
    setSize(width, height) { this.size = [width, height]; }
    setRenderTarget(target) { this.target = target; }
    getRenderTarget() { return this.target; }
    getContext() {
      return { FRAMEBUFFER: 0x8D40, FRAMEBUFFER_COMPLETE: 0x8CD5, NO_ERROR: 0,
        checkFramebufferStatus: () => options.incompleteTarget ? 0 : 0x8CD5, getError: () => 0 };
    }
    render(scene, camera) {
      const perspective = camera.isPerspectiveCamera === true;
      const live = perspective && (camera.layers.mask & (1 << 1)) !== 0;
      this.passes.push({ kind: scene.isScene ? 'scene' : scene.material?.fragmentShader?.includes('gl_FragDepth') ? 'depth-pass' : 'fullscreen',
        mask: perspective ? camera.layers.mask : 0, target: this.target, toneMappingExposure: this.toneMappingExposure,
        composite: scene.isScene ? scene.getObjectByName('StudioRoomComposite') ?? null : null });
      if (options.renderFailure) throw new Error('Injected render failure');
      if (options.robotRenderFailure && live && scene.getObjectByName('StudioAssistantPlacement')) throw new Error('Injected optional robot draw failure');
      if ((options.postFailure || options.failures?.post) && !perspective) throw new Error('Injected post pass failure');
      if (!scene.isScene) return;
      this.camera = camera;
      scene.updateMatrixWorld(true);
      if (live) {
        this.renderCount++;
        options.onDraw?.(this.renderCount);
        this.robotFrames ??= [];
        this.robotFrames.push(builtModel.assistant?.occluders.filter((mesh) => mesh.visible && mesh.userData.identity).map((mesh) => mesh.userData.identity) ?? []);
      }
      if (this.shadowMap.needsUpdate) {
        this.shadowPasses++;
        // Three draws the shadow map with the main camera's layers when the shadow camera is on layer 0 only.
        (this.shadowMasks ??= []).push(camera.layers.mask);
        // Like WebGLShadowMap, a refresh reuses the light's existing map.
        builtModel.light.shadow.map ??= track(new THREE.WebGLRenderTarget(8, 8));
        builtModel.light.shadow.mapPass ??= track(new THREE.WebGLRenderTarget(8, 8));
        this.shadowMap.needsUpdate = false;
      }
      if (options.lossDuringRender) canvas.dispatchEvent(new Event('webglcontextlost'));
    }
    dispose() {
      this.disposeCount++;
      if (options.disposeFailure) throw new Error('Injected dispose failure');
    }
    forceContextLoss() { this.lossCount++; canvas.dispatchEvent(new Event('webglcontextlost')); }
  }
  const loads = [];
  const loadStudioPilot = (signal) => {
    const asset = { root: new THREE.Group(), disposals: 0, dispose() { this.disposals++; if (options.pilotDisposeFailure) throw new Error('Injected pilot dispose failure'); } };
    let resolve, reject;
    const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
    const request = { signal, asset, resolved: false, resolve() { this.resolved = true; resolve(asset); }, reject };
    loads.push(request);
    if (options.loadFailure) request.reject(new Error('Injected pilot load failure'));
    else if (!options.deferLoad) request.resolve();
    return promise;
  };
  const robotLoads = [];
  let robotImports = 0;
  const robotStatuses = [], assistantHovers = [], assistantActivations = [];
  const robotRuntime = {
    // Render-lane tests wrap the real presentation (an advance() double, a setPointer spy).
    createPresentation(asset) {
      const presentation = robotTest.presentationModule.createPresentation(asset);
      options.onPresentation?.(presentation);
      return presentation;
    },
    loadRobot(signal, beforeDecode) {
      let resolve, reject;
      const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
      robotLoads.push({ signal, beforeDecode, resolve, reject });
      return promise;
    },
  };
  const lookCalls = { creates: [], updates: [], disposals: 0 };
  const robotLook = {
    createRobotLook(...args) {
      lookCalls.creates.push(args);
      return {
        update(now, head, tray, camera, attention, reducedMotion, beatTime) {
          lookCalls.updates.push({ now, head: head.clone(), tray: tray.clone(), camera, attention, reducedMotion, beatTime });
        },
        dispose() { lookCalls.disposals++; },
      };
    },
  };
  const controllerModules = {
    three: { ...THREE, WebGLRenderer: Renderer },
    '@/lib/studio-contract': contract,
    '@/lib/studio-layout': layoutRule,
    './build-studio': { createStudio },
    './resources': resourceModule,
    './view-config': { ...viewConfig, STUDIO_VIEW: view, ASSISTANT_VIEW: options.assistantView ?? assistantView },
    './picking': picking,
    // Canvas rasterisation and its web fonts are exercised by the screen and browser suites.
    './screens/player': { createScreenPlayer: () => options.screenPlayer ?? null },
    './robot/look': robotLook,
    './render/pipeline': pipelineModule,
    './render/look': lookModule,
    './render/framing': framingModule,
    './load-pilot': { loadStudioPilot },
    get './robot/runtime'() { robotImports++; return robotRuntime; },
  };
  const { createStudioController } = loadTs('./controller.ts', controllerModules, { ResizeObserver: Observer, IntersectionObserver: Observer, AbortController });
  const statuses = [];
  const selections = [];
  const researchOpens = [];
  let controller;
  const mount = () => {
    sceneCanvasPending = true;
    controller = createStudioController(host, {
      selectedProjectId: options.selectedProjectId ?? null,
      projectFraming: options.projectFraming,
      arrival: options.arrival,
      onArrivalTagReady: options.onArrivalTagReady,
      onArrivalSettled: options.onArrivalSettled,
      reducedMotion: options.reducedMotion ?? false,
      interactionEnabled: options.interactionEnabled,
      viewCommand: options.viewCommand,
      assistant: options.assistant,
      assistantAnchors: options.assistantAnchors,
      onRobotStatusChange: (status) => robotStatuses.push(status),
      onAssistantHoverChange: (hovered) => { assistantHovers.push(hovered); options.onAssistantHoverChange?.(hovered); },
      onActivateAssistant: () => assistantActivations.push(true),
      onStatusChange: (status) => statuses.push(status),
      onOpenResearch: () => { researchOpens.push(true); options.onOpenResearch?.(); },
      onSelectProject: (id) => { selections.push(id); options.onSelectProject?.(id); },
    });
    return controller;
  };
  let nowMs = 0;
  const flush = async (now = nowMs) => {
    nowMs = now;
    for (let i = 0; i < 8; i++) await Promise.resolve();
    const queued = [...frames.values()];
    frames.clear();
    queued.forEach((callback) => callback(now));
    // A browser drains promise reactions after a frame, including the deferred robot import.
    for (let i = 0; i < 8; i++) await Promise.resolve();
  };
  const pressed = new Set();
  const event = (type, point, overrides = {}, target = canvas) => {
    const value = new Event(type, { cancelable: true });
    const { isTrusted = true, ...fields } = overrides;
    const pointerId = overrides.pointerId ?? 1;
    if (type === 'pointerdown') pressed.add(pointerId);
    const buttons = (type === 'pointerdown' || (type === 'pointermove' && pressed.has(pointerId))) ? 1 : 0;
    Object.assign(value, { clientX: point.x, clientY: point.y, pointerId: 1, isPrimary: true, pointerType: 'mouse', button: 0, buttons, detail: 1 }, fields);
    // CPU fixture only: synthetic trust and propagation model the browser trace,
    // without claiming that dispatchEvent creates trusted browser input.
    Object.defineProperties(value, { isTrusted: { value: isTrusted }, target: { value: target } });
    target.dispatchEvent(value);
    if (target !== document && !['pointerleave', 'pointerenter'].includes(type)) document.dispatchEvent(value);
    if (type === 'pointerup' || type === 'pointercancel') pressed.delete(pointerId);
    assert.equal(value.defaultPrevented, false, 'Pointer handlers must preserve normal scrolling');
  };
  const pointFor = (index) => {
    const position = builtModel.targets[index].surface.getWorldPosition(new THREE.Vector3()).project(renderers.at(-1).camera);
    return { x: rect.left + (position.x + 1) * rect.width / 2, y: rect.top + (1 - position.y) * rect.height / 2 };
  };
  const assertReleased = () => {
    assert.equal(frames.size, 0);
    assert.equal(canvas.captured.size, 0);
    assert.equal(host.children.length, 0);
    assert.equal(document.listenerCount + window.listenerCount + canvas.listenerCount, 0);
    assert.ok(observers.every((observer) => observer.disconnected));
    assert.equal(disposedResources.length, ownedResources.length);
    assert.equal(new Set(disposedResources).size, ownedResources.length, 'Each resource disposed once');
    for (const load of loads) if (load.resolved) assert.equal(load.asset.disposals, 1, 'Each resolved pilot disposed exactly once');
    for (const renderer of renderers) {
      assert.equal(renderer.disposeCount, 1);
      assert.equal(renderer.lossCount, 1);
    }
  };
  return {
    probes, view, loads, attachedPilots, mount, flush, event, pointFor, assertReleased, rect, host, document, window, frames, observers, statuses, selections, researchOpens, renderers,
    robotLoads, robotStatuses, assistantHovers, assistantActivations, lookCalls, get robotImports() { return robotImports; },
    get canvas() { return canvas; }, get model() { return builtModel; }, get buildCount() { return buildCount; },
    get ledger() { return ledger; },
  };
}

function mobileLayout(h, viewportWidth) {
  const gutter = viewportWidth <= 360 ? 16 : 20;
  h.window.innerWidth = viewportWidth;
  // Deliberately offset CSS fixture, not a measurement of the production shell.
  Object.assign(h.rect, { left: gutter + 1, top: 364, width: viewportWidth - 2 * gutter - 2, height: 352 });
}

function surfaceBox(h, target) {
  const positions = target.surface.geometry.getAttribute('position');
  const bounds = new THREE.Box2();
  for (let index = 0; index < positions.count; index++) {
    const point = new THREE.Vector3().fromBufferAttribute(positions, index)
      .applyMatrix4(target.surface.matrixWorld).project(h.renderers.at(-1).camera);
    bounds.expandByPoint(new THREE.Vector2(h.rect.left + (point.x + 1) * h.rect.width / 2, h.rect.top + (1 - point.y) * h.rect.height / 2));
  }
  return { center: bounds.getCenter(new THREE.Vector2()), width: bounds.max.x - bounds.min.x, height: bounds.max.y - bounds.min.y };
}

function exactTargetAt(h, point) {
  const ray = new THREE.Raycaster();
  ray.setFromCamera(new THREE.Vector2((point.x - h.rect.left) / h.rect.width * 2 - 1, 1 - (point.y - h.rect.top) / h.rect.height * 2), h.renderers.at(-1).camera);
  const hit = ray.intersectObjects(h.model.targets.map((target) => target.surface), false)[0];
  return h.model.targets.find((target) => target.surface === hit?.object)?.id ?? null;
}

function finishClick(h, point, pointerType = 'touch', overrides = {}) {
  if (pointerType === 'touch') {
    h.event('touchend', point, { pointerType, ...overrides });
    h.event('pointerout', point, { pointerType, ...overrides });
    h.event('pointerleave', point, { pointerType, ...overrides });
  }
  h.event('mousedown', point);
  h.event('mouseup', point);
  // PointerEvent click need not be primary; identity comes from the completed gesture.
  h.event('click', point, { pointerType, isPrimary: false, ...overrides });
}

function tap(h, point, pointerType = 'touch', overrides = {}) {
  const previous = h.selections.length;
  const previousResearch = h.researchOpens.length;
  h.event('pointerdown', point, { pointerType, ...overrides });
  h.event(pointerType === 'touch' ? 'touchstart' : 'mousedown', point, { pointerType, ...overrides });
  h.event('pointerup', point, { pointerType, ...overrides });
  finishClick(h, point, pointerType, overrides);
  if (h.researchOpens.length > previousResearch) return 'studio';
  return h.selections.length > previous ? h.selections.at(-1) : null;
}

for (const width of [320, 390]) for (const reducedMotion of [true, false]) {
  test(`CPU event-order fixture: ${width}px ${reducedMotion ? 'reduced' : 'ordinary'} motion ends on heading after compatibility focus`, async () => {
    let active = 'BODY';
    let hash = '';
    let historyWrites = 0;
    let stage = '';
    const selectionsAt = [];
    const h = harness({ mobile: true, reducedMotion, onSelectProject(id) {
      selectionsAt.push(stage);
      const next = `#project-${id}`;
      if (hash !== next) historyWrites++;
      hash = next;
      active = `project-${id}-heading`;
    } });
    mobileLayout(h, width);
    const controller = h.mount();
    await h.flush();
    const point = h.pointFor(0);
    const trace = [];
    for (const type of ['pointerdown', 'touchstart', 'pointerup', 'touchend', 'pointerout', 'pointerleave', 'mousedown', 'mouseup', 'click']) {
      stage = type;
      h.event(type, point, { pointerType: 'touch', isPrimary: type !== 'click' });
      // Simulate the observed browser default focus action. Early selection +
      // instant scroll retargets to work; otherwise mousedown focuses canvas.
      if (type === 'mousedown') active = hash && reducedMotion ? 'work' : 'CANVAS';
      trace.push({ type, active, count: h.selections.length });
    }
    assert.equal(active, 'project-dissertation-heading', JSON.stringify(trace));
    assert.deepEqual(selectionsAt, ['click'], 'No callback before compatibility focus has completed');
    assert.deepEqual(h.selections, ['dissertation']);
    assert.equal(historyWrites, 1, 'One synthetic navigation/history write');
    h.event('click', point, { pointerType: 'touch' });
    assert.equal(h.selections.length, 1, 'Repeated click without a fresh gesture cannot select');
    assert.equal(historyWrites, 1);
    controller.dispose();
    h.assertReleased();
  });
}

test('mouse, pen and touch commit once per complete gesture; repeated/double activation needs a new gesture', async () => {
  for (const pointerType of ['mouse', 'pen', 'touch']) {
    const h = harness();
    const controller = h.mount();
    await h.flush();
    const point = h.pointFor(0);
    h.event('pointerdown', point, { pointerType });
    h.event('pointerup', point, { pointerType });
    assert.equal(h.selections.length, 0, 'Pointerup only qualifies the gesture');
    finishClick(h, point, pointerType);
    assert.deepEqual(h.selections, ['dissertation']);
    finishClick(h, point, pointerType, { detail: 2 });
    assert.equal(h.selections.length, 1, 'A duplicate click is consumed');
    assert.equal(tap(h, point, pointerType, { detail: 2 }), 'dissertation');
    assert.equal(h.selections.length, 2, 'A second complete gesture selects once');
    h.event('dblclick', point, { pointerType, detail: 2 });
    assert.equal(h.selections.length, 2);
    controller.dispose();
    h.assertReleased();
  }
});

for (const phase of ['active', 'completed']) {
  test(`${phase} gestures cannot select after scroll, resize, hiding, offscreen, cancellation, loss or disposal`, async () => {
    for (const pointerType of ['touch', 'pen']) for (const cancellation of ['scroll', 'blur', 'resize', 'host-resize', 'hidden', 'offscreen', 'pointercancel', 'outside-down', 'outside-click', 'context-loss', 'dispose']) {
      const h = harness();
      const controller = h.mount();
      await h.flush();
      const point = h.pointFor(0);
      const input = { pointerType };
      h.event('pointerdown', point, input);
      if (phase === 'completed') h.event('pointerup', point, input);
      switch (cancellation) {
        case 'scroll': h.window.dispatchEvent(new Event('scroll')); break;
        case 'blur': h.window.dispatchEvent(new Event('blur')); break;
        case 'resize': h.window.dispatchEvent(new Event('resize')); break;
        case 'host-resize': h.observers[0].callback([]); break;
        case 'hidden':
          h.document.hidden = true;
          h.document.dispatchEvent(new Event('visibilitychange'));
          h.document.hidden = false;
          h.document.dispatchEvent(new Event('visibilitychange'));
          break;
        case 'offscreen':
          h.observers[1].callback([{ target: h.host, isIntersecting: false }]);
          h.observers[1].callback([{ target: h.host, isIntersecting: true }]);
          break;
        case 'pointercancel': h.event('pointercancel', point, input); break;
        case 'outside-down': h.event('pointerdown', point, input, h.document); break;
        case 'outside-click': h.event('click', point, input, h.document); break;
        case 'context-loss': h.canvas.dispatchEvent(new Event('webglcontextlost')); break;
        case 'dispose': controller.dispose(); break;
      }
      if (phase === 'active') h.event('pointerup', point, input);
      finishClick(h, point, pointerType);
      assert.deepEqual(h.selections, [], `${pointerType} ${phase}: ${cancellation} must invalidate the sequence`);
      controller.dispose();
      h.assertReleased();
    }
  });
}

test('active leaves, drag excursions, mismatched up and second pointers cannot become completed clicks', async () => {
  for (const pointerType of ['touch', 'pen']) for (const change of ['pointerout', 'pointerleave', 'drag-return', 'up-drag', 'wrong-id', 'wrong-type', 'secondary', 'right-button', 'second-pointer', 'untrusted-down', 'untrusted-up']) {
    const h = harness();
    const controller = h.mount();
    await h.flush();
    const point = h.pointFor(0);
    const input = { pointerType };
    h.event('pointerdown', point, { ...input, isTrusted: change !== 'untrusted-down' });
    if (['pointerout', 'pointerleave'].includes(change)) h.event(change, point, input);
    if (change === 'drag-return') h.event('pointermove', { x: point.x + 8.01, y: point.y }, input);
    if (change === 'second-pointer') h.event('pointerdown', point, { ...input, pointerId: 2, isPrimary: false });
    h.event('pointerup', change === 'up-drag' ? { x: point.x + 8.01, y: point.y } : point, {
      ...input, pointerId: change === 'wrong-id' ? 2 : 1, pointerType: change === 'wrong-type' ? (pointerType === 'touch' ? 'pen' : 'touch') : pointerType,
      isPrimary: change !== 'secondary', button: change === 'right-button' ? 2 : 0, isTrusted: change !== 'untrusted-up',
    });
    finishClick(h, point, pointerType);
    assert.deepEqual(h.selections, [], `${pointerType}: ${change}`);
    controller.dispose();
    h.assertReleased();
  }
});

test('unrelated, programmatic and stale clicks consume no selection and cannot be retried', async () => {
  for (const change of ['wrong-id', 'wrong-type', 'wrong-position', 'untrusted', 'no-detail', 'no-pointer', 'right-button', 'new-down', 'new-invalid-down', 'other-up']) {
    const h = harness();
    const controller = h.mount();
    await h.flush();
    const point = h.pointFor(0);
    const touch = { pointerType: 'touch' };
    assert.equal(tap(h, point), 'dissertation', 'An otherwise valid trusted sequence must select');
    h.selections.length = 0;
    h.event('click', point, touch);
    assert.deepEqual(h.selections, [], 'Click requires a completed gesture');
    h.event('pointerdown', point, touch);
    h.event('pointerup', point, touch);
    // Satisfy the compatibility-focus prerequisite before changing one click
    // property, so identity/displacement failures reach their intended guards.
    h.event('mousedown', point);
    if (change === 'new-down') h.event('pointerdown', point, { ...touch, pointerId: 2 });
    if (change === 'new-invalid-down') h.event('pointerdown', point, { ...touch, pointerId: 2, isPrimary: false });
    if (change === 'other-up') h.event('pointerup', point, { ...touch, pointerId: 2 });
    h.event('click', change === 'wrong-position' ? { x: point.x + 9, y: point.y } : point, {
      ...touch, pointerId: change === 'wrong-id' ? 2 : change === 'no-pointer' ? undefined : 1,
      pointerType: change === 'wrong-type' ? 'mouse' : change === 'no-pointer' ? undefined : 'touch',
      isTrusted: change !== 'untrusted', detail: change === 'no-detail' ? 0 : 1, button: change === 'right-button' ? 2 : 0,
    });
    h.event('click', point, touch);
    assert.deepEqual(h.selections, [], change);
    controller.dispose();
    h.assertReleased();
  }
});

test('completed touch and pen tolerate click coordinate rounding and release leaves, but mouse leaving cancels', async () => {
  for (const pointerType of ['touch', 'mouse', 'pen']) {
    const h = harness();
    const controller = h.mount();
    await h.flush();
    const point = h.pointFor(0);
    h.event('pointerdown', point, { pointerType });
    h.event('pointerup', point, { pointerType });
    h.event('pointerout', point, { pointerType });
    h.event('pointerleave', point, { pointerType });
    h.event('mousedown', point);
    h.event('click', { x: Math.floor(point.x), y: Math.floor(point.y) }, { pointerType, isPrimary: false });
    assert.deepEqual(h.selections, pointerType === 'mouse' ? [] : ['dissertation']);
    controller.dispose();
    h.assertReleased();
  }
});

for (const exactHit of [true, false]) {
  test(`non-hover pen release ${exactHit ? 'commits an exact hit once at click' : 'rejects a nearby touch-only hit'}`, async () => {
    let stage = '';
    const selectionsAt = [];
    const h = harness({ mobile: true, onSelectProject() { selectionsAt.push(stage); } });
    mobileLayout(h, 320);
    const controller = h.mount();
    await h.flush();
    const x = h.rect.left + 100;
    const y = h.rect.top + 150;
    placeSurface(h, 0, x, y, 4, 4);
    placeSurface(h, 1, x + 80, y, 4, 4);
    placeSurface(h, 2, x + 130, y, 4, 4);
    const point = { x, y: exactHit ? y : y + 20 };
    assert.equal(exactTargetAt(h, point), exactHit ? 'dissertation' : null);
    assert.equal(tap(h, point), 'dissertation', 'Touch accepts both the exact surface and its nearby expanded region');
    h.selections.length = 0;
    selectionsAt.length = 0;
    for (const type of ['pointerdown', 'pointerup', 'pointerout', 'pointerleave', 'mousedown', 'mouseup', 'click']) {
      stage = type;
      h.event(type, point, { pointerType: 'pen', isPrimary: type !== 'click', buttons: type === 'pointerdown' ? 1 : 0 });
      if (type !== 'click') assert.deepEqual(h.selections, [], `${type} must not commit`);
    }
    assert.deepEqual(h.selections, exactHit ? ['dissertation'] : []);
    assert.deepEqual(selectionsAt, exactHit ? ['click'] : []);
    h.event('click', point, { pointerType: 'pen', isPrimary: false, detail: 2 });
    h.event('dblclick', point, { pointerType: 'pen', detail: 2 });
    assert.deepEqual(h.selections, exactHit ? ['dissertation'] : [], 'Release cannot commit twice');
    controller.dispose();
    h.assertReleased();
  });
}

test('released pen boundaries with wrong identity, type or held buttons cancel the pending click', async () => {
  for (const type of ['pointerout', 'pointerleave']) for (const mismatch of [{ pointerId: 2 }, { pointerType: 'touch' }, { pointerType: 'mouse' }, { buttons: 1 }]) {
    const h = harness();
    const controller = h.mount();
    await h.flush();
    const point = h.pointFor(0);
    const pen = { pointerType: 'pen' };
    h.event('pointerdown', point, pen);
    h.event('pointerup', point, pen);
    h.event(type, point, { ...pen, ...mismatch });
    h.event('pointerout', point, pen);
    h.event('pointerleave', point, pen);
    finishClick(h, point, 'pen');
    h.event('click', point, pen);
    assert.deepEqual(h.selections, [], `${type}: ${JSON.stringify(mismatch)}`);
    controller.dispose();
    h.assertReleased();
  }
});

function placeSurface(h, index, x, y, width, height) {
  // Explicit CSS-pixel fixture, independent of the production bounds algorithm.
  const camera = h.renderers.at(-1).camera;
  const surface = h.model.targets[index].surface;
  const distance = 5;
  const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * distance;
  const halfWidth = halfHeight * camera.aspect;
  surface.position.set(((x - h.rect.left) / h.rect.width * 2 - 1) * halfWidth,
    (1 - (y - h.rect.top) / h.rect.height * 2) * halfHeight, -distance).applyMatrix4(camera.matrixWorld);
  surface.quaternion.copy(camera.quaternion);
  surface.scale.set(width * 2 * halfWidth / h.rect.width / 1.2, height * 2 * halfHeight / h.rect.height / 1.2, 1);
  h.model.scene.updateMatrixWorld(true);
}

test('perspective 390px and 320px fixtures accept 44px touch corners and edges before and after resize', async () => {
  for (const initialWidth of [390, 320]) {
    const h = harness({ mobile: true });
    mobileLayout(h, initialWidth);
    const controller = h.mount();
    await h.flush();
    for (const width of [initialWidth, initialWidth === 390 ? 320 : 390]) {
      mobileLayout(h, width);
      h.observers[0].callback([]);
      await h.flush();
      h.model.targets.forEach((_, i) => placeSurface(h, i, h.rect.left + 50 + (i % 3) * 80, h.rect.top + (i === 3 ? 240 : 150), 8, 8));
      for (const target of h.model.targets) {
        const box = surfaceBox(h, target);
        assert.ok(box.width < 44 && box.height < 44, 'The controlled projected fixture needs enlargement on both axes');
        for (const [dx, dy] of [[-22, -22], [22, -22], [-22, 22], [22, 22], [-22, 0], [22, 0], [0, -22], [0, 22]]) {
          const point = { x: box.center.x + dx, y: box.center.y + dy };
          assert.notEqual(exactTargetAt(h, point), target.id, 'Probe must be outside the portrait surface');
          const expected = target.id;
          assert.ok(expected, 'Every nominal 44px edge/corner has an eligible project');
          assert.equal(tap(h, point), expected, `${width}px ${target.id} edge (${dx}, ${dy})`);
          assert.equal(tap(h, point, 'mouse'), exactTargetAt(h, point), 'Mouse keeps exact-surface picking');
          assert.equal(tap(h, point, 'pen'), exactTargetAt(h, point), 'Pen keeps exact-surface picking');
        }
      }
    }
    assert.equal(h.buildCount, 1);
    controller.dispose();
    h.assertReleased();
  }
});

test('screen updates reuse the room cache, holds skip rendering and reduced motion returns to demand', async () => {
  let nextPicture = true, released = false;
  const paints = [];
  const player = { status: 'ready', dim() {}, dispose() { released = true; },
    draw(time, reduced) { paints.push([time, reduced]); const changed = nextPicture; nextPicture = false; return changed; } };
  const h = harness({ screenPlayer: player });
  const controller = h.mount();
  await h.flush(0);
  const rooms = Number(h.canvas.dataset.studioRoomRenders), frames = Number(h.canvas.dataset.studioRenderCount);
  await h.flush(40);
  assert.equal(Number(h.canvas.dataset.studioRenderCount), frames, 'unchanged picture and no robot need no frame');
  nextPicture = true; await h.flush(80);
  assert.equal(Number(h.canvas.dataset.studioRenderCount), frames + 1);
  assert.equal(Number(h.canvas.dataset.studioRoomRenders), rooms);
  nextPicture = true;
  controller.update({ selectedProjectId: null, reducedMotion: true }); await h.flush(120);
  assert.equal(Number(h.canvas.dataset.studioRoomRenders), rooms + 1, 'the still is cached once');
  assert.equal(h.frames.size, 0);
  assert.deepEqual(paints.at(-1), [120, true]);
  controller.dispose(); assert.equal(released, true); h.assertReleased();
});

test('the raised monitor has hover, distinct mouse and tap navigation, and no selection or camera motion', async () => {
  const h = harness();
  const controller = h.mount();
  await h.flush();
  const point = h.pointFor(3), before = cameraPose(h);
  h.event('pointermove', point, { pointerType: 'mouse' });
  assert.equal(h.canvas.style.cursor, 'pointer');
  assert.equal(h.model.targets[3].border.color.getHexString(), 'fff3d4');
  for (const pointerType of ['mouse', 'touch']) assert.equal(tap(h, point, pointerType), 'studio');
  assert.equal(h.researchOpens.length, 2);
  assert.deepEqual(h.selections, []);
  await h.flush();
  assert.deepEqual(cameraPose(h), before);
  controller.dispose();
  h.assertReleased();
});

test('overlapping touch regions use nearest centers, canonical ties, then exact-surface priority', async () => {
  for (const width of [390, 320]) {
    const h = harness({ mobile: true });
    mobileLayout(h, width);
    const controller = h.mount();
    await h.flush();
    const x = h.rect.left + 100;
    const y = h.rect.top + 150;
    placeSurface(h, 0, x, y, 4, 4);
    placeSurface(h, 1, x + 20, y, 4, 4);
    placeSurface(h, 2, x + 90, y, 4, 4);
    assert.equal(exactTargetAt(h, { x: x + 7, y: y + 15 }), null);
    assert.equal(tap(h, { x: x + 7, y: y + 15 }), 'dissertation');
    assert.equal(tap(h, { x: x + 13, y: y + 15 }), 'copilot');
    // Coincident centers produce an exact distance tie, even with reversed model ordering.
    placeSurface(h, 1, x, y, 4, 4);
    h.model.targets.reverse();
    assert.equal(tap(h, { x, y: y + 20 }), 'dissertation');
    h.model.targets.reverse();
    // A wide surface covers the probe while a different (missed) tiny surface is nearer.
    placeSurface(h, 0, x, y, 4, 4);
    placeSurface(h, 1, x + 20, y, 40, 20);
    const exact = { x: x + 3, y: y + 3 };
    assert.equal(exactTargetAt(h, exact), 'copilot');
    assert.equal(tap(h, exact), 'copilot', 'An exact visual hit must win over the nearer center');
    controller.dispose();
    h.assertReleased();
  }
});

test('enlarged regions stay bounded and cancel touches on page scroll, drag, or pointer cancellation', async () => {
  const h = harness({ mobile: true });
  mobileLayout(h, 320);
  const controller = h.mount();
  await h.flush();
  const x = h.rect.left + 100;
  const y = h.rect.top + 150;
  placeSurface(h, 0, x, y, 4, 4);
  placeSurface(h, 1, x + 80, y, 4, 4);
  placeSurface(h, 2, x + 130, y, 4, 4);
  const point = { x, y: y + 20 };
  assert.equal(tap(h, point), 'dissertation');
  for (const offset of [{ x: 22.01, y: 0 }, { x: 0, y: 22.01 }]) {
    assert.equal(tap(h, { x: x + offset.x, y: y + offset.y }), null, 'Outside the minimum footprint must miss');
  }
  const previous = h.selections.length;
  h.event('pointerdown', point, { pointerType: 'touch' });
  h.window.dispatchEvent(new Event('scroll'));
  h.event('pointerup', point, { pointerType: 'touch' });
  finishClick(h, point);
  assert.equal(h.selections.length, previous, 'Page scrolling cancels a pending tap');
  h.event('pointerdown', point, { pointerType: 'touch' });
  h.event('pointermove', { x: point.x + 8.01, y: point.y }, { pointerType: 'touch' });
  h.event('pointerup', point, { pointerType: 'touch' });
  finishClick(h, point);
  h.event('pointerdown', point, { pointerType: 'touch' });
  h.event('pointercancel', point, { pointerType: 'touch' });
  h.event('pointerup', point, { pointerType: 'touch' });
  finishClick(h, point);
  assert.equal(h.selections.length, previous, 'Returning after a drag or cancellation must not select');
  assert.equal(h.window.listenerOptions.get('scroll').passive, true);
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'click']) assert.equal(h.canvas.listenerOptions.get(type)?.passive, true);
  assert.equal(tap(h, { x: h.rect.left - 1, y }), null, 'No picking outside the canvas');
  controller.dispose();
  h.assertReleased();
});

for (const failingKind of ['instances', 'geometries']) {
  test(`ledger ${failingKind} failure attempts all later disposals, clears sets, and rethrows the first error`, async () => {
    const resources = new resourceModule.SceneResources();
    const disposed = [];
    const owned = {};
    const firstError = new Error('First ledger failure');
    for (const [kind, factory] of Object.entries({
      instances: () => new THREE.InstancedMesh(), geometries: () => new THREE.BufferGeometry(),
      materials: () => new THREE.MeshBasicMaterial(), textures: () => new THREE.Texture(),
    })) {
      owned[kind] = [factory(), factory()];
      owned[kind].forEach((resource, index) => {
        resources[kind].add(resource);
        resource.addEventListener('dispose', () => disposed.push(`${kind}:${index}`));
      });
    }
    owned[failingKind][0].addEventListener('dispose', () => { throw firstError; });
    owned.materials[0].addEventListener('dispose', () => { throw new Error('Later failure'); });
    assert.throws(() => resources.dispose(), (error) => error === firstError);
    assert.deepEqual(disposed, ['instances:0', 'instances:1', 'geometries:0', 'geometries:1', 'materials:0', 'materials:1', 'textures:0', 'textures:1']);
    for (const kind of Object.keys(owned)) assert.equal(resources[kind].size, 0);
    assert.doesNotThrow(() => resources.dispose());
    assert.equal(disposed.length, 8, 'A repeated disposal is inert');
  });

  test(`controller releases renderer/canvas after an early ${failingKind} disposal throws`, async () => {
    const h = harness({ ledgerFailure: failingKind });
    const controller = h.mount();
    await h.flush();
    assert.doesNotThrow(() => controller.dispose());
    assert.doesNotThrow(() => h.ledger.dispose());
    controller.dispose();
    h.assertReleased();
  });
}

test('loading precedes a successful render; demand updates coalesce and reuse the model', async () => {
  const h = harness();
  const controller = h.mount();
  assert.deepEqual(h.statuses, ['loading']);
  assert.equal(h.host.children.length, 1);
  assert.equal(h.canvas.attributes['aria-hidden'], 'true');
  assert.equal(h.canvas.tabIndex, -1);
  assert.equal(h.frames.size, 0, 'No render is queued before the pilot resolves');
  await h.flush();
  assert.deepEqual(h.statuses, ['loading', 'ready']);
  assert.equal(h.frames.size, 0);
  controller.update({ selectedProjectId: 'copilot', reducedMotion: false });
  controller.update({ selectedProjectId: 'typeforge', reducedMotion: true });
  assert.equal(h.frames.size, 1);
  await h.flush();
  controller.update({ selectedProjectId: 'typeforge', reducedMotion: false });
  assert.equal(h.frames.size, 0, 'Motion preference changes need no animated work');
  assert.equal(h.buildCount, 1);
  assert.equal(h.renderers[0].shadowPasses, 1);
  assert.equal(h.renderers[0].dpr, 1.5);
  controller.dispose();
  controller.dispose();
  h.assertReleased();
});

test('renderer density preserves low native ratios and CSS-space picking through desktop and small resizes', async () => {
  const h = harness();
  h.window.devicePixelRatio = 1.25;
  const controller = h.mount();
  await h.flush();
  const pose = cameraPose(h);
  const desktopPoint = h.pointFor(1);
  for (const [width, height, viewportWidth, nativeDpr, renderDpr] of [
    [900, 620, 1440, 1.25, 1.25],
    [390, 520, 390, 0.75, 0.75],
    [900, 620, 1440, 1.25, 1.25],
    [900, 620, 1440, 2, 1.5],
  ]) {
    Object.assign(h.rect, { width, height });
    Object.assign(h.window, { innerWidth: viewportWidth, devicePixelRatio: nativeDpr });
    h.observers[0].callback([]);
    await h.flush();
    assert.equal(h.renderers[0].dpr, renderDpr);
    assert.equal(h.window.devicePixelRatio, nativeDpr, 'Only renderer density changes');
    assert.deepEqual(h.renderers[0].size, [width, height], 'Renderer receives CSS dimensions');
    assert.deepEqual(cameraPose(h), pose, 'Density and aspect changes preserve the fixed eye and look');
    const point = h.pointFor(1);
    if (width === 900) assert.deepEqual(point, desktopPoint, 'Desktop CSS target stays fixed across density changes');
    for (const pointerType of ['mouse', 'pen', 'touch']) assert.equal(tap(h, point, pointerType), 'copilot');
  }
  controller.dispose();
  h.assertReleased();
});

test('real Three raycasting uses the offset canvas, supports touch, and ignores drags', async () => {
  const h = harness();
  const controller = h.mount();
  await h.flush();
  for (let index = 0; index < 3; index++) {
    const point = h.pointFor(index);
    tap(h, point);
  }
  assert.deepEqual(h.selections, ['dissertation', 'copilot', 'typeforge']);
  const point = h.pointFor(1);
  h.event('pointerdown', point);
  h.event('pointermove', { x: point.x + 20, y: point.y });
  h.event('pointerup', point);
  finishClick(h, point, 'mouse');
  h.event('pointerdown', point);
  h.event('pointercancel', point);
  h.event('pointerup', point);
  finishClick(h, point, 'mouse');
  assert.equal(h.selections.length, 3);
  h.event('pointermove', point);
  assert.equal(h.canvas.style.cursor, 'pointer');
  controller.update({ selectedProjectId: 'copilot', reducedMotion: false });
  h.event('pointerleave', point);
  assert.equal(h.canvas.style.cursor, '');
  assert.equal(h.model.targets[1].border.color.getHexString(), 'ffc779');
  h.rect.width = 390;
  h.rect.height = 520;
  h.window.innerWidth = 390;
  h.observers[0].callback([]);
  await h.flush();
  const resized = h.pointFor(0);
  tap(h, resized, 'mouse');
  assert.equal(h.selections.at(-1), 'dissertation');
  assert.equal(h.renderers[0].dpr, 1.5);
  controller.dispose();
  h.assertReleased();
});

test('desktop and mobile cameras use configured fixed eye and perspective; whole-room orthographic fit is intentionally removed', async () => {
  for (const mobile of [false, true]) {
    const h = harness({ mobile });
    const controller = h.mount();
    await h.flush();
    const camera = h.renderers[0].camera;
    assert.equal(camera.isPerspectiveCamera, true);
    assert.deepEqual(camera.position.toArray(), h.view.eye);
    assert.equal(camera.fov, mobile ? h.view.mobileFov : h.view.desktopFov);
    const home = mobile ? h.view.mobileHome : h.view.desktopHome;
    const direction = camera.getWorldDirection(new THREE.Vector3());
    assert.ok(Math.abs(THREE.MathUtils.radToDeg(Math.atan2(direction.x, -direction.z)) - home.yaw) < 1e-9);
    assert.ok(Math.abs(THREE.MathUtils.radToDeg(Math.asin(direction.y)) - home.pitch) < 1e-9);
    controller.dispose();
    h.assertReleased();
  }
});

test('sibling model integrates: each actual monitor is reachable and selectable with live occluders at both viewport sizes', { skip: !existsSync(new URL('./view-config.ts', import.meta.url)) }, async () => {
  for (const mobile of [false, true]) {
    const h = harness({ mobile, realModel: true });
    const controller = h.mount();
    await h.flush();
    assert.deepEqual(h.statuses, ['loading', 'ready']);
    let sequence = 0;
    async function command(action) { controller.update({ selectedProjectId: null, reducedMotion: false, viewCommand: { action, sequence: ++sequence } }); await h.flush(); }
    assert.ok(h.model.occluders.length > 0, 'Art must supply live blockers after batching');
    assert.ok(h.model.occluders.every((object) => object.parent), 'No detached pre-batch blockers');
    for (let index = 0; index < h.model.targets.length; index++) {
      await command('reset');
      for (let step = 0; step < 15; step++) await command('left');
      let selected = false;
      for (let step = 0; step < 15; step++) {
        const point = h.pointFor(index);
        if (point.x >= h.rect.left && point.x <= h.rect.left + h.rect.width && point.y >= h.rect.top && point.y <= h.rect.top + h.rect.height
          && exactTargetAt(h, point) === h.model.targets[index].id && tap(h, point, 'mouse') === h.model.targets[index].id) { selected = true; break; }
        await command('right');
      }
      assert.ok(selected, `Actual ${mobile ? 'portrait' : 'desktop'} monitor ${h.model.targets[index].id} must remain reachable`);
    }
    controller.dispose();
    h.assertReleased();
  }
});

test('hidden and offscreen scenes cancel work and resume with the latest size', async () => {
  const h = harness();
  const controller = h.mount();
  h.document.hidden = true;
  h.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(h.frames.size, 0);
  controller.update({ selectedProjectId: 'copilot', reducedMotion: true });
  h.observers[0].callback([]);
  assert.equal(h.frames.size, 0);
  h.document.hidden = false;
  h.document.dispatchEvent(new Event('visibilitychange'));
  await h.flush();
  const intersection = h.observers[1];
  intersection.callback([{ target: h.host, isIntersecting: false }]);
  h.window.dispatchEvent(new Event('resize'));
  assert.equal(h.frames.size, 0);
  h.rect.width = 800;
  intersection.callback([{ target: h.host, isIntersecting: true }]);
  assert.equal(h.frames.size, 1);
  await h.flush();
  assert.deepEqual(h.renderers[0].size, [800, 620]);
  controller.dispose();
  h.assertReleased();
});

test('zero-size host waits without a loop or premature ready status', async () => {
  const h = harness();
  h.rect.width = 0;
  const controller = h.mount();
  await h.flush();
  assert.deepEqual(h.statuses, ['loading']);
  assert.equal(h.frames.size, 0);
  h.rect.width = 900;
  h.observers[0].callback([]);
  await h.flush();
  assert.deepEqual(h.statuses, ['loading', 'ready']);
  controller.dispose();
  h.assertReleased();
});

for (const failure of ['rendererFailure', 'modelFailure', 'renderFailure', 'lossDuringRender']) {
  test(`${failure} reports unavailable and releases all acquired resources`, async () => {
    const h = harness({ [failure]: true });
    const controller = h.mount();
    await h.flush();
    assert.deepEqual(h.statuses, ['loading', 'unavailable']);
    controller.dispose();
    h.assertReleased();
  });
}

test('context loss after ready cleans up once even when renderer disposal throws', async () => {
  const h = harness({ disposeFailure: true });
  const controller = h.mount();
  await h.flush();
  controller.update({ selectedProjectId: 'copilot', reducedMotion: false });
  h.canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.deepEqual(h.statuses, ['loading', 'ready', 'unavailable']);
  controller.dispose();
  h.assertReleased();
});

test('five mount/cleanup cycles guard retained RAF, observer and event callbacks', async () => {
  const h = harness();
  for (let index = 0; index < 5; index++) {
    const controller = h.mount();
    await Promise.resolve();
    const lateFrame = [...h.frames.values()][0];
    const latePointer = [...h.canvas.listeners.get('pointerup')][0];
    const lateClick = [...(h.canvas.listeners.get('click') ?? [])][0];
    await h.flush();
    controller.dispose();
    const statusCount = h.statuses.length;
    lateFrame(0);
    latePointer({});
    lateClick?.({});
    for (const observer of h.observers) observer.callback([{ target: h.host, isIntersecting: true }]);
    controller.update({ selectedProjectId: 'typeforge', reducedMotion: false });
    assert.equal(h.statuses.length, statusCount);
    h.assertReleased();
  }
});

test('React adapter keeps one controller and forwards the latest callbacks and state', async () => {
  // Minimal hook scheduling checks the adapter contract; this is not a React/browser StrictMode test.
  const hooks = [];
  let cursor = 0;
  let effects = [];
  const mountedControllers = [];
  const messages = [];
  const react = {
    useRef(value) {
      const slot = cursor++;
      return hooks[slot] ??= { current: value };
    },
    useLayoutEffect(effect, dependencies) {
      const slot = cursor++;
      const previous = hooks[slot];
      if (!previous || dependencies.some((value, index) => value !== previous.dependencies[index])) {
        effects.push(() => {
          previous?.cleanup?.();
          hooks[slot] = { dependencies, cleanup: effect() };
        });
      }
    },
  };
  const { default: StudioScene } = loadTs('../StudioScene.tsx', {
    react,
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
    './scene/controller': {
      createStudioController(host, props) {
        const instance = { host, props, updates: [], disposals: 0, update(state) { this.updates.push(state); }, dispose() { this.disposals++; } };
        mountedControllers.push(instance);
        props.onStatusChange('loading');
        return instance;
      },
    },
  });
  const host = {};
  function commit(props) {
    cursor = 0;
    const node = StudioScene(props);
    node.props.ref.current = host;
    const queued = effects;
    effects = [];
    queued.forEach((effect) => effect());
  }
  const original = {
    selectedProjectId: null, reducedMotion: false,
    onSelectProject: (id) => messages.push(`old:${id}`),
    onStatusChange: (status) => messages.push(`old:${status}`),
  };
  commit(original);
  const sharedAssistant = robotTest.input({ count: 2 });
  commit({
    ...original, selectedProjectId: 'copilot', reducedMotion: true,
    assistant: sharedAssistant, projectFraming: 'screen', arrival: true,
    onArrivalSettled: () => messages.push('new:arrival'),
    onSelectProject: (id) => messages.push(`new:${id}`),
    onStatusChange: (status) => messages.push(`new:${status}`),
    onActivateAssistant: () => messages.push('new:assistant'),
    onAssistantHoverChange: (hovered) => messages.push(`new:hover:${hovered}`),
    onRobotStatusChange: (status) => messages.push(`new:robot:${status}`),
  });
  assert.equal(mountedControllers.length, 1);
  mountedControllers[0].props.onSelectProject('typeforge');
  mountedControllers[0].props.onStatusChange('ready');
  assert.deepEqual(messages, ['old:loading', 'new:typeforge', 'new:ready']);
  assert.equal(mountedControllers[0].updates.at(-1).assistant.snapshot, sharedAssistant.snapshot, 'commit-phase delivery preserves the one snapshot identity');
  mountedControllers[0].props.onActivateAssistant();
  mountedControllers[0].props.onAssistantHoverChange(true);
  mountedControllers[0].props.onRobotStatusChange('ready');
  assert.deepEqual(messages.slice(-3), ['new:assistant', 'new:hover:true', 'new:robot:ready']);
  mountedControllers[0].props.onArrivalSettled();
  assert.equal(messages.at(-1), 'new:arrival');
  assert.equal(mountedControllers[0].updates.at(-1).projectFraming, 'screen');
  assert.equal(mountedControllers[0].updates.at(-1).arrival, true);
  assert.equal(mountedControllers[0].updates.at(-1).selectedProjectId, 'copilot');
  assert.equal(mountedControllers[0].updates.at(-1).reducedMotion, true);
  commit({ ...original, selectedProjectId: 'copilot', viewCommand: { action: 'right', sequence: 7 }, interactionEnabled: false });
  assert.equal(mountedControllers.length, 1, 'Command and modal state do not remount the scene');
  assert.equal(mountedControllers[0].updates.at(-1).viewCommand.sequence, 7);
  assert.equal(mountedControllers[0].updates.at(-1).interactionEnabled, false);
  commit({ ...original, selectedProjectId: 'copilot', viewCommand: { action: 'right', sequence: 7 }, interactionEnabled: true });
  assert.equal(mountedControllers[0].updates.at(-1).interactionEnabled, true);
  hooks.forEach((hook) => hook.cleanup?.());
  assert.equal(mountedControllers[0].disposals, 1);
});

function cameraPose(h) {
  const camera = h.renderers[0].camera;
  return { eye: camera.position.toArray(), quaternion: camera.quaternion.toArray() };
}

async function update(h, controller, extras = {}) {
  controller.update({ selectedProjectId: null, reducedMotion: false, ...extras });
  await h.flush();
}

test('commands work with unchanged selection once per increasing sequence; null and stale sequences never reset the high-water mark', async () => {
  const h = harness();
  const controller = h.mount(); await h.flush();
  const original = cameraPose(h);
  await update(h, controller, { viewCommand: { action: 'right', sequence: 1 } });
  const right = cameraPose(h);
  assert.notDeepEqual(right.quaternion, original.quaternion);
  assert.deepEqual(right.eye, original.eye);
  assert.ok(h.renderers[0].camera.getWorldDirection(new THREE.Vector3()).x > 0, 'Right means +X');
  for (const command of [{ action: 'right', sequence: 1 }, null, { action: 'left', sequence: 0 }]) {
    await update(h, controller, { viewCommand: command });
    assert.deepEqual(cameraPose(h), right);
  }
  await update(h, controller, { viewCommand: { action: 'up', sequence: 2 } });
  assert.ok(h.renderers[0].camera.getWorldDirection(new THREE.Vector3()).y > 0, 'Up means +Y');
  await update(h, controller, { viewCommand: { action: 'reset', sequence: 3 } });
  assert.deepEqual(cameraPose(h), original);
  controller.dispose(); h.assertReleased();
});

test('disabled interaction clears hover, capture, gesture and qualified click; new sequences are consumed without replay', async () => {
  const h = harness();
  const controller = h.mount(); await h.flush();
  const point = h.pointFor(0);
  h.event('pointermove', point);
  assert.equal(h.canvas.style.cursor, 'pointer');
  h.event('pointerdown', point);
  h.event('pointermove', { x: point.x - 30, y: point.y });
  assert.equal(h.canvas.captured.size, 1);
  const pose = cameraPose(h);
  await update(h, controller, { interactionEnabled: false, viewCommand: { action: 'right', sequence: 5 } });
  assert.equal(h.canvas.captured.size, 0);
  assert.equal(h.canvas.style.cursor, '');
  h.event('pointermove', { x: point.x - 90, y: point.y });
  h.event('pointerup', point);
  assert.equal(tap(h, h.pointFor(0)), null);
  assert.deepEqual(cameraPose(h), pose);
  await update(h, controller, { interactionEnabled: true, viewCommand: { action: 'right', sequence: 5 } });
  assert.deepEqual(cameraPose(h), pose);
  const fresh = h.pointFor(0);
  h.event('pointerdown', fresh); h.event('mousedown', fresh); h.event('pointerup', fresh);
  await update(h, controller, { interactionEnabled: false });
  await update(h, controller, { interactionEnabled: true });
  h.event('click', fresh);
  assert.deepEqual(h.selections, []);
  assert.equal(tap(h, h.pointFor(0)), 'dissertation', 'Fresh input works after enable');
  assert.deepEqual(cameraPose(h), pose, 'Selection never moves the camera');
  controller.dispose(); h.assertReleased();
});

test('first usable viewport determines immutable reset home; pre-ready commands and disabled initial commands are consumed once', async () => {
  for (const disabled of [false, true]) {
    const h = harness({ interactionEnabled: !disabled, viewCommand: { action: 'right', sequence: 1 } });
    h.rect.width = 0;
    const controller = h.mount(); await h.flush();
    h.window.innerWidth = 390; h.rect.width = 390;
    h.observers[0].callback([]); await h.flush();
    assert.equal(Number(h.canvas.dataset.studioYaw), fixtureView.mobileHome.yaw + (disabled ? 0 : 10));
    h.window.innerWidth = 1440; h.rect.width = 900;
    h.observers[0].callback([]); await h.flush();
    await update(h, controller, { interactionEnabled: true, viewCommand: { action: 'right', sequence: 1 } });
    assert.equal(Number(h.canvas.dataset.studioYaw), fixtureView.mobileHome.yaw + (disabled ? 0 : 10));
    await update(h, controller, { viewCommand: { action: 'reset', sequence: 2 } });
    assert.equal(Number(h.canvas.dataset.studioYaw), fixtureView.mobileHome.yaw);
    assert.equal(Number(h.canvas.dataset.studioPitch), fixtureView.mobileHome.pitch);
    controller.dispose(); h.assertReleased();
  }
});

test('pose survives selection, panel disable/resize/enable, visibility and offscreen transitions and reduced-motion changes', async () => {
  const h = harness(); const controller = h.mount(); await h.flush();
  await update(h, controller, { viewCommand: { action: 'right', sequence: 1 } });
  const pose = cameraPose(h);
  await update(h, controller, { selectedProjectId: 'copilot', interactionEnabled: false });
  h.rect.width = 390; h.window.innerWidth = 390;
  h.observers[0].callback([]); await h.flush();
  assert.deepEqual(cameraPose(h), pose);
  await update(h, controller, { selectedProjectId: 'copilot', interactionEnabled: true, reducedMotion: true });
  h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange'));
  h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange')); await h.flush();
  h.observers[1].callback([{ target: h.host, isIntersecting: false }]);
  h.observers[1].callback([{ target: h.host, isIntersecting: true }]); await h.flush();
  assert.deepEqual(cameraPose(h), pose);
  assert.equal(h.frames.size, 0);
  controller.dispose(); h.assertReleased();
});

test('mouse and pen claim capture only past threshold, drag changes look directly, clamps, and never activates', async () => {
  for (const pointerType of ['mouse', 'pen']) {
    const h = harness(); const controller = h.mount(); await h.flush();
    const point = h.pointFor(0); const initial = cameraPose(h);
    h.event('pointerdown', point, { pointerType, buttons: 1 });
    h.event('mousedown', point);
    assert.equal(h.canvas.captured.size, 0);
    h.event('pointermove', { x: point.x - 5, y: point.y }, { pointerType, buttons: 1 });
    assert.deepEqual(cameraPose(h), initial);
    h.event('pointermove', { x: point.x - 100, y: point.y + 25 }, { pointerType, buttons: 1 });
    assert.equal(h.canvas.captured.size, 1);
    assert.ok(h.renderers[0].camera.getWorldDirection(new THREE.Vector3()).x > 0);
    assert.ok(h.renderers[0].camera.getWorldDirection(new THREE.Vector3()).y > 0);
    assert.deepEqual(cameraPose(h).eye, initial.eye);
    assert.equal(h.frames.size, 1, 'Changes coalesce, no inertia loop');
    h.event('pointermove', { x: point.x - 10000, y: point.y + 10000 }, { pointerType, buttons: 1 });
    assert.equal(Number(h.canvas.dataset.studioYaw), fixtureView.yawBounds[1]);
    assert.equal(Number(h.canvas.dataset.studioPitch), fixtureView.pitchBounds[1]);
    h.event('pointerup', point, { pointerType });
    finishClick(h, point, pointerType);
    assert.deepEqual(h.selections, []);
    assert.equal(h.canvas.captured.size, 0);
    await h.flush(); assert.equal(h.frames.size, 0);
    controller.dispose(); h.assertReleased();
  }
});

test('touch horizontal axis changes yaw only; vertical axis remains native and cannot later become look', async () => {
  for (const axis of ['horizontal', 'vertical']) {
    const h = harness(); const controller = h.mount(); await h.flush();
    const initial = cameraPose(h); const point = h.pointFor(0);
    assert.equal(h.canvas.style.touchAction, 'pan-y pinch-zoom');
    h.event('pointerdown', point, { pointerType: 'touch' });
    h.event('pointermove', { x: point.x - (axis === 'horizontal' ? 40 : 3), y: point.y + (axis === 'horizontal' ? 3 : 40) }, { pointerType: 'touch' });
    assert.equal(h.canvas.captured.size, axis === 'horizontal' ? 1 : 0);
    if (axis === 'horizontal') {
      assert.notDeepEqual(cameraPose(h).quaternion, initial.quaternion);
      assert.equal(Number(h.canvas.dataset.studioPitch), fixtureView.desktopHome.pitch);
    } else {
      h.event('pointermove', { x: point.x - 100, y: point.y + 40 }, { pointerType: 'touch' });
      assert.deepEqual(cameraPose(h), initial);
    }
    h.event('pointerup', point, { pointerType: 'touch' }); finishClick(h, point);
    assert.deepEqual(h.selections, []);
    controller.dispose(); h.assertReleased();
  }
});

test('captured drags release at blur, cancel, lost capture, second pointer, resize and disposal without latent movement', async () => {
  for (const reason of ['blur', 'cancel', 'lost', 'second', 'resize', 'dispose']) {
    const h = harness(); const controller = h.mount(); await h.flush();
    const point = h.pointFor(0);
    h.event('pointerdown', point, { pointerType: 'touch' });
    h.event('pointermove', { x: point.x - 40, y: point.y }, { pointerType: 'touch' });
    assert.equal(h.canvas.captured.size, 1);
    const pose = cameraPose(h);
    if (reason === 'blur') h.window.dispatchEvent(new Event('blur'));
    if (reason === 'cancel') h.event('pointercancel', point, { pointerType: 'touch' });
    if (reason === 'lost') h.event('lostpointercapture', point, { pointerType: 'touch' });
    if (reason === 'second') h.event('pointerdown', point, { pointerId: 2, pointerType: 'touch', isPrimary: false });
    if (reason === 'resize') h.observers[0].callback([]);
    if (reason === 'dispose') controller.dispose();
    assert.equal(h.canvas.captured.size, 0, reason);
    h.event('pointermove', { x: point.x - 100, y: point.y }, { pointerType: 'touch' });
    h.event('pointerup', point, { pointerType: 'touch' }); finishClick(h, point);
    assert.deepEqual(cameraPose(h), pose, reason);
    assert.deepEqual(h.selections, []);
    controller.dispose(); h.assertReleased();
  }
});

test('trusted canvas click also requires compatibility mousedown and consumes an invalid attempt', async () => {
  for (const mouseDown of ['absent', 'untrusted']) {
    const h = harness(); const controller = h.mount(); await h.flush();
    const point = h.pointFor(0);
    h.event('pointerdown', point, { pointerType: 'touch' });
    h.event('pointerup', point, { pointerType: 'touch' });
    if (mouseDown === 'untrusted') h.event('mousedown', point, { isTrusted: false });
    h.event('click', point, { pointerType: 'touch' });
    assert.deepEqual(h.selections, [], mouseDown);
    finishClick(h, point);
    assert.deepEqual(h.selections, [], 'Cannot retry an already consumed click');
    assert.equal(tap(h, point), 'dissertation');
    controller.dispose(); h.assertReleased();
  }
});

function geometryFixture() {
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 20);
  camera.updateMatrixWorld(true);
  const scene = new THREE.Scene();
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.1), new THREE.MeshBasicMaterial());
  surface.position.z = -5;
  scene.add(surface);
  const model = { scene, targets: [{ id: 'dissertation', surface }], occluders: [] };
  function cast(x = 250, y = 250) {
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(new THREE.Vector2(x / 250 - 1, 1 - y / 250), camera);
    return raycaster;
  }
  function pick(x = 250, y = 250, touch = false) { return picking.pickProject(model, camera, x, y, 500, 500, touch); }
  function blocker(width = 1, height = 1) {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial());
    mesh.position.z = -3; scene.add(mesh); model.occluders.push(mesh); return mesh;
  }
  function depths() {
    scene.updateMatrixWorld(true); camera.updateMatrixWorld(true);
    const positions = surface.geometry.getAttribute('position');
    return Array.from({ length: positions.count }, (_, i) => -new THREE.Vector3().fromBufferAttribute(positions, i).applyMatrix4(surface.matrixWorld).applyMatrix4(camera.matrixWorldInverse).z);
  }
  return { camera, scene, surface, model, cast, pick, blocker, depths };
}

test('A1 positive control: exact and finite expanded perspective hits remain selectable; mouse and pen stay precise', async () => {
  const g = geometryFixture();
  assert.ok(g.depths().every((z) => z === 5));
  assert.equal(g.cast().intersectObject(g.surface).length, 2, 'Center lies on both plane triangles');
  assert.equal(g.cast(270).intersectObject(g.surface).length, 0, 'Expanded probe is independently outside geometry');
  assert.equal(g.pick(), 'dissertation');
  assert.equal(g.pick(270), null);
  assert.equal(g.pick(270, 250, true), 'dissertation');
  assert.equal(g.pick(272.01, 250, true), null);
});

test('A1 behind-camera, camera-plane and near-plane crossings reject exact clipped probes and omit expansion', async () => {
  for (const mode of ['behind', 'camera-crossing', 'near-crossing', 'before-near', 'beyond-far']) {
    const g = geometryFixture();
    if (mode === 'behind') g.surface.position.z = 5;
    if (mode === 'camera-crossing') { g.surface.position.z = -0.01; g.surface.rotation.y = Math.PI / 4; }
    if (mode === 'near-crossing') { g.surface.position.z = -0.09; g.surface.rotation.y = Math.PI / 4; }
    if (mode === 'before-near') g.surface.position.z = -0.05;
    if (mode === 'beyond-far') g.surface.position.z = -25;
    const depths = g.depths();
    if (mode === 'behind') assert.ok(depths.every((z) => z < 0));
    if (mode === 'camera-crossing') assert.ok(Math.min(...depths) < 0 && Math.max(...depths) > 0);
    if (mode === 'near-crossing') assert.ok(Math.min(...depths) > 0 && Math.min(...depths) < g.camera.near && Math.max(...depths) > g.camera.near);
    if (mode === 'before-near') assert.ok(depths.every((z) => z > 0 && z < g.camera.near));
    if (mode === 'beyond-far') assert.ok(depths.every((z) => z > g.camera.far));
    assert.equal(g.pick(), null, mode);
    assert.equal(g.pick(250, 250, true), null, mode);
    assert.equal(g.pick(270, 250, true), null, `${mode} expanded probe`);
  }
});

test('A1 right music view has independently behind-view monitor corners and cannot expand across the viewport', async () => {
  const g = geometryFixture();
  g.surface.position.set(-5, 0, -1);
  const yaw = THREE.MathUtils.degToRad(64);
  g.camera.lookAt(Math.sin(yaw), 0, -Math.cos(yaw));
  assert.ok(g.depths().every((z) => z < 0), 'Independent camera-space corner test establishes behind-view geometry');
  for (const x of [10, 125, 250, 375, 490]) for (const y of [10, 125, 250, 375, 490]) {
    assert.equal(g.pick(x, y), null);
    assert.equal(g.pick(x, y, true), null);
  }
});

test('A1 viewport clipping omits wholly clipped surfaces but retains the visible part of a boundary-crossing monitor', async () => {
  const g = geometryFixture();
  const edgeX = Math.tan(Math.PI / 6) * 5;
  g.surface.position.x = edgeX + 0.06;
  g.scene.updateMatrixWorld(true);
  const left = new THREE.Vector3(-0.05, 0, 0).applyMatrix4(g.surface.matrixWorld).project(g.camera);
  assert.ok(left.x > 1, 'Even the leftmost point is outside the frustum');
  assert.equal(g.pick(499), null);
  assert.equal(g.pick(499, 250, true), null, 'Clipped-away surface cannot gain a touch region');
  g.surface.position.x = edgeX;
  assert.ok(g.cast(499).intersectObject(g.surface).length > 0);
  assert.equal(g.pick(499), 'dissertation');
  assert.equal(g.pick(485, 250, true), 'dissertation', 'Clipped visible sliver supports bounded expansion');
  assert.equal(g.pick(501, 250, true), null, 'Never expand outside canvas');
});

test('A1 effective ancestor/material visibility and physical front side apply to exact and expanded picking', async () => {
  for (const mode of ['ancestor', 'surface', 'material', 'opacity', 'backside', 'layers']) {
    const g = geometryFixture();
    if (mode === 'ancestor') { const group = new THREE.Group(); g.scene.add(group); group.add(g.surface); group.visible = false; }
    if (mode === 'surface') g.surface.visible = false;
    if (mode === 'material') g.surface.material.visible = false;
    if (mode === 'opacity') g.surface.material.opacity = 0;
    if (mode === 'backside') { g.surface.rotation.y = Math.PI; g.surface.material.side = THREE.DoubleSide; }
    if (mode === 'layers') g.surface.layers.set(1);
    assert.ok(g.cast().intersectObject(g.surface).length > 0 || mode === 'layers', 'Raw Three raycasting does not establish effective visibility');
    assert.equal(g.pick(), null, mode);
    assert.equal(g.pick(270, 250, true), null, mode);
  }
});

test('A1 opaque foreground depth blocks both exact and expanded taps, including foreground only under the finger', async () => {
  const g = geometryFixture();
  const blocker = g.blocker();
  const hits = g.cast().intersectObjects([g.surface, blocker]);
  assert.equal(hits[0].object, blocker);
  assert.ok(hits[0].distance < hits.find((hit) => hit.object === g.surface).distance);
  assert.equal(g.pick(), null);
  assert.equal(g.pick(270, 250, true), null);
  blocker.visible = false;
  assert.equal(g.pick(), 'dissertation');
  assert.equal(g.pick(270, 250, true), 'dissertation');
  blocker.visible = true;
  blocker.geometry = new THREE.PlaneGeometry(0.04, 0.2);
  blocker.position.x = (270 / 250 - 1) * Math.tan(Math.PI / 6) * 3;
  assert.equal(g.cast().intersectObject(blocker).length, 0, 'Target itself is visibly clear');
  assert.ok(g.cast(270).intersectObject(blocker).length > 0, 'Actual finger ray hits foreground');
  assert.equal(g.pick(), 'dissertation');
  assert.equal(g.pick(270, 250, true), null, 'Nearby clear surface must not bypass foreground under finger');
});

test('A1 live instanced occluders obey ancestor visibility, material side, opacity and camera clipping', async () => {
  const g = geometryFixture();
  const blocker = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial(), 1);
  blocker.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -3));
  const group = new THREE.Group(); group.add(blocker); g.scene.add(group); g.model.occluders.push(blocker);
  assert.ok(g.cast().intersectObject(blocker).some((hit) => hit.instanceId === 0));
  assert.equal(g.pick(), null); assert.equal(g.pick(270, 250, true), null);
  for (const mode of ['invisible', 'transparent', 'opacity', 'backside', 'near-clipped']) {
    group.visible = mode !== 'invisible';
    blocker.material.transparent = mode === 'transparent';
    blocker.material.opacity = mode === 'opacity' ? 0 : 1;
    blocker.material.side = mode === 'backside' ? THREE.BackSide : THREE.FrontSide;
    if (mode === 'near-clipped') { blocker.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, -0.05)); blocker.computeBoundingSphere(); }
    assert.equal(g.pick(), 'dissertation', mode);
    assert.equal(g.pick(270, 250, true), 'dissertation', mode);
  }
});

test('mouse or pen movement without the held primary button cancels capture and cannot leave a latent click', async () => {
  for (const pointerType of ['mouse', 'pen']) {
    const h = harness(); const controller = h.mount(); await h.flush();
    const point = h.pointFor(0);
    h.event('pointerdown', point, { pointerType });
    h.event('pointermove', { x: point.x - 40, y: point.y }, { pointerType });
    assert.equal(h.canvas.captured.size, 1);
    const pose = cameraPose(h);
    h.event('pointermove', { x: point.x - 60, y: point.y }, { pointerType, buttons: 0 });
    assert.equal(h.canvas.captured.size, 0);
    assert.deepEqual(cameraPose(h), pose);
    h.event('pointerup', point, { pointerType }); finishClick(h, point, pointerType);
    assert.deepEqual(h.selections, []);
    controller.dispose(); h.assertReleased();
  }
});

test('A1 zero-area clipped contact and a rendered double-sided back do not admit expanded or deeper selection', async () => {
  const g = geometryFixture();
  g.surface.geometry.computeBoundingBox();
  g.surface.position.x = Math.tan(Math.PI / 6) * 5 - g.surface.geometry.boundingBox.min.x;
  g.scene.updateMatrixWorld(true);
  const tangent = new THREE.Vector3(g.surface.geometry.boundingBox.min.x, 0, 0).applyMatrix4(g.surface.matrixWorld).project(g.camera);
  assert.ok(Math.abs(tangent.x - 1) < 1e-12, 'Use actual Float32 endpoints to establish a zero-width clipped contact');
  assert.equal(g.pick(490, 250, true), null, 'A tangent with no visible area cannot grow a 44px region');
  g.surface.position.x = 0;
  const front = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  front.position.z = -3; front.rotation.y = Math.PI; g.scene.add(front);
  g.model.targets.push({ id: 'copilot', surface: front });
  const hits = g.cast().intersectObjects([g.surface, front]);
  assert.equal(hits[0].object, front, 'A rendered back face is independently first in ray depth');
  assert.equal(g.pick(), null);
  assert.equal(g.pick(270, 250, true), null);
});

test('A1 actual art right-limit music probes independently miss monitor geometry and cannot select through touch expansion', async () => {
  for (const mobile of [false, true]) {
    const h = harness({ mobile, realModel: true }); const controller = h.mount(); await h.flush();
    for (let sequence = 1; sequence <= 15; sequence++) await update(h, controller, { viewCommand: { action: 'right', sequence } });
    assert.equal(Number(h.canvas.dataset.studioYaw), h.view.yawBounds[1]);
    const camera = h.renderers[0].camera;
    const pose = cameraPose(h);
    for (const xf of [0.5, 0.7, 0.9]) for (const yf of [0.25, 0.5, 0.75]) {
      const point = { x: h.rect.left + h.rect.width * xf, y: h.rect.top + h.rect.height * yf };
      assert.equal(exactTargetAt(h, point), null, 'Independent Three target-only rays establish empty monitor geometry at the music probes');
      assert.equal(tap(h, point, 'mouse'), null);
      assert.equal(tap(h, point, 'touch'), null);
    }
    assert.deepEqual(cameraPose(h), pose);
    assert.equal(camera.isPerspectiveCamera, true);
    controller.dispose(); h.assertReleased();
  }
});

test('S-T1 other target rendered back under expanded finger blocks the rear target while clear positives survive', async () => {
  const g = geometryFixture();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  front.rotation.y = Math.PI;
  front.position.set(0.08 * Math.tan(Math.PI / 6) * 3, 0, -3);
  g.scene.add(front);
  g.model.targets.push({ id: 'copilot', surface: front });
  const fingerRay = g.cast(270);
  const fingerHits = fingerRay.intersectObjects([g.surface, front]);
  const centerHits = g.cast().intersectObjects([g.surface, front]);
  assert.equal(fingerHits[0].object, front, 'The actual finger independently hits the other target');
  assert.equal(centerHits[0].object, g.surface, 'The rear target still has a clear visible sample');
  assert.ok(fingerHits[0].distance < centerHits[0].distance);
  const worldNormal = fingerHits[0].face.normal.clone().applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(front.matrixWorld));
  assert.ok(worldNormal.dot(fingerRay.ray.direction) > 0, 'The blocker is a rendered back, ineligible for selection');
  const depth = -fingerHits[0].point.clone().applyMatrix4(g.camera.matrixWorldInverse).z;
  assert.ok(Math.abs(depth - 3) < 1e-12);
  assert.ok(depth > g.camera.near && depth < g.camera.far);
  assert.equal(g.pick(), 'dissertation', 'Clear exact positive');
  assert.equal(g.pick(270), null, 'A rendered back cannot select');
  front.visible = false;
  assert.equal(g.pick(270, 250, true), 'dissertation', 'Unobstructed expanded positive');
  front.visible = true;
  assert.equal(g.pick(270, 250, true), null, 'A foreground target back under the finger must block expansion');
  front.material.transparent = true;
  front.material.opacity = 0.2;
  assert.equal(g.pick(270, 250, true), 'dissertation', 'Only rendered opaque foreground blocks expansion');
  front.geometry.dispose(); front.material.dispose();
});

test('S-T3 actual model opaque omissions are exactly selectable surfaces and dedicated border materials', async () => {
  const h = harness({ realModel: true }); const controller = h.mount(); await h.flush();
  const live = new Set();
  const omitted = [];
  const surfaces = new Set(h.model.targets.map((target) => target.surface));
  const borders = new Set(h.model.targets.map((target) => target.border));
  h.model.scene.traverse((object) => {
    live.add(object);
    if (!object.isMesh) return;
    for (let parent = object; parent; parent = parent.parent) if (!parent.visible) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    const opaque = materials.some((material) => material.visible && !material.transparent && material.opacity >= 1);
    if (opaque && !h.model.occluders.includes(object)) omitted.push(object);
  });
  assert.ok(h.model.occluders.every((object) => live.has(object)), 'Registered blockers are live after batching');
  const omittedSurfaces = omitted.filter((object) => surfaces.has(object));
  const omittedBorders = omitted.filter((object) => borders.has(object.material));
  assert.equal(omittedSurfaces.length, contract.PROJECT_IDS.length + 1);
  assert.equal(omittedBorders.length, contract.PROJECT_IDS.length + 1);
  assert.equal(omitted.length, omittedSurfaces.length + omittedBorders.length, 'No arbitrary opaque interactive decoration may be omitted');
  for (const target of h.model.targets) {
    const borderMeshes = omittedBorders.filter((object) => object.material === target.border);
    assert.equal(borderMeshes.length, 1, 'Each exception uses that target dedicated border material once');
    assert.equal(borderMeshes[0].parent, target.surface.parent, 'Border remains attached to its monitor');
    assert.ok(borderMeshes[0].position.z < target.surface.position.z, 'Border is behind its selectable face in their shared local frame');
  }
  controller.dispose(); h.assertReleased();
});

test('all four monitor housings share a true radius, enclose their planes and keep the existing black draw', async () => {
  const h = harness({ realModel: true }); const controller = h.mount(); await h.flush();
  const black = h.model.occluders.filter(mesh => mesh.material.name === 'black' && mesh.castShadow && mesh.receiveShadow);
  const radius = 0.014, tolerance = 0.00005;
  // A circular fillet's 45-degree point is this far in from each outside edge.
  const diagonal = radius * (1 - Math.SQRT1_2);
  const housingDraws = new Set();
  assert.equal(h.model.targets.length, 4);
  for (const { id, surface, border } of h.model.targets) {
    const group = surface.parent;
    const borderMesh = group.children.find(mesh => mesh.material === border);
    const halfWidth = surface.scale.x / 2 + 0.03, halfHeight = surface.scale.y / 2 + 0.03;
    function cast(x, y, fromBack = false) {
      const origin = group.localToWorld(new THREE.Vector3(x, y, fromBack ? -0.12 : 0.12));
      const direction = new THREE.Vector3(0, 0, fromBack ? 1 : -1).transformDirection(group.matrixWorld);
      return new THREE.Raycaster(origin, direction, 0, 0.18).intersectObjects(black, false)[0];
    }
    function depthAt(x, y, fromBack = false) {
      return group.worldToLocal(cast(x, y, fromBack).point).z;
    }
    const housing = cast(0, 0).object;
    housingDraws.add(housing);
    assert.ok(Math.abs(depthAt(0, 0) - 0.045) < tolerance, id + ' front face');
    assert.ok(Math.abs(depthAt(halfWidth / 2, halfHeight / 2, true) + 0.055) < tolerance, id + ' rear face');
    for (const sign of [-1, 1]) {
      assert.ok(Math.abs(depthAt(sign * (halfWidth - diagonal), 0) - (0.045 - diagonal)) < tolerance, id + ' depth at side');
      assert.ok(Math.abs(depthAt(0, sign * (halfHeight - diagonal)) - (0.045 - diagonal)) < tolerance, id + ' depth at top/bottom');
      for (const other of [-1, 1]) {
        const corner = inset => cast(sign * (halfWidth - inset), other * (halfHeight - inset));
        assert.equal(corner(diagonal - tolerance), undefined, id + ' outside silhouette');
        assert.equal(corner(diagonal + tolerance)?.object, housing, id + ' inside silhouette');
        for (const plane of [surface, borderMesh]) {
          assert.equal(cast(sign * plane.scale.x / 2, other * plane.scale.y / 2)?.object, housing, id + ' plane corner backed by housing');
        }
      }
    }
    if (id !== 'studio') assert.equal(cast(0, -surface.scale.y / 2 - 0.095)?.object, housing, id + ' housing and hinge share their draw');
  }
  assert.equal(housingDraws.size, 1);
  controller.dispose(); h.assertReleased();
});

/** Run one registered verifier test with a single source substitution in a separate VM. */
async function mutationFailure(targetName, label, file, before, after) {
  const suiteURL = new URL('./verify-controller.mjs', import.meta.url);
  const body = readFileSync(suiteURL, 'utf8').replace(/^import .*;\r?\n/gm, '').replaceAll('import.meta.url', JSON.stringify(suiteURL.href));
  let selectedTests = 0;
  let replacements = 0;
  let observedFailure;
  let selectedPromise;
  try {
    vm.runInNewContext(body, {
      assert, ts, THREE, RoundedBoxGeometry, passModule, robotTest, vm, URL, EventTarget, Event, AbortController, existsSync, queueMicrotask, structuredClone,
      readFileSync(url, encoding) {
        const source = readFileSync(url, encoding);
        if (!url.href.endsWith('/' + file)) return source;
        assert.ok(source.includes(before), `Mutation prerequisite: ${label} source is present`);
        replacements++;
        return source.replace(before, after);
      },
      test(name, options, callback) {
        if (name !== targetName) return;
        selectedTests++;
        selectedPromise = (typeof options === 'function' ? options : callback)();
      },
    }, { filename: `${label}-mutation` });
    await selectedPromise;
  } catch (error) { observedFailure = error; }
  assert.equal(selectedTests, 1);
  assert.ok(replacements > 0);
  return observedFailure;
}

test('S-T2 qualified click-negative matrix detects removal of identity or displacement guards in memory', async () => {
  const targetName = 'unrelated, programmatic and stale clicks consume no selection and cannot be retried';
  const mutations = [
    { label: 'identity', guard: 'if (event.pointerId !== completed.pointerId || event.pointerType !== completed.pointerType) return;', expectedCase: 'wrong-id' },
    { label: 'displacement', guard: 'if (Math.hypot(event.clientX - completed.x, event.clientY - completed.y) > DRAG_THRESHOLD) return;', expectedCase: 'wrong-position' },
  ];
  for (const { label, guard, expectedCase } of mutations) {
    const observedFailure = await mutationFailure(targetName, label, 'controller.ts', guard, '');
    assert.equal(observedFailure?.operator, 'deepStrictEqual', 'Failure must be the selection assertion, not a VM/setup error');
    assert.equal(observedFailure.message.split('\n')[0], expectedCase, 'The intended invalid click must reach the removed guard');
    assert.deepEqual(Array.from(observedFailure.actual), ['dissertation']);
    assert.deepEqual(Array.from(observedFailure.expected), []);
  }
});

test('async pilot keeps loading until resolution and the first visible nonzero successful render', async () => {
  for (const deferredView of ['hidden', 'zero', 'offscreen']) {
    const h = harness({ deferLoad: true }); const controller = h.mount();
    assert.equal(h.loads.length, 1); assert.equal(h.buildCount, 0);
    assert.equal(h.host.children.length, 1); assert.ok(h.canvas.listenerCount > 0);
    if (deferredView === 'hidden') { h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange')); }
    if (deferredView === 'zero') h.rect.width = 0;
    if (deferredView === 'offscreen') h.observers[1].callback([{ target: h.host, isIntersecting: false }]);
    h.loads[0].resolve(); await h.flush();
    assert.equal(h.buildCount, 1);
    assert.deepEqual(h.statuses, ['loading']);
    assert.equal(h.renderers[0].renderCount, 0);
    if (deferredView === 'hidden') { h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange')); }
    if (deferredView === 'zero') { h.rect.width = 900; h.observers[0].callback([]); }
    if (deferredView === 'offscreen') h.observers[1].callback([{ target: h.host, isIntersecting: true }]);
    await h.flush();
    assert.deepEqual(h.statuses, ['loading', 'ready']);
    assert.equal(h.renderers[0].renderCount, 1);
    assert.equal(h.attachedPilots[0], h.loads[0].asset.root);
    controller.dispose(); h.assertReleased();
  }
});

test('latest selection, queued commands and disabled consumption survive a pending pilot', async () => {
  const h = harness({ deferLoad: true }); const controller = h.mount();
  await update(h, controller, { selectedProjectId: 'copilot', viewCommand: { action: 'right', sequence: 1 } });
  await update(h, controller, { selectedProjectId: 'typeforge', interactionEnabled: false, viewCommand: { action: 'right', sequence: 2 } });
  await update(h, controller, { selectedProjectId: 'typeforge', interactionEnabled: true, viewCommand: { action: 'left', sequence: 3 } });
  assert.deepEqual(h.statuses, ['loading']); assert.equal(h.buildCount, 0);
  h.loads[0].resolve(); await h.flush();
  assert.equal(Number(h.canvas.dataset.studioYaw), fixtureView.desktopHome.yaw - 10, 'Disabled update dropped pre-ready command and consumed its own sequence');
  assert.equal(h.model.targets[2].border.color.getHexString(), 'ffc779');
  const pose = cameraPose(h);
  await update(h, controller, { selectedProjectId: 'typeforge', viewCommand: { action: 'left', sequence: 3 } });
  assert.deepEqual(cameraPose(h), pose);
  assert.equal(h.loads.length, 1);
  controller.dispose(); h.assertReleased();
});

test('unmount aborts pending load; late resolution disposes without model attachment, render or callbacks', async () => {
  const h = harness({ deferLoad: true }); const controller = h.mount();
  controller.dispose();
  assert.equal(h.loads[0].signal.aborted, true);
  assert.deepEqual(h.statuses, ['loading']);
  h.loads[0].resolve(); await h.flush();
  assert.equal(h.buildCount, 0); assert.equal(h.renderers[0].renderCount, 0);
  assert.deepEqual(h.statuses, ['loading']);
  h.assertReleased();
});

test('context loss during pending load reports unavailable once and ignores a late rejection', async () => {
  const h = harness({ deferLoad: true }); const controller = h.mount();
  h.canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.deepEqual(h.statuses, ['loading', 'unavailable']);
  assert.equal(h.loads[0].signal.aborted, true);
  h.loads[0].reject(new Error('Late parse failure')); await h.flush();
  assert.deepEqual(h.statuses, ['loading', 'unavailable']); assert.equal(h.buildCount, 0);
  controller.dispose(); h.assertReleased();
});

test('pilot load rejection and post-load attachment/render failures never silently build procedural fallback', async () => {
  for (const failure of ['loadFailure', 'modelFailure', 'renderFailure']) {
    const h = harness({ [failure]: true }); const controller = h.mount(); await h.flush();
    assert.deepEqual(h.statuses, ['loading', 'unavailable'], failure);
    assert.equal(h.buildCount, failure === 'loadFailure' ? 0 : 1);
    assert.equal(h.loads.length, 1);
    controller.dispose(); h.assertReleased();
  }
});

test('remount gets a separate generation and pilot; a previous late success cannot affect the current controller', async () => {
  const h = harness({ deferLoad: true });
  const first = h.mount(); first.dispose();
  const second = h.mount();
  h.loads[1].resolve(); await h.flush();
  assert.deepEqual(h.statuses, ['loading', 'loading', 'ready']);
  assert.equal(h.buildCount, 1);
  assert.equal(h.attachedPilots[0], h.loads[1].asset.root);
  h.loads[0].resolve(); await h.flush();
  assert.equal(h.buildCount, 1);
  assert.deepEqual(h.statuses, ['loading', 'loading', 'ready']);
  second.dispose(); h.assertReleased();
});

test('pilot dispose failure cannot prevent renderer, procedural ledger and subscription release', async () => {
  const h = harness({ pilotDisposeFailure: true }); const controller = h.mount(); await h.flush();
  assert.doesNotThrow(() => controller.dispose()); controller.dispose(); h.assertReleased();
});

async function robotHarness(assistant = robotTest.input({ panelOpen: false }), options = {}) {
  const h = harness({ assistant, ...options });
  const controller = h.mount(); await h.flush();
  assert.equal(h.robotLoads.length, 1);
  const asset = await robotTest.realAsset();
  let disposals = 0;
  const dispose = asset.dispose;
  asset.dispose = () => { disposals++; dispose(); };
  h.robotLoads[0].resolve(asset); await h.flush();
  return { h, controller, asset, get disposals() { return disposals; } };
}

test('G2 absent optional input never imports/loads/notifies; adding and removing it has its own lifetime', async () => {
  const h = harness(); const controller = h.mount(); await h.flush();
  assert.equal(h.robotImports, 0); assert.equal(h.robotLoads.length, 0); assert.deepEqual(h.robotStatuses, []);
  const assistant = robotTest.input({ panelOpen: false });
  await update(h, controller, { assistant }); assert.equal(h.robotLoads.length, 1);
  await update(h, controller); assert.equal(h.robotLoads[0].signal.aborted, true);
  const late = await robotTest.realAsset(); let disposed = 0; const dispose = late.dispose;
  late.dispose = () => { disposed++; dispose(); };
  h.robotLoads[0].resolve(late); await h.flush();
  assert.equal(disposed, 1); assert.equal(h.model.assistant, undefined); assert.deepEqual(h.robotStatuses, ['loading']);
  assert.equal(tap(h, h.pointFor(0)), 'dissertation');
  controller.dispose(); h.assertReleased();
});

test('G2 optional load/render failure leaves the ready room and project picking alive', async () => {
  const assistant = robotTest.input({ panelOpen: false });
  const h = harness({ assistant }); const controller = h.mount(); await h.flush();
  h.robotLoads[0].reject(new Error('decode failure')); await h.flush();
  assert.deepEqual(h.robotStatuses, ['loading', 'unavailable']); assert.deepEqual(h.statuses, ['loading', 'ready']);
  assert.equal(tap(h, h.pointFor(0)), 'dissertation'); controller.dispose(); h.assertReleased();
  const loaded = await robotHarness(assistant, { robotRenderFailure: true });
  assert.deepEqual(loaded.h.robotStatuses, ['loading', 'unavailable']); assert.deepEqual(loaded.h.statuses, ['loading', 'ready']);
  assert.equal(loaded.disposals, 1); loaded.controller.dispose(); loaded.h.assertReleased();
});

test('G2 late load adopts current snapshot settled and robot ready requires a visible successful render', async () => {
  const h = harness({ assistant: robotTest.input({ count: 4 }) }); const controller = h.mount(); await h.flush();
  h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange'));
  const current = robotTest.input({ count: 1, runId: 'newer', epoch: 3 });
  await update(h, controller, { assistant: current });
  const asset = await robotTest.realAsset(); h.robotLoads[0].resolve(asset); await h.flush();
  assert.deepEqual(h.robotStatuses, ['loading']); assert.equal(h.frames.size, 0);
  h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange')); await h.flush(1000);
  assert.deepEqual(h.robotStatuses, ['loading', 'ready']); assert.equal(h.canvas.dataset.assistantCardCount, '1');
  assert.deepEqual(Array.from(h.renderers[0].robotFrames.at(-1)), ['["newer","key-0"]']);
  assert.equal(h.frames.size, 1, 'idle life keeps exactly one frame queued while visible');
  controller.dispose(); h.assertReleased();
});

test('G2 data replacement/clearing reaches first next frame even when attention pose is unchanged', async () => {
  const { h, controller } = await robotHarness(robotTest.input({ count: 4 }));
  for (const phase of ['requesting', 'error', 'cancelled', 'idle']) {
    await update(h, controller, { assistant: robotTest.input({ count: 4 }) });
    const before = h.renderers[0].robotFrames.length;
    controller.update({ selectedProjectId: null, reducedMotion: false, assistant: robotTest.input({ phase, revision: 9 }) });
    await h.flush();
    assert.equal(h.renderers[0].robotFrames.length, before + 1);
    assert.deepEqual(Array.from(h.renderers[0].robotFrames.at(-1)), [], phase);
  }
  await update(h, controller, { assistant: robotTest.input({ count: 4, runId: 'a' }) });
  await update(h, controller, { assistant: robotTest.input({ count: 1, runId: 'b', epoch: 2 }) });
  assert.deepEqual(Array.from(h.renderers[0].robotFrames.at(-1)), ['["b","key-0"]']);
  controller.dispose(); h.assertReleased();
});

test('G2 idle scheduler, live reduced-motion ON/OFF and all suspension modes resume settled', async () => {
  for (const mode of ['hidden', 'offscreen', 'zero']) {
    const { h, controller, asset } = await robotHarness(robotTest.input());
    const result = robotTest.input({ count: 4, epoch: 2 });
    await update(h, controller, { assistant: result }); await h.flush(75); assert.equal(h.frames.size, 1);
    if (mode === 'hidden') { h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange')); }
    if (mode === 'offscreen') h.observers[1].callback([{ target: h.host, isIntersecting: false }]);
    if (mode === 'zero') { h.rect.width = 0; h.observers[0].callback([]); await h.flush(90); }
    const newest = robotTest.input({ pose: 'no-match', epoch: 3 });
    await update(h, controller, { assistant: newest }); assert.equal(h.frames.size, 0, mode);
    if (mode === 'hidden') { h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange')); }
    if (mode === 'offscreen') h.observers[1].callback([{ target: h.host, isIntersecting: true }]);
    if (mode === 'zero') { h.rect.width = 900; h.observers[0].callback([]); }
    // The first resumed frame renders the newest data settled; idle life then resumes from that exact pose.
    await h.flush(1000); assert.equal(h.frames.size, 1); assert.equal(h.canvas.dataset.assistantCardCount, '0');
    const expected = robotTest.profile.poses['no-match'].APA_head.rotationXyzw;
    assert.ok(asset.bindings.get('APA_head').quaternion.angleTo(new THREE.Quaternion().fromArray(expected).normalize()) < 1e-6);
    const next = robotTest.input({ count: 2, epoch: 4 });
    await update(h, controller, { assistant: next }); await h.flush(1050); assert.equal(h.frames.size, 1);
    await update(h, controller, { assistant: next, reducedMotion: true }); assert.equal(h.frames.size, 0);
    // Premise changed at the motion lane's request (msg_4a93b90098fb): OFF wakes the loop once so a
    // continuous idle robot can restart; a finite one still stops, as the next lines require.
    controller.update({ selectedProjectId: null, reducedMotion: false, assistant: next }); assert.equal(h.frames.size, 1, 'OFF schedules one frame');
    await update(h, controller, { assistant: robotTest.input({ epoch: 5 }) });
    const head = asset.bindings.get('APA_head'), before = head.quaternion.clone();
    await h.flush(1100); await h.flush(1400); assert.equal(h.frames.size, 1, 'idle life continues while visible and motion is allowed');
    assert.ok(head.quaternion.angleTo(before) > 1e-4, 'the robot is moving');
    await update(h, controller, { assistant: robotTest.input({ epoch: 5 }), reducedMotion: true });
    await h.flush(1500); assert.equal(h.frames.size, 0, 'reduced motion stops the loop');
    controller.dispose(); h.assertReleased();
  }
});

test('G2 robot uses the same qualified mouse/pen/touch pipeline, hover edges and modal cancellation', async () => {
  const assistant = robotTest.input({ panelOpen: false });
  const { h, controller, asset } = await robotHarness(assistant);
  const center = asset.bindings.get('APA_head').getWorldPosition(new THREE.Vector3()).project(h.renderers[0].camera);
  const point = { x: h.rect.left + (center.x + 1) * h.rect.width / 2, y: h.rect.top + (1 - center.y) * h.rect.height / 2 };
  assert.equal(picking.pickScene(h.model, h.renderers[0].camera, point.x - h.rect.left, point.y - h.rect.top, h.rect.width, h.rect.height, false)?.kind, 'assistant');
  h.event('pointermove', point); h.event('pointermove', point); assert.deepEqual(h.assistantHovers, [true]);
  h.window.dispatchEvent(new Event('blur')); assert.deepEqual(h.assistantHovers, [true, false]);
  for (const pointerType of ['mouse', 'pen', 'touch']) {
    const n = h.assistantActivations.length; tap(h, point, pointerType); assert.equal(h.assistantActivations.length, n + 1, pointerType);
  }
  const n = h.assistantActivations.length;
  for (const invalid of ['untrusted', 'missing-down', 'drag', 'second', 'cancel', 'modal']) {
    h.event('pointerdown', point, { pointerType: 'touch', isTrusted: invalid !== 'untrusted' });
    if (invalid === 'drag') h.event('pointermove', { x: point.x + 20, y: point.y + 40 }, { pointerType: 'touch' });
    if (invalid === 'second') { h.event('pointerdown', point, { pointerId: 2, isPrimary: false, pointerType: 'touch' }); h.event('pointercancel', point, { pointerId: 2 }); }
    if (invalid === 'cancel') h.event('pointercancel', point, { pointerType: 'touch' });
    if (invalid === 'modal') await update(h, controller, { assistant: { ...assistant, panelOpen: true } });
    h.event('pointerup', point, { pointerType: 'touch' });
    if (invalid === 'missing-down') h.event('click', point, { pointerType: 'touch' }); else finishClick(h, point);
    assert.equal(h.assistantActivations.length, n, invalid);
    h.window.dispatchEvent(new Event('blur'));
  }
  assert.deepEqual(h.selections, []); controller.dispose(); h.assertReleased();
});

test('G2 dispose fences late robot resolution and rejection without callbacks or attachment', async () => {
  for (const lateResult of ['resolve', 'reject']) {
    const h = harness({ assistant: robotTest.input() }); const controller = h.mount(); await h.flush(); controller.dispose();
    assert.equal(h.robotLoads[0].signal.aborted, true);
    let disposed = 0;
    if (lateResult === 'resolve') { const asset = await robotTest.realAsset(); const dispose = asset.dispose; asset.dispose = () => { disposed++; dispose(); }; h.robotLoads[0].resolve(asset); }
    else h.robotLoads[0].reject(new Error('late'));
    await h.flush(); assert.deepEqual(h.robotStatuses, ['loading']); assert.equal(disposed, lateResult === 'resolve' ? 1 : 0); h.assertReleased();
  }
});

async function feedbackRobotHarness() {
  let queuedHover;
  const initial = robotTest.input({ panelOpen: false });
  const loaded = await robotHarness(initial, { onAssistantHoverChange: (hovered) => { queuedHover = hovered; } });
  const { h, controller, asset } = loaded;
  let assistant = initial;
  // StudioExperience commits robotHovered into attentionRequested; StudioScene
  // forwards that input in its layout effect. Deliberately allow this commit
  // between native events, without inserting a render before compatibility down.
  const commitHover = () => {
    if (queuedHover === undefined) return;
    assistant = { ...assistant, attentionRequested: queuedHover };
    queuedHover = undefined;
    controller.update({ selectedProjectId: null, reducedMotion: false, assistant });
  };
  const point = () => {
    const center = asset.bindings.get('APA_head').getWorldPosition(new THREE.Vector3()).project(h.renderers[0].camera);
    return { x: h.rect.left + (center.x + 1) * h.rect.width / 2, y: h.rect.top + (1 - center.y) * h.rect.height / 2 };
  };
  h.event('pointermove', point()); commitHover(); await h.flush(100); await h.flush(400);
  assert.equal(h.assistantHovers.at(-1), true);
  assert.equal(h.frames.size, 1, 'idle life keeps the hovered robot animating');
  return { ...loaded, commitHover, point, get assistant() { return assistant; } };
}

for (const paintDuringHold of [false, true]) {
  test(`G2 feedback: one native mouse mousedown qualifies with root commits and paintDuringHold=${paintDuringHold}`, async () => {
    const { h, controller, commitHover, point } = await feedbackRobotHarness();
    const target = point();
    h.event('pointerdown', target);
    commitHover();
    h.event('mousedown', target); // Exactly one: the native mouse sequence.
    if (paintDuringHold) { await h.flush(410); await h.flush(710); }
    assert.equal(picking.pickScene(h.model, h.renderers[0].camera, target.x - h.rect.left, target.y - h.rect.top, h.rect.width, h.rect.height, false)?.kind, 'assistant');
    h.event('pointerup', target);
    h.event('mouseup', target);
    h.event('click', target, { isPrimary: false });
    const activated = h.assistantActivations.length;
    const hoverTrace = [...h.assistantHovers];
    controller.dispose(); h.assertReleased();
    assert.equal(activated, 1, `root hover trace ${JSON.stringify(hoverTrace)}; paintDuringHold=${paintDuringHold}`);
  });
}

test('G2 feedback: a fresh presentation still blocks gestures until its geometry is rendered', async () => {
  const loaded = await feedbackRobotHarness();
  const { h, controller, commitHover, point } = loaded;
  const target = point();
  controller.update({ selectedProjectId: null, reducedMotion: false, assistant: { ...loaded.assistant, attentionRequested: false } });
  h.event('pointerdown', target); commitHover(); h.event('mousedown', target);
  h.event('pointerup', target); h.event('mouseup', target); h.event('click', target, { isPrimary: false });
  assert.equal(h.assistantActivations.length, 0, 'pending geometry cannot qualify a new gesture');
  await h.flush(410); await h.flush(710);
  h.event('click', point(), { isPrimary: false });
  assert.equal(h.assistantActivations.length, 0, 'rendering cannot resurrect the rejected gesture');
  controller.dispose(); h.assertReleased();
});

// Render lane: cached room and live layer, post-chain fallbacks, loop policy, assistant framing
// and dim, anchors and instrumentation. The real render pipeline runs against the renderer shim,
// whose `passes` record every renderer.render call with the camera layer mask and target used.
const ROOM_MASK = 1;
const LIVE_MASK = 2;
const LOOK = lookModule.LOOK;
const datasetNumber = (h, key) => Number(h.canvas.dataset[key]);
const closeTo = (actual, expected, tolerance, message) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message ?? ''} ${actual} vs ${expected}`);
const visitorPose = (h) => ({ yaw: datasetNumber(h, 'studioYaw'), pitch: datasetNumber(h, 'studioPitch'), fov: datasetNumber(h, 'studioFov') });

/**
 * Robot attached through the real presentation, with a setPointer spy. The motion lane's robot
 * idles while it is visible (inside the camera frustum; the off-screen R6 case covers the rest)
 * and motion is allowed, so its advance() keeps the loop running;
 * `state.settled` is a settling stub that stands in for a robot at rest, for the checks that are
 * about the pipeline rather than the robot's life.
 */
async function movingRobot(assistant, options = {}) {
  const state = { settled: false, presentation: null, pointers: [] };
  const loaded = await robotHarness(assistant, {
    ...options,
    onPresentation(presentation) {
      state.presentation = presentation;
      const advance = presentation.advance;
      presentation.advance = (now) => advance.call(presentation, now) && !state.settled;
      const setPointer = presentation.setPointer;
      presentation.setPointer = (ndc) => { state.pointers.push(ndc && { ...ndc }); setPointer.call(presentation, ndc); };
    },
  });
  await loaded.h.flush(5000); // The attach pose settles well within five seconds.
  return Object.assign(loaded, { state });
}

/** Where the art-directed focus point (the robot's visor at rest) lands, as fractions of the host. */
function focusOnScreen(h) {
  const point = new THREE.Vector3(...assistantView.focus).project(h.renderers[0].camera);
  return { x: (point.x + 1) / 2, y: (1 - point.y) / 2 };
}

function passKinds(passes) {
  return passes.map((pass) => pass.kind === 'scene' ? `scene:${pass.mask}` : pass.kind);
}

const bloomPasses = () => Array(LOOK.bloom.levels * 2 - 1).fill('fullscreen');

test('R1 the room renders into the cache only when invalidated; robot frames draw the composite, live layer and post only', async () => {
  const closed = robotTest.input({ panelOpen: false });
  const { h, controller, state } = await movingRobot(closed);
  const renderer = h.renderers[0];
  assert.equal(h.canvas.dataset.studioRenderPath, 'post');
  assert.equal(h.canvas.dataset.studioRenderFallback, '');
  assert.equal(h.frames.size, 1, 'the living robot keeps the loop running while visible and motion is allowed');
  assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
  assert.equal(renderer.camera.layers.mask, ROOM_MASK | LIVE_MASK, 'picking keeps a camera that sees both layers');

  // A styling change redraws the room once: room -> copy into cache -> live layer -> bloom -> grade.
  let start = renderer.passes.length;
  const rooms = datasetNumber(h, 'studioRoomRenders');
  await update(h, controller, { assistant: closed, selectedProjectId: 'copilot' });
  const roomFrame = renderer.passes.slice(start);
  assert.deepEqual(passKinds(roomFrame), ['scene:1', 'depth-pass', 'scene:2', ...bloomPasses(), 'fullscreen']);
  assert.ok(roomFrame[0].target && roomFrame[0].target === roomFrame[2].target, 'room and live layer share the multisampled frame target');
  assert.ok(roomFrame[1].target && roomFrame[1].target !== roomFrame[0].target, 'the resolved room is copied into the cache');
  assert.equal(roomFrame.at(-1).target, null, 'grade draws to the canvas');
  assert.equal(roomFrame[0].composite, null, 'the room pass never contains the composite');
  assert.ok(roomFrame[2].composite, 'the live pass restores the cached room first');
  assert.equal(h.model.scene.getObjectByName('StudioRoomComposite'), undefined, 'the composite leaves the scene after its pass');
  assert.equal(datasetNumber(h, 'studioRoomRenders'), rooms + 1);

  // The robot's idle life never touches the cache: live layer and post only, every frame.
  start = renderer.passes.length;
  const frames = renderer.renderCount;
  for (let i = 1; i <= 5; i++) { await h.flush(5000 + i * 16); assert.equal(h.frames.size, 1, 'a moving robot keeps the loop running'); }
  assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
  assert.equal(renderer.renderCount, frames + 5);
  assert.deepEqual(passKinds(renderer.passes.slice(start)), Array(5).fill(['scene:2', ...bloomPasses(), 'fullscreen']).flat());
  assert.equal(datasetNumber(h, 'studioRoomRenders'), rooms + 1, 'robot motion never redraws the room');

  // At rest (the settling stub), the loop parks; an unchanged update schedules nothing and a
  // pointer move gives the settled robot one frame.
  state.settled = true; await h.flush(5100);
  assert.equal(h.frames.size, 0, 'a settled robot renders on demand');
  assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
  await update(h, controller, { assistant: closed, selectedProjectId: 'copilot', viewCommand: null });
  assert.equal(h.frames.size, 0, 'an unchanged update renders nothing');
  h.event('pointermove', { x: h.rect.left + 10, y: h.rect.top + 10 }, {}, h.window);
  assert.equal(h.frames.size, 1);
  state.settled = false; await h.flush(5150);
  assert.equal(h.frames.size, 1, 'idle life resumes');
  assert.equal(datasetNumber(h, 'studioRoomRenders'), rooms + 1);

  // Pose and size changes do.
  await update(h, controller, { assistant: closed, selectedProjectId: 'copilot', viewCommand: { action: 'right', sequence: 1 } });
  assert.equal(datasetNumber(h, 'studioRoomRenders'), rooms + 2, 'a view command redraws the room');
  h.rect.height = 600; h.observers[0].callback([]); await h.flush(5200);
  assert.equal(datasetNumber(h, 'studioRoomRenders'), rooms + 3, 'a resize redraws the room');
  renderer.shadowMap.needsUpdate = true; await update(h, controller, { assistant: closed, selectedProjectId: 'copilot' });
  assert.equal(datasetNumber(h, 'studioRoomRenders'), rooms + 4, 'a shadow refresh redraws the room');
  assert.equal(renderer.camera.layers.mask, ROOM_MASK | LIVE_MASK, 'every pass restores the camera layers');

  // Reduced motion parks the real robot: the loop renders on demand.
  await update(h, controller, { assistant: closed, selectedProjectId: 'copilot', reducedMotion: true });
  await h.flush(5300);
  assert.equal(h.frames.size, 0); assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
  controller.dispose(); h.assertReleased();
});

test('R2 programs are warmed before the first frame of the room and of the robot, for the scene target, never per frame', async () => {
  for (const options of [{}, { noHalfFloat: true }]) {
    const label = options.noHalfFloat ? 'direct' : 'post';
    const { h, controller, state } = await movingRobot(robotTest.input({ panelOpen: false }), options);
    const renderer = h.renderers[0];
    assert.equal(renderer.compiles.length, 2, `${label}: once for the room, once for the robot`);
    const [room, withRobot] = renderer.compiles;
    assert.equal(room.renderCount, 0, `${label}: before the first room draw`);
    assert.equal(withRobot.renderCount, 1, `${label}: before the first robot draw`);
    for (const pass of [room, withRobot]) {
      assert.equal(pass.scene, pass === room || label === 'direct' ? h.model.scene : state.presentation.asset.root);
      assert.equal(pass.camera, renderer.camera);
      assert.equal(pass.targetScene, h.model.scene, `${label}: compile against the lights used by the draw`);
      if (label === 'post') assert.ok(pass.target && pass.target.samples > 0 && pass.target.texture.type === THREE.HalfFloatType, 'the multisampled HDR target');
      else assert.equal(pass.target, null, 'the canvas');
    }
    let robotMaterial = null;
    state.presentation.asset.root.traverse((object) => { robotMaterial ??= object.material ?? null; });
    assert.ok(robotMaterial && withRobot.materials.has(robotMaterial) && !room.materials.has(robotMaterial), `${label}: the robot's materials`);
    assert.equal(renderer.target, null, 'the render target is restored');
    await update(h, controller, { assistant: robotTest.input({ panelOpen: false }) });
    for (let now = 6000; now < 6100; now += 16) await h.flush(now);
    assert.equal(renderer.compiles.length, 2, `${label}: not per frame`);
    controller.dispose(); h.assertReleased();
  }
});

test('R2 the canvas multisamples only when post cannot run; the capability probe context is released at once', async () => {
  for (const [options, path, msaa] of [[{}, 'post', false], [{ noHalfFloat: true }, 'direct', true], [{ maxSamples: 1 }, 'direct', true],
    [{ noProbeContext: true }, 'post', true], [{ postFailure: true }, 'direct', false]]) {
    const label = JSON.stringify(options);
    const h = harness(options); const controller = h.mount(); await h.flush();
    assert.equal(h.probes.length, 1, `${label}: one probe canvas, never the scene canvas`);
    assert.equal(h.probes[0].lost, options.noProbeContext ? 0 : 1, `${label}: the probe context is lost straight away`);
    assert.notEqual(h.canvas, h.probes[0]);
    assert.equal(h.renderers[0].parameters.canvas, h.canvas, label);
    assert.equal(h.renderers[0].parameters.antialias, msaa, label);
    assert.equal(h.canvas.dataset.studioCanvasMsaa, String(msaa), label);
    assert.equal(h.canvas.dataset.studioRenderPath, path, label);
    controller.dispose(); h.assertReleased();
  }
});

test('R2 unsupported or failing post passes fall back to direct rendering in the same frame; the room is never blank', async () => {
  for (const [options, reason] of [[{ noHalfFloat: true }, 'no-half-float'], [{ maxSamples: 1 }, 'no-msaa'], [{ incompleteTarget: true }, 'setup'], [{ postFailure: true }, 'copy']]) {
    const h = harness(options); const controller = h.mount(); await h.flush();
    assert.deepEqual(h.statuses, ['loading', 'ready'], reason);
    assert.equal(h.canvas.dataset.studioRenderPath, 'direct', reason);
    assert.equal(h.canvas.dataset.studioRenderFallback, reason);
    const renderer = h.renderers[0];
    assert.equal(renderer.renderCount, 1, `${reason}: the first frame shows the room`);
    const last = renderer.passes.at(-1);
    assert.deepEqual([last.kind, last.mask, last.target], ['scene', ROOM_MASK | LIVE_MASK, null], reason);
    assert.equal(last.toneMappingExposure, LOOK.exposure, reason);
    assert.equal(h.model.scene.getObjectByName('StudioRoomComposite'), undefined, reason);
    assert.equal(tap(h, h.pointFor(0)), 'dissertation', `${reason}: picking still uses the real camera`);
    controller.dispose(); h.assertReleased();
  }
  // Without a cache, the open-assistant dim falls back to exposure.
  const dimmed = harness({ noHalfFloat: true, assistant: robotTest.input() }); const c = dimmed.mount(); await dimmed.flush();
  closeTo(dimmed.renderers[0].passes.at(-1).toneMappingExposure, LOOK.exposure * LOOK.dim, 1e-9, 'direct dim');
  c.dispose(); dimmed.assertReleased();
  // A post pass failing mid-session keeps the robot and draws the frame directly.
  const failures = { post: false };
  const closed = robotTest.input({ panelOpen: false });
  const { h, controller } = await movingRobot(closed, { failures });
  await update(h, controller, { assistant: closed, selectedProjectId: 'copilot' });
  failures.post = true; await h.flush(5016);
  assert.equal(h.canvas.dataset.studioRenderPath, 'direct'); assert.equal(h.canvas.dataset.studioRenderFallback, 'post');
  assert.deepEqual(h.robotStatuses, ['loading', 'ready'], 'a post failure is not a robot failure');
  assert.deepEqual(passKinds([h.renderers[0].passes.at(-1)]), ['scene:3']);
  await h.flush(5033); assert.deepEqual(passKinds([h.renderers[0].passes.at(-1)]), ['scene:3'], 'later frames stay direct');
  controller.dispose(); h.assertReleased();
});

test('R3 exactly one shadow light is asserted; lights reach both layers; the robot is live-only and outside the static shadow map', async () => {
  const twoLights = harness({ extraShadowLight: true }); const rejected = twoLights.mount(); await twoLights.flush();
  assert.deepEqual(twoLights.statuses, ['loading', 'unavailable']);
  rejected.dispose(); twoLights.assertReleased();
  const real = harness({ realModel: true }); const room = real.mount(); await real.flush();
  let casting = 0;
  real.model.scene.traverse((object) => {
    if (!object.isLight) return;
    assert.ok(object.layers.isEnabled(0) && object.layers.isEnabled(1), `${object.type} lights both layers`);
    if (object.castShadow) casting++;
  });
  assert.equal(casting, 1);
  assert.deepEqual(real.renderers[0].shadowMasks, [ROOM_MASK], 'the static shadow map is drawn with the room layer only');
  room.dispose(); real.assertReleased();

  const closed = robotTest.input({ panelOpen: false });
  const { h, controller, asset } = await movingRobot(closed);
  asset.root.traverse((object) => assert.equal(object.layers.mask, LIVE_MASK, object.name));
  const hologram = new THREE.Group(); asset.root.add(hologram);
  // Joined as they are added, with no per-frame walk: a shard added to a piece that was
  // itself added later, and a subtree built before it is attached, are live at once.
  const shard = new THREE.Mesh(); hologram.add(shard);
  const built = new THREE.Group(); built.add(new THREE.Mesh()); hologram.add(built);
  for (const piece of [hologram, shard, built, built.children[0]])
    assert.equal(piece.layers.mask, LIVE_MASK, 'pieces join the live layer when added, before any frame');
  h.renderers[0].shadowMap.needsUpdate = true;
  await update(h, controller, { assistant: closed, selectedProjectId: 'copilot' });
  assert.equal(hologram.layers.mask, LIVE_MASK, 'pieces added under the robot join the live layer on their first frame');
  assert.deepEqual(h.renderers[0].shadowMasks, [ROOM_MASK, ROOM_MASK], 'a refresh with the robot attached still excludes it');
  // A removed piece is no longer watched: what is added under it later stays as it was made.
  built.removeFromParent(); const stray = new THREE.Mesh(); built.add(stray);
  assert.equal(stray.layers.mask, ROOM_MASK, 'removed pieces stop being watched');
  hologram.removeFromParent(); controller.dispose(); h.assertReleased();
  const late = new THREE.Mesh(); asset.root.add(late);
  assert.equal(late.layers.mask, ROOM_MASK, 'releasing the robot stops the watch');
  let listening = 0;
  asset.root.traverse((node) => { listening += (node._listeners?.childadded?.length ?? 0) + (node._listeners?.childremoved?.length ?? 0); });
  assert.equal(listening, 0, 'no listener is left on the robot');
});

test('R4 opening eases yaw, pitch and FOV to the assistant framing and dims the room; closing restores the visitor pose', async () => {
  const closed = robotTest.input({ panelOpen: false });
  const open = robotTest.input({ panelOpen: true });
  const { h, controller, state } = await movingRobot(closed);
  const visitor = visitorPose(h);
  const eye = h.canvas.dataset.studioEye;
  assert.equal(h.canvas.dataset.studioDim, '1.000');
  await update(h, controller, { assistant: open });
  assert.equal(h.canvas.dataset.studioAssistantView, '0.000', 'the transition starts on the next frame');
  await h.flush(5000 + LOOK.transitions.assistantMs / 2);
  assert.equal(h.canvas.dataset.studioAssistantView, '0.500');
  closeTo(datasetNumber(h, 'studioDim'), (1 + LOOK.dim) / 2, 1e-3, 'the dim eases with the camera');
  assert.equal(h.canvas.dataset.studioEye, eye, 'the eye never translates');
  assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
  const yawMid = datasetNumber(h, 'studioYaw');
  await update(h, controller, { assistant: open, viewCommand: { action: 'left', sequence: 1 } });
  assert.equal(datasetNumber(h, 'studioYaw'), yawMid, 'view commands stay disabled while open');
  await h.flush(5000 + LOOK.transitions.assistantMs);
  assert.equal(h.canvas.dataset.studioAssistantView, '1.000');
  assert.equal(h.canvas.dataset.studioDim, LOOK.dim.toFixed(3));
  assert.equal(datasetNumber(h, 'studioFov'), assistantView.desktop.fov);
  const head = focusOnScreen(h);
  closeTo(head.x, assistantView.desktop.headX, 1e-6, 'desktop head x');
  closeTo(head.y, assistantView.desktop.headY, 1e-6, 'desktop head y');
  assert.equal(h.canvas.dataset.studioEye, eye);
  await h.flush(5800);
  assert.equal(h.frames.size, 1, 'the living robot keeps idling in the assistant view');
  assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
  state.settled = true; await h.flush(5800);
  assert.equal(h.frames.size, 0, 'with the robot at rest, the finished transition leaves nothing running');
  assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
  state.settled = false;

  await update(h, controller, { assistant: closed });
  await h.flush(5800 + LOOK.transitions.assistantMs);
  assert.equal(h.canvas.dataset.studioAssistantView, '0.000');
  assert.equal(h.canvas.dataset.studioDim, '1.000');
  assert.deepEqual(visitorPose(h), visitor, 'closing returns exactly to the visitor pose; the command sent while open was dropped');
  await update(h, controller, { assistant: closed, viewCommand: { action: 'left', sequence: 2 } });
  assert.notEqual(datasetNumber(h, 'studioYaw'), visitor.yaw, 'commands work again once closed');
  controller.dispose(); h.assertReleased();
});

test('R5 framing reversal is continuous, reduced motion snaps, suspension settles and the phone framing follows resize', async () => {
  const closed = robotTest.input({ panelOpen: false });
  const open = robotTest.input({ panelOpen: true });
  const { h, controller, state } = await movingRobot(closed);
  const half = LOOK.transitions.assistantMs / 2;
  await update(h, controller, { assistant: open }); await h.flush(5000 + half);
  const yawMid = datasetNumber(h, 'studioYaw');
  await update(h, controller, { assistant: closed });
  assert.equal(h.canvas.dataset.studioAssistantView, '0.500'); assert.equal(datasetNumber(h, 'studioYaw'), yawMid, 'reversal does not jump');
  await h.flush(5000 + half * 1.5);
  assert.equal(h.canvas.dataset.studioAssistantView, '0.250', 'a reversal takes the remaining share of the duration');
  await h.flush(5000 + half * 2); assert.equal(h.canvas.dataset.studioAssistantView, '0.000');

  await update(h, controller, { assistant: open, reducedMotion: true });
  assert.equal(h.canvas.dataset.studioAssistantView, '1.000', 'reduced motion snaps');
  assert.equal(h.canvas.dataset.studioDim, LOOK.dim.toFixed(3));
  assert.equal(h.frames.size, 0, 'reduced motion leaves nothing running');
  await update(h, controller, { assistant: closed });
  await h.flush(6000);
  assert.ok(Number(h.canvas.dataset.studioAssistantView) > 0 && Number(h.canvas.dataset.studioAssistantView) < 1, 'closing eases');
  await update(h, controller, { assistant: closed, reducedMotion: true });
  assert.equal(h.canvas.dataset.studioAssistantView, '0.000', 'turning reduced motion on mid-transition snaps to the end');

  await update(h, controller, { assistant: open }); await h.flush(6200);
  h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange'));
  assert.equal(h.frames.size, 0); assert.equal(h.canvas.dataset.studioLoopMode, 'suspended');
  h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange')); await h.flush(9000);
  assert.equal(h.canvas.dataset.studioAssistantView, '1.000', 'suspension settles the transition at its end');
  assert.equal(h.frames.size, 1, 'the living robot resumes its idle loop');
  state.settled = true; await h.flush(9000);
  assert.equal(h.frames.size, 0, 'and the settled transition does not run again');
  state.settled = false;

  h.rect.width = 390; h.window.innerWidth = 390; h.observers[0].callback([]); await h.flush(9100);
  const head = focusOnScreen(h);
  closeTo(head.x, assistantView.phone.headX, 1e-6, 'phone head x');
  closeTo(head.y, assistantView.phone.headY, 1e-6, 'phone head y');
  assert.equal(datasetNumber(h, 'studioFov'), assistantView.phone.fov);
  controller.dispose(); h.assertReleased();
});

test('R6 loop: continuous while the living robot is visible and motion is allowed; reduced motion, a settled robot and suspension stop it; optional idle throttle keeps beats at full rate', async () => {
  const closed = robotTest.input({ panelOpen: false });
  const { h, controller, state } = await movingRobot(closed);
  await update(h, controller, { assistant: closed, selectedProjectId: 'copilot' });
  let now = 5000;
  for (const mode of ['hidden', 'offscreen', 'zero']) {
    await h.flush(now += 16); assert.equal(h.frames.size, 1, mode); assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
    if (mode === 'hidden') { h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange')); }
    if (mode === 'offscreen') h.observers[1].callback([{ target: h.host, isIntersecting: false }]);
    if (mode === 'zero') { h.rect.width = 0; h.observers[0].callback([]); await h.flush(now += 16); }
    assert.equal(h.frames.size, 0, mode); assert.equal(h.canvas.dataset.studioLoopMode, 'suspended', mode);
    if (mode === 'hidden') { h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange')); }
    if (mode === 'offscreen') h.observers[1].callback([{ target: h.host, isIntersecting: true }]);
    if (mode === 'zero') { h.rect.width = 900; h.observers[0].callback([]); }
    await h.flush(now += 16); assert.equal(h.frames.size, 1, `${mode} resumes`);
  }

  const idleFps = LOOK.loop.idleFps;
  LOOK.loop.idleFps = 30;
  try {
    const count = h.renderers[0].renderCount;
    await h.flush(now += 16);
    assert.equal(h.canvas.dataset.studioLoopMode, 'idle-throttled');
    assert.equal(h.renderers[0].renderCount, count, 'an idle-only frame inside the idle interval is skipped');
    assert.equal(h.frames.size, 1, 'the throttle keeps listening at the display rate');
    await h.flush(now += 17); assert.equal(h.renderers[0].renderCount, count + 1);
    h.event('pointermove', { x: h.rect.left + 10, y: h.rect.top + 10 }, {}, h.window);
    await h.flush(now += 16); await h.flush(now += 16);
    assert.equal(h.renderers[0].renderCount, count + 3, 'a pointer beat runs at the display rate');
    assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
    now += LOOK.loop.beatHoldMs; await h.flush(now); await h.flush(now += 16);
    assert.equal(h.canvas.dataset.studioLoopMode, 'idle-throttled', 'the beat hold expires');
  } finally { LOOK.loop.idleFps = idleFps; }

  // A robot at rest (the settling stub) parks the loop; a pointer change still gets one frame.
  state.settled = true; await h.flush(now += 16); await h.flush(now += 16);
  assert.equal(h.frames.size, 0); assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
  h.event('pointermove', { x: h.rect.left + 20, y: h.rect.top + 20 }, {}, h.window);
  assert.equal(h.frames.size, 1, 'a pointer change gives a settled robot one frame to take its new gaze target');
  await h.flush(now += 16); assert.equal(h.frames.size, 0);
  state.settled = false;

  // Reduced motion parks the real robot's idle loop; turning it off, with nothing else changing, restarts it.
  controller.update({ assistant: closed, selectedProjectId: 'copilot', reducedMotion: true });
  await h.flush(now += 16); await h.flush(now += 16);
  assert.equal(h.frames.size, 0, 'reduced motion renders on demand'); assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
  const reducedFrames = h.renderers[0].renderCount;
  h.event('pointermove', { x: h.rect.left + 30, y: h.rect.top + 30 }, {}, h.window);
  assert.equal(h.frames.size, 0, 'under reduced motion the gaze holds still, so a pointer move draws nothing');
  await h.flush(now += 16); await h.flush(now += 16);
  assert.equal(h.renderers[0].renderCount, reducedFrames);
  controller.update({ assistant: closed, selectedProjectId: 'copilot', reducedMotion: false });
  assert.equal(h.frames.size, 1, 'turning reduced motion off schedules a frame');
  await h.flush(now += 16);
  assert.equal(h.canvas.dataset.studioLoopMode, 'continuous', 'and the idle loop runs again');
  assert.equal(h.frames.size, 1);
  controller.dispose(); h.assertReleased();
});

test('R6 loop: a living robot outside the camera frustum renders on demand; turning back to it resumes the continuous loop', async () => {
  const closed = robotTest.input({ panelOpen: false });
  const { h, controller, state } = await movingRobot(closed);
  const renderer = h.renderers[0];
  let settles = 0;
  const settle = state.presentation.settle;
  state.presentation.settle = () => { settles++; settle.call(state.presentation); };
  let now = 5000;
  let sequence = 0;
  await h.flush(now += 16);
  assert.equal(h.canvas.dataset.studioRobotInView, 'true', 'the desktop home view shows the robot');
  assert.equal(h.frames.size, 1); assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');

  // Turn away until the robot leaves the frustum. Camera moves still draw their own frames.
  const rooms = datasetNumber(h, 'studioRoomRenders');
  for (let i = 0; i < 4; i++) {
    await update(h, controller, { assistant: closed, viewCommand: { action: 'left', sequence: ++sequence } });
    await h.flush(now += 16);
  }
  assert.ok(datasetNumber(h, 'studioRoomRenders') > rooms, 'each camera move redraws the room');
  assert.equal(h.canvas.dataset.studioRobotInView, 'false', 'the robot is out of view');
  assert.equal(h.frames.size, 0, 'an off-screen robot does not keep the loop running');
  assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
  assert.equal(state.settled, false, 'the robot itself is still alive');
  assert.equal(settles, 1, 'leaving the view settles the robot once, as suspension does');
  const parked = renderer.renderCount;
  for (let i = 0; i < 10; i++) await h.flush(now += 16);
  assert.equal(renderer.renderCount, parked, 'no frames while nothing on screen moves');
  const gazes = state.pointers.length;
  h.event('pointermove', { x: h.rect.left + 40, y: h.rect.top + 40 }, {}, h.window);
  assert.equal(h.frames.size, 0, 'gaze changes wait for a frame that shows the robot');
  assert.equal(state.pointers.length, gazes + 1, 'the gaze target is still taken');

  // A camera move back brings it into view: the next frame resumes its time-based idle life.
  await update(h, controller, { assistant: closed, viewCommand: { action: 'reset', sequence: ++sequence } });
  assert.equal(renderer.renderCount, parked + 1, 'the camera move requested its own frame');
  assert.equal(h.canvas.dataset.studioRobotInView, 'true');
  assert.equal(h.frames.size, 1, 'back in view, the robot keeps the loop running');
  assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
  for (let i = 1; i <= 3; i++) { await h.flush(now += 16); assert.equal(renderer.renderCount, parked + 1 + i); }

  // And away again, both ways round.
  for (let i = 0; i < 4; i++) {
    await update(h, controller, { assistant: closed, viewCommand: { action: 'left', sequence: ++sequence } });
    await h.flush(now += 16);
  }
  assert.equal(h.frames.size, 0); assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
  controller.dispose(); h.assertReleased();

  // On a phone the narrow frustum loses the robot sooner (production's phone home already does).
  // Opening the assistant frames it, so the loop runs through the transition and stays on after.
  const phone = await movingRobot(closed, { mobile: true });
  await update(phone.h, phone.controller, { assistant: closed, viewCommand: { action: 'left', sequence: 1 } });
  await phone.h.flush(5016); await phone.h.flush(5032);
  assert.equal(phone.h.canvas.dataset.studioRobotInView, 'false', 'the robot is out of the phone view');
  assert.equal(phone.h.frames.size, 0); assert.equal(phone.h.canvas.dataset.studioLoopMode, 'on-demand');
  const open = robotTest.input({ panelOpen: true });
  await update(phone.h, phone.controller, { assistant: open });
  await phone.h.flush(5100);
  assert.equal(phone.h.canvas.dataset.studioLoopMode, 'continuous', 'the framing transition runs');
  await phone.h.flush(5100 + LOOK.transitions.assistantMs); await phone.h.flush(5116 + LOOK.transitions.assistantMs);
  assert.equal(phone.h.canvas.dataset.studioAssistantView, '1.000');
  assert.equal(phone.h.canvas.dataset.studioRobotInView, 'true', 'the assistant framing shows the robot');
  assert.equal(phone.h.frames.size, 1); assert.equal(phone.h.canvas.dataset.studioLoopMode, 'continuous');
  phone.controller.dispose(); phone.h.assertReleased();
});

test('R8 frame cost: data-* hooks change only with their values, gaze measures the canvas once per layout change, and a pixel-ratio change resizes', async () => {
  const queries = [];
  const matchMedia = (media) => { const query = new TrackedTarget(); Object.assign(query, { media, matches: true }); queries.push(query); return query; };
  const { h, controller } = await movingRobot(robotTest.input({ panelOpen: false }), { matchMedia });
  assert.deepEqual(queries.map((query) => [query.media, query.listenerCount]), [['(resolution: 3dppx)', 1]], 'watches the current ratio');

  // Hooks: a living robot under a still camera rewrites only the render counter (and the loop mode when it flips).
  const writes = [];
  const dataset = h.canvas.dataset;
  h.canvas.dataset = new Proxy(dataset, { set(target, key, value) { writes.push(key); target[key] = value; return true; } });
  const counted = Number(dataset.studioRenderCount);
  for (const step of [1, 2, 3, 4]) await h.flush(5000 + step * 50);
  const rendered = Number(dataset.studioRenderCount) - counted;
  assert.ok(rendered >= 3, 'the idle robot keeps rendering');
  assert.equal(writes.filter((key) => key === 'studioRenderCount').length, rendered);
  assert.deepEqual(writes.filter((key) => key !== 'studioRenderCount' && key !== 'studioLoopMode'), [], 'unchanged hooks are not rewritten');

  // Gaze: one canvas measurement serves every pointer move until a scroll or resize.
  let rects = 0;
  const measure = h.canvas.getBoundingClientRect;
  h.canvas.getBoundingClientRect = () => { rects++; return measure(); };
  const move = (dx) => h.event('pointermove', { x: h.rect.left + dx, y: h.rect.top + 40 }, {}, h.window);
  move(10); move(20); move(30);
  assert.equal(rects, 1, 'pointer moves reuse the measured rect');
  h.window.dispatchEvent(new Event('scroll')); move(40);
  assert.equal(rects, 2, 'a scroll re-measures');
  h.observers[0].callback([]); move(50);
  assert.equal(rects, 3, 'a resize re-measures');
  await h.flush(5400);

  // Density: moving to a 1x display re-arms the watch for the new ratio and resizes the renderer.
  h.window.devicePixelRatio = 1;
  queries[0].dispatchEvent(new Event('change'));
  assert.deepEqual(queries.map((query) => [query.media, query.listenerCount]), [['(resolution: 3dppx)', 0], ['(resolution: 1dppx)', 1]]);
  assert.equal(h.frames.size, 1, 'the change requests a frame');
  await h.flush(5420);
  assert.equal(h.renderers[0].dpr, 1);
  assert.equal(dataset.studioDpr, '1');
  controller.dispose();
  assert.equal(queries[1].listenerCount, 0, 'disposal removes the density watch');
  h.assertReleased();
});

test('R7 anchors: published every rendered frame with that frame camera, withdrawn whenever the robot or scene goes away', async () => {
  const anchorsModule = loadTs('../../../lib/studio-anchors.ts', {}, { queueMicrotask });
  const channel = anchorsModule.createAnchorChannel();
  // The controller rewrites one anchors object every frame (no per-frame allocation), so a
  // subscriber that keeps history copies each publish.
  const seen = []; const refs = new Set();
  const unsubscribe = channel.subscribe((value) => { if (value) refs.add(value); seen.push(value && structuredClone(value)); });
  const closed = robotTest.input({ panelOpen: false });
  const open = robotTest.input({ panelOpen: true });
  const { h, controller, state } = await movingRobot(closed, { assistantAnchors: channel });
  assert.equal(seen[0], null);
  const check = (label) => {
    const anchors = channel.current();
    assert.ok(anchors, label);
    const camera = h.renderers[0].camera;
    const head = new THREE.Vector3(); const tray = new THREE.Vector3();
    state.presentation.readAnchors(head, tray);
    const toScreen = (point) => { const v = point.clone().project(camera); return { x: (v.x + 1) / 2 * h.rect.width, y: (1 - v.y) / 2 * h.rect.height }; };
    for (const [name, world] of [['head', head], ['tray', tray]]) {
      closeTo(anchors[name].x, toScreen(world).x, 1e-9, `${label} ${name} x`);
      closeTo(anchors[name].y, toScreen(world).y, 1e-9, `${label} ${name} y`);
    }
    // A step along the camera's up axis keeps depth, so its projected length is exactly pxPerUnit.
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).multiplyScalar(0.01);
    const a = toScreen(head); const b = toScreen(head.clone().add(up));
    closeTo(Math.hypot(a.x - b.x, a.y - b.y) / 0.01, anchors.pxPerUnit, 1e-6 * anchors.pxPerUnit, `${label} pxPerUnit`);
    assert.deepEqual([anchors.hostWidth, anchors.hostHeight], [h.rect.width, h.rect.height]);
    assert.equal(anchors.visible, true, label);
    return anchors;
  };
  const visitor = structuredClone(check('visitor view'));

  const before = seen.length;
  await update(h, controller, { assistant: open });
  for (const step of [1, 2, 3, 4]) await h.flush(5000 + step * LOOK.transitions.assistantMs / 4);
  assert.equal(seen.length - before, 5, 'one publish per rendered frame through the transition');
  assert.equal(new Set(seen.slice(before).map((anchors) => anchors.head.x)).size, 5, 'each publish follows the moving camera');
  assert.equal(refs.size, 1, 'every frame rewrites the same anchors object');
  assert.deepEqual(seen.slice(before).map((anchors) => anchors.settling), [true, true, true, true, false], 'settling while the framing eases, not once it lands');
  assert.equal(seen[before - 1].settling, false, 'the visitor view was at rest');
  const framed = check('assistant view');
  assert.ok(framed.pxPerUnit > visitor.pxPerUnit, 'the narrower assistant FOV magnifies the robot');

  await update(h, controller, { assistant: open, selectedProjectId: 'copilot' });
  const idle = seen.length;
  for (const step of [1, 2, 3]) await h.flush(6000 + step * 16);
  assert.equal(seen.length - idle, 3, 'idle motion publishes every frame');
  await h.flush(6100);

  // Pointer: host CSS pixels -> NDC on the canvas; values pass ±1 outside it; leaving the window clears.
  h.event('pointermove', { x: h.rect.left + h.rect.width * 0.25, y: h.rect.top + h.rect.height * 0.75 }, {}, h.window);
  assert.deepEqual(state.pointers.at(-1), { x: -0.5, y: -0.5 });
  h.event('pointermove', { x: h.rect.left - h.rect.width / 2, y: h.rect.top }, {}, h.window);
  assert.deepEqual(state.pointers.at(-1), { x: -2, y: 1 });
  const pointerCalls = state.pointers.length;
  h.event('pointerout', { x: 0, y: 0 }, { relatedTarget: h.canvas }, h.document);
  assert.equal(state.pointers.length, pointerCalls, 'moving between elements keeps the target');
  h.event('pointerout', { x: 0, y: 0 }, { relatedTarget: null }, h.document);
  assert.equal(state.pointers.at(-1), null, 'leaving the window clears the target');

  h.rect.width = 0; h.observers[0].callback([]); await h.flush(6200);
  assert.equal(channel.current(), null, 'a zero-size scene withdraws');
  h.rect.width = 900; h.observers[0].callback([]); await h.flush(6300);
  assert.ok(channel.current(), 'and publishes again when visible');
  await update(h, controller, {});
  assert.equal(channel.current(), null, 'removing the assistant withdraws');
  await update(h, controller, { assistant: closed });
  h.robotLoads[1].resolve(await robotTest.realAsset()); await h.flush(6400);
  assert.ok(channel.current(), 'a new robot publishes');
  controller.dispose();
  assert.equal(channel.current(), null, 'disposal withdraws');
  h.assertReleased();
  unsubscribe();

  for (const failure of ['robotRenderFailure', 'contextLoss']) {
    const lost = anchorsModule.createAnchorChannel();
    const loaded = await robotHarness(closed, { assistantAnchors: lost, robotRenderFailure: failure === 'robotRenderFailure' });
    if (failure === 'contextLoss') {
      assert.ok(lost.current());
      loaded.h.canvas.dispatchEvent(new Event('webglcontextlost'));
    }
    assert.equal(lost.current(), null, failure);
    loaded.controller.dispose(); loaded.h.assertReleased();
  }
});

test('R8 contact shadow: one downward raycast finds the surface; size and fade follow hover height', async () => {
  const assistant = robotTest.input({ panelOpen: false });
  let presentation = null;
  const h = harness({ assistant, onPresentation: (value) => { presentation = value; } }); const controller = h.mount(); await h.flush();
  const surfaceY = 2.26;
  const speaker = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial());
  speaker.position.set(0.8, surfaceY, -0.2);
  h.model.scene.add(speaker); h.model.occluders.push(speaker); h.model.scene.updateMatrixWorld(true);
  const asset = await robotTest.realAsset(); h.robotLoads[0].resolve(asset); await h.flush();
  const uniforms = () => h.renderers[0].passes.findLast((pass) => pass.composite).composite.material.uniforms;
  const expect = (label) => {
    // The actual hover height is the published tray anchor's. The motion lane lifts the bob so its
    // trough is the authored height, and the tray lags that lift, so the anchor is not the authored origin.
    const tray = new THREE.Vector3(); presentation.readAnchors(new THREE.Vector3(), tray);
    const hover = tray.y - surfaceY;
    const { contact, contactShape } = uniforms();
    if (hover >= LOOK.contactShadow.fadeHeight) {
      assert.equal(contactShape.value.x, 0, `${label}: faded out`);
      return { hover, strength: 0 };
    }
    closeTo(contact.value.x, tray.x, 1e-9, `${label} x`); closeTo(contact.value.y, surfaceY, 1e-6, `${label} surface`); closeTo(contact.value.z, tray.z, 1e-9, `${label} z`);
    closeTo(contact.value.w, LOOK.contactShadow.radius + LOOK.contactShadow.growth * hover, 1e-6, `${label} radius`);
    closeTo(contactShape.value.x, LOOK.contactShadow.strength * Math.max(0, 1 - hover / LOOK.contactShadow.fadeHeight), 1e-6, `${label} strength`);
    return { hover, radius: contact.value.w, strength: contactShape.value.x };
  };
  const rest = expect('rest');
  assert.ok(rest.hover > 0 && rest.strength > 0);
  asset.root.position.y += 0.3; await update(h, controller, { assistant, selectedProjectId: 'copilot' });
  const lifted = expect('lifted');
  assert.ok(lifted.radius > rest.radius && lifted.strength < rest.strength, 'higher is wider and fainter');
  asset.root.position.y += LOOK.contactShadow.fadeHeight; await update(h, controller, { assistant, selectedProjectId: 'typeforge' });
  assert.equal(expect('gone').strength, 0);
  controller.dispose(); h.assertReleased();
  speaker.geometry.dispose(); speaker.material.dispose();
});

test('R9 instrumentation: per-frame info totals, render path, loop mode, dim and room-render hooks', async () => {
  const h = harness(); const controller = h.mount(); await h.flush();
  const renderer = h.renderers[0];
  assert.equal(renderer.info.autoReset, false, 'draw calls and triangles sum every pass of a frame');
  const resets = renderer.info.resets;
  await update(h, controller, { selectedProjectId: 'copilot' });
  assert.equal(renderer.info.resets, resets + 1, 'one reset per frame');
  for (const key of ['studioRenderCount', 'studioDrawCalls', 'studioTriangles', 'studioFov', 'studioDpr', 'studioYaw', 'studioPitch', 'studioEye',
    'studioRenderPath', 'studioRenderFallback', 'studioLoopMode', 'studioRoomRenders', 'studioDim', 'studioAssistantView']) {
    assert.ok(key in h.canvas.dataset, key);
  }
  assert.equal(h.canvas.dataset.studioDpr, '1.5', 'canvas DPR is capped at 1.5');
  assert.deepEqual([h.canvas.dataset.studioRenderPath, h.canvas.dataset.studioLoopMode], ['post', 'on-demand']);
  controller.dispose(); h.assertReleased();
});

test('R10 ASSISTANT_VIEW.focus stays within 5 cm of the loaded robot head anchor at rest; opened, the real head lands at 62 %/40 % on desktop and in the upper area on phones', async () => {
  const asset = await robotTest.realAsset();
  const presentation = robotTest.presentationModule.createPresentation(asset);
  const head = new THREE.Vector3(); const tray = new THREE.Vector3();
  presentation.readAnchors(head, tray);
  // Two world units per metre: 5 cm is 0.1 units.
  assert.ok(head.distanceTo(new THREE.Vector3(...assistantView.focus)) < 0.1, `head anchor at ${head.toArray()}`);
  presentation.dispose(); asset.dispose();

  // Opened, the real robot holds its open pose (reduced motion snaps camera and robot). Its published
  // head anchor is what the chat window and the cards are laid out against.
  const anchorsModule = loadTs('../../../lib/studio-anchors.ts', {}, { queueMicrotask });
  const channel = anchorsModule.createAnchorChannel();
  const { h, controller } = await movingRobot(robotTest.input({ panelOpen: false }), { assistantAnchors: channel });
  const share = () => { const a = channel.current(); return { x: a.head.x / a.hostWidth, y: a.head.y / a.hostHeight, visible: a.visible }; };
  Object.assign(h.rect, { width: 1440, height: 900 }); h.window.innerWidth = 1440; h.observers[0].callback([]);
  await update(h, controller, { assistant: robotTest.input({ panelOpen: true }), reducedMotion: true });
  // The focus is the neutral pose; the open (attention) pose moves the head by under 1.5 % of the host.
  const desktop = share();
  closeTo(desktop.x, assistantView.desktop.headX, 0.015, 'desktop head x');
  closeTo(desktop.y, assistantView.desktop.headY, 0.015, 'desktop head y');
  assert.equal(desktop.visible, true);
  Object.assign(h.rect, { width: 390, height: 844 }); h.window.innerWidth = 390; h.observers[0].callback([]); await h.flush(5100);
  const phone = share();
  closeTo(phone.x, assistantView.phone.headX, 0.015, 'phone head x');
  assert.ok(phone.y > 0 && phone.y < 0.45, `phone head in the upper 45 %: ${phone.y}`);
  assert.equal(phone.visible, true);
  controller.dispose(); h.assertReleased();
});

test('robot look receives the attachment, frame anchors, attention and motion clock, and releases once', async () => {
  const assistant = { ...robotTest.input({ panelOpen: false }), attentionRequested: true };
  let presentation;
  const { h, controller, asset } = await robotHarness(assistant, { onPresentation: (value) => { presentation = value; } });
  const calls = h.lookCalls;
  assert.equal(calls.creates.length, 1);
  const [created] = calls.creates;
  assert.equal(created.length, 3);
  assert.equal(created[0], asset); assert.equal(created[1], h.model.scene); assert.equal(created[2], 1);
  await h.flush(43);
  const last = calls.updates.at(-1);
  const head = new THREE.Vector3(), tray = new THREE.Vector3();
  presentation.readAnchors(head, tray);
  assert.deepEqual(last.head.toArray(), head.toArray()); assert.deepEqual(last.tray.toArray(), tray.toArray());
  assert.equal(last.camera, h.renderers[0].camera);
  assert.deepEqual([last.now, last.attention, last.reducedMotion, last.beatTime], [43, true, false, presentation.time]);
  await update(h, controller, { assistant: { ...assistant, panelOpen: true }, reducedMotion: true });
  assert.deepEqual([calls.updates.at(-1).attention, calls.updates.at(-1).reducedMotion], [false, true]);
  await update(h, controller);
  controller.dispose(); h.assertReleased();
  assert.equal(calls.disposals, 1);
});

function sheetViewport(h, width, height, rootRem = 16) {
  Object.assign(h.rect, { width, height });
  h.document.documentElement = {};
  Object.assign(h.window, {
    innerWidth: width, innerHeight: height,
    getComputedStyle(element) {
      assert.equal(element, h.document.documentElement);
      return { fontSize: `${rootRem}px` };
    },
    matchMedia(media) {
      if (media.startsWith('(resolution:')) return { matches: true };
      assert.equal(media, layoutRule.SHEET_STACK_QUERY);
      // Media queries use the initial font size. CSS rem widths use the computed root font size.
      return { matches: width <= 47.99 * 16 || width / height <= 4 / 5 };
    },
  });
}

/** Check the reviewed monitor centre, lens, fixed eye, field of view and room brightness. */
function checkSheet(h, id, framing, { stacked, compact, rem = 16 }) {
  const { width, height } = h.rect;
  const camera = h.renderers[0].camera;
  const target = h.model.targets.find((item) => item.id === id).surface;
  const centre = target.getWorldPosition(new THREE.Vector3());
  const size = target.getWorldScale(new THREE.Vector3());
  const distance = centre.distanceTo(new THREE.Vector3(...h.view.eye));
  const rail = Math.min(36 * rem, 0.44 * h.window.innerWidth);
  const halfWidth = size.x / (2 * distance * (width / height));
  const halfHeight = size.y / (2 * distance);
  const fit = (x, y, min, max) => THREE.MathUtils.clamp(THREE.MathUtils.radToDeg(2 * Math.atan(Math.max(halfWidth / x, halfHeight / y))), min, max);
  const screen = framing === 'screen';
  const fov = screen ? (compact ? 46 : 34) : stacked ? fit(0.74, 0.34, 40, 74) : fit(0.75 * (1 - rail / width), 0.46, 30, 58);
  const shift = !screen && stacked ? 0.5 - 0.04 - halfHeight / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2))) : 0;
  closeTo(camera.fov, fov, 1e-9, 'project FOV');
  assert.deepEqual(Array.from(camera.position.toArray()), Array.from(h.view.eye));
  assert.equal(camera.view?.enabled ?? false, shift !== 0, 'lens enabled only for the stacked rail');
  if (shift) {
    assert.deepEqual([camera.view.fullWidth, camera.view.fullHeight, camera.view.width, camera.view.height], [width, height, width, height], 'lens uses the current host size');
    closeTo(camera.view.offsetY, shift * height, 1e-8, 'lens offset in current host pixels');
  }
  const ndc = centre.project(camera);
  closeTo((ndc.x + 1) * width / 2, !screen && !stacked ? (width - rail) / 2 : width / 2, 1e-7, 'monitor centre x');
  closeTo((1 - ndc.y) / 2, screen ? 0.49 : stacked ? 0.5 - shift : 0.475, 1e-9, 'monitor centre y');
  closeTo(datasetNumber(h, 'studioDim'), screen ? 0.5 : stacked ? 1 : 0.9, 1e-9, 'room dim');
}

test('project framing uses the selected monitor, the computed rem rail and both sheet layouts', async () => {
  const h = harness({ realModel: true });
  sheetViewport(h, 1800, 900, 20);
  const controller = h.mount(); await h.flush();
  const layouts = [
    [1800, 900, false, false], // 36 rem at a 20 px root caps the rail at 720 px.
    [1100, 700, false, false], // The 44 vw branch now wins.
    [720, 620, true, false],   // Bottom sheet on a non-compact viewport.
    [900, 1200, true, true],   // Stacked by aspect alone.
    [390, 844, true, true],
  ];
  for (const [w, hh, stacked, compact] of layouts) {
    sheetViewport(h, w, hh, 20);
    h.window.dispatchEvent(new Event('resize'));
    for (const framing of ['rail', 'screen']) {
      for (const [index, id] of contract.PROJECT_IDS.entries()) {
        await update(h, controller, { selectedProjectId: id, projectFraming: framing, reducedMotion: true });
        checkSheet(h, id, framing, { stacked, compact, rem: 20 });
        assert.equal(tap(h, h.pointFor(index), 'mouse'), id, 'rendered monitor centre selects the framed monitor');
        assert.equal(h.frames.size, 0, 'snapped framing stays on demand');
      }
    }
  }
  controller.dispose(); h.assertReleased();
});

test('project opening, switching sheets, adjacent selection, Ask and closing preserve the visitor pose', async () => {
  const h = harness();
  sheetViewport(h, 1440, 900);
  const controller = h.mount(); await h.flush();
  await update(h, controller, { viewCommand: { action: 'right', sequence: 1 } });
  const visitor = visitorPose(h);
  let state = { selectedProjectId: 'dissertation', projectFraming: 'rail', reducedMotion: false };
  controller.update(state); await h.flush(100);
  assert.deepEqual(visitorPose(h), visitor);
  await h.flush(275); const quarter = visitorPose(h);
  await h.flush(800);
  checkSheet(h, 'dissertation', 'rail', { stacked: false, compact: false });
  const rail = visitorPose(h);
  for (const key of ['yaw', 'pitch', 'fov']) closeTo(quarter[key], THREE.MathUtils.lerp(visitor[key], rail[key], 0.15625), 1e-8, `opening ${key}`);
  assert.equal(h.frames.size, 0);

  async function turn(next, start) {
    const from = visitorPose(h);
    state = { ...state, ...next };
    controller.update(state); await h.flush(start);
    assert.deepEqual(visitorPose(h), from, 'retarget begins at the drawn pose');
    await h.flush(start + 650 / 4); const quarter = visitorPose(h);
    assert.equal(h.canvas.dataset.studioLoopMode, 'continuous', 'project retarget keeps rendering');
    await h.flush(start + 650);
    checkSheet(h, state.selectedProjectId, state.projectFraming, { stacked: false, compact: false });
    const to = visitorPose(h);
    for (const key of ['yaw', 'pitch', 'fov']) closeTo(quarter[key], THREE.MathUtils.lerp(from[key], to[key], 0.15625), 1e-8, `650 ms turn ${key}`);
    assert.notDeepEqual(from, to);
    assert.equal(h.frames.size, 0);
  }
  await turn({ projectFraming: 'screen' }, 1000);
  await turn({ selectedProjectId: 'copilot' }, 1800);
  controller.update({ ...state, assistant: robotTest.input({ panelOpen: true }) }); await h.flush(2600);
  const head = focusOnScreen(h);
  closeTo(head.x, assistantView.desktop.headX, 1e-6, 'Ask takes precedence over the project');
  closeTo(head.y, assistantView.desktop.headY, 1e-6);
  assert.equal(datasetNumber(h, 'studioDim'), LOOK.dim);
  controller.update(state); await h.flush(2700);
  checkSheet(h, 'copilot', 'screen', { stacked: false, compact: false });
  const framed = visitorPose(h);
  controller.update({ ...state, selectedProjectId: null }); await h.flush(3000);
  assert.deepEqual(visitorPose(h), framed);
  await h.flush(3350); closeTo(visitorPose(h).yaw, (visitor.yaw + framed.yaw) / 2, 1e-8);
  await h.flush(3700);
  assert.deepEqual(visitorPose(h), visitor);
  assert.equal(datasetNumber(h, 'studioDim'), 1);
  assert.equal(h.frames.size, 0);
  for (const framing of [null, undefined]) {
    await update(h, controller, { ...state, projectFraming: framing });
    assert.deepEqual(visitorPose(h), visitor);
  }
  controller.dispose(); h.assertReleased();
});

test('an open sheet re-solves on host resize and rotation, including an unchanged fractional lens shift', async () => {
  const id = 'copilot';
  const h = harness({ selectedProjectId: id, projectFraming: 'rail' });
  sheetViewport(h, 390, 780);
  const controller = h.mount(); await h.flush();
  checkSheet(h, id, 'rail', { stacked: true, compact: true });
  const before = h.renderers[0].camera.view.offsetY;
  sheetViewport(h, 420, 840); h.observers[0].callback([]); await h.flush(100);
  checkSheet(h, id, 'rail', { stacked: true, compact: true });
  closeTo(h.renderers[0].camera.view.offsetY / before, 840 / 780, 1e-9, 'same aspect, new offset in pixels');
  const source = visitorPose(h);
  sheetViewport(h, 900, 420, 22); h.window.dispatchEvent(new Event('orientationchange')); await h.flush(300);
  assert.deepEqual(visitorPose(h), source);
  await h.flush(625); const mid = visitorPose(h);
  await h.flush(950);
  checkSheet(h, id, 'rail', { stacked: false, compact: false, rem: 22 });
  closeTo(mid.yaw, (source.yaw + visitorPose(h).yaw) / 2, 1e-8, 'rotation retargets over 650 ms');
  assert.equal(h.frames.size, 0);
  controller.dispose(); h.assertReleased();
});

test('controller has no prototype window global or sheet event', () => {
  const source = readFileSync(new URL('./controller.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /__proto|proto-sheet/);
});

test('stacked lens agrees with picking, drawn anchors, frustum culling and post depth reconstruction', async () => {
  const channel = loadTs('../../../lib/studio-anchors.ts', {}, { queueMicrotask }).createAnchorChannel();
  const assistant = robotTest.input({ panelOpen: false });
  const { h, controller, state, asset } = await movingRobot(assistant, { assistantAnchors: channel });
  sheetViewport(h, 390, 844);
  h.window.dispatchEvent(new Event('resize'));
  const selected = { selectedProjectId: 'copilot', projectFraming: 'rail', assistant, reducedMotion: true };
  await update(h, controller, selected);
  const camera = h.renderers[0].camera;
  checkSheet(h, 'copilot', 'rail', { stacked: true, compact: true });
  const shiftPx = camera.view.offsetY;
  const centred = camera.clone(); centred.clearViewOffset();
  const screen = (point, lens) => {
    const ndc = point.clone().project(lens);
    return { x: (ndc.x + 1) * h.rect.width / 2, y: (1 - ndc.y) * h.rect.height / 2 };
  };
  const target = h.model.targets[1].surface.getWorldPosition(new THREE.Vector3());
  const centre = screen(target, centred);
  const click = { x: h.rect.left + centre.x, y: h.rect.top + centre.y - shiftPx };
  assert.equal(tap(h, click, 'mouse'), 'copilot', 'click at the optically shifted centre');
  assert.equal(tap(h, { x: click.x, y: click.y + shiftPx }, 'mouse'), null, 'old optical centre misses');

  // Place the real robot just inside the lower edge that only the shifted lens can see.
  const head = new THREE.Vector3(), tray = new THREE.Vector3();
  const placeHead = (ndcY) => {
    state.presentation.readAnchors(head, tray);
    const depth = head.clone().project(camera).z;
    const world = new THREE.Vector3(0, ndcY, depth).unproject(camera);
    asset.root.position.add(world.sub(head));
  };
  placeHead(-0.70);
  await update(h, controller, { ...selected, reducedMotion: false });
  await h.flush(5100);
  const bounds = new THREE.Box3().setFromObject(asset.root);
  const sees = (lens) => new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse)).intersectsBox(bounds);
  assert.equal(sees(centred), false, 'unshifted frustum misses the entire robot');
  assert.equal(sees(camera), true);
  assert.equal(h.canvas.dataset.studioRobotInView, 'true', 'shifted frustum keeps the living robot in view');
  assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
  const anchors = channel.current();
  assert.equal(anchors.visible, true, 'shifted robot anchors are visible');
  state.presentation.readAnchors(head, tray);
  for (const [name, world] of [['head', head], ['tray', tray]]) {
    const expected = screen(world, centred);
    closeTo(anchors[name].x, expected.x, 1e-7, `shifted ${name} x`);
    closeTo(anchors[name].y, expected.y - shiftPx, 1e-7, `shifted ${name} y`);
  }
  const up = new THREE.Vector3(0, 0.01, 0).applyQuaternion(camera.quaternion);
  const upper = screen(head.clone().add(up), centred);
  closeTo(anchors.pxPerUnit, (screen(head, centred).y - upper.y) / 0.01, 1e-7, 'lens shift preserves pixels per world unit');
  const pass = h.renderers[0].passes.findLast((entry) => entry.composite);
  const uniforms = pass.composite.material.uniforms;
  const ndc = head.clone().project(camera);
  const recovered = ndc.applyMatrix4(uniforms.projectionInverse.value).applyMatrix4(uniforms.viewInverse.value);
  closeTo(recovered.distanceTo(head), 0, 1e-8, 'post composite unprojects the same world point');
  // On an unchanged room the live-layer scissor has to include the shifted robot too.
  const buffer = pass.target;
  assert.equal(buffer.scissorTest, true);
  for (const { x, y } of [anchors.head, anchors.tray]) {
    const px = x * buffer.width / h.rect.width, py = (h.rect.height - y) * buffer.height / h.rect.height;
    assert.ok(px >= buffer.scissor.x && px <= buffer.scissor.x + buffer.scissor.z
      && py >= buffer.scissor.y && py <= buffer.scissor.y + buffer.scissor.w, 'live post scissor contains the drawn anchor');
  }
  placeHead(1.8); await h.flush(5200);
  bounds.setFromObject(asset.root);
  assert.equal(sees(centred), true, 'the other edge is visible only without the shift');
  assert.equal(sees(camera), false);
  assert.equal(channel.current().visible, false);
  assert.equal(h.canvas.dataset.studioRobotInView, 'false');
  assert.equal(h.frames.size, 0);
  controller.dispose(); h.assertReleased();
});

test('removing framing and reducing motion during a project turn clear the lens and restore the visitor', async () => {
  const h = harness();
  sheetViewport(h, 390, 844);
  const controller = h.mount(); await h.flush();
  const visitor = visitorPose(h);
  const rail = { selectedProjectId: 'copilot', projectFraming: 'rail', reducedMotion: false };
  controller.update(rail); await h.flush(100); await h.flush(800);
  assert.equal(h.renderers[0].camera.view.enabled, true);
  const screen = { ...rail, selectedProjectId: 'dissertation', projectFraming: 'screen' };
  controller.update(screen); await h.flush(900); await h.flush(1100);
  assert.ok(h.renderers[0].camera.view.offsetY > 0, 'lens is still moving to the new framing');
  await update(h, controller, { ...screen, reducedMotion: true });
  checkSheet(h, 'dissertation', 'screen', { stacked: true, compact: true });
  assert.equal(h.frames.size, 0);
  await update(h, controller, { ...rail, reducedMotion: true });
  controller.update({ ...rail, projectFraming: null }); await h.flush(1200); await h.flush(1900);
  assert.deepEqual(visitorPose(h), visitor);
  assert.equal(h.renderers[0].camera.view.enabled, false, 'cleared even though the same project is selected');
  assert.equal(h.frames.size, 0);
  controller.dispose(); h.assertReleased();
});

function expectedArrivalYaw(h, elapsed) {
  return h.view.desktopHome.yaw - 12 * (1 - elapsed / 1400) ** 3;
}

test('a 1600 ms first draw leaves the full arrival for the next presented frames', async () => {
  let clock = 100;
  const h = harness({ arrival: true, onDraw(frame) { if (frame === 1) clock += 1600; } });
  const controller = h.mount(); await h.flush(clock);
  assert.equal(clock, 1700);
  await h.flush(clock);
  closeTo(visitorPose(h).yaw, expectedArrivalYaw(h, 0), 1e-9, 'first draw time is excluded');
  assert.equal(Number(h.canvas.style.opacity), 0);
  await h.flush(clock + 16);
  closeTo(visitorPose(h).yaw, expectedArrivalYaw(h, 16), 1e-9, 'first visible step');
  controller.dispose(); h.assertReleased();
});

test('a 650 ms stall in the middle consumes just 50 ms of turn and fade', async () => {
  let clock = 0;
  const h = harness({ arrival: true, onDraw(frame) { if (frame === 10) clock += 650; } });
  const controller = h.mount(); await h.flush(clock); await h.flush(clock += 16);
  for (let i = 0; i < 8; i++) await h.flush(clock += 50);
  assert.equal(clock, 1066);
  await h.flush(clock);
  closeTo(visitorPose(h).yaw, expectedArrivalYaw(h, 450), 1e-9, 'stall charges one capped step');
  closeTo(Number(h.canvas.style.opacity), 1 - 0.5 ** 3, 1e-9, 'fade uses the same capped clock');
  await h.flush(clock + 16);
  closeTo(visitorPose(h).yaw, expectedArrivalYaw(h, 466), 1e-9, 'no catch-up on the following frame');
  controller.dispose(); h.assertReleased();
});

test('at 15 fps all 28 capped steps are visible before exactly one settlement', async () => {
  const settled = [];
  const h = harness({ arrival: true, onArrivalSettled: () => settled.push(h.renderers[0].renderCount) });
  const controller = h.mount(); await h.flush(0);
  const interval = 1000 / 15;
  await h.flush(interval);
  for (let step = 1; step <= 28; step++) {
    await h.flush((1 + step) * interval);
    closeTo(visitorPose(h).yaw, expectedArrivalYaw(h, step * 50), 1e-9, '15 fps advances exactly one capped step');
    closeTo(Number(h.canvas.style.opacity), 1 - (1 - Math.min(step * 50 / 900, 1)) ** 3, 1e-9, '900 ms visible fade');
    assert.equal(h.renderers[0].renderCount, step + 2);
    assert.deepEqual(settled, step === 28 ? [30] : []);
  }
  assert.equal(h.frames.size, 0);
  controller.dispose(); h.assertReleased();
});

async function robotArrival({ mobile = true, width = mobile ? 390 : 1440, height = mobile ? 844 : 900, ...options } = {}) {
  const settlements = [], invitations = [];
  const h = harness({ realModel: true, mobile, deferLoad: true, arrival: true, assistant: robotTest.input({ panelOpen: false }),
    onArrivalSettled: () => settlements.push(visitorPose(h).yaw),
    onArrivalTagReady: () => invitations.push(visitorPose(h).yaw), ...options });
  sheetViewport(h, width, height);
  const controller = h.mount(); await h.flush(0);
  assert.equal(h.robotLoads.length, 1, 'robot fetch runs alongside the pending room');
  return { h, controller, settlements, invitations };
}

test('the robot draws at zero opacity before either arrival clock starts', async () => {
  for (const mobile of [false, true]) {
    const { h, controller } = await robotArrival({ mobile });
    h.robotLoads[0].resolve(await robotTest.realAsset()); h.loads[0].resolve();
    await h.flush(25);
    assert.deepEqual(h.robotStatuses, ['loading', 'ready'], 'cold frame includes the robot');
    assert.equal(Number(h.canvas.style.opacity), 0, 'the first robot draw is hidden');
    const opening = mobile ? 17 : -16;
    assert.equal(visitorPose(h).yaw, opening, 'cold frame draws the opening pose');
    await h.flush(1625);
    assert.equal(Number(h.canvas.style.opacity), 0, 'robot draw time is excluded from fade');
    await h.flush(1641);
    closeTo(Number(h.canvas.style.opacity), 1 - (1 - 16 / 900) ** 3, 1e-9, 'next step starts the shared fade');
    assert.equal(h.robotImports, 1);
    controller.dispose(); h.assertReleased();
  }
});

test('robot wait admits a ready asset through 800 ms and defers later attachment until settlement', async () => {
  for (const delay of [799, 800, 801]) {
    for (const interrupt of delay > 800 ? [false, true] : [false]) {
      const { h, controller, settlements } = await robotArrival();
      h.loads[0].resolve(); await h.flush(100);
      await h.flush(898);
      assert.equal(Number(h.canvas.style.opacity), 0, 'the room is dark while the robot has its allowance');
      h.robotLoads[0].resolve(await robotTest.realAsset()); await h.flush(100 + delay);
      if (delay <= 800) {
        assert.equal(visitorPose(h).yaw, 17, 'a robot ready within the inclusive deadline earns the opening');
        assert.deepEqual(h.robotStatuses, ['loading', 'ready']);
      } else {
        assert.equal(visitorPose(h).yaw, -25, 'a late robot gets the plain phone arrival');
        await h.flush(950);
        for (let i = 1; i <= 27; i++) {
          await h.flush(950 + i * 50);
          assert.deepEqual(h.robotStatuses, ['loading'], 'late robot cannot attach during motion');
          assert.equal(h.model.assistant, undefined);
        }
        if (interrupt) h.event('keydown', { x: 0, y: 0 }, {}, h.document);
        else await h.flush(2350);
        assert.equal(settlements.length, 1);
        await h.flush(2400);
        assert.deepEqual(h.robotStatuses, ['loading', 'ready'], 'settlement releases the one late attachment');
      }
      assert.equal(h.robotImports, 1);
      controller.dispose(); h.assertReleased();
    }
  }
  // Without a result, the deadline itself releases the clock. Distinguish 799, 800 and 801.
  const { h, controller } = await robotArrival();
  h.loads[0].resolve(); await h.flush(0);
  const cold = h.renderers[0].renderCount;
  await h.flush(799);
  assert.equal(h.renderers[0].renderCount, cold, '799 ms is still waiting');
  await h.flush(800);
  assert.equal(h.renderers[0].renderCount, cold + 1, '800 ms starts the plain arrival');
  await h.flush(801); await h.flush(802);
  closeTo(Number(h.canvas.style.opacity), 1 - (1 - 1 / 900) ** 3, 1e-9, '801 ms starts the fallback clock');
  controller.dispose(); h.assertReleased();
});

test('the 800 ms allowance starts when the cold room draw completes', async () => {
  let wall = 0;
  const { h, controller } = await robotArrival({ wallNow: () => wall, onDraw(frame) { if (frame === 1) wall = 1800; } });
  h.loads[0].resolve(); await h.flush(0);
  wall += 799; h.robotLoads[0].resolve(await robotTest.realAsset()); await h.flush(wall);
  assert.equal(visitorPose(h).yaw, 17, 'a long cold room draw does not spend the robot allowance');
  controller.dispose(); h.assertReleased();
});

test('late robot bytes wait to decode until a natural or interrupted settle, or disposal', async () => {
  for (const end of ['natural', 'interrupt', 'dispose']) {
    const { h, controller, settlements } = await robotArrival();
    h.loads[0].resolve(); await h.flush(0); await h.flush(800); await h.flush(850);
    let released = false;
    const wait = h.robotLoads[0].beforeDecode();
    assert.ok(wait, 'late bytes are gated before decoding');
    void wait.then(() => { released = true; });
    for (let step = 1; step < 28; step++) { await h.flush(850 + step * 50); assert.equal(released, false); }
    if (end === 'dispose') controller.dispose();
    else if (end === 'interrupt') h.event('keydown', { x: 0, y: 0 }, {}, h.document);
    else await h.flush(2250);
    await Promise.resolve();
    assert.equal(released, true, 'settlement or abort releases the decoder');
    assert.equal(settlements.length, end === 'dispose' ? 0 : 1);
    controller.dispose(); h.assertReleased();
  }
});

test('phone holds, invites and turns on all 64 capped steps at 15 fps and settles once', async () => {
  const { h, controller, settlements, invitations } = await robotArrival();
  h.robotLoads[0].resolve(await robotTest.realAsset()); h.loads[0].resolve(); await h.flush(0);
  const interval = 1000 / 15;
  await h.flush(interval);
  for (let step = 1; step <= 64; step++) {
    await h.flush((1 + step) * interval);
    const elapsed = step * 50;
    const t = Math.max(0, (elapsed - 1400) / 1800);
    const progress = t <= 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3;
    closeTo(visitorPose(h).yaw, 17 - 30 * progress, 1e-9, 'phone heading at capped step ' + step);
    assert.equal(visitorPose(h).pitch, -8); assert.equal(visitorPose(h).fov, 64);
    closeTo(Number(h.canvas.style.opacity), 1 - (1 - Math.min(elapsed / 900, 1)) ** 3, 1e-9, 'phone fade');
    assert.equal(invitations.length, step >= 18 ? 1 : 0, 'invitation at 900 ms');
    assert.equal(settlements.length, step === 64 ? 1 : 0, 'one phone settlement at 3200 ms');
  }
  h.event('keydown', { x: 0, y: 0 }, {}, h.document);
  h.window.dispatchEvent(new Event('resize')); await h.flush(6000);
  assert.deepEqual(settlements, [-13], 'settlement stays single after input and resize');
  controller.dispose(); h.assertReleased();
});

test('phone uses its plain arrival for a head inside the resting lens or a failed robot', async () => {
  for (const failed of [false, true]) {
    // A short, wide phone uses mobileHome/mobileFov but already has the head in shot.
    const { h, controller, settlements, invitations } = await robotArrival(failed ? {} : { width: 640, height: 360 });
    if (failed) h.robotLoads[0].reject(Error('missing file'));
    else h.robotLoads[0].resolve(await robotTest.realAsset());
    h.loads[0].resolve(); await h.flush(0);
    assert.equal(visitorPose(h).yaw, -25, 'plain opening when no phone pan is needed');
    await h.flush(16);
    for (let i = 1; i <= 28; i++) {
      await h.flush(16 + i * 50);
      closeTo(visitorPose(h).yaw, -13 - 12 * (1 - i / 28) ** 3, 1e-8, 'fallback uses desktop easing');
    }
    assert.deepEqual(settlements, [-13]); assert.deepEqual(invitations, []);
    assert.deepEqual(h.robotStatuses, ['loading', failed ? 'unavailable' : 'ready']);
    controller.dispose(); h.assertReleased();
  }
});

test('interrupting the phone hold or turn retains the last drawn heading and reports once', async () => {
  for (const step of [20, 46]) {
    const { h, controller, settlements } = await robotArrival();
    h.robotLoads[0].resolve(await robotTest.realAsset()); h.loads[0].resolve(); await h.flush(0); await h.flush(16);
    for (let i = 1; i <= step; i++) await h.flush(16 + i * 50);
    const yaw = visitorPose(h).yaw;
    closeTo(yaw, step === 20 ? 17 : 2, 1e-9, 'hold or turn pose before input');
    h.event('pointerdown', { x: 0, y: 0 }, {}, h.document);
    assert.deepEqual(settlements, [yaw], 'phone interruption settles immediately');
    await h.flush(3000); await h.flush(6000);
    assert.equal(visitorPose(h).yaw, yaw, 'phone interruption keeps the drawn heading');
    assert.equal(Number(h.canvas.style.opacity), 1);
    controller.dispose(); h.assertReleased();
  }
});

test('arrival eases from the first presented heading to each bounded home over 1400 visible ms', async () => {
  const previousFps = LOOK.loop.idleFps;
  LOOK.loop.idleFps = 4;
  try {
    for (const mobile of [false, true]) {
      const settled = [];
      const h = harness({ realModel: true, mobile, deferLoad: true, arrival: true,
        onArrivalSettled: () => settled.push({ ...visitorPose(h), status: h.statuses.at(-1) }) });
      const size = mobile ? [390, 844] : [1440, 900];
      sheetViewport(h, ...size);
      const controller = h.mount();
      h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange'));
      h.loads[0].resolve(); await h.flush(1000);
      h.rect.width = 0; h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange'));
      await h.flush(3000);
      assert.deepEqual(h.statuses, ['loading']); assert.deepEqual(settled, []);
      h.rect.width = size[0]; h.observers[0].callback([]);
      const start = 8000;
      await h.flush(start);
      const home = mobile ? h.view.mobileHome : h.view.desktopHome;
      const left = home.yaw - 12;
      assert.ok(left >= h.view.yawBounds[0] && left <= h.view.yawBounds[1], 'full arrival offset lies inside the art bounds');
      const checkYaw = (elapsed) => closeTo(visitorPose(h).yaw, home.yaw - 12 * (1 - elapsed / 1400) ** 3, 1e-8, 'arrival ease-out cubic');
      assert.deepEqual(h.statuses, ['loading', 'ready']);
      checkYaw(0);
      const clockStart = start + 16;
      await h.flush(clockStart);
      checkYaw(0);
      const count = h.renderers[0].renderCount;
      const steps = [...Array.from({ length: 27 }, (_, i) => (i + 1) * 50), 1399];
      for (const elapsed of steps) {
        if (elapsed === 700) {
          h.rect.height += 20; h.observers[0].callback([]);
        }
        await h.flush(clockStart + elapsed);
        checkYaw(elapsed);
        assert.equal(visitorPose(h).pitch, home.pitch);
        assert.equal(visitorPose(h).fov, mobile ? h.view.mobileFov : h.view.desktopFov);
        assert.deepEqual(Array.from(h.renderers[0].camera.position.toArray()), Array.from(h.view.eye));
        assert.equal(h.canvas.dataset.studioLoopMode, 'continuous');
        assert.equal(h.frames.size, 1);
        assert.equal(settled.length, 0);
      }
      assert.equal(h.renderers[0].renderCount, count + steps.length, 'arrival draws every requested frame even at a 4 Hz idle cap');
      await h.flush(clockStart + 1400);
      checkYaw(1400);
      assert.deepEqual(settled, [{ ...visitorPose(h), status: 'ready' }], 'settle once after the home frame is drawn');
      assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
      assert.equal(h.frames.size, 0, 'the final arrival frame releases the loop');
      for (const arrival of [false, true]) controller.update({ arrival, reducedMotion: false, selectedProjectId: null });
      h.window.dispatchEvent(new Event('resize')); await h.flush(start + 1500);
      checkYaw(1400); assert.equal(h.frames.size, 0); assert.equal(settled.length, 1, 'arrival callback remains single after resize');
      controller.dispose(); h.assertReleased();
    }
  } finally { LOOK.loop.idleFps = previousFps; }
});

test('arrival skips on the first ready frame when disabled, reduced or already in a project or Ask', async () => {
  for (const options of [
    {}, { arrival: false }, { arrival: true, reducedMotion: true },
    { arrival: true, selectedProjectId: 'copilot', projectFraming: 'screen' },
    { arrival: true, assistant: robotTest.input({ panelOpen: true }) },
  ]) {
    const settled = [];
    const h = harness({ ...options, onArrivalSettled: () => settled.push([h.statuses.at(-1), h.renderers[0].renderCount]) });
    sheetViewport(h, 1440, 900);
    const controller = h.mount();
    assert.deepEqual(settled, []);
    await h.flush(1200);
    if (options.assistant) {
      assert.deepEqual(h.statuses, ['loading']); assert.deepEqual(settled, []);
      assert.equal(Number(h.canvas.style.opacity), 0, 'an already-open Ask waits at its own framing');
      const opening = visitorPose(h);
      await h.flush(1999); assert.deepEqual(settled, []);
      await h.flush(2000); assert.deepEqual(visitorPose(h), opening);
    }
    assert.deepEqual(settled, [['ready', options.assistant ? 2 : 1]]);
    if (options.assistant) {
      closeTo(focusOnScreen(h).x, assistantView.desktop.headX, 1e-8);
      assert.equal(visitorPose(h).fov, assistantView.desktop.fov);
    } else if (options.selectedProjectId) {
      checkSheet(h, 'copilot', 'screen', { stacked: false, compact: false });
    } else assert.equal(visitorPose(h).yaw, h.view.desktopHome.yaw);
    assert.equal(h.frames.size, 0);
    const pose = visitorPose(h);
    controller.update({ ...options, selectedProjectId: options.selectedProjectId ?? null, reducedMotion: false, arrival: true });
    h.window.dispatchEvent(new Event('resize')); await h.flush(1900);
    assert.deepEqual(visitorPose(h), pose);
    assert.equal(h.frames.size, 0); assert.equal(settled.length, 1);
    controller.dispose(); h.assertReleased();
  }
});

test('visitor input interrupts arrival immediately at the drawn heading, including on HTML controls', async () => {
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'keydown', 'keyup', 'wheel', 'click', 'beforeinput', 'input', 'scroll', 'command']) {
    let settled = 0;
    const h = harness({ arrival: true, onArrivalSettled: () => { settled++; } });
    const controller = h.mount(); await h.flush(100); await h.flush(116); await h.flush(150);
    const pose = visitorPose(h);
    const point = h.pointFor(0);
    if (type === 'command') {
      controller.update({ selectedProjectId: null, reducedMotion: false, arrival: true, viewCommand: { action: 'right', sequence: 1 } });
    } else {
      const target = type === 'pointerdown' ? h.canvas : type === 'scroll' ? h.window : h.document;
      h.event(type, point, { isTrusted: false }, target);
      assert.equal(settled, 0, `synthetic ${type}`);
      h.event(type, point, {}, target);
    }
    assert.equal(settled, 1, `synchronous interruption on ${type}`);
    await h.flush(2000);
    closeTo(visitorPose(h).yaw, pose.yaw + (type === 'command' ? 10 : 0), 1e-9, `${type} takes over from the drawn heading`);
    assert.equal(h.canvas.dataset.studioLoopMode, 'on-demand');
    assert.equal(h.frames.size, 0);
    h.event('keydown', point, {}, h.document);
    assert.equal(settled, 1);
    controller.dispose(); h.assertReleased();
  }
});

test('opening a project or Ask interrupts arrival and closing returns to the interrupted pose', async () => {
  for (const panel of ['project', 'Ask']) {
    let settled = 0;
    const h = harness({ arrival: true, onArrivalSettled: () => { settled++; } });
    sheetViewport(h, 1440, 900);
    const controller = h.mount(); await h.flush(0); await h.flush(16); await h.flush(50);
    const visitor = visitorPose(h);
    const closed = { arrival: true, selectedProjectId: null, reducedMotion: false };
    controller.update(panel === 'project' ? { ...closed, selectedProjectId: 'typeforge', projectFraming: 'rail' }
      : { ...closed, assistant: robotTest.input({ panelOpen: true }) });
    assert.equal(settled, 1, 'settles as the panel opens');
    await h.flush(400);
    assert.deepEqual(visitorPose(h), visitor, 'panel opens from the last visible arrival frame');
    await h.flush(1100);
    if (panel === 'project') checkSheet(h, 'typeforge', 'rail', { stacked: false, compact: false });
    else closeTo(focusOnScreen(h).x, assistantView.desktop.headX, 1e-6);
    controller.update(closed); await h.flush(1200); await h.flush(1900);
    assert.deepEqual(visitorPose(h), visitor);
    assert.equal(h.frames.size, 0); assert.equal(settled, 1);
    controller.dispose(); h.assertReleased();
  }
});

test('pending arrival honours the latest props and pre-ready input, and failed first draws never settle', async () => {
  for (const interrupt of [false, true]) {
    const settled = [];
    const h = harness({ deferLoad: true, arrival: false, onArrivalSettled: () => settled.push(h.statuses.at(-1)) });
    const controller = h.mount();
    controller.update({ arrival: true, reducedMotion: false, selectedProjectId: null });
    if (interrupt) h.event('keydown', { x: 0, y: 0 }, {}, h.document);
    await h.flush(120);
    assert.deepEqual(settled, []);
    h.loads[0].resolve(); await h.flush(4000);
    assert.equal(visitorPose(h).yaw, h.view.desktopHome.yaw - (interrupt ? 0 : 12));
    assert.equal(settled.length, interrupt ? 1 : 0);
    await h.flush(4016);
    for (let step = 1; step <= 28; step++) await h.flush(4016 + step * 50);
    assert.deepEqual(settled, ['ready']); assert.equal(h.frames.size, 0);
    controller.dispose(); h.assertReleased();
  }
  for (const failure of ['renderFailure', 'lossDuringRender']) {
    let settled = 0;
    const h = harness({ [failure]: true, arrival: true, onArrivalSettled: () => { settled++; } });
    h.mount(); await h.flush();
    assert.deepEqual(h.statuses, ['loading', 'unavailable']); assert.equal(settled, 0);
    h.assertReleased();
  }
});

test('a running arrival ends once on opt-out, reduced motion, suspension or context loss', async () => {
  for (const stop of ['opt-out', 'reduce', 'hidden', 'context']) {
    let settled = 0;
    const h = harness({ arrival: true, onArrivalSettled: () => { settled++; } });
    const controller = h.mount(); await h.flush(50); await h.flush(66); await h.flush(100);
    const pose = visitorPose(h);
    if (stop === 'context') h.canvas.dispatchEvent(new Event('webglcontextlost'));
    else if (stop === 'hidden') { h.document.hidden = true; h.document.dispatchEvent(new Event('visibilitychange')); }
    else controller.update({ selectedProjectId: null, reducedMotion: stop === 'reduce', arrival: stop !== 'opt-out' });
    assert.equal(settled, 1, stop);
    h.canvas.dispatchEvent(new Event('webglcontextrestored'));
    if (stop === 'context') assert.deepEqual(h.statuses, ['loading', 'ready', 'unavailable']);
    h.document.hidden = false; h.document.dispatchEvent(new Event('visibilitychange'));
    controller.update({ selectedProjectId: null, reducedMotion: false, arrival: true });
    await h.flush(2400);
    assert.deepEqual(visitorPose(h), pose);
    assert.equal(h.frames.size, 0); assert.equal(settled, 1);
    controller.dispose(); h.assertReleased();
  }
});

test('camera mutation checks reject regressions in sheet layout, lens consumers and arrival', async () => {
  const layout = 'project framing uses the selected monitor, the computed rem rail and both sheet layouts';
  const resize = 'an open sheet re-solves on host resize and rotation, including an unchanged fractional lens shift';
  const turn = 'project opening, switching sheets, adjacent selection, Ask and closing preserve the visitor pose';
  const lens = 'stacked lens agrees with picking, drawn anchors, frustum culling and post depth reconstruction';
  const arrival = 'arrival eases from the first presented heading to each bounded home over 1400 visible ms';
  const takeover = 'opening a project or Ask interrupts arrival and closing returns to the interrupted pose';
  const centreLens = 'const centred = camera.clone(); centred.clearViewOffset(); ';
  const mutations = [
    [layout, 'fixed rem', 'controller.ts', 'Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize)', '16', 'monitor centre x'],
    [turn, 'stale variant', 'controller.ts', 'const framingChanged = projectFraming !== state.projectFraming;', 'const framingChanged = false;', 'project retarget keeps rendering'],
    [resize, 'stale pixel offset', 'controller.ts', ' || (shift !== 0 && (camera.view?.fullWidth !== width || camera.view.fullHeight !== height))', '', 'lens uses the current host size'],
    [lens, 'centred picking', 'controller.ts', 'return pickScene(model, camera,', centreLens + 'return pickScene(model, centred,', 'click at the optically shifted centre'],
    [lens, 'centred anchors', 'controller.ts', 'anchorProbe.copy(world).project(camera);', centreLens + 'anchorProbe.copy(world).project(centred);', 'shifted robot anchors are visible'],
    [lens, 'centred culling', 'controller.ts', 'viewProjection.multiplyMatrices(camera.projectionMatrix,', centreLens + 'viewProjection.multiplyMatrices(centred.projectionMatrix,', 'shifted frustum keeps the living robot in view'],
    [lens, 'centred post depth', 'render/pipeline.ts', 'uniforms.projectionInverse.value = camera.projectionMatrixInverse;', centreLens + 'uniforms.projectionInverse.value = centred.projectionMatrixInverse;', 'post composite unprojects the same world point'],
    ['a 1600 ms first draw leaves the full arrival for the next presented frames', 'cold draw charged', 'controller.ts', "arrivalState = 'moving';", "arrivalState = 'moving'; arrivalPrevious = now;", 'first draw time is excluded'],
    ['a 650 ms stall in the middle consumes just 50 ms of turn and fade', 'uncapped stall', 'controller.ts', 'THREE.MathUtils.clamp(delta, 0, ARRIVAL_VIEW.maxFrameMs)', 'delta', 'stall charges one capped step'],
    ['a 650 ms stall in the middle consumes just 50 ms of turn and fade', 'uncapped fade', 'controller.ts', 'arrivalElapsed / ARRIVAL_VIEW.fadeMs', 'now / ARRIVAL_VIEW.fadeMs', 'fade uses the same capped clock'],
    ['at 15 fps all 28 capped steps are visible before exactly one settlement', 'wrong cadence cap', 'view-config.ts', 'maxFrameMs: 50', 'maxFrameMs: 49', '15 fps advances exactly one capped step'],
    ['the robot draws at zero opacity before either arrival clock starts', 'late fetch', 'controller.ts', '    startRobot();\r\n    void loadStudioPilot', '    void loadStudioPilot', 'robot fetch runs alongside the pending room'],
    ['the robot draws at zero opacity before either arrival clock starts', 'late attachment', 'controller.ts', '      attachPendingRobot();', "      if (arrivalState === 'reported') attachPendingRobot();", 'cold frame includes the robot'],
    ['robot wait admits a ready asset through 800 ms and defers later attachment until settlement', 'short wait', 'view-config.ts', 'robotWaitMs: 800', 'robotWaitMs: 799', 'a robot ready within the inclusive deadline earns the opening'],
    ['robot wait admits a ready asset through 800 ms and defers later attachment until settlement', 'long wait', 'view-config.ts', 'robotWaitMs: 800', 'robotWaitMs: 801', 'a late robot gets the plain phone arrival'],
    ['robot wait admits a ready asset through 800 ms and defers later attachment until settlement', 'mid-turn attachment', 'controller.ts', " || !model || arrivalState === 'moving') return;", ' || !model) return;', 'late robot cannot attach during motion'],
    ['phone holds, invites and turns on all 64 capped steps at 15 fps and settles once', 'short hold', 'view-config.ts', 'phoneHoldMs: 1400', 'phoneHoldMs: 1300', 'phone heading at capped step'],
    ['phone holds, invites and turns on all 64 capped steps at 15 fps and settles once', 'one-sided turn', 'controller.ts', 'ARRIVAL_VIEW.easeInOutCubic(progress)', 'ARRIVAL_VIEW.easeOutCubic(progress)', 'phone heading at capped step'],
    ['phone holds, invites and turns on all 64 capped steps at 15 fps and settles once', 'early invitation', 'controller.ts', 'previousElapsed < ARRIVAL_VIEW.fadeMs && fade === 1', 'previousElapsed === 0', 'invitation at 900 ms'],
    ['phone uses its plain arrival for a head inside the resting lens or a failed robot', 'unconditional phone opening', 'controller.ts', 'headOutsideHome(home.yaw, home.pitch)', 'mobile', 'plain opening when no phone pan is needed'],
    ['the 800 ms allowance starts when the cold room draw completes', 'cold room spends wait', 'controller.ts', 'robotDeadline = window.performance.now() +', 'robotDeadline = now +', 'a long cold room draw does not spend the robot allowance'],
    ['late robot bytes wait to decode until a natural or interrupted settle, or disposal', 'mid-turn decode', 'controller.ts', "(arrivalState === 'moving' || late)", 'late', 'late bytes are gated before decoding'],
    ['interrupting the phone hold or turn retains the last drawn heading and reports once', 'uninterruptible hold', 'controller.ts', 'if (event.isTrusted) interruptArrival();', 'if (event.isTrusted && (!phoneArrival || arrivalElapsed > ARRIVAL_VIEW.phoneHoldMs)) interruptArrival();', 'phone interruption settles immediately'],
    ['interrupting the phone hold or turn retains the last drawn heading and reports once', 'uninterruptible turn', 'controller.ts', 'if (event.isTrusted) interruptArrival();', 'if (event.isTrusted && (!phoneArrival || arrivalElapsed <= ARRIVAL_VIEW.phoneHoldMs)) interruptArrival();', 'phone interruption settles immediately'],
    ['phone holds, invites and turns on all 64 capped steps at 15 fps and settles once', 'duplicate phone settlement', 'controller.ts', "arrivalState = 'reported';", "arrivalState = phoneArrival ? 'finished' : 'reported';", 'settlement stays single after input and resize'],
    [arrival, 'linear arrival', 'view-config.ts', '1 - (1 - progress) ** 3', 'progress', 'arrival ease-out cubic'],
    [arrival, 'missing arrival frames', 'controller.ts', "framingMoving || arrivalState === 'moving'", 'framingMoving', 'arrival ease-out cubic'],
    [arrival, 'duplicate settle', 'controller.ts', "arrivalState = 'reported';", "arrivalState = 'finished';", 'arrival callback remains single after resize'],
    [takeover, 'late panel interruption', 'controller.ts', "selected || assistant?.panelOpen || ((arrivalState === 'moving' || (ready && arrivalState === 'waiting')) && (!arrival || reducedMotion))", "arrivalState === 'moving' && (!arrival || reducedMotion)", 'settles as the panel opens'],
  ];
  for (const [probe, label, file, before, after, expected] of mutations) {
    const failure = await mutationFailure(probe, label, file, before, after);
    assert.equal(failure?.code, 'ERR_ASSERTION', `${label} must reach the verifier assertion`);
    assert.ok(failure.message.startsWith(expected), `${label} expected "${expected}", got "${failure.message}"`);
  }
});
