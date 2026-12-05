import * as THREE from 'three';
import { PROJECT_IDS, type StudioSceneProps } from '@/lib/studio-contract';
import { isCompactLayout, SHEET_STACK_QUERY, SHEET_RAIL_MAX_REM, SHEET_RAIL_SHARE } from '@/lib/studio-layout';
import { createStudio } from './build-studio';
import { SceneResources } from './resources';
import type { SceneActivation, ScreenId, StudioModel, StudioPilotAsset } from './types';
import type { RobotAsset, RobotPresentation } from './robot/types';
import { loadStudioPilot } from './load-pilot';
import { ARRIVAL_VIEW, ASSISTANT_VIEW, PROJECT_VIEW, STUDIO_VIEW } from './view-config';
import { pickScene } from './picking';
import { createScreenPlayer } from './screens/player';
import { createRobotLook, type RobotLook } from './robot/look';
import { ALL_LAYERS_MASK, LIVE_LAYER, ROOM_LAYER, createRenderPipeline, probePostSupport, type ContactShadowState, type RenderPipeline } from './render/pipeline';
import { LOOK } from './render/look';
import type { InspectRoom } from './inspect/room';
import { easeInOut, forwardFor, solveFraming } from './render/framing';

type SceneState = Pick<StudioSceneProps, 'selectedProjectId' | 'reducedMotion' | 'viewCommand' | 'interactionEnabled' | 'assistant' | 'projectFraming' | 'arrival' | 'inspecting'>;

export interface StudioController {
  update(state: SceneState): void;
  dispose(): void;
}

const DRAG_THRESHOLD = 8;
const LOOK_DEGREES_PER_PIXEL = 0.12;
const COMMAND_STEP = 10;
const DOWN = new THREE.Vector3(0, -1, 0);

/** Why frames are being drawn, exposed as data-studio-loop-mode for scripts. */
type LoopMode = 'on-demand' | 'continuous' | 'idle-throttled' | 'suspended';

/**
 * Puts `root` and everything ever added under it on the live layer, at the moment it is added
 * (three.js dispatches `childadded` synchronously inside `add`), so a hologram card or shard
 * created later is on the layer before its first frame without walking the robot every frame.
 * Removed subtrees stop being watched, so retired cards are not kept alive. Returns the stop.
 */
function watchLiveLayer(root: THREE.Object3D): () => void {
  const watched = new Set<THREE.Object3D>();
  const onAdded = (event: { child: THREE.Object3D }) => join(event.child);
  const onRemoved = (event: { child: THREE.Object3D }) => leave(event.child);
  function join(object: THREE.Object3D) {
    object.traverse((node) => {
      node.layers.set(LIVE_LAYER);
      if (watched.has(node)) return;
      watched.add(node);
      node.addEventListener('childadded', onAdded);
      node.addEventListener('childremoved', onRemoved);
    });
  }
  function leave(object: THREE.Object3D) {
    object.traverse((node) => {
      if (!watched.delete(node)) return;
      node.removeEventListener('childadded', onAdded);
      node.removeEventListener('childremoved', onRemoved);
    });
  }
  join(root);
  return () => leave(root);
}

