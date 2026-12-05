/**
 * Imperative positioning for the hologram overlay.
 *
 * React renders the glass windows once per state change; this controller moves
 * them every frame with transforms, from the anchors the scene publishes. It
 * never sets React state. Any failure here drops the overlay back to its static
 * CSS layout and is reported asynchronously, so it can never break the room.
 *
 * The frame loop allocates as little as it can: cards are sorted when the DOM
 * changes, not every frame; the layout is re-solved only when its inputs change
 * (the robot's idle bob is absorbed by translation); and styles, attributes and
 * transforms are written only when their values change.
 */
import type { AnchorChannel, AssistantAnchors } from '@/lib/studio-anchors'
import { arrangeDimmed, type DimmedMetrics, type DimmedSeat } from './dimmed'
import { fadeCardForm } from './form-fade'
import {
  COMPACT_QUERY,
  SHORT_QUERY,
  anchorsToViewport,
  robotStore,
  desktopRestRobot,
  canOrbit,
  writtenOrbitFits,
  chatPlacement,
  edgeMargin,
  computeLayout,
  isCompactLayout,
  isShortLayout,
  launchDelay,
  pathPoint,
  threadOrigin,
  threadPath,
  type Box,
  type ChatPlacement,
  type HoloMode,
  type LayoutResult,
  type RobotPoints,
  type Viewport,
} from './layout'

export interface StageItem {
  readonly key: string
  readonly rank: number
}

export interface StageState {
  readonly runId: string | null
  /** Current hits in rank order. */
  readonly items: readonly StageItem[]
  readonly selectedKey: string | null
  readonly generationEnabled?: boolean
  readonly writtenAnswer?: boolean
  /** Present once the written answer stream has finished. */
  readonly traceOpen?: boolean
  readonly reducedMotion: boolean
  /** False while the scene is loading or unavailable: use the fixed layout. */
  readonly sceneReady: boolean
}

export interface HoloStage {
  update(state: StageState): void
  dispose(): void
}

export interface HoloStageOptions {
  readonly stage: HTMLElement
  readonly channel: AnchorChannel | null
  /** The scene host the anchors are measured against. */
  readonly host: () => HTMLElement | null
}

interface CardMotion {
  el: HTMLElement
  rank: number
  w: number
  h: number
  paintW: number
  paintH: number
  x: number
  y: number
  vx: number
  vy: number
  scale: number
  vs: number
  opacity: number
  fx: number
  fy: number
  metrics: DimmedMetrics | null
  seat: DimmedSeat | null
  fade: ReturnType<typeof fadeCardForm> | null
  lastW: number
  lastH: number
  /** Launch order among the cards that arrived together. */
  order: number
  /** When hits arrived; the launch delay counts from here. */
  arrived: number
  /** When the card starts moving; set at first placement. */
  born: number
  /** When its thread starts drawing on. */
  drawFrom: number
  /** Last written transform and opacity, rounded as written; NaN forces a write. */
  wx: number
  wy: number
  ws: number
  wo: number
}

interface Thread {
  group: SVGGElement
  glow: SVGPathElement
  core: SVGPathElement
  flow: SVGPathElement
  spark: SVGCircleElement
  state: string
  d: string
  /** Last written draw-on offset (x 1e4) and spark state; NaN forces a write. */
  offset: number
  flowOn: boolean | null
  sparkOn: boolean | null
}

const STIFFNESS = 150
const DAMPING = 17
const STEP = 1 / 120
const FADE_MS = 220
const DRAW_MS = 520
/** Delay before leaving orbit when anchors vanish, and before entering it. */
const LEAVE_ORBIT_MS = 350
const ENTER_ORBIT_MS = 120
/**
 * Longest the first placement waits for the scene to finish framing the robot
 * (the assistant transition takes 700 ms).
 */
const SETTLE_MAX_MS = 1200
/** After the first placement, how long before the chat may animate between positions. */
const PLACE_MS = 100
/** Robot drift, in px, that the solved layout absorbs by translation before re-solving. */
const DRIFT_PX = 24
/** Head-versus-tray disagreement, in px, beyond which the robot turned rather than bobbed. */
const SHAPE_PX = 3
/** Relative change in robot scale beyond which the layout is re-solved. */
const SCALE_DRIFT = 0.02
const CARD_FLOAT_Y = 4
// Presenting pose projected through the centred phone camera. Both anchors are
// on its centreline to within 0.00006 host heights. The tray includes the
// outward-rounded trough of its seven-second turn and bob.
const PHONE_TRACE_POSE = { headY: 0.216105, trayY: 0.38175, pxPerUnit: 0.306857 }

const easeOut = (t: number) => 1 - (1 - t) ** 3
/** Half-pixel buckets, as the layout cache compares sizes. */
const half = (value: number) => Math.round(value * 2)

function spring(p: number, v: number, target: number, dt: number) {
  const a = STIFFNESS * (target - p) - DAMPING * v
  const nv = v + a * dt
  return [p + nv * dt, nv] as const
}

function rethrowLater(error: unknown) {
  queueMicrotask(() => {
    throw error
  })
}

