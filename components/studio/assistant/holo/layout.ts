/**
 * Pure layout maths for the hologram assistant overlay.
 *
 * Every value is in viewport CSS pixels and nothing here touches the DOM, so
 * node tests cover it directly. The stage controller (`stage.ts`) measures the
 * page, calls these functions and writes the results as transforms.
 */
import type { AssistantAnchors } from '@/lib/studio-anchors'
import { ASSISTANT_VIEW, STUDIO_VIEW } from '../../scene/view-config'

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Size {
  readonly w: number
  readonly h: number
}

/** A rectangle by its top-left corner. */
export interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

export type HoloMode = 'orbit' | 'fallback'

export interface Viewport {
  readonly w: number
  readonly h: number
  /** Phone layout: `isCompactLayout` (640 px wide or less, or portrait or near-square). */
  readonly compact: boolean
  /** Space the software keyboard takes at the bottom of the viewport. */
  readonly bottomInset?: number
  /**
   * A short window (`isShortLayout`: at most 480 px tall and not compact). Cards never orbit:
   * they stack as compact cards beside the robot, and the chat spans the height.
   */
  readonly short?: boolean
  /** The root font size in CSS px (16 unless the reader changed it); scales rem-based sizes. */
  readonly rem?: number
}

/** The robot's anchors in viewport pixels. */
export interface RobotPoints {
  readonly head: Point
  readonly tray: Point
  readonly pxPerUnit: number
}

/**
 * The same rule drives the CSS phone layout, `Viewport.compact` and the scene's camera framing.
 * It lives in lib/studio-layout.ts so the scene and the overlay can never disagree.
 */
export {
  COMPACT_QUERY,
  SHORT_QUERY,
  isCompactLayout,
  isShortLayout,
} from '@/lib/studio-layout'
export const LAUNCH_STAGGER_MS = 90
/** Delay before the first orbiting source card opens at the body tip. */
const TIP_LAUNCH_DELAY_MS = 180

/** Delay from the hit arriving to card `order` (0-based) starting its launch. */
export function launchDelay(order: number, fromTip: boolean): number {
  return (fromTip ? TIP_LAUNCH_DELAY_MS : 0) + order * LAUNCH_STAGGER_MS
}
/** Smallest on-screen robot (head to tray) that cards can orbit. */
export const MIN_ROBOT_SPAN = 24
export const PHONE_SHEET_RATIO = 0.55
export const CARD_GAP = 14
export const CHAT_GAP = 24

export const clamp = (value: number, min: number, max: number) =>
  Math.min(Math.max(value, min), Math.max(min, max))

export const centre = (box: Box): Point => ({
  x: box.x + box.w / 2,
  y: box.y + box.h / 2,
})

export function overlaps(a: Box, b: Box, gap = 0): boolean {
  return (
    a.x < b.x + b.w + gap &&
    b.x < a.x + a.w + gap &&
    a.y < b.y + b.h + gap &&
    b.y < a.y + a.h + gap
  )
}

export function edgeMargin(view: Viewport): number {
  return view.compact ? 10 : clamp(Math.round(view.w * 0.025), 16, 40)
}

/** A writable RobotPoints, for a caller that reuses one store every frame. */
export interface RobotStore {
  head: { x: number; y: number }
  tray: { x: number; y: number }
  pxPerUnit: number
}

/** A fresh store, for `anchorsToViewport(anchors, host, out)` and copies. */
export function robotStore(): RobotStore {
  return { head: { x: 0, y: 0 }, tray: { x: 0, y: 0 }, pxPerUnit: 0 }
}

/**
 * Converts host-space anchors to viewport pixels. The host may not yet match
 * the size the scene last rendered at, so positions scale with it. With `out`,
 * writes into it and returns it, so a per-frame caller allocates nothing; `out`
 * is left untouched when the result is null.
 */
export function anchorsToViewport(
  anchors: AssistantAnchors | null,
  host: Box,
  out: RobotStore = robotStore()
): RobotPoints | null {
  if (
    !anchors ||
    !anchors.visible ||
    !(anchors.hostWidth > 0) ||
    !(anchors.hostHeight > 0) ||
    !(host.w > 0) ||
    !(host.h > 0) ||
    !Number.isFinite(anchors.head.x) ||
    !Number.isFinite(anchors.head.y) ||
    !Number.isFinite(anchors.tray.x) ||
    !Number.isFinite(anchors.tray.y) ||
    !Number.isFinite(anchors.pxPerUnit)
  )
    return null
  const sx = host.w / anchors.hostWidth
  const sy = host.h / anchors.hostHeight
  out.head.x = host.x + anchors.head.x * sx
  out.head.y = host.y + anchors.head.y * sy
  out.tray.x = host.x + anchors.tray.x * sx
  out.tray.y = host.y + anchors.tray.y * sy
  out.pxPerUnit = anchors.pxPerUnit * sy
  return out
}

/** On-screen distance from head to tray: the robot's scale for orbits. */
export function robotSpan(robot: RobotPoints): number {
  return Math.hypot(robot.tray.x - robot.head.x, robot.tray.y - robot.head.y)
}

/** The robot's silhouette, which cards keep clear of where they can. */
export function robotBox(robot: RobotPoints): Box {
  const span = robotSpan(robot)
  const top = Math.min(robot.head.y, robot.tray.y) - span * 0.45
  const bottom = Math.max(robot.head.y, robot.tray.y) + span * 0.12
  const cx = (robot.head.x + robot.tray.x) / 2
  return { x: cx - span / 2, y: top, w: span, h: bottom - top }
}

/** Where the chat window sits. Phones use the CSS bottom sheet. */
export type ChatPlacement =
  | {
      readonly kind: 'window'
      readonly x: number
      readonly y: number
      readonly w: number
      readonly maxH: number
    }
  | { readonly kind: 'sheet'; readonly maxH: number }

