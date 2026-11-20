/**
 * Imperative positioning for the hologram overlay.
 *
 * React renders the glass windows once per state change; this controller moves
 * them every frame with transforms, from the anchors the scene publishes. It
 * never sets React state. Any failure here drops the overlay back to its static
 * CSS layout and is reported asynchronously, so it can never break the room.
 */
import type { AnchorChannel, AssistantAnchors } from '@/lib/studio-anchors'
import {
  COMPACT_QUERY,
  anchorsToViewport,
  canOrbit,
  chatPlacement,
  computeLayout,
  isCompactLayout,
  launchDelay,
  pathPoint,
  threadPath,
  type Box,
  type HoloMode,
  type LayoutInput,
  type LayoutResult,
  type RobotPoints,
  type Size,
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
  x: number
  y: number
  vx: number
  vy: number
  scale: number
  vs: number
  opacity: number
  /** Launch order among the cards that arrived together. */
  order: number
  /** When hits arrived; the launch delay counts from here. */
  arrived: number
  /** When the card starts moving; set at first placement. */
  born: number
  /** When its thread starts drawing on. */
  drawFrom: number
}

interface Thread {
  group: SVGGElement
  glow: SVGPathElement
  core: SVGPathElement
  flow: SVGPathElement
  spark: SVGCircleElement
  state: string
  d: string
}

const STIFFNESS = 150
const DAMPING = 17
const STEP = 1 / 120
const FADE_MS = 220
const DRAW_MS = 520
/** Delay before leaving orbit when anchors vanish, and before entering it. */
const LEAVE_ORBIT_MS = 350
const ENTER_ORBIT_MS = 120

