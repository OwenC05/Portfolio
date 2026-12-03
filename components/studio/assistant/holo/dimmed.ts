import { desktopBody, desktopHead, overlaps, type Box, type Size, type Viewport } from './layout'

export type DimmedPlace = 'current' | 'full' | 'heading' | 'badge'
export interface DimmedMetrics {
  readonly full: Size
  readonly heading: Size
  readonly badge: Size
  readonly padding: { left: number; top: number; right: number; bottom: number }
  /** Visible number and title rectangles, in full-card coordinates. */
  readonly ink: readonly Box[]
}
export interface DimmedCard extends DimmedMetrics {
  readonly box: Box
  readonly z: number
  readonly scale: number
}
export interface DimmedSeat {
  readonly box: Box
  readonly place: DimmedPlace
}

const GAP = 16
const BADGE_GAP = 8
// Browser transforms are written to hundredths; keep touching edges on the clear side.
const ROUNDING = 0.05
const shape = (w: number, h: number): Box => ({ x: 0, y: 0, w, h })
const move = (b: Box, x: number, y: number): Box => ({ ...b, x: b.x + x, y: b.y + y })
const inside = (x: number, y: number, b: Box) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h

/** Adjacent cards may share their padded edges. Their content areas stay separate. */
function content(size: Size, card: DimmedCard, scale = 1): Box {
  const pad = card.padding
  return { x: pad.left * scale, y: pad.top * scale,
    w: size.w - (pad.left + pad.right) * scale, h: size.h - (pad.top + pad.bottom) * scale }
}

/** Origins at which a local part of the card would cover a stationary obstacle. */
function forbidden(part: Box, obstacle: Box, gap = ROUNDING): Box {
  return {
    x: obstacle.x - part.x - part.w - gap, y: obstacle.y - part.y - part.h - gap,
    w: obstacle.w + part.w + 2 * gap, h: obstacle.h + part.h + 2 * gap,
  }
}

function headGapSquared(x: number, y: number, contact: Box) {
  const dx = Math.max(0, contact.x - x, x - contact.x - contact.w)
  const dy = Math.max(0, contact.y - y, y - contact.y - contact.h)
  return dx * dx + dy * dy
}

/** Test closest points on obstacle edges, their intersections and the head's 16px corner arcs. */
function freePlaces(view: Viewport, target: Box, blocked: Box[], head: Box, body: Box) {
  const maxX = view.w - GAP - target.w, maxY = view.h - GAP - target.h
  if (maxX < GAP || maxY < GAP) return []
  const xs = new Set([GAP, maxX, Math.max(GAP, Math.min(maxX, target.x))])
  const ys = new Set([GAP, maxY, Math.max(GAP, Math.min(maxY, target.y))])
  const part = shape(target.w, target.h)
  const contact = forbidden(part, head, 0)
  for (const b of [...blocked, forbidden(part, head, GAP), forbidden(part, body)]) {
    for (const x of [b.x, b.x + b.w]) if (x >= GAP && x <= maxX) xs.add(x)
    for (const y of [b.y, b.y + b.h]) if (y >= GAP && y <= maxY) ys.add(y)
  }
  const choices: Box[] = []
  const columns = Array.from(xs), rows = Array.from(ys)
  function consider(x: number, y: number) {
    if (x < GAP || x > maxX || y < GAP || y > maxY) return
    if (headGapSquared(x, y, contact) < GAP * GAP - 1e-8 || blocked.some(b => inside(x, y, b))) return
    choices.push({ ...target, x, y })
  }
  for (const x of columns) for (const y of rows) consider(x, y)
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
    const cx = sx < 0 ? contact.x : contact.x + contact.w
    const cy = sy < 0 ? contact.y : contact.y + contact.h
    if (cx + GAP < GAP || cx - GAP > maxX || cy + GAP < GAP || cy - GAP > maxY) continue
    const dx = target.x - cx, dy = target.y - cy, radius = Math.hypot(dx, dy)
    if (radius > 0 && sx * dx > 0 && sy * dy > 0) consider(cx + GAP * dx / radius, cy + GAP * dy / radius)
    for (const x of columns) if ((x - cx) * sx > 0 && (x - cx) * sx < GAP)
      consider(x, cy + sy * Math.sqrt(GAP * GAP - (x - cx) ** 2))
    for (const y of rows) if ((y - cy) * sy > 0 && (y - cy) * sy < GAP)
      consider(cx + sx * Math.sqrt(GAP * GAP - (y - cy) ** 2), y)
  }
  const distance = (b: Box) => (b.x - target.x) ** 2 + (b.y - target.y) ** 2
  return choices.sort((a, b) => Number(overlaps(a, body)) - Number(overlaps(b, body)) || distance(a) - distance(b))
}