export function chatPlacement(
  view: Viewport,
  mode: HoloMode,
  chatHeight = 0
): ChatPlacement {
  if (view.compact)
    return { kind: 'sheet', maxH: Math.round(view.h * PHONE_SHEET_RATIO) }
  const m = edgeMargin(view)
  const w = Math.round(
    clamp(view.w * 0.27, 320, Math.min(420, view.w - 2 * m))
  )
  if (view.short) {
    // The full height, top-left, scrolling inside; the same in both modes.
    const bottom = view.h - m - (view.bottomInset ?? 0)
    return {
      kind: 'window',
      x: Math.round(clamp(view.w * 0.06, m, 96)),
      y: m,
      w,
      maxH: Math.max(0, bottom - m),
    }
  }
  if (mode === 'orbit') {
    const y = Math.round(clamp(view.h * 0.13, m, 140))
    return {
      kind: 'window',
      x: Math.round(clamp(view.w * 0.06, m, 96)),
      y,
      w,
      maxH: view.h - y - m,
    }
  }
  // Fixed layout: right of centre, vertically centred, cards to its left.
  const maxH = view.h - 2 * m
  const h = clamp(chatHeight, 0, maxH)
  return {
    kind: 'window',
    x: Math.round(view.w - w - clamp(view.w * 0.08, m, 140)),
    y: Math.round(Math.max(m, (view.h - h) / 2)),
    w,
    maxH,
  }
}

/** Right edge of the orbit-mode chat column, independent of its height. */
export function chatColumnRight(view: Viewport): number {
  const placement = chatPlacement(view, 'orbit')
  return placement.kind === 'window' ? placement.x + placement.w : 0
}

/**
 * Orbit only when the robot is on screen and not under the chat. `sheetTop`
 * is the phone sheet's measured top edge.
 */
export function canOrbit(
  view: Viewport,
  robot: RobotPoints | null,
  sheetTop = view.h
): robot is RobotPoints {
  if (!robot || view.short) return false
  const span = robotSpan(robot)
  if (!(span >= MIN_ROBOT_SPAN)) return false
  const m = edgeMargin(view)
  const inside = (p: Point) =>
    p.x >= m && p.x <= view.w - m && p.y >= m && p.y <= view.h - m
  if (!inside(robot.head) || !inside(robot.tray)) return false
  if (view.compact)
    return Math.max(robot.head.y, robot.tray.y) <= sheetTop - CARD_GAP
  return (
    Math.min(robot.head.x, robot.tray.x) - span * 0.3 >=
    chatColumnRight(view) + CHAT_GAP
  )
}

/** Slot angles in degrees, clockwise from +x (screen y points down). */
const ORBIT_ANGLES: Record<'desktop' | 'compact', readonly number[][]> = {
  desktop: [[], [200], [200, 340], [200, 250, 330], [190, 236, 304, 350]],
  compact: [[], [160], [195, 345], [165, 230, 330], [160, 212, 328, 20]],
}

interface MutableBox {
  x: number
  y: number
  w: number
  h: number
}

function clampInto(box: MutableBox, region: Box) {
  box.x = clamp(box.x, region.x, region.x + region.w - box.w)
  box.y = clamp(box.y, region.y, region.y + region.h - box.h)
}

/** Pushes two boxes apart along their axis of least overlap. */
function separate(a: MutableBox, b: MutableBox, gap: number, order: number) {
  if (!overlaps(a, b, gap)) return
  const ax = a.x + a.w / 2
  const ay = a.y + a.h / 2
  const bx = b.x + b.w / 2
  const by = b.y + b.h / 2
  const ox = (a.w + b.w) / 2 + gap - Math.abs(bx - ax)
  const oy = (a.h + b.h) / 2 + gap - Math.abs(by - ay)
  if (ox < oy) {
    const sign = bx === ax ? (order % 2 ? 1 : -1) : Math.sign(bx - ax)
    a.x -= (sign * ox) / 2
    b.x += (sign * ox) / 2
  } else {
    const sign = by === ay ? (order % 2 ? 1 : -1) : Math.sign(by - ay)
    a.y -= (sign * oy) / 2
    b.y += (sign * oy) / 2
  }
}

/** Pushes a box out of a fixed obstacle along the axis of least overlap. */
function pushOut(box: MutableBox, obstacle: Box, gap: number) {
  if (!overlaps(box, obstacle, gap)) return
  const left = box.x + box.w + gap - obstacle.x
  const right = obstacle.x + obstacle.w + gap - box.x
  const up = box.y + box.h + gap - obstacle.y
  const down = obstacle.y + obstacle.h + gap - box.y
  const least = Math.min(left, right, up, down)
  if (least === left) box.x -= left
  else if (least === right) box.x += right
  else if (least === up) box.y -= up
  else box.y += down
}

/**
 * Relaxes boxes so they stay inside `region` (hard) and clear of each other
 * and of `obstacles` (soft). Deterministic: a fixed iteration count and fixed
 * tie-breaks. When space runs out the region still wins, so boxes may overlap.
 */
export function resolveCollisions(
  boxes: readonly Box[],
  region: Box,
  obstacles: readonly Box[] = [],
  gap = CARD_GAP
): Box[] {
  const work: MutableBox[] = boxes.map((box) => ({ ...box }))
  work.forEach((box) => clampInto(box, region))
  for (let iteration = 0; iteration < 24; iteration++) {
    for (let i = 0; i < work.length; i++)
      for (let j = i + 1; j < work.length; j++)
        separate(work[i], work[j], gap, i + j)
    for (const box of work)
      for (const obstacle of obstacles) pushOut(box, obstacle, gap)
    work.forEach((box) => clampInto(box, region))
  }
  return work.map((box) => ({ x: box.x, y: box.y, w: box.w, h: box.h }))
}

/** Area of the intersection of two boxes, each grown by `gap`. */
export function overlapArea(a: Box, b: Box, gap = 0): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + gap
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + gap
  return w > 0 && h > 0 ? w * h : 0
}

const REPAIR_STEP = 12

/**
 * Relaxation can run out of room: then it gives up on clearance and lets
 * boxes overlap. This pass guarantees that cards never overlap each other or
 * a `hard` box (the open passage) whenever any free spot exists. Each box that
 * still collides, or covers a `soft` box (the robot), moves to the free grid
 * spot nearest its target, preferring spots clear of the soft boxes. Deterministic: a fixed grid
 * anchored to the region and fixed tie-breaks.
 */