/** Owns one canvas, one renderer and every subscription for a single mount. */
export function createStudioController(host: HTMLDivElement, props: StudioSceneProps): StudioController {
  const document = host.ownerDocument;
  const window = document.defaultView;
  const resources = new SceneResources();
  const canvas = document.createElement('canvas');
  const camera = new THREE.PerspectiveCamera(STUDIO_VIEW.desktopFov, 1, STUDIO_VIEW.near, STUDIO_VIEW.far);
  camera.position.fromArray(STUDIO_VIEW.eye);
  // Picking and the direct path see the room and the live layer; the pipeline narrows per pass.
  camera.layers.mask = ALL_LAYERS_MASK;
  const cleanups: Array<() => void> = [];
  const shadows: THREE.LightShadow[] = [];
  let renderer: THREE.WebGLRenderer | null = null;
  let pipeline: RenderPipeline | null = null;
  // The cached room must be redrawn (pose, field of view, size, styling or shadows changed).
  let roomDirty = true;
  let model: StudioModel | null = null;
  let screens: ReturnType<typeof createScreenPlayer> | null = null;
  let inspecting = false;
  let inspect: InspectRoom | undefined;
  let loadingInspect = false;
  let inspectFacesLive = false;
  let pilot: StudioPilotAsset | null = null;
  let assistant = props.assistant;
  let reducedMotion = props.reducedMotion;
  let robot: RobotPresentation | null = null;
  let robotAbort: AbortController | null = null;
  let robotGeneration = 0;
  let robotReady = false;
  let pendingRobot: { asset: RobotAsset; present: (asset: RobotAsset) => RobotPresentation; loadedAt: number } | null = null;
  let resumeDecode: (() => void) | null = null;
  let robotDeadline: number | null = null;
  let phoneArrival = false;
  let robotLook: RobotLook | null = null;
  let robotPendingFrame = false;
  /** The attachment (null: the room alone) whose materials were last warmed; undefined: none yet. */
  let warmedFor: RobotPresentation | null | undefined;
  let assistantHovered = false;
  const loadAbort = new AbortController();
  let generation = 0;
  let disposed = false;
  let ready = false;
  let inView = true;
  let frame: number | null = null;
  let dirty = true;
  let sizeDirty = true;
  let zeroSized = false;
  let width = 0;
  let height = 0;
  let renderCount = 0;
  let selected = props.selectedProjectId;
  let projectFraming = props.projectFraming;
  let arrival = props.arrival;
  let arrivalState: 'waiting' | 'moving' | 'finished' | 'reported' = 'waiting';
  let arrivalPrevious: number | null = null;
  let arrivalElapsed = 0;
  const arrivalInput = new AbortController();
  let hovered: ScreenId | null = null;
  let interactionEnabled = props.interactionEnabled ?? true;
  let home: { yaw: number; pitch: number } | null = null;
  let yaw = 0;
  let pitch = 0;
  let lastSequence = -Infinity;
  const pendingCommands: NonNullable<StudioSceneProps['viewCommand']>['action'][] = [];
  const pointers = new Set<number>();
  let capturedPointer: number | null = null;
  type Gesture = {
    pointerId: number; pointerType: string; x: number; y: number;
    lastX: number; lastY: number; target: SceneActivation | null;
    axis: 'pending' | 'look' | 'vertical'; mouseDown: boolean;
  };
  let gesture: Gesture | null = null;
  let activation: { pointerId: number; pointerType: string; x: number; y: number; target: SceneActivation; mouseDown: boolean } | null = null;
  // Hologram layer contract (lib/studio-anchors.ts): one stable channel per mount.
  const anchorChannel = props.assistantAnchors ?? null;
  const anchorHead = new THREE.Vector3();
  const anchorTray = new THREE.Vector3();
  const anchorProbe = new THREE.Vector3();
  let anchorsLive = false;
  // `settling` (AssistantAnchors) is true while the camera eases between the visitor and
  // assistant framings, so the overlay can wait for the framing before its first placement.
  const published = { visible: false, head: { x: 0, y: 0 }, tray: { x: 0, y: 0 }, pxPerUnit: 0, hostWidth: 0, hostHeight: 0, settling: false };
  const pointerNdc = { x: 0, y: 0 };
  const eyeHooked = new THREE.Vector3(NaN, NaN, NaN);
  let canvasRect: DOMRect | null = null;
  // data-* hooks are written only when their value changes; numbers are compared before they
  // are formatted, so an unchanged hook costs no string.
  const hookText = new Map<string, string>();
  const hookNumber = new Map<string, number>();
  function setHook(key: string, value: string) {
    if (hookText.get(key) === value) return;
    hookText.set(key, value);
    canvas.dataset[key] = value;
  }
  function setNumberHook(key: string, value: number, digits?: number) {
    if (hookNumber.get(key) === value) return;
    hookNumber.set(key, value);
    setHook(key, digits === undefined ? String(value) : value.toFixed(digits));
  }
  function clearHook(key: string) {
    if (!(key in canvas.dataset) && !hookText.has(key)) return;
    hookText.delete(key);
    hookNumber.delete(key);
    delete canvas.dataset[key];
  }
  // Assistant framing: 0 is the visitor's own pose, 1 the art-directed assistant view. The
  // visitor's yaw/pitch are never overwritten, so closing returns exactly to them.
  let mobile = false;
  let layoutFov = STUDIO_VIEW.desktopFov;
  let assistantPose: { yaw: number; pitch: number; fov: number } | null = null;
  let viewMix = props.assistant?.panelOpen ? 1 : 0;
  let mixFrom = viewMix;
  let mixTo = viewMix;
  let mixStarted: number | null = null;
  let mixDuration = 0;
  /** A positive lens shift moves the picture up by this fraction of the host height. */
  type ProjectPose = { yaw: number; pitch: number; fov: number; shift: number };
  let projectPose: ProjectPose | null = null;
  let projectTurn: { from: ProjectPose; to: ProjectPose; started: number | null } | null = null;
  let projectDim = 1;
  let appliedShift = 0;
  const monitorCentre = new THREE.Vector3();
  const monitorSize = new THREE.Vector3();
  let appliedYaw = NaN;
  let appliedPitch = NaN;
  const forward = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  // Loop policy: continuous only while something moves, otherwise on demand.
  let animating = false;
  // Robot motion only keeps the loop running while the robot is inside the camera frustum.
  // Out of view its frames would redraw the post chain over an unchanged room for nothing.
  let robotInView = true;
  const robotBounds = new THREE.Box3();
  const frustum = new THREE.Frustum();
  const viewProjection = new THREE.Matrix4();
  let loopMode: LoopMode = 'on-demand';
  let lastFrameAt = -Infinity;
  let beatPending = false;
  let beatUntil = -Infinity;
  // Soft contact shadow under the robot; the surface height is found once per attachment.
  let contactSurface: number | null = null;
  const contact: ContactShadowState = { x: 0, y: 0, z: 0, radius: 0, strength: 0 };
  // Stops the robot's live-layer watch (watchLiveLayer); set while a robot is attached.
  let unwatchLiveLayer: (() => void) | null = null;

  canvas.setAttribute('aria-hidden', 'true');
  canvas.tabIndex = -1;
  Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%', position: 'absolute', inset: '0', touchAction: 'pan-y pinch-zoom' });

  function stopFrame() {
    if (frame !== null && window) window.cancelAnimationFrame(frame);
    frame = null;
  }

  function dispose() {
    if (disposed) return;
    cancelPointer();
    pointers.clear();
    disposed = true;
    generation++;
    loadAbort.abort();
    releaseRobot();
    stopFrame();
    // A failed release must not prevent the remaining independent releases.
    const release = (cleanup: () => void) => { try { cleanup(); } catch { /* Context may already be lost. */ } };
    cleanups.splice(0).forEach(release);
    if (screens) { screens.dispose(); screens = null; }
    release(() => inspect?.dispose());
    shadows.splice(0).forEach((shadow) => release(() => shadow.dispose()));
    release(() => resources.dispose());
    if (pilot) {
      const ownedPilot = pilot;
      pilot = null;
      release(() => ownedPilot.dispose());
    }
    if (pipeline) {
      const ownedPipeline = pipeline;
      pipeline = null;
      release(() => ownedPipeline.dispose());
    }
    if (renderer) {
      const ownedRenderer = renderer;
      release(() => ownedRenderer.dispose());
      release(() => ownedRenderer.forceContextLoss());
      renderer = null;
    }
    model?.scene.clear();
    model = null;
    canvas.style.cursor = '';
    canvas.remove();
  }

  function fail() {
    if (disposed) return;
    // A context lost after ready ends this visit's move. A failed first draw never reports ready.
    try {
      if (ready && arrivalState === 'moving') interruptArrival();
    } finally {
      try { props.onStatusChange('unavailable'); } finally { dispose(); }
    }
  }

  function withdrawAnchors() {
    if (!anchorsLive) return;
    anchorsLive = false;
    anchorChannel?.publish(null);
  }

  /** Projects `world` into host CSS pixels, written into `out`; returns whether it is in front. */
  function toScreen(world: THREE.Vector3, out: { x: number; y: number }) {
    anchorProbe.copy(world).project(camera);
    out.x = ((anchorProbe.x + 1) / 2) * width;
    out.y = ((1 - anchorProbe.y) / 2) * height;
    return anchorProbe.z > -1 && anchorProbe.z < 1;
  }

  const insideHost = (point: { x: number; y: number }) => point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height;

  /**
   * Projects the robot's head and tray into host CSS pixels after each rendered frame, using
   * the anchors read for that frame and the camera (pose and field of view) it was drawn with.
   * One anchors object is reused and rewritten every frame, so the loop allocates nothing here:
   * it is valid until the next publish, and a subscriber that keeps history must copy it.
   */
  function publishAnchors() {
    if (!anchorChannel) return;
    if (!robot || width <= 0 || height <= 0) { withdrawAnchors(); return; }
    const headInFront = toScreen(anchorHead, published.head);
    const trayInFront = toScreen(anchorTray, published.tray);
    anchorProbe.copy(anchorHead).applyMatrix4(camera.matrixWorldInverse);
    const depth = -anchorProbe.z;
    const pxPerUnit = depth > camera.near ? height / (2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) : 0;
    published.visible = headInFront && trayInFront && pxPerUnit > 0 && insideHost(published.head) && insideHost(published.tray);
    published.pxPerUnit = pxPerUnit;
    published.hostWidth = width;
    published.hostHeight = height;
    published.settling = viewMix !== mixTo;
    anchorsLive = true;
    anchorChannel.publish(published);
  }

  /** The canvas rect for gaze, measured once per resize or scroll rather than per pointer move. */
  function gazeRect() {
    canvasRect ??= canvas.getBoundingClientRect();
    return canvasRect;
  }

  function trackPointer(event: PointerEvent) {
    if (!robot || disposed) return;
    const rect = gazeRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    // Values exceed +/-1 outside the canvas; the presentation clamps.
    pointerNdc.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = 1 - ((event.clientY - rect.top) / rect.height) * 2;
    robot.setPointer(pointerNdc);
    // Gaze follows the pointer at the display rate, not the idle rate. A settled robot gets one
    // frame to take the new target; advance() decides whether the loop continues. A robot out of
    // view keeps the new target for the next frame that shows it, and under reduced motion the
    // gaze does not move, so neither draws a frame.
    beatPending = true;
    if (!animating && robotInView && !reducedMotion) invalidate();
  }

  function pointerExit(event: PointerEvent) {
    if (event.relatedTarget === null) robot?.setPointer(null);
  }

  function releaseRobot() {
    withdrawAnchors();
    robotGeneration++;
    robotAbort?.abort();
    robotAbort = null;
    releaseDecode();
    try { pendingRobot?.asset.dispose(); } catch { /* Continue releasing the room and attached robot. */ }
    pendingRobot = null;
    robotReady = false;
    robotPendingFrame = false;
    contactSurface = null;
    unwatchLiveLayer?.();
    unwatchLiveLayer = null;
    robotLook?.dispose();
    robotLook = null;
    if (model) delete model.assistant;
    const owned = robot;
    robot = null;
    if (owned) {
      try { owned.dispose(); } catch { /* Continue releasing the imported owner. */ }
      try { owned.asset.dispose(); } catch { /* Optional cleanup cannot break the room. */ }
    }
  }

  function robotFailed() {
    if (disposed) return;
    releaseRobot();
    cancelPointer();
    invalidate();
    props.onRobotStatusChange?.('unavailable');
    if (phoneArrival && arrivalState === 'moving' && arrivalElapsed === 0 && home) {
      phoneArrival = false;
      yaw = leftHeading(home.yaw); pitch = home.pitch;
      updateCamera();
    }
  }

  function suspended() {
    return document.hidden || !inView || width <= 0 || height <= 0;
  }

  function releaseDecode() {
    resumeDecode?.();
    resumeDecode = null;
  }

  function startRobot() {
    if (disposed || !assistant || !window || robotAbort) return;
    const abort = new AbortController();
    robotAbort = abort;
    const token = ++robotGeneration;
    props.onRobotStatusChange?.('loading');
    const current = () => !disposed && token === robotGeneration && !abort.signal.aborted;
    // Request alongside the pilot, even when the room has not been built yet.
    void import('./robot/runtime').then(async (runtime) => {
      if (!current()) return;
      const asset = await runtime.loadRobot(abort.signal, () => {
        const late = arrivalState === 'waiting' && robotDeadline !== null && window.performance.now() > robotDeadline;
        if (current() && (arrivalState === 'moving' || late)) return new Promise<void>((resolve) => { resumeDecode = resolve; });
      });
      if (!current()) { asset.dispose(); return; }
      pendingRobot = { asset, present: runtime.createPresentation, loadedAt: window.performance.now() };
      invalidate();
    }).catch(() => { if (current()) robotFailed(); });
  }

  function attachPendingRobot() {
    if (!pendingRobot || !assistant || !model || arrivalState === 'moving') return;
    if (arrivalState === 'waiting' && robotDeadline !== null && pendingRobot.loadedAt > robotDeadline) return;
    const { asset, present } = pendingRobot;
    pendingRobot = null;
    try {
      robot = present(asset);
      robot.apply(assistant, reducedMotion, true);
      model.scene.add(asset.root);
      unwatchLiveLayer = watchLiveLayer(asset.root);
      robotLook = createRobotLook(asset, model.scene, LIVE_LAYER);
      model.assistant = { activationSurfaces: asset.activationSurfaces, occluders: [...asset.occluders, ...robot.cards] };
      contactSurface = findSurfaceBelow(robot);
      robotPendingFrame = true;
    } catch {
      try { if (!robot) asset.dispose(); } catch { /* The optional attachment may already be partly released. */ }
      robotFailed();
    }
  }

  /** Height of the room surface under the robot's tray, raycast once per attachment; null if none. */
  function findSurfaceBelow(presentation: RobotPresentation) {
    if (!model) return null;
    try {
      presentation.readAnchors(anchorHead, anchorTray);
      const raycaster = new THREE.Raycaster(anchorTray.clone(), DOWN, 0, 10);
      raycaster.layers.set(ROOM_LAYER);
      const hit = raycaster.intersectObjects(model.occluders, false)[0];
      return hit ? hit.point.y : null;
    } catch {
      return null; // The shadow is optional; the robot still renders without it.
    }
  }

  /** Sized and faded by hover height above the surface found at attachment. */
  function updateContact() {
    if (contactSurface === null) { contact.strength = 0; return; }
    const shape = LOOK.contactShadow;
    const hover = Math.max(0, anchorTray.y - contactSurface);
    contact.x = anchorTray.x;
    contact.y = contactSurface;
    contact.z = anchorTray.z;
    contact.radius = shape.radius + shape.growth * hover;
    contact.strength = shape.strength * THREE.MathUtils.clamp(1 - hover / shape.fadeHeight, 0, 1);
  }

  /**
   * Whether any part of the robot (body, tray and hologram pieces) is inside the camera frustum
   * this frame. Bounds come from geometry boxes, so they are conservative, never too small.
   */
  function robotVisible(presentation: RobotPresentation) {
    robotBounds.setFromObject(presentation.asset.root);
    if (robotBounds.isEmpty()) return true;
    viewProjection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    return frustum.setFromProjectionMatrix(viewProjection).intersectsBox(robotBounds);
  }

  function setLoopMode(mode: LoopMode) {
    if (loopMode === mode) return;
    loopMode = mode;
    canvas.dataset.studioLoopMode = mode;
  }

  function setInspect(active: boolean) {
    inspecting = active;
    if (inspect) {
      inspect.setActive(active, reducedMotion);
    } else if (active && !loadingInspect) {
      loadingInspect = true;
      void import('./inspect/room').then(({ InspectRoom }) => {
        if (disposed || !model) return;
        inspect = new InspectRoom(LOOK.transitions.inspectMs, host, model, () => invalidate());
        inspect.setActive(inspecting, reducedMotion);
        invalidate();
      }, fail);
    }
    cancelPointer();
    invalidate();
  }

  function schedule() {
    if (disposed || !window || document.hidden || !inView || zeroSized || !(dirty || animating || (screens?.status === 'ready' && !reducedMotion && !inspecting)) || frame !== null) return;
    frame = window.requestAnimationFrame(render);
  }

  function reportArrival() {
    if (disposed || !ready || arrivalState !== 'finished') return;
    arrivalState = 'reported';
    arrivalInput.abort();
    canvas.dataset.studioArrival = 'settled';
    props.onArrivalSettled?.();
    releaseDecode();
    if (pendingRobot) invalidate();
  }

  function interruptArrival() {
    if (arrivalState === 'reported') return;
    canvas.style.opacity = '1';
    arrivalState = 'finished';
    reportArrival();
  }

  function leftHeading(homeYaw: number) {
    return THREE.MathUtils.clamp(homeYaw - ARRIVAL_VIEW.leftDegrees, ...STUDIO_VIEW.yawBounds);
  }

  /** Test the actual head against the resting phone lens before committing to an opening pose. */
  function headOutsideHome(homeYaw: number, homePitch: number) {
    if (!mobile || !robot) return false;
    robot.readAnchors(anchorHead, anchorTray);
    const resting = camera.clone();
    resting.lookAt(lookTarget.copy(resting.position).add(forwardFor(homeYaw, homePitch, forward)));
    resting.updateMatrixWorld(true);
    const ndc = anchorProbe.copy(anchorHead).project(resting);
    return Math.abs(ndc.x) > 1 || Math.abs(ndc.y) > 1 || ndc.z <= -1 || ndc.z >= 1;
  }

  /** A hidden draw establishes the pose and warms its materials. Its successor starts the clock. */
  function advanceArrival(now: number) {
    if (!home || (arrivalState !== 'waiting' && arrivalState !== 'moving')) return;
    if (arrivalState === 'waiting') {
      const play = arrival && !reducedMotion && !selected && !assistant?.panelOpen;
      if (play) yaw = leftHeading(home.yaw);
      // An explicit skip (reduced motion, returning visit or open panel) warms in its own resting pose.
      if (arrival !== undefined && robotAbort && !robot && (robotDeadline === null || window!.performance.now() < robotDeadline)) {
        canvas.style.opacity = '0';
        return;
      }
      if (!play) {
        canvas.style.opacity = '1';
        arrivalState = 'finished';
        return;
      }
      canvas.style.opacity = '0';
      try { phoneArrival = headOutsideHome(home.yaw, home.pitch); } catch { robotFailed(); }
      if (phoneArrival) { yaw = ARRIVAL_VIEW.phoneOpen.yaw; pitch = ARRIVAL_VIEW.phoneOpen.pitch; }
      arrivalState = 'moving';
      return;
    }
    const previousElapsed = arrivalElapsed;
    const delta = now - (arrivalPrevious ?? now);
    arrivalElapsed += THREE.MathUtils.clamp(delta, 0, ARRIVAL_VIEW.maxFrameMs);
    arrivalPrevious = now;
    const fade = Math.min(arrivalElapsed / ARRIVAL_VIEW.fadeMs, 1);
    if (canvas.style.opacity !== '1') {
      canvas.style.opacity = String(ARRIVAL_VIEW.easeOutCubic(fade));
    }
    if (phoneArrival && previousElapsed < ARRIVAL_VIEW.fadeMs && fade === 1) props.onArrivalTagReady?.();
    const progress = phoneArrival
      ? THREE.MathUtils.clamp((arrivalElapsed - ARRIVAL_VIEW.phoneHoldMs) / ARRIVAL_VIEW.phoneTurnMs, 0, 1)
      : Math.min(arrivalElapsed / ARRIVAL_VIEW.durationMs, 1);
    yaw = phoneArrival
      ? THREE.MathUtils.lerp(ARRIVAL_VIEW.phoneOpen.yaw, home.yaw, ARRIVAL_VIEW.easeInOutCubic(progress))
      : THREE.MathUtils.lerp(leftHeading(home.yaw), home.yaw, ARRIVAL_VIEW.easeOutCubic(progress));
    if (progress === 1) arrivalState = 'finished';
  }

  /** Finish sheet and Ask transitions at their target when rendering is suspended. */
  function settleView() {
    if (projectTurn) { projectPose = projectTurn.to; projectTurn = null; }
    viewMix = mixFrom = mixTo;
    mixStarted = null;
    if (home) updateCamera();
  }

  function suspend() {
    stopFrame();
    animating = false;
    robot?.settle();
    if (arrivalState === 'moving' || (ready && arrivalState === 'waiting')) interruptArrival();
    settleView();
    setLoopMode('suspended');
  }

  /** Blend from the visitor to a sheet or Ask (1), or back to the visitor (0). */
  function setViewTarget(open: boolean, snap: boolean) {
    const target = open ? 1 : 0;
    if (snap) {
      viewMix = mixFrom = mixTo = target;
      mixStarted = null;
      return;
    }
    if (mixTo === target) return;
    mixFrom = viewMix;
    mixTo = target;
    mixStarted = null;
    // A reversal part-way through takes only the remaining share of the duration.
    mixDuration = LOOK.transitions.assistantMs * Math.abs(target - viewMix);
  }

  /** Advances the framing transition; returns true while it still moves. */
  function advanceView(now: number) {
    const turning = advanceProjectTurn(now);
    if (viewMix === mixTo) return turning;
    if (!Number.isFinite(now) || mixDuration <= 0) { viewMix = mixTo; return turning; }
    mixStarted ??= now;
    const progress = THREE.MathUtils.clamp((now - mixStarted) / mixDuration, 0, 1);
    viewMix = progress >= 1 ? mixTo : mixFrom + (mixTo - mixFrom) * progress;
    return viewMix !== mixTo || turning;
  }

  /** Interpolates between monitors or sheet layouts from the pose of the last drawn frame. */
  function advanceProjectTurn(now: number) {
    if (!projectTurn) return false;
    projectTurn.started ??= now;
    const t = Number.isFinite(now) ? THREE.MathUtils.clamp((now - projectTurn.started) / PROJECT_VIEW.turnMs, 0, 1) : 1;
    if (t === 1) { projectPose = projectTurn.to; projectTurn = null; return false; }
    const { from, to } = projectTurn;
    const e = easeInOut(t);
    projectPose = {
      yaw: THREE.MathUtils.lerp(from.yaw, to.yaw, e),
      pitch: THREE.MathUtils.lerp(from.pitch, to.pitch, e),
      fov: THREE.MathUtils.lerp(from.fov, to.fov, e),
      shift: THREE.MathUtils.lerp(from.shift, to.shift, e),
    };
    return true;
  }

  /** Resolves the open sheet against the current viewport. Ask owns the camera while open. */
  function frameSelection() {
    const snap = reducedMotion || !ready || suspended();
    if (assistant?.panelOpen) {
      projectPose = null;
      projectTurn = null;
      setViewTarget(true, snap);
      return;
    }
    const target = selected && model?.targets.find((item) => item.id === selected);
    if (!target || !projectFraming) {
      projectTurn = null;
      setViewTarget(false, snap);
      return;
    }
    if (!window || width <= 0 || height <= 0) return;
    target.surface.getWorldPosition(monitorCentre);
    target.surface.getWorldScale(monitorSize);
    const distance = camera.position.distanceTo(monitorCentre);
    // The widest view that still holds the screen inside a share of the window: `shareX` of its
    // width and `shareY` of its height. Works for wide and tall screens and for any window.
    const fit = (shareX: number, shareY: number, min: number, max: number) => {
      const half = Math.max(
        monitorSize.x / (2 * distance * camera.aspect * shareX),
        monitorSize.y / (2 * distance * shareY),
      );
      return Math.min(max, Math.max(min, THREE.MathUtils.radToDeg(2 * Math.atan(half))));
    };
    let spec: { x: number; y: number; fov: number; shift: number; dim: number };
    if (projectFraming === 'screen') {
      const screen = PROJECT_VIEW.screen;
      spec = { x: 0, y: screen.ndcY, fov: mobile ? screen.phoneFov : screen.desktopFov, shift: 0, dim: screen.dim };
    } else if (window.matchMedia(SHEET_STACK_QUERY).matches) {
      const stacked = PROJECT_VIEW.stackedRail;
      const fov = fit(stacked.widthShare, stacked.heightShare, stacked.minFov, stacked.maxFov);
      const screenHeight = monitorSize.y / (2 * distance * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
      spec = { x: 0, y: 0, fov, shift: 0.5 - (stacked.top + screenHeight / 2), dim: stacked.dim };
    } else {
      const docked = PROJECT_VIEW.dockedRail;
      const rem = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize);
      const rail = Math.min(SHEET_RAIL_MAX_REM * rem, SHEET_RAIL_SHARE * window.innerWidth) / width;
      spec = { x: -rail, y: docked.ndcY, fov: fit(docked.widthShare * (1 - rail), docked.heightShare, docked.minFov, docked.maxFov), shift: 0, dim: docked.dim };
    }
    const solved = solveFraming(STUDIO_VIEW.eye, monitorCentre.toArray(), spec.fov, camera.aspect, spec.x, spec.y);
    if (!solved) return;
    const next: ProjectPose = { ...solved, fov: spec.fov, shift: spec.shift };
    projectDim = spec.dim;
    const destination = projectTurn?.to ?? projectPose;
    if (!snap && projectPose && mixTo === 1 && destination) {
      if (destination.yaw !== next.yaw || destination.pitch !== next.pitch || destination.fov !== next.fov || destination.shift !== next.shift) {
        projectTurn = { from: projectPose, to: next, started: null };
      }
    } else {
      projectPose = next;
      projectTurn = null;
    }
    setViewTarget(true, snap);
  }

  /** Assistant framing for the current layout and aspect, solved once per size. */
  function assistantView() {
    if (!assistantPose) {
      const framing = mobile ? ASSISTANT_VIEW.phone : ASSISTANT_VIEW.desktop;
      const solved = solveFraming(STUDIO_VIEW.eye, ASSISTANT_VIEW.focus, framing.fov, camera.aspect, framing.headX * 2 - 1, 1 - framing.headY * 2);
      assistantPose = solved
        ? { yaw: THREE.MathUtils.clamp(solved.yaw, ...STUDIO_VIEW.yawBounds), pitch: THREE.MathUtils.clamp(solved.pitch, ...STUDIO_VIEW.pitchBounds), fov: framing.fov }
        : { yaw, pitch, fov: layoutFov };
    }
    return assistantPose;
  }

  function roomDim() {
    return 1 + ((projectPose ? projectDim : LOOK.dim) - 1) * easeInOut(viewMix);
  }

  function invalidate(resize = false) {
    if (disposed) return;
    if (resize) { zeroSized = false; canvasRect = null; cancelPointer(); }
    dirty = true;
    sizeDirty = sizeDirty || resize;
    schedule();
  }

  function render(now: number) {
    frame = null;
    if (disposed || !renderer || !pipeline || !model || !window || document.hidden || !inView) return;
    if (screens?.status === 'loading') return;
    try {
      if (sizeDirty) {
        const rect = host.getBoundingClientRect();
        width = rect.width;
        height = rect.height;
        // Keep loading until the host has an actual visible render area.
        if (width <= 0 || height <= 0) { zeroSized = true; suspend(); withdrawAnchors(); return; }
        // One rule with the hologram overlay and its stylesheet (lib/studio-layout.ts), on the
        // viewport the media query sees; the host stands in where no viewport height is known.
        mobile = isCompactLayout(window.innerWidth, window.innerHeight > 0 ? window.innerHeight : height);
        layoutFov = mobile ? STUDIO_VIEW.mobileFov : STUDIO_VIEW.desktopFov;
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        renderer.setPixelRatio(dpr);
        renderer.setSize(width, height, false);
        pipeline.setSize(width, height, dpr);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
        assistantPose = null;
        roomDirty = true;
        if (!home) {
          home = { ...(mobile ? STUDIO_VIEW.mobileHome : STUDIO_VIEW.desktopHome) };
          yaw = home.yaw;
          pitch = home.pitch;
          applyPose();
          pendingCommands.splice(0).forEach(applyCommand);
        }
        frameSelection();
        setNumberHook('studioDpr', dpr);
        sizeDirty = false;
      }
      inspect?.advance(now);
      const screenChanged = !inspecting && (screens?.draw(now, reducedMotion) ?? false);
      if (screenChanged && reducedMotion) roomDirty = true;
      // Keep the display planes out of the drawing, including both ends of a reduced-motion switch.
      const liveFaces = inspecting || (inspect?.mix ?? 0) > 0;
      if (liveFaces !== inspectFacesLive || (liveFaces && reducedMotion && screenChanged)) {
        const layer = liveFaces || !reducedMotion ? LIVE_LAYER : ROOM_LAYER;
        for (const { surface } of model.targets) {
          if (surface.layers.mask !== (1 << layer)) roomDirty = true;
          surface.layers.set(layer);
        }
        inspectFacesLive = liveFaces;
      }
      if (!dirty && !animating && !screenChanged) { schedule(); return; }
      // Idle-only motion may run below the display rate; anything else draws now.
      if (beatPending) { beatPending = false; beatUntil = now + LOOK.loop.beatHoldMs; }
      if (!dirty && !screenChanged && animating && LOOK.loop.idleFps > 0 && viewMix === mixTo && !projectTurn && arrivalState !== 'moving' && arrivalState !== 'waiting' && now >= beatUntil
        && now - lastFrameAt < 1000 / LOOK.loop.idleFps - 4) {
        setLoopMode('idle-throttled');
        frame = window.requestAnimationFrame(render);
        return;
      }
      if (arrivalState === 'waiting' && robotAbort && !pendingRobot && robotDeadline !== null && window.performance.now() < robotDeadline) {
        // Keep the hidden room frame. A fetch, interruption or the deadline releases it.
        dirty = true; schedule(); return;
      }
      attachPendingRobot();
      dirty = false;
      let robotMoving = false;
      try { robotMoving = robot?.advance(now) ?? false; } catch { robotFailed(); }
      advanceArrival(now);
      const framingMoving = advanceView(now);
      updateCamera();
      if (robot) {
        try {
          robot.readAnchors(anchorHead, anchorTray);
          updateContact();
          robotLook?.update(now, anchorHead, anchorTray, camera, Boolean(assistant?.attentionRequested) && !assistant?.panelOpen, reducedMotion, robot.time);
        } catch { robotFailed(); robotMoving = false; }
      }
      if (renderer.shadowMap.needsUpdate) roomDirty = true;
      const request = { scene: model.scene, camera, roomDirty, dim: roomDim(), inspect, contact: robot ? contact : null };
      screens?.dim(!reducedMotion && pipeline.path === 'post' ? request.dim : 1);
      if (warmedFor !== robot) {
        warmedFor = robot;
        pipeline.precompile(model.scene, camera, pipeline.path === 'post' ? robot?.asset.root : undefined);
      }
      renderer.info.reset();
      try { pipeline.render(request); } catch (error) {
        if (!robot || disposed) throw error;
        // Retry the healthy room once without the optional attachment.
        robotFailed(); robotMoving = false;
        if (disposed || !pipeline) return;
        pipeline.render({ ...request, roomDirty: true, contact: null });
      }
      // Context-loss handlers can dispose the controller synchronously during render.
      if (disposed || !pipeline) return;
      roomDirty = false;
      lastFrameAt = now;
      canvas.dataset.studioRenderCount = String(++renderCount);
      // Totals for every pass of this frame: room cache, composite, live layer, bloom and grade.
      setNumberHook('studioDrawCalls', renderer.info.render.calls);
      setNumberHook('studioTriangles', renderer.info.render.triangles);
      setNumberHook('studioGeometries', renderer.info.memory.geometries);
      setNumberHook('studioTextures', renderer.info.memory.textures);
      setHook('studioRenderPath', pipeline.path);
      setHook('studioRenderFallback', pipeline.fallback);
      setNumberHook('studioRoomRenders', pipeline.roomRenders);
      if (inspect) {
        if (inspecting && props.onInspectProjection) inspect.project(camera, width, height, props.onInspectProjection);
        setNumberHook('studioInspectMix', inspect.mix, 3);
        setNumberHook('studioInspectDraws', inspect.draws);
      }
      setNumberHook('studioDim', request.dim, 3);
      setNumberHook('studioAssistantView', viewMix, 3);
      robotPendingFrame = false;
      try { publishAnchors(); } catch { robotFailed(); }
      if (robot) {
        setHook('assistantRunId', assistant?.snapshot.run.runId ?? '');
        setNumberHook('assistantRevision', assistant?.snapshot.run.revision ?? 0);
        let shown = 0;
        for (const card of robot.cards) if (card.visible) shown++;
        setNumberHook('assistantCardCount', shown);
        if (!robotReady) { robotReady = true; props.onRobotStatusChange?.('ready'); }
      } else {
        clearHook('assistantRunId');
        clearHook('assistantRevision');
        clearHook('assistantCardCount');
      }
      if (!ready) {
        // Start the wall-time allowance after the room's own cold draw, never at its rAF timestamp.
        if (arrivalState === 'waiting' && robotDeadline === null) robotDeadline = window.performance.now() + ARRIVAL_VIEW.robotWaitMs;
        // A skipped move has no fade; release its HTML loading cover with the first usable picture.
        if (arrivalState !== 'waiting' || (arrival && !reducedMotion && !selected && !assistant?.panelOpen)) {
          ready = true;
          props.onStatusChange('ready');
        }
      }
      reportArrival();
      // Continuous only while something moves on screen: robot motion in view, or a camera or dim
      // transition. Out of view the robot waits; camera moves request frames, and its time-based
      // motion picks up on the first frame that shows it again.
      const wasInView = robotInView;
      if (robot) {
        try { robotInView = robotVisible(robot); } catch { robotInView = true; }
        // Leaving the view stops its time, as suspension does: it settles, and its clock
        // resyncs on the first frame that shows it again.
        if (wasInView && !robotInView) {
          try { robot.settle(); } catch { robotFailed(); }
        }
      } else robotInView = true;
      setHook('studioRobotInView', robotInView ? 'true' : 'false');
      const viewMoving = framingMoving || Boolean(inspect?.moving) || arrivalState === 'moving' || arrivalState === 'waiting';
      animating = (robotMoving && robotInView) || viewMoving;
      const idleOnly = LOOK.loop.idleFps > 0 && !viewMoving && now >= beatUntil;
      setLoopMode(animating ? (idleOnly ? 'idle-throttled' : 'continuous') : screens?.status === 'ready' && !reducedMotion && !inspecting ? 'continuous' : 'on-demand');
      schedule();
    } catch {
      fail();
    }
  }

  function styleTargets() {
    if (!model || disposed) return;
    for (const target of model.targets) {
      target.border.color.set(target.id === selected ? '#ffc779' : target.id === hovered ? '#fff3d4' : '#6c5942');
    }
    roomDirty = true;
    invalidate();
  }

  function setHover(target: SceneActivation | null) {
    if (disposed) return;
    const id = target?.kind === 'research' ? 'studio' : target?.kind === 'project' ? target.projectId : null;
    const nextAssistant = target?.kind === 'assistant';
    canvas.style.cursor = target ? 'pointer' : '';
    if (id !== hovered) { hovered = id; styleTargets(); }
    if (nextAssistant !== assistantHovered) {
      assistantHovered = nextAssistant;
      props.onAssistantHoverChange?.(nextAssistant);
    }
  }

  /**
   * Points the camera from the fixed eye: the visitor's yaw and pitch, eased toward the
   * assistant framing by the open/close transition. Any change invalidates the room cache.
   */
  function updateCamera() {
    const blend = easeInOut(viewMix);
    const rest = inspecting ? (mobile ? STUDIO_VIEW.mobileHome : STUDIO_VIEW.desktopHome) : null;
    let effectiveYaw = rest?.yaw ?? yaw;
    let effectivePitch = rest?.pitch ?? pitch;
    let fov = layoutFov;
    if (blend > 0) {
      const view = projectPose ?? assistantView();
      effectiveYaw = THREE.MathUtils.lerp(yaw, view.yaw, blend);
      effectivePitch = THREE.MathUtils.lerp(pitch, view.pitch, blend);
      fov = THREE.MathUtils.lerp(layoutFov, view.fov, blend);
    }
    // The offset is in host pixels. A resize can change those pixels even at the same shift.
    const shift = projectPose ? projectPose.shift * blend : 0;
    if (shift !== appliedShift || (shift !== 0 && (camera.view?.fullWidth !== width || camera.view.fullHeight !== height))) {
      appliedShift = shift;
      if (shift !== 0 && width > 0 && height > 0) camera.setViewOffset(width, height, 0, shift * height, width, height);
      else camera.clearViewOffset();
      roomDirty = true;
    }
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
      roomDirty = true;
    }
    if (effectiveYaw !== appliedYaw || effectivePitch !== appliedPitch) {
      appliedYaw = effectiveYaw;
      appliedPitch = effectivePitch;
      camera.lookAt(lookTarget.copy(camera.position).add(forwardFor(effectiveYaw, effectivePitch, forward)));
      camera.updateMatrixWorld(true);
      roomDirty = true;
    }
    setNumberHook('studioYaw', effectiveYaw);
    setNumberHook('studioPitch', effectivePitch);
    setNumberHook('studioFov', camera.fov);
    if (!eyeHooked.equals(camera.position)) {
      eyeHooked.copy(camera.position);
      setHook('studioEye', `${eyeHooked.x},${eyeHooked.y},${eyeHooked.z}`);
    }
  }

  function applyPose() {
    yaw = THREE.MathUtils.clamp(yaw, ...STUDIO_VIEW.yawBounds);
    pitch = THREE.MathUtils.clamp(pitch, ...STUDIO_VIEW.pitchBounds);
    updateCamera();
    if (ready) invalidate();
  }

  function applyCommand(action: NonNullable<StudioSceneProps['viewCommand']>['action']) {
    cancelPointer();
    if (!home) { pendingCommands.push(action); return; }
    if (action === 'reset') { yaw = home.yaw; pitch = home.pitch; }
    if (action === 'left') yaw -= COMMAND_STEP;
    if (action === 'right') yaw += COMMAND_STEP;
    if (action === 'up') pitch += COMMAND_STEP;
    if (action === 'down') pitch -= COMMAND_STEP;
    applyPose();
  }

  function consumeCommand(command: StudioSceneProps['viewCommand']) {
    // The UI supplies finite, strictly increasing sequence numbers for this
    // controller lifetime. Null does not reset the high-water mark. Duplicate
    // and out-of-order sequences are consumed without replay, including when disabled.
    if (!command || !Number.isFinite(command.sequence) || command.sequence <= lastSequence) return;
    lastSequence = command.sequence;
    interruptArrival();
    if (interactionEnabled && !assistant?.panelOpen && !inspecting) applyCommand(command.action);
  }

  function canInteract() {
    return !disposed && interactionEnabled && !assistant?.panelOpen && ready && !sizeDirty && !robotPendingFrame && !document.hidden && inView;
  }

  function pick(event: Pick<PointerEvent, 'clientX' | 'clientY' | 'pointerType'>): SceneActivation | null {
    if (!canInteract() || !model) return null;
    const rect = canvas.getBoundingClientRect();
    return pickScene(model, camera, event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height, event.pointerType === 'touch');
  }

  function sameTarget(a: SceneActivation | null, b: SceneActivation | null) {
    if (!a || !b || a.kind !== b.kind) return false;
    return a.kind !== 'project' || (b.kind === 'project' && a.projectId === b.projectId);
  }

  function releaseCapture() {
    const pointerId = capturedPointer;
    capturedPointer = null;
    if (pointerId !== null) {
      try { if (canvas.hasPointerCapture(pointerId)) canvas.releasePointerCapture(pointerId); } catch { /* Already released by the browser. */ }
    }
  }

  function pointerDown(event: PointerEvent) {
    if (disposed) return;
    // Starting a press resets old gesture state, not the hover under it.
    // Clearing hover here feeds a new pose through React before compatibility
    // mousedown, making that same press fail the pending-geometry guard.
    resetPointer();
    pointers.add(event.pointerId);
    if (!canInteract() || pointers.size !== 1 || !event.isTrusted || !event.isPrimary || event.button !== 0) return;
    gesture = {
      pointerId: event.pointerId, pointerType: event.pointerType,
      x: event.clientX, y: event.clientY, lastX: event.clientX, lastY: event.clientY,
      target: pick(event), axis: 'pending', mouseDown: false,
    };
  }

  function pointerMove(event: PointerEvent) {
    if (!canInteract() || !event.isTrusted) return;
    if (activation && (activation.pointerId !== event.pointerId || activation.pointerType !== event.pointerType || Math.hypot(event.clientX - activation.x, event.clientY - activation.y) > DRAG_THRESHOLD)) activation = null;
    if (gesture?.pointerId === event.pointerId && (!event.isPrimary || event.pointerType !== gesture.pointerType
      || (event.pointerType !== 'touch' && (event.buttons & 1) === 0))) {
      cancelPointer();
      return;
    }
    if (gesture?.pointerId === event.pointerId && gesture.pointerType === event.pointerType) {
      const dx = event.clientX - gesture.x;
      const dy = event.clientY - gesture.y;
      if (gesture.axis === 'pending' && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
        gesture.axis = event.pointerType === 'touch' && Math.abs(dy) >= Math.abs(dx) ? 'vertical' : 'look';
        gesture.target = null;
        setHover(null);
        if (gesture.axis === 'look') {
          try { canvas.setPointerCapture(event.pointerId); capturedPointer = event.pointerId; } catch { /* Leaving cancels when capture is unavailable. */ }
        }
      }
      if (gesture.axis === 'look' && !inspecting) {
        yaw -= (event.clientX - gesture.lastX) * LOOK_DEGREES_PER_PIXEL;
        if (event.pointerType !== 'touch') pitch += (event.clientY - gesture.lastY) * LOOK_DEGREES_PER_PIXEL;
        applyPose();
      }
      gesture.lastX = event.clientX;
      gesture.lastY = event.clientY;
      return;
    }
    if (event.pointerType !== 'touch' && event.isPrimary) setHover(pick(event));
  }

  function pointerUp(event: PointerEvent) {
    if (disposed) return;
    const started = gesture;
    gesture = null;
    activation = null;
    pointers.delete(event.pointerId);
    releaseCapture();
    if (!canInteract() || !started || started.pointerId !== event.pointerId || started.pointerType !== event.pointerType || started.axis !== 'pending' || !event.isTrusted || !event.isPrimary || event.button !== 0) return;
    if (Math.hypot(event.clientX - started.x, event.clientY - started.y) > DRAG_THRESHOLD) return;
    const id = pick(event);
    if (id && sameTarget(id, started.target)) {
      activation = { pointerId: event.pointerId, pointerType: event.pointerType, x: event.clientX, y: event.clientY, target: id, mouseDown: started.mouseDown };
    }
  }

  function mouseDown(event: MouseEvent) {
    if (!canInteract() || !event.isTrusted || event.target !== canvas || event.button !== 0) return;
    const candidate = activation ?? gesture;
    if (candidate && Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y) <= DRAG_THRESHOLD) candidate.mouseDown = true;
  }

  function click(event: PointerEvent) {
    if (disposed) return;
    const completed = activation;
    activation = null;
    gesture = null;
    if (!canInteract() || !completed?.mouseDown || !event.isTrusted || event.target !== canvas || event.button !== 0 || event.detail < 1) return;
    if (event.pointerId !== completed.pointerId || event.pointerType !== completed.pointerType) return;
    // Click coordinates may be rounded. Pointerup qualified the actual surface;
    // compatibility mousedown must finish its default focus action before this.
    if (Math.hypot(event.clientX - completed.x, event.clientY - completed.y) > DRAG_THRESHOLD) return;
    if (completed.target.kind === 'assistant') {
      if (sameTarget(completed.target, pick({ clientX: completed.x, clientY: completed.y, pointerType: completed.pointerType }))) props.onActivateAssistant?.();
    } else if (completed.target.kind === 'research') props.onOpenResearch?.();
    else props.onSelectProject(completed.target.projectId);
  }

  function pointerLeave(event: PointerEvent) {
    if (disposed) return;
    if (gesture?.axis === 'look' && capturedPointer === event.pointerId) return;
    // Touch and non-hover pen can leave after release, before their click.
    // Preserve only that completed pointer; leaving during an active gesture cancels.
    if (!gesture && (activation?.pointerType === 'touch' || activation?.pointerType === 'pen') && event.pointerType === activation.pointerType && activation.pointerId === event.pointerId && event.buttons === 0) {
      setHover(null);
      return;
    }
    cancelPointer();
  }

  function outsideActivation(event: Event) {
    if (event.type === 'pointerdown') pointers.add((event as PointerEvent).pointerId);
    if (event.target !== canvas || pointers.size > 1) cancelPointer();
  }

  function endPointer(event: PointerEvent) {
    pointers.delete(event.pointerId);
    if (event.target !== canvas || event.type === 'pointercancel') cancelPointer();
  }

  function blur() {
    pointers.clear();
    cancelPointer();
  }

  function resetPointer() {
    gesture = null;
    activation = null;
    releaseCapture();
  }

  function cancelPointer() {
    if (disposed) return;
    resetPointer();
    setHover(null);
  }

  function visibilityChange() {
    if (disposed) return;
    if (document.hidden) { suspend(); blur(); } else { invalidate(true); }
  }

  function listen(target: EventTarget, type: string, handler: EventListener) {
    target.addEventListener(type, handler, { passive: true });
    cleanups.push(() => target.removeEventListener(type, handler));
  }

  const controller: StudioController = {
    update(state) {
      if (disposed) return;
      const previousAssistant = assistant;
      const previousReduced = reducedMotion;
      assistant = state.assistant;
      reducedMotion = state.reducedMotion;
      if (Boolean(state.inspecting) !== inspecting) setInspect(Boolean(state.inspecting));
      else if (reducedMotion !== previousReduced) inspect?.setActive(inspecting, reducedMotion);
      if (screens && reducedMotion !== previousReduced) { roomDirty = true; invalidate(); }
      interactionEnabled = state.interactionEnabled ?? true;
      canvas.dataset.studioInteractionEnabled = String(interactionEnabled);
      if (!interactionEnabled || assistant?.panelOpen) { pendingCommands.length = 0; cancelPointer(); }
      if (!assistant && previousAssistant) { releaseRobot(); cancelPointer(); invalidate(); }
      else if (assistant && !previousAssistant) startRobot();
      const selectionChanged = selected !== state.selectedProjectId;
      const framingChanged = projectFraming !== state.projectFraming;
      selected = state.selectedProjectId;
      projectFraming = state.projectFraming;
      arrival = state.arrival;
      if (selected || assistant?.panelOpen || ((arrivalState === 'moving' || (ready && arrivalState === 'waiting')) && (!arrival || reducedMotion))) interruptArrival();
      if (selectionChanged) styleTargets();
      if (selectionChanged || framingChanged || Boolean(assistant?.panelOpen) !== Boolean(previousAssistant?.panelOpen)
        || (reducedMotion && !previousReduced)) {
        frameSelection();
        invalidate();
      }
      const presentationChanged = assistant?.snapshot !== previousAssistant?.snapshot || assistant?.panelOpen !== previousAssistant?.panelOpen
        || assistant?.presentationEpoch !== previousAssistant?.presentationEpoch || assistant?.attentionRequested !== previousAssistant?.attentionRequested;
      if (presentationChanged) beatPending = true;
      if (robot && assistant && (presentationChanged || reducedMotion !== previousReduced)) {
        try {
          robot.apply(assistant, reducedMotion, suspended());
          // Either way round: reduced motion settles the robot now, and turning it off must
          // restart an idle loop that nothing else would wake.
          robotPendingFrame = true;
          invalidate();
        } catch { robotFailed(); }
      }
      consumeCommand(state.viewCommand);
    },
    dispose,
  };

  try {
    props.onStatusChange('loading');
    if (!window) throw new Error('No browser window');
    listen(canvas, 'webglcontextlost', fail);
    // HTML controls and the canvas both belong to the visit, including input consumed by a dialog.
    const visitorInput = (event: Event) => { if (event.isTrusted) interruptArrival(); };
    cleanups.push(() => arrivalInput.abort());
    for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'keydown', 'keyup', 'wheel', 'click', 'beforeinput', 'input']) {
      document.addEventListener(type, visitorInput, { passive: true, capture: true, signal: arrivalInput.signal });
    }
    // The post chain antialiases in its own targets; the canvas keeps MSAA only for the direct path.
    const antialias = !probePostSupport(document);
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias, powerPreference: 'high-performance' });
    canvas.dataset.studioCanvasMsaa = String(antialias);
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = LOOK.toneMapping === 'agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = LOOK.exposure;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.shadowMap.autoUpdate = false;
    renderer.shadowMap.needsUpdate = true;
    // Draw calls and triangles are summed over every pass of a frame, then reset.
    renderer.info.autoReset = false;
    pipeline = createRenderPipeline(renderer);
    setHook('studioRenderPath', pipeline.path);
    setHook('studioRenderFallback', pipeline.fallback);
    canvas.dataset.studioLoopMode = loopMode;
    host.appendChild(canvas);
    listen(canvas, 'pointerdown', pointerDown as EventListener);
    listen(canvas, 'pointermove', pointerMove as EventListener);
    listen(canvas, 'pointerup', pointerUp as EventListener);
    listen(canvas, 'click', click as EventListener);
    listen(canvas, 'mousedown', mouseDown as EventListener);
    listen(canvas, 'pointercancel', endPointer as EventListener);
    listen(canvas, 'lostpointercapture', () => { if (gesture) cancelPointer(); });
    listen(canvas, 'pointerout', pointerLeave as EventListener);
    listen(canvas, 'pointerleave', pointerLeave as EventListener);
    listen(document, 'pointerdown', outsideActivation);
    listen(document, 'pointerup', endPointer as EventListener);
    listen(document, 'pointercancel', endPointer as EventListener);
    listen(document, 'click', outsideActivation);
    listen(document, 'visibilitychange', visibilityChange);
    listen(window, 'pointermove', trackPointer as EventListener);
    listen(document, 'pointerout', pointerExit as EventListener);
    const resize = () => invalidate(true);
    listen(window, 'resize', resize);
    listen(window, 'orientationchange', resize);
    listen(window, 'scroll', (event) => { visitorInput(event); canvasRect = null; cancelPointer(); });
    // Moving the window to a display with another pixel ratio, or browser zoom, fires no resize
    // on the host, so the canvas would keep its old backing size. A query for the current ratio
    // stops matching when it changes; re-arm it for the new ratio and resize.
    let dprQuery: MediaQueryList | null = null;
    const dprChanged = () => { watchDpr(); invalidate(true); };
    const watchDpr = () => {
      dprQuery?.removeEventListener('change', dprChanged);
      dprQuery = null;
      if (disposed || typeof window.matchMedia !== 'function') return;
      const query = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
      if (typeof query?.addEventListener !== 'function') return;
      query.addEventListener('change', dprChanged);
      dprQuery = query;
    };
    watchDpr();
    cleanups.push(() => { dprQuery?.removeEventListener('change', dprChanged); dprQuery = null; });
    listen(window, 'blur', blur);
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => invalidate(true));
      cleanups.push(() => observer.disconnect());
      observer.observe(host);
    }
    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver((entries) => {
        if (disposed) return;
        const entry = entries.find((item) => item.target === host);
        if (!entry) return;
        inView = entry.isIntersecting;
        if (inView) invalidate(true); else { suspend(); cancelPointer(); }
      });
      cleanups.push(() => observer.disconnect());
      observer.observe(host);
    }
    canvas.dataset.studioInteractionEnabled = String(interactionEnabled);
    consumeCommand(props.viewCommand);
    if (props.inspecting) setInspect(true);
    const token = generation;
    startRobot();
    void loadStudioPilot(loadAbort.signal).then((asset) => {
      if (disposed || token !== generation) {
        try { asset.dispose(); } catch { /* Stale cleanup cannot notify an unmounted host. */ }
        return;
      }
      pilot = asset;
      try {
        const builtModel: StudioModel = createStudio(resources, asset.root);
        model = builtModel;
        const screenIds = [...PROJECT_IDS, 'studio'];
        if (builtModel.targets.length !== screenIds.length || screenIds.some((id) => builtModel.targets.filter((target) => target.id === id).length !== 1)) {
          throw new Error('Studio requires one surface for each monitor');
        }
        screens = createScreenPlayer(host, builtModel.targets, () => invalidate());
        builtModel.scene.traverse((object) => {
          if (object instanceof THREE.DirectionalLight || object instanceof THREE.SpotLight || object instanceof THREE.PointLight) {
            shadows.push(object.shadow);
            object.shadow.autoUpdate = false;
            object.shadow.needsUpdate = true;
          }
        });
        let castingLights = 0;
        builtModel.scene.traverse((object) => {
          if (!(object instanceof THREE.Light)) return;
          // Lights light both the cached room and the live layer drawn over it.
          object.layers.enable(LIVE_LAYER);
          if (object.castShadow) castingLights++;
        });
        if (castingLights !== 1) throw new Error('Studio requires exactly one static shadow light');
        builtModel.scene.updateMatrixWorld(true);
        // Submit the room programs together before individual draws query their link results.
        warmedFor = null;
        pipeline?.precompile(builtModel.scene, camera);
        // State may have changed while fetch/decode was pending. Style from the
        // current selection; first usable render applies the retained commands.
        styleTargets();
      } catch { fail(); }
    }, () => {
      if (!disposed && token === generation) fail();
    });
  } catch {
    fail();
  }
  return controller;
}
