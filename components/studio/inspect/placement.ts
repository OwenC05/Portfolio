import type { InspectObject, InspectProjection, InspectRect, InspectTag } from '@/lib/studio-contract'
import type { AssistantAnchors } from '@/lib/studio-anchors'

export type Note = InspectObject | 'build' | 'ask' | 'beat'
export type Foldable = 'build' | 'projects'
export type Point = { x: number; y: number }
export type Rect = InspectRect
export type Size = Pick<Rect, 'w' | 'h'>
export type Sizes = Partial<Record<Note, Size>>
type Boxes = Partial<Record<Note, Rect>>
type Layout = { boxes: Boxes; folded: readonly Foldable[] }
const cards = ['research', 'build', 'ask', 'beat', 'projects'] as const
const tags = ['music', 'keyboards', 'coffee'] as const
export const notes = [...cards, ...tags] as const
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

function padded(r: Rect, by: number): Rect {
  return { x: r.x-by, y: r.y-by, w: r.w+2*by, h: r.h+2*by }
}
function intersects(a: Rect, b: Rect) {
  const epsilon = .00001
  return a.x < b.x+b.w-epsilon && a.x+a.w > b.x+epsilon && a.y < b.y+b.h-epsilon && a.y+a.h > b.y+epsilon
}

// The preferred position and the corners of free rectangles include placements
// flush with obstacles. A screen is an exclusion, whatever its area of overlap.
function candidates(size: Size, preferred: Point, obstacles: Rect[], limits: Rect): Rect[] {
  const xMax = limits.x+limits.w-size.w, yMax = limits.y+limits.h-size.h
  if (xMax < limits.x || yMax < limits.y) return []
  const xs = new Set([clamp(preferred.x,limits.x,xMax), limits.x, xMax])
  const ys = new Set([clamp(preferred.y,limits.y,yMax), limits.y, yMax])
  for (const b of obstacles) {
    for (const x of [b.x-size.w,b.x+b.w]) if (x >= limits.x && x <= xMax) xs.add(x)
    for (const y of [b.y-size.h,b.y+b.h]) if (y >= limits.y && y <= yMax) ys.add(y)
  }
  const result: Rect[] = []
  const tops = Array.from(ys)
  for (const x of Array.from(xs)) for (const y of tops) {
    const r = {x,y,...size}
    if (!obstacles.some(b => intersects(r,b))) result.push(r)
  }
  const distance = (r: Rect) => (r.x-preferred.x)**2 + (r.y-preferred.y)**2
  return result.sort((a,b) => distance(a)-distance(b))
}

function leaderPoints(pin: Point, card: Rect) {
  const x = clamp(pin.x,card.x + 5,card.x + card.w - 5)
  const y = clamp(pin.y,card.y + 5,card.y + card.h - 5)
  const sides = [{x:card.x,y}, {x:card.x+card.w,y}, {x,y:card.y}, {x,y:card.y+card.h}]
  const end = sides.reduce((a,b) => Math.hypot(a.x-pin.x,a.y-pin.y) <= Math.hypot(b.x-pin.x,b.y-pin.y) ? a : b)
  if (end.x === card.x || end.x === card.x+card.w) {
    const mid = (pin.x+end.x)/2
    return [pin,{x:mid,y:pin.y},{x:mid,y:end.y},end]
  }
  const mid = (pin.y+end.y)/2
  return [pin,{x:pin.x,y:mid},{x:end.x,y:mid},end]
}

export function leader(pin: Point, card: Rect) {
  const points = leaderPoints(pin,card)
  return 'M'+pin.x+' '+pin.y+points.slice(1).map((p,i) => p.x === points[i].x ? ' V'+p.y : ' H'+p.x).join('')
}

/** When even two folded notes cannot fit, one disclosure opens into the
 * largest reading area clear of the controls and visor. Its closed heading
 * also clears every screen. */