export function repairOverlaps(
  boxes: readonly Box[],
  targets: readonly Box[],
  region: Box,
  hard: readonly Box[] = [],
  soft: readonly Box[] = [],
  gap = CARD_GAP
): Box[] {
  const placed: Box[] = []
  const result: Box[] = []
  boxes.forEach((box, i) => {
    const blockers = hard.concat(placed)
    const clear = (candidate: Box) =>
      blockers.every((other) => !overlaps(candidate, other, gap))
    let best: Box = box
    if (!clear(box) || soft.some((other) => overlaps(box, other))) {
      const target = targets[i] ?? box
      let bestCost = Infinity
      const maxX = region.x + region.w - box.w
      const maxY = region.y + region.h - box.h
      for (let y = region.y; y <= maxY + 0.5; y += REPAIR_STEP) {
        for (let x = region.x; x <= maxX + 0.5; x += REPAIR_STEP) {
          const candidate = {
            x: Math.min(x, maxX),
            y: Math.min(y, maxY),
            w: box.w,
            h: box.h,
          }
          let hardArea = 0
          for (const other of blockers)
            hardArea += overlapArea(candidate, other, gap)
          let softArea = 0
          for (const other of soft) softArea += overlapArea(candidate, other)
          const cost =
            hardArea * 1000 +
            softArea * 2 +
            Math.hypot(candidate.x - target.x, candidate.y - target.y)
          if (cost < bestCost) {
            bestCost = cost
            best = candidate
          }
        }
      }
    }
    placed.push(best)
    result.push(best)
  })
  return result
}

export interface LayoutInput {
  readonly view: Viewport
  readonly mode: HoloMode
  /** Required in orbit mode. */
  readonly robot: RobotPoints | null
  /** The chat window or phone sheet as measured. */
  readonly chat: Box | null
  /** Measured size of each card, in rank order. */
  readonly cards: readonly Size[]
  /** Index of the expanded card, or -1. Its size is the expanded size. */
  readonly expanded: number
  /** A written answer keeps its citation buttons reachable while reading a passage. */
  readonly keepChatVisible?: boolean
  readonly generationEnabled?: boolean
}

export interface LayoutResult {
  readonly mode: HoloMode
  /** One box per card, in rank order. The expanded card gets the focus box. */
  readonly boxes: readonly Box[]
  /** Where threads and launches start; null in the fixed layout. */
  readonly origin: Point | null
  /** The robot's head and body, which threads route around; null when fixed. */
  readonly avoid: Box | null
  /** Width and height cap for the expanded card. */
  readonly focus: Readonly<PassageSize>
  /** Card width the layout chose (short windows only); null keeps the stylesheet's width. */
  readonly cardW: number | null
  /**
   * Lines a card heading may take. Two everywhere but a short window, where the stack keeps
   * one line unless two-line headings still fit (shortHeadingLines).
   */
  readonly headingLines: 1 | 2
}

/** The region cards may use: inside the margins and clear of the chat. */
export function cardRegion(
  view: Viewport,
  chat: Box | null,
  mode: HoloMode
): Box {
  const m = edgeMargin(view)
  const bottom = view.h - m - (view.bottomInset ?? 0)
  if (view.compact) {
    const sheetTop = chat ? chat.y : bottom
    return {
      x: m,
      y: m,
      w: view.w - 2 * m,
      h: Math.max(0, sheetTop - CARD_GAP - m),
    }
  }
  if (mode === 'orbit') {
    const left = chat ? chat.x + chat.w + CHAT_GAP : m
    return { x: left, y: m, w: Math.max(0, view.w - m - left), h: bottom - m }
  }
  const right = chat ? chat.x - CHAT_GAP : view.w - m
  return { x: m, y: m, w: Math.max(0, right - m), h: bottom - m }
}

/** Narrowest expanded card on desktop. */
const MIN_FOCUS_W = 280

interface PassageSize { w: number; maxH: number; belowHead?: boolean }

function desktopFocusWidth(regionWidth: number, cap = Math.min(440, regionWidth)) {
  return Math.floor(clamp(regionWidth * 0.9, MIN_FOCUS_W, cap))
}

/** Free width beside the robot, on its roomier side, within `region`. */
function roomBesideRobot(region: Box, robot: RobotPoints): number {
  const body = robotBox(robot)
  const left = body.x - CHAT_GAP - region.x
  const right = region.x + region.w - (body.x + body.w + CHAT_GAP)
  return Math.floor(Math.max(left, right))
}

/**
 * Width and height cap of the expanded (selected) card. In orbit it narrows
 * to fit beside the robot rather than cover it, down to `MIN_FOCUS_W`.
 */
export function focusSize(
  view: Viewport,
  region: Box,
  robot: RobotPoints | null = null
): PassageSize {
  if (view.compact) {
    const m = edgeMargin(view)
    return {
      w: view.w - 2 * m,
      maxH: Math.round(view.h * PHONE_SHEET_RATIO),
    }
  }
  let cap = Math.min(440, region.w)
  if (robot) {
    const room = roomBesideRobot(region, robot)
    if (room >= MIN_FOCUS_W) cap = Math.min(cap, room)
  }
  return {
    w: desktopFocusWidth(region.w, cap),
    maxH: Math.round(Math.max(200, region.h)),
  }
}

function orbitTargets(
  view: Viewport,
  cards: readonly Size[],
  robot: RobotPoints
): Box[] {
  const span = robotSpan(robot)
  const c = {
    x: robot.head.x + (robot.tray.x - robot.head.x) * 0.4,
    y: robot.head.y + (robot.tray.y - robot.head.y) * 0.4,
  }
  const angles =
    ORBIT_ANGLES[view.compact ? 'compact' : 'desktop'][cards.length] ?? []
  const widest = Math.max(0, ...cards.map((card) => card.w))
  const tallest = Math.max(0, ...cards.map((card) => card.h))
  const rx = Math.max(
    span * (view.compact ? 1.0 : 1.25),
    span * 0.5 + widest / 2 + CARD_GAP
  )
  const ry = Math.max(span * 0.85, span * 0.45 + tallest / 2)
  return cards.map((card, i) => {
    const angle = ((angles[i] ?? 0) * Math.PI) / 180
    return {
      x: c.x + Math.cos(angle) * rx - card.w / 2,
      y: c.y + Math.sin(angle) * ry - card.h / 2,
      w: card.w,
      h: card.h,
    }
  })
}