export function createHoloStage({
  stage,
  channel,
  host,
}: HoloStageOptions): HoloStage {
  const win = stage.ownerDocument.defaultView!
  let state: StageState = {
    runId: null,
    items: [],
    selectedKey: null,
    reducedMotion: true,
    sceneReady: false,
  }
  let anchors: AssistantAnchors | null = null
  /** True once the scene has published since this stage subscribed. */
  let fresh = false
  let subscribed = false
  const mountedAt = win.performance.now()
  // The robot this frame, written in place; it keeps the last valid anchors when they go.
  const liveStore = robotStore()
  let lastRobot: RobotPoints | null = null
  let frame = 0
  let disposed = false
  let failed = false
  let measureDirty = true
  let view: Viewport = { w: 0, h: 0, compact: false, bottomInset: 0, rem: 16 }
  let hostBox: Box = { x: 0, y: 0, w: 0, h: 0 }
  let chatEl: HTMLElement | null = null
  let chatHeight = 0
  let sheetBox: Box | null = null
  const traceRobot = robotStore()
  let traceLayout: LayoutResult | null = null
  let traceView: Viewport | null = null
  let traceRestShift = 0
  let enteringTrace = false
  let mode: HoloMode = 'fallback'
  let modeDecided = false
  let decidedAt = 0
  let orbitFits = true
  let passageView: Viewport | null = null
  let passageLayout: LayoutResult | null = null
  let restRobot: RobotPoints | null = null
  let changedPassage = false
  let placed = false
  let pendingMode: { mode: HoloMode; since: number } | null = null
  let lastTime = 0
  /** Cards in rank order, rebuilt when the DOM changes. */
  let items: CardMotion[] = []
  const sizes: { w: number; h: number }[] = []
  const cards = new Map<string, CardMotion>()
  const threads: Thread[] = []
  const written = new Map<string, string>()
  const writtenPx = new Map<string, number>()

  // The chat placement and the layout, with the inputs they were solved for.
  let placement: ChatPlacement | null = null
  let placementFor: { view: Viewport; mode: HoloMode; chatHeight: number } | null =
    null
  let lastLayout: LayoutResult | null = null
  let solvedView: Viewport | null = null
  let solvedMode: HoloMode = 'fallback'
  let solvedExpanded = -2
  let solvedRobot: RobotPoints | null = null
  // A copy: the live store below changes every frame, and the bob is measured from this.
  const solvedStore = robotStore()
  let solvedChat = false
  const solvedChatBox = { x: 0, y: 0, w: 0, h: 0 }
  const solvedSizes: number[] = []
  // Per-frame scratch, reused.
  const chatBox = { x: 0, y: 0, w: 0, h: 0 }
  const shift = { x: 0, y: 0 }
  const liveTip = { x: 0, y: 0 }
  const liveAvoid = { x: 0, y: 0, w: 0, h: 0 }
  const threadBox = { x: 0, y: 0, w: 0, h: 0 }

  const compactQuery =
    typeof win.matchMedia === 'function' ? win.matchMedia(COMPACT_QUERY) : null
  const shortQuery =
    typeof win.matchMedia === 'function' ? win.matchMedia(SHORT_QUERY) : null

  function setVar(name: string, value: string) {
    if (written.get(name) === value) return
    written.set(name, value)
    stage.style.setProperty(name, value)
  }
  /** A pixel custom property, formatted only when its value changes. */
  function setPx(name: string, value: number) {
    if (writtenPx.get(name) === value) return
    writtenPx.set(name, value)
    setVar(name, `${value}px`)
  }
  function setData(name: string, value: string) {
    if (stage.dataset[name] !== value) stage.dataset[name] = value
  }

  function schedule() {
    if (!frame && !disposed && !failed)
      frame = win.requestAnimationFrame(onFrame)
  }

  function onFrame(now: number) {
    frame = 0
    run(() => step(now))
  }

  function run(work: () => void) {
    if (disposed || failed) return
    try {
      work()
    } catch (error) {
      fail(error)
    }
  }

  function fail(error: unknown) {
    failed = true
    if (frame) win.cancelAnimationFrame(frame)
    frame = 0
    // Hand the windows back to the static CSS layout.
    delete stage.dataset.holoLive
    delete stage.dataset.holoMode
    delete stage.dataset.holoPlaced
    delete stage.dataset.holoHeadingLines
    cards.forEach((card) => {
      card.fade?.cancel()
      card.el.style.transform = ''
      card.el.style.opacity = ''
      delete card.el.dataset.dimmedPlace
    })
    rethrowLater(error)
  }

  function measure() {
    measureDirty = false
    const vv = win.visualViewport
    const bottomInset = vv
      ? Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop))
      : 0
    const compact = compactQuery
      ? compactQuery.matches
      : isCompactLayout(win.innerWidth, win.innerHeight)
    // The root font size, which scales the stylesheet's rem-based card heights.
    const rem =
      (typeof win.getComputedStyle === 'function' &&
        parseFloat(win.getComputedStyle(stage.ownerDocument.documentElement).fontSize)) ||
      16
    const next: Viewport = {
      w: win.innerWidth,
      h: win.innerHeight,
      compact,
      bottomInset,
      short:
        !compact &&
        (shortQuery
          ? shortQuery.matches
          : isShortLayout(win.innerWidth, win.innerHeight)),
      rem,
    }
    // Keep the same object while nothing changed, so cached placements hold.
    if (
      next.w !== view.w ||
      next.h !== view.h ||
      next.compact !== view.compact ||
      next.bottomInset !== view.bottomInset ||
      next.short !== view.short ||
      next.rem !== view.rem
    ) {
      view = next
      restRobot = !view.compact && !view.short ? desktopRestRobot(view) : null
      orbitFits = view.compact || view.short || writtenOrbitFits(view)
    }
    setPx('--kb-inset', bottomInset)
    setData('holoCompact', String(view.compact))
    setData('holoShort', String(!!view.short))
    const hostEl = host()
    if (hostEl) {
      const rect = hostEl.getBoundingClientRect()
      if (view.compact && state.traceOpen &&
          (rect.left !== hostBox.x || rect.top !== hostBox.y || rect.width !== hostBox.w || rect.height !== hostBox.h))
        lastLayout = null
      hostBox = { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
    } else hostBox = { x: 0, y: 0, w: 0, h: 0 }
    if (view.compact && state.traceOpen) {
      traceRobot.head.x = traceRobot.tray.x = hostBox.x + hostBox.w / 2
      traceRobot.head.y = hostBox.y + PHONE_TRACE_POSE.headY * hostBox.h
      traceRobot.tray.y = hostBox.y + PHONE_TRACE_POSE.trayY * hostBox.h
      traceRobot.pxPerUnit = PHONE_TRACE_POSE.pxPerUnit * hostBox.h
    }
    chatEl = stage.querySelector<HTMLElement>('[data-holo-chat]')
    chatHeight = chatEl?.offsetHeight ?? 0
    if (chatEl && view.compact) {
      const rect = chatEl.getBoundingClientRect()
      sheetBox = { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
      if (state.traceOpen !== undefined) {
        // Keep placing cards against the resting sheet. Feeding the raised sheet
        // back into the card layout would make the two chase each other.
        const margin = edgeMargin(view)
        const bottom = view.h - (view.bottomInset ?? 0) - margin
        const h = Math.min(chatPlacement(view, 'fallback').maxH, Math.max(0, bottom - margin))
        sheetBox = { x: rect.left, y: bottom - h, w: rect.width, h }
      }
    } else sheetBox = null
    // Measure the original card even while its excerpt or title is hidden. Restore
    // the visible form before paint so the existing orbit and open passage keep
    // exactly the same input sizes as they have with full cards.
    const others = items.filter(card => passageView !== view && card.el.dataset.dimmed === 'true' &&
      state.generationEnabled && !view.compact && !view.short && state.selectedKey !== null)
    const saved = others.map(card => card.el.dataset.dimmedPlace)
    for (const card of others) delete card.el.dataset.dimmedPlace
    cards.forEach((card) => {
      if (passageView === view && card.seat) return
      const previousHeight = card.paintH
      card.w = card.el.offsetWidth
      card.h = card.el.offsetHeight
      card.paintW = card.w
      card.paintH = card.h
      if ((view.compact && state.traceOpen) || (card.el.dataset.expanded === 'true' && state.generationEnabled))
        readPaintSize(card)
      if (previousHeight !== card.paintH) traceLayout = null
      card.metrics = null
    })
    const size = (el: HTMLElement) => {
      const style = win.getComputedStyle(el)
      return { w: parseFloat(style.width), h: parseFloat(style.height) }
    }
    const faces = others.map(({ el }) => {
      const full = size(el), bounds = el.getBoundingClientRect()
      const scale = bounds.width / full.w || 1
      const button = el.querySelector('button')!
      const style = win.getComputedStyle(button)
      const border = win.getComputedStyle(el)
      const padding = {
        left: parseFloat(style.paddingLeft) + parseFloat(border.borderLeftWidth),
        top: parseFloat(style.paddingTop) + parseFloat(border.borderTopWidth),
        right: parseFloat(style.paddingRight) + parseFloat(border.borderRightWidth),
        bottom: parseFloat(style.paddingBottom) + parseFloat(border.borderBottomWidth),
      }
      const [number, title] = Array.from(button.children)
      const ink: Box[] = []
      for (const span of [number, title]) {
        const range = el.ownerDocument.createRange()
        range.selectNodeContents(span)
        const clip = span.getBoundingClientRect()
        const lines = span === number && el.dataset.cited === 'true' ? [clip] : Array.from(range.getClientRects())
        for (const line of lines) {
          const x = Math.max(clip.left, line.left), y = Math.max(clip.top, line.top)
          const w = Math.min(clip.right, line.right) - x, h = Math.min(clip.bottom, line.bottom) - y
          if (w > 0 && h > 0) ink.push({x: (x - bounds.left) / scale, y: (y - bounds.top) / scale, w: w / scale, h: h / scale})
        }
      }
      return { full, ink, padding }
    })
    for (const card of others) card.el.dataset.dimmedPlace = 'heading'
    const headings = others.map(card => size(card.el))
    for (const card of others) card.el.dataset.dimmedPlace = 'badge'
    const badges = others.map(card => size(card.el))
    others.forEach((card, i) => {
      card.metrics = { ...faces[i], heading: headings[i], badge: badges[i] }
      if (saved[i]) card.el.dataset.dimmedPlace = saved[i]
      else delete card.el.dataset.dimmedPlace
    })
  }

  function readPaintSize(card: CardMotion) {
    const style = win.getComputedStyle(card.el)
    card.paintW = parseFloat(style.width)
    card.paintH = parseFloat(style.height)
  }

  function scan() {
    const seen = new Set<string>()
    const now = win.performance.now()
    let launched = 0
    const elements = stage.querySelectorAll<HTMLElement>('[data-holo-card]')
    const ordered = Array.from(elements).sort(
      (a, b) => Number(a.dataset.rank) - Number(b.dataset.rank)
    )
    for (const el of ordered) {
      const id = `${el.dataset.runId ?? ''}|${el.dataset.hitKey ?? ''}`
      seen.add(id)
      const existing = cards.get(id)
      if (existing) {
        if (existing.el !== el) {
          existing.el = el
          existing.wx = existing.wo = NaN
        }
        continue
      }
      const born = now + launchDelay(launched, false)
      cards.set(id, {
        order: launched++,
        arrived: now,
        el,
        rank: Number(el.dataset.rank) || 1,
        w: el.offsetWidth,
        h: el.offsetHeight,
        paintW: el.offsetWidth, paintH: el.offsetHeight,
        x: NaN,
        y: NaN,
        vx: 0,
        vy: 0,
        scale: 1,
        vs: 0,
        opacity: 0,
        fx: 0, fy: 0, metrics: null, seat: null, fade: null, lastW: 0, lastH: 0,
        born,
        drawFrom: born + 60,
        wx: NaN,
        wy: NaN,
        ws: NaN,
        wo: 0,
      })
      el.style.opacity = '0'
    }
    for (const id of Array.from(cards.keys()))
      if (!seen.has(id)) {
        cards.get(id)?.fade?.cancel()
        cards.delete(id)
      }
    items = Array.from(cards.values()).sort((a, b) => a.rank - b.rank)
    sizes.length = items.length
    for (let i = 0; i < items.length; i++) sizes[i] ??= { w: 0, h: 0 }
    threads.length = 0
    stage
      .querySelectorAll<SVGGElement>('[data-holo-thread]')
      .forEach((group) => {
        threads.push({
          group,
          glow: group.querySelector('[data-part=glow]')!,
          core: group.querySelector('[data-part=core]')!,
          flow: group.querySelector('[data-part=flow]')!,
          spark: group.querySelector('[data-part=spark]')!,
          state: group.dataset.state ?? '',
          d: '',
          offset: NaN,
          flowOn: null,
          sparkOn: null,
        })
      })
  }

  /**
   * While the scene eases into Ask, the anchors still show the visitor's view: the
   * snapshot held at mount was drawn before the panel opened. Orbit is safe to take at
   * once (the framing only brings the robot closer to the middle), but fallback waits
   * for anchors drawn after mount with the framing settled. Otherwise a turned-away
   * view places the chat for fallback and then slides it across the robot as the
   * camera arrives.
   */
  function awaitingFraming(now: number) {
    // A short window never orbits and places the chat the same way in both modes.
    if (!state.sceneReady || !anchors || view.short) return false
    if (now - mountedAt >= SETTLE_MAX_MS) return false
    return !fresh || anchors.settling === true
  }

  function decideMode(now: number, robot: RobotPoints | null): HoloMode {
    const sheetTop = sheetBox ? sheetBox.y : view.h
    const writtenDesktop = state.generationEnabled && !view.compact && !view.short
    const orbit = writtenDesktop ? !!robot && orbitFits : canOrbit(view, robot, sheetTop)
    const desired: HoloMode = state.sceneReady && orbit ? 'orbit' : 'fallback'
    if (!modeDecided) {
      if (desired === 'fallback' && awaitingFraming(now)) return mode
      modeDecided = true
      decidedAt = now
      pendingMode = null
      return desired
    }
    if (desired === mode) {
      pendingMode = null
      return mode
    }
    if (!pendingMode || pendingMode.mode !== desired)
      pendingMode = { mode: desired, since: now }
    const wait = desired === 'orbit' ? ENTER_ORBIT_MS : LEAVE_ORBIT_MS
    if (now - pendingMode.since < wait) return mode
    pendingMode = null
    if (desired === 'orbit')
      for (const card of items) card.drawFrom = now
    return desired
  }

  /**
   * Whether `robot` is the solved robot moved bodily, as the idle bob moves it. If so,
   * `shift` holds the move, by which the solved layout is translated.
   */
  function bobbedFrom(robot: RobotPoints, solved: RobotPoints) {
    const dx = robot.tray.x - solved.tray.x
    const dy = robot.tray.y - solved.tray.y
    if (Math.hypot(dx, dy) > DRIFT_PX) return false
    if (
      Math.abs(robot.head.x - solved.head.x - dx) > SHAPE_PX ||
      Math.abs(robot.head.y - solved.head.y - dy) > SHAPE_PX
    )
      return false
    if (Math.abs(robot.pxPerUnit - solved.pxPerUnit) > solved.pxPerUnit * SCALE_DRIFT)
      return false
    shift.x = dx
    shift.y = dy
    return true
  }

  /** True when the layout must be solved again for these inputs; sets `shift` otherwise. */
  function layoutStale(robot: RobotPoints | null, chat: Box | null, expanded: number) {
    shift.x = shift.y = 0
    if (!lastLayout || view !== solvedView || mode !== solvedMode) return true
    if (expanded !== solvedExpanded || solvedSizes.length !== items.length * 2)
      return true
    if (!chat !== !solvedChat) return true
    if (
      chat &&
      (half(chat.x) !== half(solvedChatBox.x) ||
        half(chat.y) !== half(solvedChatBox.y) ||
        half(chat.w) !== half(solvedChatBox.w) ||
        half(chat.h) !== half(solvedChatBox.h))
    )
      return true
    for (let i = 0; i < items.length; i++)
      if (
        half(items[i].w) !== solvedSizes[2 * i] ||
        half(items[i].h) !== solvedSizes[2 * i + 1]
      )
        return true
    if (!robot || !solvedRobot) return robot !== solvedRobot
    return !bobbedFrom(robot, solvedRobot)
  }

  function solve(robot: RobotPoints | null, chat: Box | null, expanded: number) {
    for (let i = 0; i < items.length; i++) {
      sizes[i].w = items[i].w
      sizes[i].h = items[i].h
    }
    lastLayout = computeLayout({ view, mode, robot, chat, cards: sizes, expanded,
      keepChatVisible: state.writtenAnswer, generationEnabled: state.generationEnabled })
    solvedView = view
    solvedMode = mode
    solvedExpanded = expanded
    if (robot) {
      solvedStore.head.x = robot.head.x
      solvedStore.head.y = robot.head.y
      solvedStore.tray.x = robot.tray.x
      solvedStore.tray.y = robot.tray.y
      solvedStore.pxPerUnit = robot.pxPerUnit
    }
    solvedRobot = robot && solvedStore
    solvedChat = !!chat
    if (chat) Object.assign(solvedChatBox, chat)
    solvedSizes.length = 0
    for (const card of items) solvedSizes.push(half(card.w), half(card.h))
    shift.x = shift.y = 0
    return lastLayout
  }

  function step(now: number) {
    if (measureDirty) measure()
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0
    lastTime = now
    const motion = !state.reducedMotion
    const robot = anchorsToViewport(anchors, hostBox, liveStore)
    if (robot) lastRobot = robot
    mode = decideMode(now, robot)
    setData('holoMode', modeDecided ? mode : 'pending')
    setData('holoLive', 'true')
    // Nothing is placed until the mode is known: the desktop chat stays hidden (CSS),
    // and new cards keep their launch from the body tip for when orbit is decided.
    if (!modeDecided) {
      schedule()
      return
    }
    // The chat takes its first position without sliding; later mode changes animate.
    if (modeDecided && !placed && now - decidedAt >= PLACE_MS) {
      placed = true
      setData('holoPlaced', 'true')
    }

    if (
      !placement ||
      !placementFor ||
      placementFor.view !== view ||
      placementFor.mode !== mode ||
      placementFor.chatHeight !== chatHeight
    ) {
      placement = chatPlacement(view, mode, chatHeight)
      placementFor = { view, mode, chatHeight }
    }
    if (placement.kind === 'window') {
      setPx('--chat-x', placement.x)
      setPx('--chat-y', placement.y)
      setPx('--chat-w', placement.w)
    }
    const traceSheet = placement.kind === 'sheet' && state.traceOpen !== undefined ? sheetBox : null
    if (!traceSheet) {
      traceView = null
      setPx('--chat-max-h', placement.maxH)
    }
    let chat: Box | null = sheetBox
    if (placement.kind === 'window') {
      if (state.selectedKey !== null && state.generationEnabled && mode === 'orbit' && passageView !== view && chatEl)
        chatHeight = chatEl.offsetHeight
      chatBox.x = placement.x
      chatBox.y = placement.y
      chatBox.w = placement.w
      chatBox.h = Math.min(chatHeight, placement.maxH)
      chat = chatBox
    }

    let expanded = -1
    for (let i = 0; i < items.length; i++)
      if (items[i].el.dataset.hitKey === state.selectedKey) {
        expanded = i
        break
      }
    // Orbit lays out around the robot; a short window stacks the cards clear of it.
    const orbitRobot =
      mode === 'orbit' || view.short ? (robot ?? lastRobot) : null
    // Layout is pure: reuse it while its inputs hold still, and follow the robot's bob
    // by translation rather than solving again.
    const reading = state.generationEnabled && expanded >= 0 && !view.compact && !view.short
    const held = reading && passageView === view && passageLayout?.mode === mode ? passageLayout : null
    // Hold the compact slots while the trace is open. The live pose still
    // drives the shared translation, card springs and threads.
    const holdTraceSlots = traceSheet && state.traceOpen && orbitRobot
    const layoutRobot = holdTraceSlots ? traceRobot : reading && orbitRobot ? restRobot : orbitRobot
    let layout = held ?? (layoutStale(layoutRobot, chat, expanded)
      ? solve(layoutRobot, chat, expanded) : lastLayout!)
    if ((held || holdTraceSlots) && orbitRobot && solvedRobot) {
      shift.x = orbitRobot.tray.x - solvedRobot.tray.x
      shift.y = orbitRobot.tray.y - solvedRobot.tray.y
    }
    if (layout.cardW !== null) setPx('--card-w', layout.cardW)
    else if (writtenPx.has('--card-w')) {
      writtenPx.delete('--card-w')
      written.delete('--card-w')
      stage.style.removeProperty('--card-w')
    }
    // A short window's stack lets headings wrap to two lines only while the stack still fits.
    setData('holoHeadingLines', String(layout.headingLines))
    sizePassage(layout)
    if (reading && !held) {
      // Resolve the reader at its final CSS width, including wrapped text and the
      // below-head height cap, before any sibling makes a placement decision.
      const face = items[expanded]
      if (face.w !== face.el.offsetWidth || face.h !== face.el.offsetHeight) {
        face.w = face.el.offsetWidth
        face.h = face.el.offsetHeight
        layout = solve(layoutRobot, chat, expanded)
        sizePassage(layout)
      }
      if (face.el.dataset.expanded === 'true') readPaintSize(face)
      if (mode === 'orbit' && chat) decideSeats(layout, expanded, chat)
      passageView = view
      passageLayout = layout
    }

    const origin = layout.origin && orbitRobot ? threadOrigin(orbitRobot, liveTip) : null
    let busy = false
    const seconds = now / 1000
    for (let i = 0; i < items.length; i++) {
      const card = items[i]
      const oldForm = card.el.dataset.dimmedPlace
      if (!reading || mode !== 'orbit' || i === expanded) card.seat = null
      const place = card.seat?.place
      if (oldForm !== (place === 'current' ? undefined : place)) {
        const oldShape = oldForm === 'badge' || oldForm === 'heading' ? oldForm : 'full'
        const newShape = place === 'badge' || place === 'heading' ? place : 'full'
        card.fade?.cancel()
        card.fade = motion && oldShape !== newShape ? fadeCardForm(card.el, oldShape) : null
        if (place && place !== 'current') card.el.dataset.dimmedPlace = place
        else delete card.el.dataset.dimmedPlace
      }
      if (card.fade && (!motion || !card.fade.glass.isConnected)) {
        card.fade.cancel()
        card.fade = null
      }
      const box = card.seat?.box ?? layout.boxes[i]
      if (!box) continue
      // The expanded card holds still; the others follow the robot (but not in a short
      // window's stack, which only keeps clear of it).
      const follow = !reading && i !== expanded && !view.short
      const w = card.seat?.box.w ?? card.w, h = card.seat?.box.h ?? card.h
      const tx = box.x + (reading ? w : box.w) / 2 + (follow ? shift.x : 0)
      const ty = box.y + (reading ? h : box.h) / 2 + (follow ? shift.y : 0)
      const bob = motion && mode === 'orbit' && i !== expanded && !card.seat
      const phase = card.rank * 1.9
      const fx = bob ? 3 * Math.sin((2 * Math.PI * seconds) / 7.3 + phase * 1.3) : 0
      const fy = bob ? CARD_FLOAT_Y * Math.sin((2 * Math.PI * seconds) / 3.8 + phase) : 0
      if (state.generationEnabled && !view.compact && !view.short && Number.isFinite(card.wx) &&
          (changedPassage || w !== card.lastW || h !== card.lastH)) {
        // The CSS transform scales about the centre. Preserve the painted top-left
        // across a change of size or bob, including a click during launch or return.
        card.x = card.wx / 100 + ((1 - card.scale) * card.lastW + card.scale * w) / 2 - fx
        card.y = card.wy / 100 + ((1 - card.scale) * card.lastH + card.scale * h) / 2 - fy
      }
      card.lastW = w
      card.lastH = h
      if (Number.isNaN(card.x)) {
        // In orbit, launch from the same live tip as the threads.
        const launch = motion ? origin : null
        card.x = launch ? launch.x : tx
        card.y = launch ? launch.y : ty
        card.scale = launch ? 0.2 : motion ? 0.96 : 1
        card.born = card.arrived + launchDelay(card.order, !!launch)
        card.drawFrom = card.born + 60
      }
      if (now < card.born) {
        busy = true
        card.fx = card.fy = 0
        continue
      }
      if (motion) {
        const fromX = card.x, fromY = card.y
        // A card returning from a lower row can still be travelling down when
        // the sheet starts rising. Launch that spring towards its new row at
        // its natural frequency, keeping the painted position continuous.
        if (enteringTrace && holdTraceSlots && fromY - ty > h / 2)
          card.vy = Math.min(card.vy, (ty - fromY) * Math.sqrt(STIFFNESS))
        for (let left = dt; left > 1e-6; left -= STEP) {
          const h = Math.min(STEP, left)
          ;[card.x, card.vx] = spring(card.x, card.vx, tx, h)
          ;[card.y, card.vy] = spring(card.y, card.vy, ty, h)
          ;[card.scale, card.vs] = spring(card.scale, card.vs, 1, h)
        }
        // A held seat has hard neighbours (including exactly spaced badges).
        // Stop at contact instead of carrying the spring through its resting edge.
        if (reading && (fromX - tx) * (card.x - tx) <= 0) { card.x = tx; card.vx = 0 }
        if (reading && (fromY - ty) * (card.y - ty) <= 0) { card.y = ty; card.vy = 0 }
        const moving =
          Math.abs(card.x - tx) > 0.25 ||
          Math.abs(card.y - ty) > 0.25 ||
          Math.abs(card.scale - 1) > 0.002 ||
          Math.abs(card.vx) + Math.abs(card.vy) > 1
        if (moving) busy = true
        else {
          card.x = tx
          card.y = ty
          card.scale = 1
          card.vx = card.vy = card.vs = 0
        }
      } else {
        card.x = tx
        card.y = ty
        card.scale = 1
      }
      card.opacity = Math.min(1, (now - card.born) / FADE_MS)
      if (card.opacity < 1) busy = true
      // Gentle bob and drift while orbiting; the expanded card holds still.
      if (bob) busy = true
      card.fx = fx
      card.fy = fy
    }
    enteringTrace = false
    changedPassage = false
    for (const card of items) writeCard(card)
    const restShift = holdTraceSlots && !motion ? shift.y : 0
    if (traceSheet && (traceView !== view || (state.traceOpen && (traceLayout !== layout || traceRestShift !== restShift)))) {
      // The slots are already at the lowest tray position. Only unexpanded
      // orbiting cards have their own float; the reduced-motion tray is still.
      const travel = holdTraceSlots && motion ? CARD_FLOAT_Y : restShift
      let cardsBottom = 0
      if (state.traceOpen) {
        for (let i = 0; i < items.length; i++) {
          const card = items[i], box = layout.boxes[i]
          const bottom = box.y + (box.h - card.h) / 2 + card.paintH
          cardsBottom = Math.max(cardsBottom, bottom + (i === expanded ? 0 : travel))
        }
      }
      const y = cardsBottom ? Math.round((cardsBottom + 10) * 100) / 100 : traceSheet.y
      setPx('--chat-rest-y', traceSheet.y)
      setPx('--chat-y', y)
      setPx('--chat-max-h', Math.max(0, traceSheet.y + traceSheet.h - y))
      traceLayout = layout
      traceView = view
      traceRestShift = restShift
    }
    let avoid: Box | null = null
    if (layout.avoid) {
      liveAvoid.x = layout.avoid.x + shift.x
      liveAvoid.y = layout.avoid.y + shift.y
      liveAvoid.w = layout.avoid.w
      liveAvoid.h = layout.avoid.h
      avoid = liveAvoid
    }
    drawThreads(now, origin, avoid, expanded, motion)
    if (busy || pendingMode || !modeDecided || !placed) schedule()
  }

  function sizePassage(layout: LayoutResult) {
    setPx('--focus-w', layout.focus.w)
    setPx('--focus-max-h', layout.focus.maxH)
    if (layout.focus.belowHead) setData('passageBelow', 'true')
    else if (stage.dataset.passageBelow) delete stage.dataset.passageBelow
  }

  function decideSeats(layout: LayoutResult, expanded: number, chat: Box) {
    const others = items.filter((_, i) => i !== expanded)
    if (!others.length || !others.every(card => card.metrics)) return
    const face = items[expanded]
    const open = { ...layout.boxes[expanded], w: face.paintW, h: face.paintH }
    const targets = layout.boxes.filter((_, i) => i !== expanded)
    const seats = arrangeDimmed(view, chat, open, others.map((card, i) => ({
      ...card.metrics!, box: { ...targets[i], ...card.metrics!.full }, scale: 1, z: 2,
    })))
    others.forEach((card, i) => { card.seat = seats[i] })
  }

  function writeCard(card: CardMotion) {
    const x = Math.round((card.x - card.lastW / 2 + card.fx) * 100)
    const y = Math.round((card.y - card.lastH / 2 + card.fy) * 100)
    const s = Math.round(card.scale * 1e4)
    if (x !== card.wx || y !== card.wy || s !== card.ws) {
      card.wx = x
      card.wy = y
      card.ws = s
      card.el.style.transform = `translate3d(${(x / 100).toFixed(2)}px, ${(y / 100).toFixed(2)}px, 0) scale(${(s / 1e4).toFixed(4)})`
      if (card.fade) card.fade.glass.style.transform = card.el.style.transform
    }
    // Once the answer arrives CSS owns opacity, including its reduced-motion rule.
    const o = state.writtenAnswer || card.opacity >= 1 ? 1000 : Math.round(card.opacity * 1000)
    if (o !== card.wo) {
      card.wo = o
      card.el.style.opacity = o >= 1000 ? '' : (o / 1000).toFixed(3)
    }
  }

  function drawThreads(
    now: number,
    origin: { x: number; y: number } | null,
    avoid: Box | null,
    expanded: number,
    motion: boolean
  ) {
    for (let i = 0; i < threads.length; i++) {
      const thread = threads[i]
      const card = items[i]
      let next = 'off'
      if (origin && card && now >= card.born) {
        const s = card.scale
        threadBox.w = card.lastW * s
        threadBox.h = card.lastH * s
        threadBox.x = card.x - threadBox.w / 2
        threadBox.y = card.y - threadBox.h / 2
        // Routed around the robot's head and body, never across its face.
        const curve = threadPath(origin, threadBox, avoid)
        if (curve) {
          if (curve.d !== thread.d) {
            thread.d = curve.d
            thread.glow.setAttribute('d', curve.d)
            thread.core.setAttribute('d', curve.d)
            thread.flow.setAttribute('d', curve.d)
          }
          const p = motion
            ? easeOut(Math.min(1, Math.max(0, (now - card.drawFrom) / DRAW_MS)))
            : 1
          const offset = Math.round((1 - p) * 1e4)
          if (offset !== thread.offset) {
            thread.offset = offset
            const text = (offset / 1e4).toFixed(4)
            thread.core.style.strokeDashoffset = text
            thread.glow.style.strokeDashoffset = text
          }
          const flowOn = p >= 1
          if (flowOn !== thread.flowOn) {
            thread.flowOn = flowOn
            thread.flow.style.opacity = flowOn ? '' : '0'
          }
          const sparkOn = motion && flowOn
          if (sparkOn) {
            const u = (now / 1700 + i * 0.27) % 1
            const at = pathPoint(curve.segments, u)
            thread.spark.setAttribute('cx', at.x.toFixed(1))
            thread.spark.setAttribute('cy', at.y.toFixed(1))
            thread.spark.style.opacity = Math.sin(Math.PI * u).toFixed(3)
          } else if (thread.sparkOn !== false) thread.spark.style.opacity = '0'
          thread.sparkOn = sparkOn
          next =
            expanded === -1 ? 'on' : expanded === i ? 'active' : 'dim'
        }
      }
      if (thread.state !== next) {
        thread.state = next
        thread.group.dataset.state = next
      }
    }
  }

  const onResize = () => {
    measureDirty = true
    schedule()
  }
  const resizeObserver =
    typeof win.ResizeObserver === 'function'
      ? new win.ResizeObserver(entries => {
          // A trace changes the sheet height without changing the cards' resting layout.
          if (view.compact && state.traceOpen !== undefined && entries.every(entry => entry.target === chatEl)) return
          // Runs after layout and before paint, so new sizes land this frame.
          measureDirty = true
          run(() => step(win.performance.now()))
        })
      : null
  win.addEventListener('resize', onResize)
  win.visualViewport?.addEventListener('resize', onResize)
  win.visualViewport?.addEventListener('scroll', onResize)
  compactQuery?.addEventListener?.('change', onResize)
  shortQuery?.addEventListener?.('change', onResize)
  const unsubscribe =
    channel?.subscribe((next) => {
      anchors = next
      // The snapshot delivered on subscribing predates this stage.
      if (subscribed) fresh = true
      schedule()
    }) ?? (() => {})
  subscribed = true

  function observe() {
    if (!resizeObserver) return
    resizeObserver.disconnect()
    const hostEl = host()
    if (hostEl) resizeObserver.observe(hostEl)
    const chat = stage.querySelector('[data-holo-chat]')
    if (chat) resizeObserver.observe(chat)
    cards.forEach((card) => resizeObserver.observe(card.el))
  }

  return {
    update(next) {
      if (next.selectedKey !== state.selectedKey || next.runId !== state.runId ||
          next.writtenAnswer !== state.writtenAnswer || next.generationEnabled !== state.generationEnabled ||
          next.items.length !== state.items.length || next.items.some((item, i) => item.key !== state.items[i].key)) {
        traceLayout = null
        passageView = null
        passageLayout = null
        changedPassage = true
      }
      if (next.writtenAnswer !== state.writtenAnswer || next.generationEnabled !== state.generationEnabled) lastLayout = null
      if (view.compact && !!next.traceOpen !== !!state.traceOpen) {
        lastLayout = null
        enteringTrace = !!next.traceOpen
      }
      if (next.reducedMotion !== state.reducedMotion) traceLayout = null
      state = next
      run(() => {
        scan()
        observe()
        measureDirty = true
        step(win.performance.now())
      })
    },
    dispose() {
      if (disposed) return
      disposed = true
      cards.forEach(card => card.fade?.cancel())
      if (frame) win.cancelAnimationFrame(frame)
      frame = 0
      unsubscribe()
      resizeObserver?.disconnect()
      win.removeEventListener('resize', onResize)
      win.visualViewport?.removeEventListener('resize', onResize)
      win.visualViewport?.removeEventListener('scroll', onResize)
      compactQuery?.removeEventListener?.('change', onResize)
      shortQuery?.removeEventListener?.('change', onResize)
    },
  }
}