export function placeReader(room: InspectProjection, heading: Size, controls: Rect[], face: Rect | null, open: boolean): Rect | null {
  const blocked = [...controls,...(face ? [face] : [])].map(r => padded(r,5))
  for (const edge of [8,1,0]) {
    const area = {x:edge,y:edge,w:room.width-2*edge,h:room.height-2*edge}
    if (!open) {
      const [box] = candidates(heading,area,[...blocked,...room.screens.map(r=>padded(r,1))],area)
      if (box) return box
      continue
    }
    const lefts = [edge,...blocked.map(b=>b.x+b.w)], rights = [room.width-edge,...blocked.map(b=>b.x)]
    const tops = [edge,...blocked.map(b=>b.y+b.h)], bottoms = [room.height-edge,...blocked.map(b=>b.y)]
    let best: Rect | null = null
    for (const x of lefts) for (const y of tops) for (const right of rights) for (const bottom of bottoms) {
      const box = {x,y,w:Math.min(right-x,440),h:bottom-y}
      if (x<edge || y<edge || x+box.w>room.width-edge || bottom>room.height-edge ||
        box.w<heading.w || box.h<heading.h || blocked.some(b=>intersects(box,b))) continue
      if (!best || box.w*box.h>best.w*best.h) best=box
    }
    if (best) return best
  }
  return null
}