function fallbackTargets(
  view: Viewport,
  cards: readonly Size[],
  region: Box
): Box[] {
  const count = cards.length
  if (!count) return []
  const w = Math.max(...cards.map((card) => card.w))
  const h = Math.max(...cards.map((card) => card.h))
  const twoColumns = count > 2 && region.w >= 2 * w + CARD_GAP
  const columns = view.compact ? Math.min(2, count) : twoColumns ? 2 : 1
  const rows = Math.ceil(count / columns)
  const gridW = columns * w + (columns - 1) * CARD_GAP
  const gridH = rows * h + (rows - 1) * CARD_GAP
  // Phones stack the grid just above the sheet; desktop centres it beside the chat.
  const x0 = view.compact
    ? region.x + (region.w - gridW) / 2
    : region.x + region.w - gridW
  const y0 = view.compact
    ? region.y + region.h - gridH
    : region.y + (region.h - gridH) / 2
  return cards.map((card, i) => ({
    x: x0 + (i % columns) * (w + CARD_GAP) + (w - card.w) / 2,
    y: y0 + Math.floor(i / columns) * (h + CARD_GAP),
    w: card.w,
    h: card.h,
  }))
}

/** Box for the expanded card: beside the robot, over the grid, or the sheet. */
function focusBox(
  view: Viewport,
  region: Box,
  size: Size,
  robot: RobotPoints | null,
  keepChatVisible = false
): Box {
  const m = edgeMargin(view)
  if (view.compact) {
    const bottom = keepChatVisible ? region.y + region.h : view.h - m - (view.bottomInset ?? 0)
    return { x: m, y: Math.max(m, bottom - size.h), w: size.w, h: size.h }
  }
  let x = region.x + region.w - size.w
  let cy = region.y + region.h / 2
  if (robot) {
    const body = robotBox(robot)
    const leftRoom = body.x - CHAT_GAP - region.x
    const rightRoom = region.x + region.w - (body.x + body.w + CHAT_GAP)
    if (leftRoom >= size.w) x = body.x - CHAT_GAP - size.w
    else if (rightRoom >= size.w) x = body.x + body.w + CHAT_GAP
    else x = region.x
    cy = body.y + body.h * 0.45
  }
  const box = { x, y: cy - size.h / 2, w: size.w, h: size.h }
  clampInto(box, region)
  return box
}

const PASSAGE_GAP = 16

/** The orbit with the sources pose at rest. Measurements on the settled rig give
 * a 0.01235 scene-unit rise of the visor from the authored focus and a 0.53822
 * vertical visor-to-tray span. Both lie on the focus axis to within one CSS pixel
 * at the measured desktop sizes. Project lengths with the current off-axis lens. */
export function desktopRestRobot(view: Viewport): RobotPoints {
  const { headX, headY, fov } = ASSISTANT_VIEW.desktop
  const [x, y, z] = ASSISTANT_VIEW.focus
  const eye = STUDIO_VIEW.eye
  const range = Math.hypot(x - eye[0], y - eye[1], z - eye[2])
  const focal = view.h / (2 * Math.tan(fov * Math.PI / 360))
  const pxPerUnit = Math.hypot(focal, view.w * (headX - 0.5), view.h * (headY - 0.5)) / range
  const head = { x: view.w * headX, y: view.h * headY - 0.01235 * pxPerUnit }
  return { head, tray: { x: head.x, y: head.y + 0.53822 * pxPerUnit }, pxPerUnit }
}

// Union of the projected head and face through the presenting beat, relative to
// the desktop camera's fixed focus. Lens scale is proportional to viewport height.
// The browser verifier measures mesh vertices independently of these outward bounds.
export function desktopHead(view: Viewport): Box {
  const x = view.w * ASSISTANT_VIEW.desktop.headX
  const y = view.h * ASSISTANT_VIEW.desktop.headY
  // The card spring rounds its transform after targeting this edge.
  const left = Math.floor(x - view.h * 0.080) - 1
  const right = Math.ceil(x + view.h * 0.081) + 1
  const top = Math.floor(y - view.h * 0.105)
  const bottom = Math.ceil(y + view.h * 0.060 + 0.5)
  return { x: left, y: top, w: right - left, h: bottom - top }
}

/** Outward bounds of the presenting torso and both mittens in the same camera frame.
 * The bottom of the projected tip light is a separate landmark for the badge row. */
export function desktopBody(view: Viewport) {
  const x = view.w * ASSISTANT_VIEW.desktop.headX
  const y = view.h * ASSISTANT_VIEW.desktop.headY
  const left = Math.floor(x - view.h * 0.086), right = Math.ceil(x + view.h * 0.092)
  const top = Math.floor(y + view.h * 0.049), bottom = Math.ceil(y + view.h * 0.165)
  return { x: left, y: top, w: right - left, h: bottom - top, glowBottom: Math.ceil(y + view.h * 0.210) }
}

/** Tallest desktop card face (two title lines and a section), its actions,
 * borders and padding, plus four 1.5rem lines of readable passage. */
function minimumReadingHeight(view: Viewport, width: number) {
  const rem = view.rem ?? 16
  const faceRem = 1.85 + 2 + 2 * 1.3 + 0.6875 * 1.5 + 2 * 0.3
  const passageRem = 0.95 + 0.8 + 0.85 + 4 * 1.5
  const actionHeight = Math.max(44, 1.5 * rem + 2)
  // In a narrow passage the two actions wrap with a half-rem row gap.
  const actions = width < 24 * rem ? 2 * actionHeight + 0.5 * rem : actionHeight
  return Math.ceil(3 + actions + (faceRem + passageRem) * rem)
}