export function arrangeDimmed(view: Viewport, panel: Box, open: Box, cards: readonly DimmedCard[]): DimmedSeat[] {
  const head = desktopHead(view)
  const body = desktopBody(view)
  const seats = cards.map(({ box }): DimmedSeat => ({ box, place: 'current' }))
  const fixed = (part: Box) => [forbidden(part, panel), forbidden(part, open)]
  function badgeRow(): DimmedSeat[] {
    const w = cards.reduce((width, card) => width + card.badge.w, (cards.length - 1) * BADGE_GAP)
    const h = Math.max(...cards.map(card => card.badge.h))
    const target = { x: head.x + (head.w - w) / 2, y: head.y + head.h + GAP, w, h }
    const blocked = fixed(shape(w, h))
    const below = freePlaces(view, { ...target, y: body.glowBottom }, blocked, head, body)
    const row = below.find(b => b.y >= body.glowBottom) ??
      freePlaces(view, target, blocked, head, body)[0]
    if (!row) throw new Error('No clear place for the dimmed source badges')
    let x = row.x
    return cards.map(({ badge }) => {
      const box = { x, y: row.y + (h - badge.h) / 2, ...badge }
      x += badge.w + BADGE_GAP
      return { box, place: 'badge' }
    })
  }
  const inkAt = (i: number, b: Box) => cards[i].ink.map(part => {
    const scale = seats[i].place === 'current' ? cards[i].scale : 1
    return move({x: part.x * scale, y: part.y * scale, w: part.w * scale, h: part.h * scale}, b.x, b.y)
  })
  const above = (i: number, j: number) => cards[i].z > cards[j].z || (cards[i].z === cards[j].z && i > j)
  const moving: number[] = []
  const mayShrink = new Set<number>()
  for (let i = 0; i < cards.length; i++) {
    const b = cards[i].box
    const part = shape(b.w, b.h)
    const blocked = fixed(part)
    for (let j = 0; j < cards.length; j++) {
      if (!above(i, j)) continue
      const other = cards[j].box
      blocked.push(forbidden(content(b, cards[i], cards[i].scale), move(content(other, cards[j], cards[j].scale), other.x, other.y)))
      for (const ink of inkAt(j, other)) blocked.push(forbidden(part, ink))
      // Either button can come to the front on focus without moving its seat.
      for (const ink of cards[i].ink) blocked.push(forbidden(ink, other))
    }
    if (headGapSquared(b.x, b.y, forbidden(part, head, 0)) < GAP * GAP || blocked.some(r => inside(b.x, b.y, r)))
      mayShrink.add(i)
    if (mayShrink.has(i) || overlaps(b, body)) moving.push(i)
  }
  if (!moving.length) return seats

  // Reserve every clear card first. Try all full-size arrangements before hiding an excerpt.
  const reserved = cards.map((_, i) => !moving.includes(i))
  function fit(pending: number[], headings: number): boolean {
    if (!pending.length) return true
    for (const i of pending) {
      const rest = pending.filter(j => j !== i)
      for (const place of ['full', 'heading'] as const) {
        if (place === 'heading' && !mayShrink.has(i)) continue
        const left = headings - Number(place === 'heading')
        if (left < 0 || left > rest.length) continue
        const size = cards[i][place]
        const part = shape(size.w, size.h)
        const blocked = fixed(part)
        for (let j = 0; j < cards.length; j++) if (reserved[j]) {
          const other = seats[j].box
          const scale = seats[j].place === 'current' ? cards[j].scale : 1
          blocked.push(forbidden(content(size, cards[i]), move(content(other, cards[j], scale), other.x, other.y)))
          for (const ink of inkAt(j, other)) blocked.push(forbidden(part, ink))
          for (const ink of cards[i].ink) blocked.push(forbidden(ink, other))
        }
        const target = { ...cards[i].box, ...size }
        for (const box of freePlaces(view, target, blocked, head, body)) {
          seats[i] = { box, place: place === 'full' && box.x === target.x && box.y === target.y ? 'current' : place }
          reserved[i] = true
          if (fit(rest, left)) return true
          reserved[i] = false
        }
      }
    }
    return false
  }
  for (let headings = 0; headings <= moving.length; headings++) if (fit(moving, headings)) return seats

  return badgeRow()
}