export function placeNotes(room: InspectProjection, open: Sizes, closed: Record<Foldable, Size>,
  controls: Rect[], face: Rect | null, expanded?: {id: Foldable; size: Size}): Layout | null {
  const {width:w,height:h,pins} = room
  const phone = w < 768 && w < h, short = h < 545, compact = phone && h <= 710
  const margin = phone ? (compact ? 9 : 16) : short ? 8 : Math.max(12,w*.014)
  const gap = phone || short ? 5 : 9
  const fixed = [...controls, ...(face ? [face] : [])].map(r => padded(r,gap))
  const screens = room.screens.map(r => padded(r,1))
  const ring = (id: InspectTag) => padded({...pins[id],w:0,h:0},6)
  const eligible = tags.filter(id => {
    const object = room.objects[id], pin = ring(id)
    return !phone && open[id] && object && pin.x >= 0 && pin.y >= 0 && pin.x+pin.w <= w && pin.y+pin.h <= h &&
      !controls.some(b => intersects(b,object) || intersects(b,pin))
  })
  // With only three tags, try the larger sets first. An unplaceable tag never
  // forces a note to fold. Only the visitor's own expanded card can cross a face.
  const subsets: InspectTag[][] = [[]]
  for (const id of eligible) subsets.push(...subsets.map(set => [...set,id]))
  subsets.sort((a,b) => b.length-a.length)
  const tiers: Foldable[][] = compact ? [['build','projects']] : [[],['build'],['build','projects']]

  function arrange(folded: Foldable[], shown: InspectTag[], edge: number, manual?: typeof expanded): Boxes | null {
    const limits = {x:edge,y:edge,w:w-2*edge,h:h-2*edge}
    const sizes = {...open}
    for (const id of folded) sizes[id] = closed[id]
    if (manual) sizes[manual.id] = manual.size
    const build = sizes.build!, projects = sizes.projects!
    const bottom = controls[0].y-gap-1
    const below = pins.projects.y+11
    const sideBySide = compact && !manual && build.w+projects.w+2*edge+gap <= w
    const stack = compact && !manual && !sideBySide
    const projectY = sideBySide || stack ? below : Math.min(below,bottom-build.h-gap-projects.h)
    const preferred: Record<Note,Point> = {
      research: {x:phone ? edge : w*.529,y:phone ? edge : h*.029},
      build: {x:phone ? (sideBySide ? w-edge-build.w : edge) : w*.02,
        y:phone ? (sideBySide ? below : stack ? below+projects.h+gap : bottom-build.h) : short ? 8 : h*.049},
      projects: {x:phone ? edge : w*.02,y:phone ? projectY : h*.85},
      ask: {x:w-edge-(sizes.ask?.w ?? 0),y:short ? 8 : h*.147},
      beat: {x:w-edge-(sizes.beat?.w ?? 0),y:h*.498},
      music: {x:pins.music.x-(sizes.music?.w ?? 0)*.3,y:pins.music.y+h*.045},
      keyboards: {x:pins.keyboards.x-(sizes.keyboards?.w ?? 0)*.45,y:pins.keyboards.y+h*.057},
      coffee: {x:pins.coffee.x+w*.03,y:pins.coffee.y+h*.04},
    }
    const objects = shown.flatMap(id => [padded(room.objects[id]!,1),ring(id)])
    const solid = [...fixed,...objects]
    const order = (phone ? ['research','projects','build'] as const : cards).filter(id => sizes[id])
    const boxes: Boxes = {}
    const occupied: Rect[] = []
    const routes: Rect[] = []
    function options(id: typeof cards[number]) {
      const area = {...limits}
      if (phone && id === 'projects' && manual?.id !== id) {
        area.y = Math.max(area.y,pins.projects.y)
        area.h = h-edge-area.y
      }
      if (phone && id === 'research') area.h = Math.min(area.h,pins.research.y-area.y)
      return candidates(sizes[id]!,preferred[id],[...solid,...(manual?.id === id ? [] : screens),...occupied,...routes],area)
    }
    function putCards(remaining: typeof order, tagsPlaced = false): boolean {
      // If a tag has no clear leader, try another position for a note
      // before dropping that tag from this folding tier.
      if (!remaining.length) return tagsPlaced || putTag(0)
      // Give a card with only a narrow strip of free space first choice.
      // A card with no legal position rules out this entire arrangement.
      let id = remaining[0], choices = options(id)
      for (const next of remaining.slice(1)) {
        if (!choices.length) return false
        const alternatives = options(next)
        if (alternatives.length < choices.length) { id = next; choices = alternatives }
      }
      const rest = remaining.filter(next => next !== id)
      for (const box of choices) {
        boxes[id] = box
        occupied.push(padded(box,gap))
        if (putCards(rest,tagsPlaced)) return true
        occupied.pop()
        delete boxes[id]
      }
      return false
    }
    function putTag(i: number, clearScreens = false): boolean {
      if (i === shown.length) return true
      const id = shown[i], pin = pins[id]
      const otherObjects = shown.filter(other => other !== id).flatMap(other => [room.objects[other]!,ring(other)])
      for (const box of candidates(sizes[id]!,preferred[id],[...solid,...screens,...occupied,...routes],limits)) {
        const points = leaderPoints(pin,box)
        const segments = points.slice(1).map((p,j) => padded({
          x:Math.min(p.x,points[j].x), y:Math.min(p.y,points[j].y),
          w:Math.abs(p.x-points[j].x), h:Math.abs(p.y-points[j].y),
        },1))
        // The route touches its own label and pin by design. All other labels,
        // controls and tagged objects must leave the full stroke visible.
        if (segments.some(s => [...controls,...Object.values(boxes),...otherObjects].some(r => intersects(s,r)))) continue
        if (clearScreens && segments.some(s => screens.some(r => intersects(s,r)))) continue
        boxes[id] = box
        occupied.push(padded(box,gap))
        routes.push(...segments)
        if (putTag(i+1,clearScreens)) return true
        routes.length -= segments.length
        occupied.pop()
        delete boxes[id]
      }
      return false
    }
    if (!putCards(order)) return null
    if (!routes.some(s => screens.some(r => intersects(s,r)))) return boxes
    // A long line can run back across a blueprint. Keep the same open notes
    // and tags if placing the labels near their objects leaves a clearer route.
    const original = {...boxes}
    for (const id of notes) delete boxes[id]
    occupied.length = routes.length = 0
    return putTag(0,true) && putCards(order,true) ? boxes : original
  }

  // A very short viewport can run out of outer margin while there is still
  // room for the notes and all of their clearances within the viewport.
  for (const edge of [margin,4,1]) {
    for (const folded of tiers) {
      if (!arrange(folded,[],edge)) continue
      const manual = expanded && folded.includes(expanded.id) ? expanded : undefined
      for (const shown of subsets) {
        const boxes = arrange(folded,shown,edge,manual)
        if (boxes) return {boxes,folded}
      }
    }
  }
  return null
}