/** Can the largest open passage fit in orbit? Never depends on its content
 * or the head's instantaneous pose. The stage caches this decision per viewport. */
export function writtenOrbitFits(view: Viewport): boolean {
  const head = desktopHead(view)
  const panelRight = chatColumnRight(view)
  const leftRoom = head.x - panelRight - 2 * PASSAGE_GAP
  const rightRoom = view.w - head.x - head.w - 2 * PASSAGE_GAP
  const below = view.h - head.y - head.h - 2 * PASSAGE_GAP - 1
  const belowWidth = view.w - panelRight - 2 * PASSAGE_GAP
  const regionWidth = view.w - edgeMargin(view) - panelRight - CHAT_GAP
  const width = desktopFocusWidth(regionWidth)
  return Math.max(leftRoom, rightRoom) >= MIN_FOCUS_W ||
    (belowWidth >= width && below >= minimumReadingHeight(view, width))
}

function writtenPassageBox(view: Viewport, region: Box, size: Size, robot: RobotPoints, focus: PassageSize): Box {
  // The DOM width still belongs to the previous frame until ResizeObserver runs.
  const current = focusBox(view, region, { w: focus.w, h: size.h }, robot)
  const head = desktopHead(view)
  if (!overlaps(current, head, PASSAGE_GAP)) return current

  const leftEdge = chatColumnRight(view) + PASSAGE_GAP
  const rightEdge = view.w - PASSAGE_GAP
  const near = head.x - PASSAGE_GAP
  const far = head.x + head.w + PASSAGE_GAP
  const left = current.x + current.w / 2 < head.x + head.w / 2
  const currentRoom = left ? near - leftEdge : rightEdge - far
  if (currentRoom >= MIN_FOCUS_W) {
    // Keep the outer edge where possible. Move it towards the scene edge only
    // as far as needed to keep a 280px reading width.
    const width = Math.min(current.w, Math.max(MIN_FOCUS_W,
      Math.floor(left ? near - current.x : current.x + current.w - far)))
    focus.w = Math.min(width, Math.floor(currentRoom))
    return { ...current, x: left ? near - focus.w : far, w: focus.w }
  }
  if ((left ? rightEdge - far : near - leftEdge) >= MIN_FOCUS_W) {
    focus.w = MIN_FOCUS_W
    return { ...current, x: left ? far : near - focus.w, w: focus.w }
  }

  const y = head.y + head.h + PASSAGE_GAP
  // CSS caps only a passage whose natural height exceeds the space below.
  focus.belowHead = true
  focus.maxH = view.h - PASSAGE_GAP - y - 1
  return { ...current, y, h: Math.min(size.h, focus.maxH) }
}

/** The whole overlay layout for one frame. */
/**
 * The robot as drawn, as boxes in units of its head-to-tray span, measured on the phone Ask
 * capture (390 x 844, span 140 px; after-phone-ask-robot-crop). `dy` runs from the head anchor
 * down; `half` is the half-width either side of the head-to-tray line, rounded up to the wider
 * side because the presenting pose turns the robot slightly. The visor is a circle, so it is
 * sliced into bands that follow its outline instead of one box that would block its corners.
 */
const SILHOUETTE: readonly { readonly dy: [number, number]; readonly half: number }[] = [
  { dy: [-0.62, -0.36], half: 0.17 }, // antenna, leaning right
  ...[-0.36, -0.27, -0.18, -0.09, 0, 0.09, 0.18, 0.27].map((top) => {
    // Visor: radius 0.37. Each band takes the circle's width at its wider edge.
    const near = Math.min(Math.abs(top), Math.abs(top + 0.09))
    return {
      dy: [top, top + 0.09] as [number, number],
      half: Math.sqrt(Math.max(0, 0.37 * 0.37 - near * near)),
    }
  }),
  { dy: [0.36, 0.49], half: 0.18 }, // collar and body
  { dy: [0.49, 0.71], half: 0.43 }, // arms and mittens
  { dy: [0.71, 0.88], half: 0.24 }, // body tip and the projector glow
  { dy: [0.88, 1.14], half: 0.37 }, // tray rim
]

/** The robot's silhouette in viewport pixels, as boxes (see SILHOUETTE). */
export function robotSilhouette(robot: RobotPoints): Box[] {
  const span = robotSpan(robot)
  const dir = { x: robot.tray.x - robot.head.x, y: robot.tray.y - robot.head.y }
  return SILHOUETTE.map(({ dy, half }) => {
    const mid = (dy[0] + dy[1]) / 2
    const cx = robot.head.x + dir.x * mid
    const top = robot.head.y + dir.y * dy[0]
    const bottom = robot.head.y + dir.y * dy[1]
    return {
      x: cx - half * span,
      y: Math.min(top, bottom),
      w: 2 * half * span,
      h: Math.abs(bottom - top),
    }
  })
}

/** Clearance between a phone card and the robot: covers the cards' drift (3 px and 4 px). */
export const COMPACT_ROBOT_GAP = 8
/** Narrowest a phone card may get before the layout lets it overlap the robot. */
export const COMPACT_CARD_MIN_W = 100

/** Widest phone card: the stylesheet's `min(9.5rem, (100vw - 34px) / 2)`. */
function compactCardMaxW(view: Viewport) {
  return Math.floor(Math.min(152, (view.w - 34) / 2))
}

/**
 * Stacks one column of cards into the free spans of `[lo, hi]`, top to bottom, each group
 * centred on `cy` where its span allows. Returns the tops, or null when they do not fit.
 */
function packColumn(
  heights: number[],
  spans: [number, number][],
  cy: number
): number[] | null {
  const tops: number[] = []
  let s = 0
  let i = 0
  while (i < heights.length) {
    if (s >= spans.length) return null
    const [lo, hi] = spans[s]
    // As many of the remaining cards as fit in this span.
    let total = 0
    let j = i
    while (j < heights.length) {
      const next = total + (j > i ? CARD_GAP : 0) + heights[j]
      if (next > hi - lo) break
      total = next
      j++
    }
    if (j === i) {
      s++
      continue
    }
    let y = clamp(cy - total / 2, lo, hi - total)
    for (let k = i; k < j; k++) {
      tops.push(y)
      y += heights[k] + CARD_GAP
    }
    i = j
    s++
  }
  return tops
}

