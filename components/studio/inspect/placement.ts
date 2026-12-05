import type { InspectObject, InspectProjection } from '@/lib/studio-contract'
import type { AssistantAnchors } from '@/lib/studio-anchors'

export type Note = InspectObject | 'build' | 'ask' | 'beat'
export type Point = { x: number; y: number }
export type Rect = Point & { w: number; h: number }
export const notes: readonly Note[] = ['research', 'build', 'ask', 'beat', 'projects', 'music', 'keyboards', 'coffee']
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))

export function robotBox(a: AssistantAnchors | null): Rect | null {
  if (!a?.visible) return null
  const reach = Math.abs(a.tray.y - a.head.y)
  const radius = Math.max(18, reach * .38)
  return { x: a.head.x - radius - 7, y: a.head.y - radius - 8, w: radius * 2 + 14, h: radius * 2 + 16 }
}

export function robotPins(a: AssistantAnchors | null) {
  if (!a?.visible) return null
  const reach = Math.abs(a.tray.y - a.head.y)
  return {
    ask: { x: a.head.x + reach * .37, y: a.head.y },
    beat: { x: a.head.x + reach * .27, y: a.head.y + reach * .70 },
  }
}

export function overlap(a: Rect, b: Rect) {
  return Math.max(0, Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))
    * Math.max(0, Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
}

export function placeNotes(room: InspectProjection, sizes: Partial<Record<Note, {w: number; h: number}>>,
  controls: Rect[], face: Rect | null) {
  const { width: w, height: h, pins, screens } = room
  const phone = w < 768 && w < h
  const short = h < 545
  const edge = phone ? (h <= 710 ? 9 : 16) : short ? 8 : Math.max(12, w * .014)
  const gap = phone || short ? 5 : 9
  const placed: Partial<Record<Note, Rect>> = {}
  const occupied = [...controls, ...(face ? [face] : [])]
  const desired: Record<Note, Point> = {
    build: {x: phone ? edge : w*.02, y: phone ? controls[0].y - (sizes.build?.h ?? 0) - 6 : short ? 8 : h*.049},
    research: {x: phone ? edge : w*.529, y: phone ? edge : h*.029},
    projects: {x: phone ? edge : w*.02, y: phone ? pins.projects.y + 10 : h*.85},
    ask: {x: w - edge - (sizes.ask?.w ?? 0), y: short ? 8 : h*.147},
    beat: {x: w - edge - (sizes.beat?.w ?? 0), y: h*.498},
    music: {x: pins.music.x - (sizes.music?.w ?? 0)*.3, y: pins.music.y + h*.045},
    keyboards: {x: pins.keyboards.x - (sizes.keyboards?.w ?? 0)*.45, y: pins.keyboards.y + h*.057},
    coffee: {x: pins.coffee.x + w*.03, y: pins.coffee.y + h*.04},
  }
  if (phone && sizes.projects && sizes.build && sizes.research) {
    const base = controls[0].y - gap - 1
    const compact = h <= 710
    // At the phone's home view the visor is outside the frame. Keep both central
    // blueprints exposed and reserve the band above Ask for the project and build notes.
    if (!face && (!compact || sizes.build.w + sizes.projects.w + 2 * edge + gap <= w)) {
      const buildY = base - sizes.build.h
      const belowScreen = pins.projects.y + 11
      const rowY = Math.min(belowScreen, base - Math.max(sizes.build.h, sizes.projects.h))
      return {
        research: {x: edge, y: edge, ...sizes.research},
        projects: {x: edge, y: compact ? rowY : Math.min(belowScreen, buildY - gap - sizes.projects.h), ...sizes.projects},
        build: {x: compact ? w - edge - sizes.build.w : edge, y: compact ? rowY : buildY, ...sizes.build},
      }
    }
    if (compact) desired.build = {x: w-edge-sizes.build.w, y: pins.projects.y + 10}
  }
  for (const id of notes) {
    const size = sizes[id]
    if (!size) continue
    const preferred = desired[id]
    const xs = [preferred.x, edge, w-size.w-edge]
    const ys = [preferred.y, edge, h-size.h-edge]
    for (const obstacle of [...occupied, ...screens]) {
      xs.push(obstacle.x - size.w - gap, obstacle.x + obstacle.w + gap)
      ys.push(obstacle.y - size.h - gap, obstacle.y + obstacle.h + gap)
    }
    let best: Rect | undefined, min = Infinity
    for (const left of xs) for (const top of ys) {
      const x = clamp(left,edge,w-size.w-edge), y = clamp(top,edge,h-size.h-edge)
      const rect = {x,y,...size}
      const distance = (x-preferred.x)**2 + (y-preferred.y)**2
      // Controls, the live face and other text take precedence over a screen edge.
      const collisions = occupied.reduce((total,b) => total + overlap(rect,{
        x:b.x-gap,y:b.y-gap,w:b.w+2*gap,h:b.h+2*gap }),0)
      const overScreens = screens.reduce((total,b) => total + overlap(rect,b),0)
      const cost = distance + overScreens * (phone ? 18 : 9) + collisions * 1e7
      if (cost < min) { min = cost; best = rect }
    }
    if (best) { placed[id] = best; occupied.push(best) }
  }
  return placed
}

// Join the nearest card edge to the pin with a short orthogonal leader.
export function leader(pin: Point, card: Rect) {
  const x = clamp(pin.x,card.x + 5,card.x + card.w - 5)
  const y = clamp(pin.y,card.y + 5,card.y + card.h - 5)
  const sides = [
    {x:card.x, y}, {x:card.x+card.w, y}, {x, y:card.y}, {x, y:card.y+card.h},
  ]
  const end = sides.reduce((a,b) => Math.hypot(a.x-pin.x,a.y-pin.y) <= Math.hypot(b.x-pin.x,b.y-pin.y) ? a : b)
  if (end.x === card.x || end.x === card.x+card.w) {
    const mid = (pin.x+end.x)/2
    return `M${pin.x} ${pin.y} H${mid} V${end.y} H${end.x}`
  }
  const mid = (pin.y+end.y)/2
  return `M${pin.x} ${pin.y} V${mid} H${end.x} V${end.y}`
}