const easeOut = (t: number) => 1 - (1 - t) ** 3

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
  let lastRobot: RobotPoints | null = null
  let frame = 0
  let disposed = false
  let failed = false
  let measureDirty = true
  let view: Viewport = { w: 0, h: 0, compact: false, bottomInset: 0 }
  let hostBox: Box = { x: 0, y: 0, w: 0, h: 0 }
  let chatEl: HTMLElement | null = null
  let chatHeight = 0
  let sheetBox: Box | null = null
  let mode: HoloMode = 'fallback'
  let modeDecided = false
  let pendingMode: { mode: HoloMode; since: number } | null = null
  let lastTime = 0
  let layoutKey = ''
  let lastLayout: LayoutResult | null = null
  const cards = new Map<string, CardMotion>()
  const threads: Thread[] = []
  const written = new Map<string, string>()
  const compactQuery =
    typeof win.matchMedia === 'function' ? win.matchMedia(COMPACT_QUERY) : null

  function setVar(name: string, value: string) {
    if (written.get(name) === value) return
    written.set(name, value)
    stage.style.setProperty(name, value)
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
    cards.forEach((card) => {
      card.el.style.transform = ''
      card.el.style.opacity = ''
    })
    rethrowLater(error)
  }

  function measure() {
    measureDirty = false
    const vv = win.visualViewport
    const bottomInset = vv
      ? Math.max(0, Math.round(win.innerHeight - vv.height - vv.offsetTop))
      : 0
    view = {
      w: win.innerWidth,
      h: win.innerHeight,
      compact: compactQuery
        ? compactQuery.matches
        : isCompactLayout(win.innerWidth, win.innerHeight),
      bottomInset,
    }
    setVar('--kb-inset', `${bottomInset}px`)
    setData('holoCompact', String(view.compact))
    const hostEl = host()
    if (hostEl) {
      const rect = hostEl.getBoundingClientRect()
      hostBox = { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
    } else hostBox = { x: 0, y: 0, w: 0, h: 0 }
    chatEl = stage.querySelector<HTMLElement>('[data-holo-chat]')
    chatHeight = chatEl?.offsetHeight ?? 0
    if (chatEl && view.compact) {
      const rect = chatEl.getBoundingClientRect()
      sheetBox = { x: rect.left, y: rect.top, w: rect.width, h: rect.height }
    } else sheetBox = null
    cards.forEach((card) => {
      card.w = card.el.offsetWidth
      card.h = card.el.offsetHeight
    })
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
        existing.el = el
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
        x: NaN,
        y: NaN,
        vx: 0,
        vy: 0,
        scale: 1,
        vs: 0,
        opacity: 0,
        born,
        drawFrom: born + 60,
      })
      el.style.opacity = '0'
    }
    for (const id of Array.from(cards.keys()))
      if (!seen.has(id)) cards.delete(id)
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
        })
      })
  }

  function decideMode(now: number, robot: RobotPoints | null): HoloMode {
    const sheetTop = sheetBox ? sheetBox.y : view.h
    const desired: HoloMode =
      state.sceneReady && canOrbit(view, robot, sheetTop) ? 'orbit' : 'fallback'
    if (!modeDecided) {
      modeDecided = true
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
      cards.forEach((card) => {
        card.drawFrom = now
      })
    return desired
  }

  function step(now: number) {
    if (measureDirty) measure()
    const dt = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0
    lastTime = now
    const motion = !state.reducedMotion
    const robot = anchorsToViewport(anchors, hostBox)
    if (robot) lastRobot = robot
    mode = decideMode(now, robot)
    setData('holoMode', mode)
    setData('holoLive', 'true')

    const placement = chatPlacement(view, mode, chatHeight)
    if (placement.kind === 'window') {
      setVar('--chat-x', `${placement.x}px`)
      setVar('--chat-y', `${placement.y}px`)
      setVar('--chat-w', `${placement.w}px`)
      setVar('--chat-max-h', `${placement.maxH}px`)
    } else setVar('--chat-max-h', `${placement.maxH}px`)
    const chat: Box | null =
      placement.kind === 'window'
        ? {
            x: placement.x,
            y: placement.y,
            w: placement.w,
            h: Math.min(chatHeight, placement.maxH),
          }
        : sheetBox

    const items = Array.from(cards.values()).sort((a, b) => a.rank - b.rank)
    const expanded = items.findIndex(
      (card) => card.el.dataset.hitKey === state.selectedKey
    )
    const orbitRobot = mode === 'orbit' ? (robot ?? lastRobot) : null
    const input: LayoutInput = {
      view,
      mode,
      robot: orbitRobot,
      chat,
      cards: items.map((card): Size => ({ w: card.w, h: card.h })),
      expanded,
    }
    // Layout is pure, so reuse it while its inputs hold still.
    const key = JSON.stringify(input, (_, v) =>
      typeof v === 'number' ? Math.round(v * 2) / 2 : v
    )
    if (key !== layoutKey || !lastLayout) {
      layoutKey = key
      lastLayout = computeLayout(input)
    }
    const layout = lastLayout
    setVar('--focus-w', `${layout.focus.w}px`)
    setVar('--focus-max-h', `${layout.focus.maxH}px`)

    let busy = false
    const seconds = now / 1000
    items.forEach((card, i) => {
      const box = layout.boxes[i]
      if (!box) return
      const tx = box.x + box.w / 2
      const ty = box.y + box.h / 2
      if (Number.isNaN(card.x)) {
        // First placement: launch from the tray in orbit, else appear in place.
        const origin = motion && layout.origin ? layout.origin : null
        card.x = origin ? origin.x : tx
        card.y = origin ? origin.y : ty
        card.scale = origin ? 0.2 : motion ? 0.96 : 1
        // From the tray, hand off from the robot's fading light shard.
        card.born = card.arrived + launchDelay(card.order, !!origin)
        card.drawFrom = card.born + 60
      }
      if (now < card.born) {
        busy = true
        writeCard(card, 0, 0)
        return
      }
      if (motion) {
        for (let left = dt; left > 1e-6; left -= STEP) {
          const h = Math.min(STEP, left)
          ;[card.x, card.vx] = spring(card.x, card.vx, tx, h)
          ;[card.y, card.vy] = spring(card.y, card.vy, ty, h)
          ;[card.scale, card.vs] = spring(card.scale, card.vs, 1, h)
        }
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
      let fx = 0
      let fy = 0
      if (motion && mode === 'orbit' && i !== expanded) {
        const phase = card.rank * 1.9
        fy = 4 * Math.sin((2 * Math.PI * seconds) / 3.8 + phase)
        fx = 3 * Math.sin((2 * Math.PI * seconds) / 7.3 + phase * 1.3)
        busy = true
      }
      writeCard(card, fx, fy)
    })
    drawThreads(now, items, layout.origin, layout.avoid, expanded, motion)
    if (busy || pendingMode) schedule()
  }

  function writeCard(card: CardMotion, fx: number, fy: number) {
    const x = card.x - card.w / 2 + fx
    const y = card.y - card.h / 2 + fy
    card.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${card.scale.toFixed(4)})`
    card.el.style.opacity = card.opacity >= 1 ? '' : card.opacity.toFixed(3)
  }

  function drawThreads(
    now: number,
    items: CardMotion[],
    origin: { x: number; y: number } | null,
    avoid: Box | null,
    expanded: number,
    motion: boolean
  ) {
    threads.forEach((thread, i) => {
      const card = items[i]
      let next = 'off'
      if (origin && card && now >= card.born) {
        const s = card.scale
        const box = {
          x: card.x - (card.w * s) / 2,
          y: card.y - (card.h * s) / 2,
          w: card.w * s,
          h: card.h * s,
        }
        // Routed around the robot's head and body, never across its face.
        const curve = threadPath(origin, box, avoid)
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
          const offset = (1 - p).toFixed(4)
          thread.core.style.strokeDashoffset = offset
          thread.glow.style.strokeDashoffset = offset
          thread.flow.style.opacity = p >= 1 ? '' : '0'
          if (motion && p >= 1) {
            const u = (now / 1700 + i * 0.27) % 1
            const at = pathPoint(curve.segments, u)
            thread.spark.setAttribute('cx', at.x.toFixed(1))
            thread.spark.setAttribute('cy', at.y.toFixed(1))
            thread.spark.style.opacity = Math.sin(Math.PI * u).toFixed(3)
          } else thread.spark.style.opacity = '0'
          next =
            expanded === -1 ? 'on' : expanded === i ? 'active' : 'dim'
        }
      }
      if (thread.state !== next) {
        thread.state = next
        thread.group.dataset.state = next
      }
    })
  }

  const onResize = () => {
    measureDirty = true
    schedule()
  }
  const resizeObserver =
    typeof win.ResizeObserver === 'function'
      ? new win.ResizeObserver(() => {
          // Runs after layout and before paint, so new sizes land this frame.
          measureDirty = true
          run(() => step(win.performance.now()))
        })
      : null
  win.addEventListener('resize', onResize)
  win.visualViewport?.addEventListener('resize', onResize)
  win.visualViewport?.addEventListener('scroll', onResize)
  compactQuery?.addEventListener?.('change', onResize)
  const unsubscribe =
    channel?.subscribe((next) => {
      anchors = next
      schedule()
    }) ?? (() => {})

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
      if (frame) win.cancelAnimationFrame(frame)
      frame = 0
      unsubscribe()
      resizeObserver?.disconnect()
      win.removeEventListener('resize', onResize)
      win.visualViewport?.removeEventListener('resize', onResize)
      win.visualViewport?.removeEventListener('scroll', onResize)
      compactQuery?.removeEventListener?.('change', onResize)
    },
  }
}