/** The parts of `[lo, hi]` that no blocked interval covers, in order. */
function freeSpans(lo: number, hi: number, blocked: [number, number][]) {
  const spans: [number, number][] = []
  let y = lo
  for (const [a, b] of blocked.slice().sort((p, q) => p[0] - q[0])) {
    if (a > y) spans.push([y, Math.min(a, hi)])
    y = Math.max(y, b)
    if (y >= hi) break
  }
  if (y < hi) spans.push([y, hi])
  return spans.filter(([a, b]) => b > a)
}

/**
 * Phone orbit. Cards stand in two columns, ranks alternating left and right, each column
 * hugging the robot as closely as its silhouette allows, so none covers its head, mittens,
 * body or tray. The sheet below keeps its height: when the columns cannot fit beside the
 * robot at full width, every card narrows together (one --card-w) until they do, down to
 * COMPACT_CARD_MIN_W. The expanded card takes the sheet's place and the others keep theirs.
 */
function compactOrbit(
  input: LayoutInput,
  robot: RobotPoints,
  region: Box,
  focus: { w: number; maxH: number }
): LayoutResult {
  const { view, cards, expanded } = input
  const parts = robotSilhouette(robot)
  const g = COMPACT_ROBOT_GAP
  const widest = parts.reduce(
    (edge, p) => ({ l: Math.min(edge.l, p.x), r: Math.max(edge.r, p.x + p.w) }),
    { l: Infinity, r: -Infinity }
  )
  const cy = (robot.head.y + robot.tray.y) / 2
  const columns = [0, 1].map((side) => {
    const ranks: number[] = []
    for (let i = side; i < cards.length; i += 2) if (i !== expanded) ranks.push(i)
    return ranks
  })
  const place = (w: number, strict: boolean) => {
    const boxes: (Box | null)[] = cards.map(() => null)
    for (const side of [0, 1]) {
      const ranks = columns[side]
      if (!ranks.length) continue
      // Hug the robot's widest part, inside the screen.
      const x =
        side === 0
          ? Math.max(region.x, widest.l - g - w)
          : Math.min(region.x + region.w - w, widest.r + g)
      const blocked: [number, number][] = strict
        ? parts
            .filter((p) => p.x < x + w + g && p.x + p.w > x - g)
            .map((p) => [p.y - g, p.y + p.h + g])
        : []
      const heights = ranks.map((i) => cards[i].h)
      const spans = freeSpans(region.y, region.y + region.h, blocked)
      let tops = packColumn(heights, spans, cy)
      if (!tops) {
        if (strict) return null
        // Nothing fits: centre the column and keep it on screen.
        tops = packColumn(heights, [[region.y, Infinity]], cy)!
      }
      ranks.forEach((i, k) => {
        boxes[i] = { x, y: tops![k], w, h: cards[i].h }
      })
    }
    return boxes
  }
  const maxW = compactCardMaxW(view)
  let w = maxW
  let boxes: (Box | null)[] | null = null
  for (; w >= COMPACT_CARD_MIN_W && !boxes; w -= 2) boxes = place(w, true)
  if (boxes) w += 2
  else {
    w = Math.min(maxW, COMPACT_CARD_MIN_W)
    boxes = place(w, false)!
  }
  const out: Box[] = boxes.map((box, i) => box ?? { x: region.x, y: region.y, w, h: cards[i].h })
  if (expanded >= 0 && expanded < cards.length)
    out[expanded] = focusBox(view, region, cards[expanded], robot, input.keepChatVisible)
  return {
    mode: 'orbit',
    boxes: out,
    origin: threadOrigin(robot),
    avoid: robotBody(robot),
    focus,
    cardW: w,
    headingLines: 2,
  }
}

/** Narrowest and widest compact card in a short window. */
export const SHORT_CARD_MIN_W = 140
export const SHORT_CARD_MAX_W = 260
/** Gap between stacked compact cards. */
export const SHORT_CARD_GAP = 8

/** Least height of a card's face in px: the touch target the stylesheet gives every card. */
export const CARD_FACE_MIN_H = 44

/**
 * Height of a collapsed short-window card whose heading takes `lines` lines, from the
 * stylesheet's short block: a 1px border top and bottom around a face of 0.45rem of padding top
 * and bottom and one row holding the 1.25rem numeral (line-height 1) beside the 0.875rem
 * heading (line-height 1.3), and never less than CARD_FACE_MIN_H. A test keeps these numbers
 * in step with the stylesheet.
 */
export function shortCardHeight(lines: 1 | 2, rem = 16): number {
  const face = rem * (2 * 0.45 + Math.max(1.25, lines * 0.875 * 1.3))
  return Math.ceil(2 + Math.max(CARD_FACE_MIN_H, face))
}

/**
 * Lines a heading may take in a short window's stack of `count` collapsed cards within
 * `height` px: two when the whole stack still fits with every heading on two lines, otherwise
 * one. The rule uses that worst case, so whether a heading actually wraps never feeds back
 * into the decision.
 */
export function shortHeadingLines(height: number, count: number, rem = 16): 1 | 2 {
  const cards = Math.max(0, count)
  const stack =
    cards * shortCardHeight(2, rem) + Math.max(0, cards - 1) * SHORT_CARD_GAP
  return stack <= height ? 2 : 1
}

/**
 * Short windows: one column of compact cards on the roomier side of the robot (between the
 * chat and the robot, or between the robot and the right edge), vertically centred. The
 * column is too narrow and too short to read a passage in, so the expanded card takes the
 * chat's place (the chat hides while a passage is open), as it takes the sheet's place on a
 * phone, and the others close ranks in the column.
 */
function shortLayout(input: LayoutInput): LayoutResult {
  const { view, chat, cards, expanded, robot } = input
  const m = edgeMargin(view)
  const top = m
  const bottom = view.h - m - (view.bottomInset ?? 0)
  const left = chat ? chat.x + chat.w + CHAT_GAP : m
  const right = view.w - m
  // [start, end] of the free band the column may use.
  let band: [number, number] = [left, right]
  if (robot && robotSpan(robot) > 0) {
    const body = robotBox(robot)
    const before: [number, number] = [left, body.x - CARD_GAP]
    const after: [number, number] = [body.x + body.w + CARD_GAP, right]
    band = before[1] - before[0] >= after[1] - after[0] ? before : after
  }
  const room = Math.max(0, band[1] - band[0])
  const w = Math.floor(Math.min(SHORT_CARD_MAX_W, Math.max(room, SHORT_CARD_MIN_W)))
  // Against the outer side of the band: beside the chat, or at the right edge.
  const x = band[0] === left ? band[0] : band[1] - w
  const height = Math.max(0, bottom - top)
  const n = cards.length
  const open = expanded >= 0 && expanded < n
  // The chat's place: a short window is never compact, so this is a window, not a sheet.
  const place = chatPlacement(view, 'fallback')
  const seat =
    place.kind === 'window'
      ? { x: place.x, y: place.y, w: place.w, maxH: place.maxH }
      : { x, y: top, w, maxH: height }
  if (input.keepChatVisible && chat) {
    seat.x = left
    seat.w = Math.max(0, Math.min(seat.w, right - left))
  }
  const stacked = open ? n - 1 : n
  let total = Math.max(0, stacked - 1) * SHORT_CARD_GAP
  for (let i = 0; i < n; i++) if (i !== expanded) total += cards[i].h
  let y = top + Math.max(0, (height - total) / 2)
  const boxes: Box[] = cards.map((card, i) => {
    if (open && i === expanded)
      return { x: seat.x, y: seat.y, w: seat.w, h: Math.min(card.h, seat.maxH) }
    const box = { x, y, w, h: card.h }
    y += card.h + SHORT_CARD_GAP
    return box
  })
  return {
    mode: 'fallback',
    boxes,
    origin: null,
    avoid: null,
    focus: { w: seat.w, maxH: seat.maxH },
    cardW: w,
    headingLines: shortHeadingLines(height, stacked, view.rem),
  }
}

export function computeLayout(input: LayoutInput): LayoutResult {
  if (input.view.short) return shortLayout(input)
  const { view, chat, cards, expanded } = input
  const robot =
    input.mode === 'orbit' && input.robot !== null ? input.robot : null
  const mode: HoloMode = robot ? 'orbit' : 'fallback'
  const region = cardRegion(view, chat, mode)
  const focus = focusSize(view, region, robot)
  if (view.compact && input.keepChatVisible) focus.maxH = Math.min(focus.maxH, region.h)
  // Slots use the collapsed size, so expanding a card does not reshuffle
  // the others; they only move out of the expanded card's way.
  const collapsedSize =
    cards.find((_, i) => i !== expanded) ?? cards[expanded] ?? { w: 0, h: 0 }
  const slotCards = cards.map((card, i) =>
    i === expanded ? collapsedSize : card
  )
  if (robot && view.compact)
    return compactOrbit(input, robot, region, focus)
  const targets = robot
    ? orbitTargets(view, slotCards, robot)
    : fallbackTargets(view, slotCards, region)
  const soft: Box[] = robot ? [robotBox(robot)] : []
  let focusTarget: Box | null = null
  if (expanded >= 0 && expanded < cards.length) {
    if (robot && !view.compact && input.generationEnabled) {
      focusTarget = writtenPassageBox(view, region, cards[expanded], robot, focus)
    } else {
      focusTarget = focusBox(view, region, cards[expanded], robot, input.keepChatVisible)
    }
  }
  const hard: Box[] = focusTarget ? [focusTarget] : []
  const others = targets.filter((_, i) => i !== expanded)
  const placed = repairOverlaps(
    resolveCollisions(others, region, soft.concat(hard)),
    others,
    region,
    hard,
    soft
  )
  const boxes: Box[] = []
  for (let i = 0, k = 0; i < cards.length; i++)
    boxes.push(i === expanded && focusTarget ? focusTarget : placed[k++])
  return {
    mode,
    boxes,
    origin: robot ? threadOrigin(robot) : null,
    avoid: robot ? robotBody(robot) : null,
    focus,
    cardW: null,
    headingLines: 2,
  }
}

/** The point of `box` nearest to `from`, or null when `from` is inside it. */
export function nearestEdgePoint(box: Box, from: Point): Point | null {
  const x = clamp(from.x, box.x, box.x + box.w)
  const y = clamp(from.y, box.y, box.y + box.h)
  if (x === from.x && y === from.y) return null
  return { x, y }
}

export type Cubic = readonly [Point, Point, Point, Point]

/**
 * A light thread from the body tip to a card: it rises from the tip, then bends
 * toward the card's nearest edge. Returns SVG path data and the control
 * points, for placing a travelling particle.
 */
export function threadCurve(from: Point, to: Point): { d: string; points: Cubic } {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const lift = Math.max(40, Math.abs(dy) * 0.55, Math.abs(dx) * 0.25)
  const c1 = { x: from.x + dx * 0.12, y: from.y - lift }
  const c2 = { x: from.x + dx * 0.62, y: to.y + dy * 0.05 }
  const f = (n: number) => Math.round(n * 10) / 10
  return {
    d: `M${f(from.x)} ${f(from.y)}C${f(c1.x)} ${f(c1.y)} ${f(c2.x)} ${f(c2.y)} ${f(to.x)} ${f(to.y)}`,
    points: [from, c1, c2, to],
  }
}

/** The body tip is just above 84% of the way from the visor centre to the retained tray anchor. */
const TIP_SHARE = 0.84
/** Threads turn up below the mittens, 28% of the robot's span above the anchor. */
const BODY_CLEAR_ABOVE_TRAY = 0.28

/** Each solved layout owns its origin. The live stage supplies a reusable point for each frame. */
export function threadOrigin(robot: RobotPoints, out = { x: 0, y: 0 }): Point {
  out.x = robot.head.x + (robot.tray.x - robot.head.x) * TIP_SHARE
  out.y = robot.head.y + (robot.tray.y - robot.head.y) * TIP_SHARE
  return out
}
/** Clearance kept between a detouring thread and the robot's silhouette. */
export const THREAD_PAD = 8

/**
 * The robot's head and body on screen, above the tray: the region light
 * threads must never cross, or they draw over its face and read as cross-eyed.
 */
export function robotBody(robot: RobotPoints): Box {
  const box = robotBox(robot)
  const bottom = robot.tray.y - robotSpan(robot) * BODY_CLEAR_ABOVE_TRAY
  return {
    x: box.x - THREAD_PAD,
    y: box.y,
    w: box.w + 2 * THREAD_PAD,
    h: Math.max(0, bottom - box.y),
  }
}

/** True when the curve passes strictly inside `box`. */
export function cubicCrosses(points: Cubic, box: Box, samples = 48): boolean {
  for (let i = 0; i <= samples; i++) {
    const p = cubicPoint(points, i / samples)
    if (
      p.x > box.x &&
      p.x < box.x + box.w &&
      p.y > box.y &&
      p.y < box.y + box.h
    )
      return true
  }
  return false
}

export interface ThreadPath {
  readonly d: string
  /** One or more cubic segments, end to end, from the tip to the card. */
  readonly segments: readonly Cubic[]
}

const round1 = (n: number) => Math.round(n * 10) / 10

function pathData(segments: readonly Cubic[]): string {
  const p = (q: Point) => `${round1(q.x)} ${round1(q.y)}`
  return (
    `M${p(segments[0][0])}` +
    segments.map((s) => `C${p(s[1])} ${p(s[2])} ${p(s[3])}`).join('')
  )
}

/**
 * A light thread from the tip to `card`. Where the direct curve
 * (`threadCurve`) would cross the robot's `body`, the thread instead runs out
 * below the mittens to the body's side, climbs past the silhouette and then
 * meets the card. Returns null when `from` is inside the card.
 */
export function threadPath(
  from: Point,
  card: Box,
  body: Box | null
): ThreadPath | null {
  const end = nearestEdgePoint(card, from)
  if (!end) return null
  const direct = threadCurve(from, end).points
  if (!body || body.h <= 0 || !cubicCrosses(direct, body))
    return { d: pathData([direct]), segments: [direct] }
  const bottom = body.y + body.h
  if (end.y >= bottom) {
    // The card sits level with or below the mittens: stay low and flat.
    const dx = end.x - from.x
    const flat: Cubic = [
      from,
      { x: from.x + dx * 0.5, y: from.y },
      { x: end.x - dx * 0.3, y: end.y },
      end,
    ]
    return { d: pathData([flat]), segments: [flat] }
  }
  const side = centre(card).x < body.x + body.w / 2 ? -1 : 1
  // One pixel outside the body, so the vertical climb never grazes its edge.
  const corner = { x: side < 0 ? body.x - 1 : body.x + body.w + 1, y: bottom }
  const to = nearestEdgePoint(card, corner) ?? end
  // Out below the mittens, arriving at the corner heading straight up.
  const rim: Cubic = [
    from,
    { x: from.x + (corner.x - from.x) * 0.55, y: from.y },
    { x: corner.x, y: from.y },
    corner,
  ]
  // Up the robot's side, then into the card. Bending inward late keeps the
  // climb clear of the silhouette when the card overhangs the robot.
  const rise = corner.y - to.y
  const outward = (to.x - corner.x) * side >= 0
  const climb: Cubic = [
    corner,
    { x: corner.x, y: corner.y - rise * 0.5 },
    {
      x: corner.x + (to.x - corner.x) * (outward ? 0.6 : 0.1),
      y: to.y + rise * (outward ? 0.25 : 0.1),
    },
    to,
  ]
  return { d: pathData([rim, climb]), segments: [rim, climb] }
}

/** Point at `u` (0..1) along a path of cubics, weighted by rough length. */
export function pathPoint(segments: readonly Cubic[], u: number): Point {
  const lengths = segments.map((s) =>
    s
      .slice(1)
      .reduce((sum, p, i) => sum + Math.hypot(p.x - s[i].x, p.y - s[i].y), 0)
  )
  const total = lengths.reduce((a, b) => a + b, 0)
  if (!(total > 0)) return segments[0][0]
  let left = clamp(u, 0, 1) * total
  for (let i = 0; i < segments.length; i++) {
    if (left <= lengths[i] || i === segments.length - 1)
      return cubicPoint(
        segments[i],
        lengths[i] > 0 ? Math.min(1, left / lengths[i]) : 1
      )
    left -= lengths[i]
  }
  return segments[segments.length - 1][3]
}

/** Point at `t` (0..1) along a cubic Bézier. */
export function cubicPoint(points: Cubic, t: number): Point {
  const u = 1 - t
  const a = u * u * u
  const b = 3 * u * u * t
  const c = 3 * u * t * t
  const d = t * t * t
  return {
    x: a * points[0].x + b * points[1].x + c * points[2].x + d * points[3].x,
    y: a * points[0].y + b * points[1].y + c * points[2].y + d * points[3].y,
  }
}

export type Rgb = readonly [number, number, number]

/** Relative luminance of an sRGB colour (0–255 channels), per WCAG 2. */
export function luminance([r, g, b]: Rgb): number {
  const linear = (channel: number) => {
    const c = channel / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

/**
 * Colour of a glass fill over a backdrop that `backdrop-filter: brightness()`
 * has already darkened. Blending is in sRGB, as browsers composite.
 */
export function glassOver(
  backdrop: Rgb,
  brightness: number,
  fill: Rgb,
  alpha: number
): Rgb {
  const mix = (i: 0 | 1 | 2) =>
    fill[i] * alpha + Math.min(255, backdrop[i] * brightness) * (1 - alpha)
  return [mix(0), mix(1), mix(2)]
}
