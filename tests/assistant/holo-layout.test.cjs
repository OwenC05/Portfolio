/* eslint-disable @typescript-eslint/no-require-imports -- Existing Node/TypeScript test-loader convention. */
// Pure hologram layout maths (components/studio/assistant/holo/layout.ts):
// anchor conversion, orbit and fixed slots, collision handling, threads, and
// glass contrast against the brightest room pixels. The contrast and CSS checks
// read the real stylesheet, so a style change cannot silently break them.
// Usage: node --test tests/assistant/holo-layout.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { createLoader } = require('../helpers/assistant-loader.cjs')

const root = path.resolve(__dirname, '../..')
const L = createLoader()(
  path.join(root, 'components/studio/assistant/holo/layout.ts')
)
const { arrangeDimmed } = createLoader()(path.join(root, 'components/studio/assistant/holo/dimmed.ts'))
const css = fs.readFileSync(
  path.join(root, 'components/studio/assistant/assistant.module.css'),
  'utf8'
)

const DESKTOP = { w: 1440, h: 900, compact: false, bottomInset: 0 }
const PHONE = { w: 390, h: 844, compact: true, bottomInset: 0 }
const CARD = { w: 216, h: 193 }
const PHONE_CARD = { w: 152, h: 110 }
const cardPadding = { left: 16.2, top: 14.6, right: 16.2, bottom: 17 }

test('a clear 1280px orbit keeps its exact positions, including the touching card edges', () => {
  const full = { w: 216, h: 214 }
  const card = (x, y) => ({ full, box: { x, y, ...full }, heading: { w: 216, h: 131.28 },
    badge: { w: 47.66, h: 32 }, ink: [{ x: 16, y: 15, w: 48, h: 32 }, { x: 16, y: 51, w: 157, h: 40 }],
    padding: cardPadding, scale: 1, z: 2 })
  const panel = { x: 77, y: 94, w: 346, h: 594 }
  const open = { x: 883, y: 79, w: 365, h: 466 }
  const cards = [card(450, 110), card(651, 443), card(450, 341)]
  const seats = () => arrangeDimmed({ w: 1280, h: 720 }, panel, open, cards)
  assert.deepEqual(seats(), cards.map(c => ({ box: c.box, place: 'current' })))
  cards[2] = card(650, 215)
  const repaired = seats()
  assert.deepEqual(repaired.map(s => s.place), ['current', 'current', 'full'])
  assert.deepEqual(repaired.slice(0, 2).map(s => s.box), cards.slice(0, 2).map(c => c.box))
  assert.ok(!L.overlaps(repaired[2].box, L.desktopHead({ w: 1280, h: 720 }), 16))
})

test('when three original-width headings cannot fit, the badges share one clear, ordered row', () => {
  const view = { w: 960, h: 540 }
  const panel = { x: 58, y: 70, w: 320, h: 446 }, open = { x: 656, y: 24, w: 280, h: 492 }
  const cards = [298, 24, 245].map((y, i) => ({ full: { w: 216, h: 213.84 }, box: { x: 402, y, w: 216, h: 213.84 },
    heading: { w: 216, h: 131.28 }, badge: { w: i === 1 ? 36.45 : 47.66, h: 32 },
    ink: [{ x: 16, y: 51.39, w: 114, h: 19 }], padding: cardPadding, scale: 1, z: 2 }))
  const seats = arrangeDimmed(view, panel, open, cards)
  const head = L.desktopHead(view)
  const body = L.desktopBody(view)
  for (const [i, { box, place }] of seats.entries()) {
    assert.equal(place, 'badge')
    assert.equal(box.w, cards[i].badge.w)
    assert.equal(box.y, body.glowBottom)
    assert.ok(box.y >= head.y + head.h + 16 && !L.overlaps(box, body))
    assert.ok(!L.overlaps(box, open) && !L.overlaps(box, panel))
    if (i) assert.ok(Math.abs(box.x - seats[i-1].box.x - seats[i-1].box.w - 8) < 1e-8)
  }
})

test('a full card can leave the torso without shortening its face', () => {
  const view = { w: 1024, h: 768 }, body = L.desktopBody(view)
  const full = { w: 216, h: 214 }, box = { x: 478, y: 370, ...full }
  const card = { box, full, heading: { w: 216, h: 131 }, badge: { w: 48, h: 32 },
    ink: [], padding: cardPadding, scale: 1, z: 2 }
  const panel = { x: 61, y: 100, w: 320, h: 640 }, open = { x: 715, y: 66, w: 280, h: 535 }
  const [seat] = arrangeDimmed(view, panel, open, [card])
  assert.ok(L.overlaps(box, body))
  assert.equal(seat.place, 'full')
  assert.ok(!L.overlaps(seat.box, body) && !L.overlaps(seat.box, open) && !L.overlaps(seat.box, panel))
  assert.ok(seat.box.y + full.h <= view.h - 16)
})

test('a full face keeps its form when the only full-size space crosses the torso', () => {
  const view = { w: 960, h: 540 }, head = L.desktopHead(view), body = L.desktopBody(view)
  const full = { w: 915, h: 240 }
  const card = { box: { x: 20, y: head.y + head.h + 16, ...full }, full,
    heading: { w: 216, h: 131 }, badge: { w: 48, h: 32 }, ink: [], padding: cardPadding, scale: 1, z: 2 }
  const [seat] = arrangeDimmed(view, { x: 20, y: 20, w: 320, h: 120 }, { x: 660, y: 20, w: 280, h: 120 }, [card])
  assert.equal(seat.place, 'current')
  assert.deepEqual(seat.box, card.box)
  assert.ok(L.overlaps(seat.box, body))
})

test('neutral slots project from the desktop framing and the settled rig dimensions', () => {
  // Independently projected mesh centres with idle movement off.
  for (const [w, h, visorY, trayY] of [[1440, 900, 355.90, 534.33], [1280, 720, 284.72, 427.78],
    [1024, 768, 303.72, 455.53], [960, 540, 213.54, 320.83], [900, 650, 257.05, 385.61]]) {
    const {head, tray} = L.desktopRestRobot({w, h})
    assert.ok(Math.abs(head.y - visorY) < 0.03 && Math.abs(tray.y - trayY) < 0.03)
  }
})

test('diagonal head clearance uses the shortest rectangle distance', () => {
  const view = { w: 1280, h: 720 }, head = L.desktopHead(view)
  const full = { w: 216, h: 214 }
  const panel = { x: 77, y: 94, w: 346, h: 594 }, open = { x: 950, y: 35, w: 300, h: 130 }
  const below = (dx, dy) => arrangeDimmed(view, panel, open, [{
    box: { x: head.x + head.w + dx, y: head.y + head.h + dy, ...full },
    full, heading: { w: 216, h: 131 }, badge: { w: 48, h: 32 }, padding: cardPadding, scale: 1, z: 2, ink: [],
  }])[0]
  assert.equal(below(12, 12).place, 'current')
  const { box, place } = below(6, 8)
  assert.equal(place, 'full')
  assert.ok(Math.abs(box.x - head.x - head.w - 9.6) < 1e-8)
  assert.ok(Math.abs(box.y - head.y - head.h - 12.8) < 1e-8)
})
// The framing the render lane eases to on open: head near 62% across.
const FRAMED = {
  head: { x: 893, y: 360 },
  tray: { x: 885, y: 540 },
  pxPerUnit: 300,
}
// Today's pilot camera: a small robot close to the right edge.
const PILOT = {
  head: { x: 1131, y: 314 },
  tray: { x: 1124, y: 449 },
  pxPerUnit: 235,
}
const PHONE_ROBOT = {
  head: { x: 200, y: 170 },
  tray: { x: 196, y: 260 },
  pxPerUnit: 150,
}

const inside = (box, region, slack = 0.5) =>
  box.x >= region.x - slack &&
  box.y >= region.y - slack &&
  box.x + box.w <= region.x + region.w + slack &&
  box.y + box.h <= region.y + region.h + slack
function assertNoOverlaps(boxes, label, gap = 0) {
  for (let i = 0; i < boxes.length; i++)
    for (let j = i + 1; j < boxes.length; j++)
      assert.equal(
        L.overlaps(boxes[i], boxes[j], gap - 0.5),
        false,
        `${label}: boxes ${i} and ${j} overlap`
      )
}
function chatBox(view, mode, height) {
  const p = L.chatPlacement(view, mode, height)
  return p.kind === 'window'
    ? { x: p.x, y: p.y, w: p.w, h: Math.min(height, p.maxH) }
    : { x: 10, y: view.h - 10 - height, w: view.w - 20, h: height }
}
// Mirrors the stage: the expanded card is measured at the width the previous
// frame wrote (--focus-w), so a second pass settles it.
function layout(view, mode, robot, count, expanded = -1, size = CARD) {
  const chat = chatBox(view, mode, view.compact ? 420 : 440)
  const make = (focusW) =>
    Array.from({ length: count }, (_, i) =>
      i === expanded ? { w: focusW, h: view.compact ? 368 : 317 } : size
    )
  let input = { view, mode, robot, chat, cards: make(440), expanded }
  let result = L.computeLayout(input)
  if (expanded >= 0) {
    input = { ...input, cards: make(result.focus.w) }
    result = L.computeLayout(input)
  }
  return { input, chat, result }
}

// Independent of the implementation. The tip sits just below the body, 84% down both axes.
function expectedTip(robot) {
  return {
    x: robot.head.x + (robot.tray.x - robot.head.x) * 0.84,
    y: robot.head.y + (robot.tray.y - robot.head.y) * 0.84,
  }
}

test('the projected body tip and mitten clearance follow both displaced anchors', () => {
  for (const robot of [FRAMED, PILOT, PHONE_ROBOT]) {
    assert.deepEqual(L.threadOrigin(robot), expectedTip(robot))
    const body = L.robotBody(robot)
    const bottom = robot.tray.y - 0.28 * Math.hypot(robot.tray.x - robot.head.x, robot.tray.y - robot.head.y)
    assert.ok(Math.abs(body.y + body.h - bottom) < 1e-10)
    assert.ok(body.y < robot.head.y && bottom < expectedTip(robot).y)
  }
  const first = layout(DESKTOP, 'orbit', FRAMED, 2).result
  layout(DESKTOP, 'orbit', PILOT, 2)
  assert.deepEqual(first.origin, expectedTip(FRAMED), 'a later layout cannot overwrite an earlier result')
})

test('anchors: invisible, missing or invalid anchors give no robot; valid ones scale into the viewport', () => {
  const host = { x: 0, y: 0, w: 1440, h: 900 }
  const anchors = {
    visible: true,
    head: { x: 360, y: 150 },
    tray: { x: 355, y: 225 },
    pxPerUnit: 120,
    hostWidth: 720,
    hostHeight: 450,
  }
  assert.equal(L.anchorsToViewport(null, host), null)
  assert.equal(L.anchorsToViewport({ ...anchors, visible: false }, host), null)
  assert.equal(L.anchorsToViewport({ ...anchors, hostWidth: 0 }, host), null)
  assert.equal(L.anchorsToViewport(anchors, { ...host, w: 0 }), null)
  assert.equal(
    L.anchorsToViewport({ ...anchors, head: { x: NaN, y: 1 } }, host),
    null
  )
  assert.deepEqual(
    L.anchorsToViewport(anchors, { x: 10, y: 20, w: 1440, h: 900 }),
    { head: { x: 730, y: 320 }, tray: { x: 720, y: 470 }, pxPerUnit: 240 }
  )
})

test('robot box surrounds head and tray in proportion to the on-screen span', () => {
  const span = L.robotSpan(FRAMED)
  assert.ok(Math.abs(span - Math.hypot(8, 180)) < 1e-9)
  const box = L.robotBox(FRAMED)
  assert.ok(box.y < FRAMED.head.y && box.y + box.h > FRAMED.tray.y)
  assert.ok(box.x < FRAMED.head.x && box.x + box.w > FRAMED.head.x)
  assert.ok(Math.abs(box.w - span) < 1e-9)
})

test('chat placement: left window in orbit, right-centre window in the fixed layout, bottom sheet on phones', () => {
  assert.deepEqual(L.chatPlacement(DESKTOP, 'orbit'), {
    kind: 'window',
    x: 86,
    y: 117,
    w: 389,
    maxH: 900 - 117 - 36,
  })
  const fixed = L.chatPlacement(DESKTOP, 'fallback', 440)
  assert.equal(fixed.kind, 'window')
  assert.equal(fixed.x + fixed.w, 1440 - 115)
  assert.equal(fixed.y, 230)
  assert.ok(fixed.x > 1440 / 2)
  assert.deepEqual(L.chatPlacement(PHONE, 'orbit'), { kind: 'sheet', maxH: 464 })
  assert.equal(L.PHONE_SHEET_RATIO, 0.55)
  // The chat never runs past the margin of a narrow desktop window.
  const narrow = { w: 700, h: 600, compact: false }
  const placed = L.chatPlacement(narrow, 'orbit')
  assert.ok(placed.x + placed.w <= 700 - L.edgeMargin(narrow))
})

test('orbit only when the robot is visible, big enough and clear of the chat or sheet', () => {
  assert.equal(L.canOrbit(DESKTOP, null), false)
  assert.equal(L.canOrbit(DESKTOP, FRAMED), true)
  assert.equal(L.canOrbit(DESKTOP, PILOT), true)
  const behindChat = {
    ...FRAMED,
    head: { x: 300, y: 360 },
    tray: { x: 296, y: 540 },
  }
  assert.equal(L.canOrbit(DESKTOP, behindChat), false)
  const offscreen = {
    ...FRAMED,
    head: { x: 1500, y: 360 },
    tray: { x: 1490, y: 540 },
  }
  assert.equal(L.canOrbit(DESKTOP, offscreen), false)
  const tiny = { ...FRAMED, tray: { x: 893, y: 370 } }
  assert.equal(L.canOrbit(DESKTOP, tiny), false)
  assert.equal(L.canOrbit(PHONE, PHONE_ROBOT, 420), true)
  assert.equal(L.canOrbit(PHONE, PHONE_ROBOT, 250), false)
})

for (const count of [1, 2, 3, 4])
  test(`desktop orbit with ${count} card(s): inside the region, clear of each other, the chat and the robot`, () => {
    for (const robot of [FRAMED, PILOT]) {
      const { result, chat } = layout(DESKTOP, 'orbit', robot, count)
      assert.equal(result.mode, 'orbit')
      assert.deepEqual(result.origin, expectedTip(robot))
      assert.equal(result.boxes.length, count)
      const region = L.cardRegion(DESKTOP, chat, 'orbit')
      const body = L.robotBox(robot)
      for (const box of result.boxes) {
        assert.ok(inside(box, region), JSON.stringify(box))
        assert.equal(L.overlaps(box, chat), false)
        assert.equal(L.overlaps(box, body), false, JSON.stringify(box))
      }
      assertNoOverlaps(result.boxes, `orbit ${count}`, L.CARD_GAP)
    }
    // With room on both sides, cards surround the robot.
    const { result } = layout(DESKTOP, 'orbit', FRAMED, count)
    const cx = (FRAMED.head.x + FRAMED.tray.x) / 2
    if (count >= 2) {
      assert.ok(result.boxes.some((b) => b.x + b.w / 2 < cx))
      assert.ok(result.boxes.some((b) => b.x + b.w / 2 > cx))
    }
  })

test('an expanded card takes a passage box beside the robot, narrowing to fit; the others move out of its way', () => {
  for (const [robot, width] of [
    [FRAMED, 400],
    [PILOT, 440],
  ])
    for (let expanded = 0; expanded < 4; expanded++) {
      const { result, chat } = layout(DESKTOP, 'orbit', robot, 4, expanded)
      const focus = result.boxes[expanded]
      assert.equal(result.focus.w, width)
      assert.deepEqual([focus.w, focus.h], [width, 317])
      assert.equal(L.overlaps(focus, L.robotBox(robot)), false)
      assert.equal(L.overlaps(focus, chat), false)
      assertNoOverlaps(result.boxes, `expanded ${expanded}`, L.CARD_GAP)
      const region = L.cardRegion(DESKTOP, chat, 'orbit')
      for (const box of result.boxes) assert.ok(inside(box, region))
    }
  // Without a robot, and when neither side has room, the full width returns.
  const region = { x: 0, y: 0, w: 900, h: 800 }
  assert.equal(L.focusSize(DESKTOP, region).w, 440)
  const crowded = {
    head: { x: 450, y: 300 },
    tray: { x: 450, y: 700 },
    pxPerUnit: 400,
  }
  assert.equal(L.focusSize(DESKTOP, region, crowded).w, 440)
})

test('fixed layout: a grid beside the right-centre chat, no threads, nothing overlapping', () => {
  for (const count of [1, 2, 3, 4]) {
    const { result, chat } = layout(DESKTOP, 'fallback', null, count)
    assert.equal(result.mode, 'fallback')
    assert.equal(result.origin, null)
    const region = L.cardRegion(DESKTOP, chat, 'fallback')
    for (const box of result.boxes) {
      assert.ok(inside(box, region))
      assert.ok(box.x + box.w <= chat.x - L.CHAT_GAP + 0.5)
    }
    assertNoOverlaps(result.boxes, `fallback ${count}`, L.CARD_GAP)
  }
  // Orbit is refused without a robot even when asked for.
  const { result } = layout(DESKTOP, 'orbit', null, 2)
  assert.equal(result.mode, 'fallback')
  assert.equal(result.origin, null)
})

test('written desktop passages reserve space from the motion envelope independent of the question', () => {
  for (const [w, h, orbit] of [[1440, 900, true], [1280, 720, true], [1024, 768, true],
    [1024, 600, true], [960, 540, true], [900, 650, true], [800, 500, false], [641, 481, false]]) {
    assert.equal(L.writtenOrbitFits({ w, h, compact: false }), orbit, `${w} × ${h}`)
  }
  const result = (w, h, head, tray, cardHeight) => {
    const view = { w, h, compact: false }
    return L.computeLayout({ view, mode: 'orbit', chat: chatBox(view, 'orbit', h - 80),
      robot: { head, tray, pxPerUnit: 200 }, cards: [{ w: 440, h: cardHeight }], expanded: 0, generationEnabled: true })
  }
  const side = result(1024, 768, { x: 635, y: 304 }, { x: 635, y: 456 }, 400)
  assert.equal(side.boxes[0].w, 280)
  assert.ok(side.boxes[0].x >= 696 + 16 && side.boxes[0].x + 280 <= 1024 - 16)
  for (const [height, expected] of [[180, 180], [410, 317]]) {
    const below = result(900, 650, { x: 558, y: 260 }, { x: 558, y: 386 }, height)
    assert.equal(below.boxes[0].w, 431)
    assert.equal(below.boxes[0].y, 316)
    assert.equal(below.boxes[0].h, expected)
    assert.equal(below.focus.maxH, 317)
  }
})

test('phones: cards fan above the sheet within the screen; an open passage takes the sheet', () => {
  for (const [mode, robot] of [
    ['fallback', null],
    ['orbit', PHONE_ROBOT],
  ])
    for (const count of [1, 2, 3, 4]) {
      const { result, chat } = layout(PHONE, mode, robot, count, -1, PHONE_CARD)
      for (const box of result.boxes) {
        assert.ok(box.x >= 10 - 0.5 && box.x + box.w <= PHONE.w - 10 + 0.5)
        assert.ok(box.y + box.h <= chat.y - L.CARD_GAP + 0.5, `${mode} ${count}`)
        assert.ok(box.y >= 10 - 0.5)
      }
      assertNoOverlaps(result.boxes, `phone ${mode} ${count}`)
    }
  const { input, result } = layout(PHONE, 'fallback', null, 4, 2, PHONE_CARD)
  const sheet = result.boxes[2]
  assert.equal(sheet.x, 10)
  assert.equal(sheet.w, PHONE.w - 20)
  assert.equal(sheet.y + sheet.h, PHONE.h - 10)
  assert.equal(result.focus.maxH, Math.round(PHONE.h * 0.55))
  // The software keyboard lifts the open passage above it.
  const lifted = L.computeLayout({ ...input, view: { ...PHONE, bottomInset: 300 } })
  assert.equal(lifted.boxes[2].y + lifted.boxes[2].h, PHONE.h - 10 - 300)
})

test('layout is deterministic and pure', () => {
  const a = layout(DESKTOP, 'orbit', PILOT, 4, 1)
  const frozen = JSON.stringify(a.input)
  const b = L.computeLayout(JSON.parse(frozen))
  assert.deepEqual(a.result, b)
  assert.equal(JSON.stringify(a.input), frozen)
})

test('collision helpers: relaxation stays in the region; repair guarantees clearance when room exists', () => {
  const region = { x: 0, y: 0, w: 600, h: 400 }
  const stacked = Array.from({ length: 4 }, () => ({
    x: 250,
    y: 150,
    w: 150,
    h: 100,
  }))
  const relaxed = L.resolveCollisions(stacked, region)
  for (const box of relaxed) assert.ok(inside(box, region))
  const hard = [{ x: 200, y: 120, w: 200, h: 160 }]
  const soft = [{ x: 0, y: 0, w: 120, h: 120 }]
  const repaired = L.repairOverlaps(relaxed, stacked, region, hard, soft)
  assertNoOverlaps(repaired.concat(hard), 'repair', L.CARD_GAP)
  for (const box of repaired) {
    assert.ok(inside(box, region))
    assert.equal(L.overlaps(box, soft[0]), false)
  }
  // Boxes already clear are left exactly where they are.
  const clear = [{ x: 420, y: 10, w: 150, h: 100 }]
  assert.deepEqual(L.repairOverlaps(clear, clear, region, hard, soft), clear)
  assert.equal(
    L.overlapArea({ x: 0, y: 0, w: 10, h: 10 }, { x: 5, y: 5, w: 10, h: 10 }),
    25
  )
})

test('threads: from the body tip to the nearest card edge, rising first; none from inside a card', () => {
  const card = { x: 500, y: 100, w: 200, h: 150 }
  const tip = expectedTip(FRAMED)
  const end = L.nearestEdgePoint(card, tip)
  assert.deepEqual(end, { x: 700, y: 250 })
  assert.equal(L.nearestEdgePoint(card, { x: 600, y: 150 }), null)
  const { d, points } = L.threadCurve(tip, end)
  assert.match(d, /^M886\.3 511\.2C/)
  assert.match(d, / 700 250$/)
  assert.ok(points[1].y < tip.y)
  assert.deepEqual(L.cubicPoint(points, 0), tip)
  assert.deepEqual(L.cubicPoint(points, 1), end)
  const mid = L.cubicPoint(points, 0.5)
  assert.ok(mid.x < tip.x && mid.x > end.x)
})

test('threads: route around the robot, never across its head or body', () => {
  // Card boxes measured from the integrated Ask captures: two cards above the
  // robot, one level with the tray on each side.
  const cases = [
    {
      robot: FRAMED,
      cards: [
        { x: 652, y: 38, w: 216, h: 212 }, // 02, above-left
        { x: 913, y: 40, w: 215, h: 212 }, // 03, above-right
        { x: 551, y: 345, w: 216, h: 191 }, // 01, left of the tray
        { x: 1019, y: 328, w: 216, h: 212 }, // 04, right of the tray
      ],
    },
    {
      robot: PHONE_ROBOT,
      cards: [
        { x: 10, y: 10, w: 152, h: 110 },
        { x: 228, y: 10, w: 152, h: 110 },
      ],
    },
  ]
  for (const { robot, cards } of cases) {
    const tip = expectedTip(robot)
    const body = L.robotBody(robot)
    assert.ok(body.y < robot.head.y && body.y + body.h < robot.tray.y)
    for (const card of cards) {
      const path = L.threadPath(tip, card, body)
      assert.ok(path, 'a thread for every card clear of the tip')
      for (const segment of path.segments)
        assert.equal(L.cubicCrosses(segment, body, 200), false, path.d)
      assert.deepEqual(path.segments[0][0], tip)
      const end = path.segments[path.segments.length - 1][3]
      assert.equal(L.nearestEdgePoint(card, end), null, 'ends on the card')
      assert.deepEqual(L.pathPoint(path.segments, 0), tip)
      assert.deepEqual(L.pathPoint(path.segments, 1), end)
    }
  }
  // Without a robot to avoid, the thread is the plain rising curve.
  const card = { x: 500, y: 100, w: 200, h: 150 }
  const plain = L.threadPath({ x: 885, y: 540 }, card, null)
  assert.equal(plain.d, L.threadCurve({ x: 885, y: 540 }, { x: 700, y: 250 }).d)
  // Side cards that already clear the body keep the low curve.
  const side = { x: 1019, y: 328, w: 216, h: 212 }
  const sidePath = L.threadPath(expectedTip(FRAMED), side, L.robotBody(FRAMED))
  assert.equal(sidePath.segments.length, 1)
  // The direct curve to a card above the robot does cross it: the router matters.
  const above = { x: 652, y: 38, w: 216, h: 212 }
  const direct = L.threadCurve(expectedTip(FRAMED), L.nearestEdgePoint(above, expectedTip(FRAMED)))
  assert.equal(L.cubicCrosses(direct.points, L.robotBody(FRAMED)), true)
  // The layout hands the stage the region to avoid, only while orbiting.
  const orbit = L.computeLayout({
    view: DESKTOP,
    mode: 'orbit',
    robot: FRAMED,
    chat: null,
    cards: [CARD],
    expanded: -1,
  })
  assert.deepEqual(orbit.avoid, L.robotBody(FRAMED))
  const fixed = L.computeLayout({
    view: DESKTOP,
    mode: 'fallback',
    robot: null,
    chat: null,
    cards: [CARD],
    expanded: -1,
  })
  assert.equal(fixed.avoid, null)
})

const escape = (text) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')

test('compact layout: one rule for the scene, the overlay and the stylesheet', () => {
  const rule = createLoader()(path.join(root, 'lib/studio-layout.ts'))
  // The query is built from the constants, and the layout module re-exports the same rule.
  assert.equal(
    rule.COMPACT_QUERY,
    `(max-width: ${rule.COMPACT_MAX_WIDTH}px), (max-aspect-ratio: ${rule.COMPACT_MAX_ASPECT.width}/${rule.COMPACT_MAX_ASPECT.height})`
  )
  assert.equal(L.COMPACT_QUERY, rule.COMPACT_QUERY)
  // The stylesheet's phone block uses exactly that query, and only it: no other compact
  // switch (such as a coarse pointer) changes the layout.
  const queries = [...css.matchAll(/@media ([^{]+?)\s*\{/g)].map((m) => m[1])
  assert.ok(queries.includes(rule.COMPACT_QUERY), 'the phone block mirrors COMPACT_QUERY')
  assert.deepEqual(
    queries.filter((q) => /max-width|max-height|aspect-ratio|pointer/.test(q)),
    [rule.COMPACT_QUERY, rule.NOT_COMPACT_WIDTH_QUERY, rule.SHORT_QUERY],
    'the phone block, then the short block, and no other layout switch'
  )
  // The short block is the height query nested inside the not-compact-width query.
  assert.match(
    css,
    new RegExp(
      `@media ${escape(rule.NOT_COMPACT_WIDTH_QUERY)} \\{\\s*@media ${escape(rule.SHORT_QUERY)} \\{`
    ),
    'the short block nests its height query inside the width negation'
  )
  assert.equal(rule.SHORT_QUERY, `(max-height: ${rule.SHORT_MAX_HEIGHT}px)`)
  assert.equal(rule.NOT_COMPACT_WIDTH_QUERY, `not all and (max-width: ${rule.COMPACT_MAX_WIDTH}px)`)
  // Evaluate both blocks as a browser would, over a grid of sizes including fractional ones:
  // the short block applies exactly when isShortLayout says so, and never with the phone block.
  const phoneBlock = (w, h) => w <= rule.COMPACT_MAX_WIDTH || w / h <= 0.9
  const shortBlock = (w, h) => !(w <= rule.COMPACT_MAX_WIDTH) && h <= rule.SHORT_MAX_HEIGHT
  for (let w = 300; w <= 1600; w += 7.25)
    for (let h = 200; h <= 1000; h += 6.5) {
      assert.equal(rule.isCompactLayout(w, h), phoneBlock(w, h), `compact ${w}x${h}`)
      assert.equal(rule.isShortLayout(w, h), shortBlock(w, h), `short ${w}x${h}`)
      assert.ok(!(phoneBlock(w, h) && shortBlock(w, h)), `one block at ${w}x${h}`)
    }
  for (const [w, h, short] of [
    [844, 390, true], [932, 430, true], [667, 375, true], [640, 375, false],
    [641, 480, true], [641, 481, false], [1440, 900, false], [390, 844, false],
  ])
    assert.equal(rule.isShortLayout(w, h), short, `short ${w}x${h}`)
  // The windows the integration review measured, plus the boundaries (inclusive, like the CSS).
  const cases = [
    [390, 844, true], // phone portrait
    [1440, 900, false], // desktop
    [720, 900, true], // half-screen laptop: portrait, so phone framing and the bottom sheet
    [1180, 820, false], // landscape tablet: desktop framing and the floating window, touch or not
    [844, 390, false], // landscape phone: wide, so the desktop layout
    [640, 2000, true],
    [641, 300, false],
    [900, 1000, true], // exactly 9/10
    [901, 1000, false],
    [1000, 0, false], // unknown height: width alone decides
  ]
  for (const [w, h, compact] of cases)
    assert.equal(rule.isCompactLayout(w, h), compact, `${w}x${h}`)
})

test('launch: cards stagger by 90ms and, from the body tip, keep the reviewed 180ms lead-in', () => {
  assert.equal(L.LAUNCH_STAGGER_MS, 90)
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => L.launchDelay(i, false)),
    [0, 90, 180, 270]
  )
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => L.launchDelay(i, true)),
    [180, 270, 360, 450]
  )
})

// ---------- Contrast against the brightest room pixels ----------

const resolvePaint = (value) => value.replace(/var\((--holo-[\w-]+)\)/g, (_, name) => resolvePaint(token(name)))
const hex = (value) => {
  value = resolvePaint(value)
  const channels = /^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/.exec(value)
  if (channels) return channels.slice(1).map(Number)
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value.trim())
  return [1, 2, 3].map((i) => parseInt(m[i], 16))
}
const rgba = (value) => {
  value = resolvePaint(value)
  const m = /rgba\(\s*(\d+),\s*(\d+),\s*(\d+),\s*([\d.]+)\s*\)/.exec(value)
  return { rgb: [+m[1], +m[2], +m[3]], a: +m[4] }
}
const token = (name) => {
  const m = new RegExp(`${name}:\\s*([^;]+);`).exec(css)
  assert.ok(m, `token ${name} exists`)
  return m[1].trim()
}
const over = (top, bottom) => L.glassOver(bottom, 1, top.rgb, top.a)
const WHITE = [255, 255, 255]
// An amber LED tone, like the brightest lights in the night room.
const AMBER = [255, 178, 94]

test('chat glass keeps text at 4.5:1 over the brightest room pixels', () => {
  const chatFilter = /\.chat \{\s*-webkit-backdrop-filter:[^}]*\}/.exec(css)[0]
  const brightness = Number(/brightness\(([\d.]+)\)/.exec(chatFilter)[1])
  assert.equal(brightness, 0.55)
  const glass = rgba(token('--holo-glass'))
  const text = hex(token('--holo-text'))
  const dim = hex(token('--holo-text-dim'))
  for (const backdrop of [WHITE, AMBER]) {
    const base = L.glassOver(backdrop, brightness, glass.rgb, glass.a)
    // The top highlight adds up to 11% near-white over the glass.
    const highlighted = over({ rgb: WHITE, a: 0.11 }, base)
    for (const surface of [base, highlighted]) {
      assert.ok(L.contrastRatio(text, surface) >= 4.5)
      assert.ok(
        L.contrastRatio(dim, surface) >= 4.5,
        String(L.contrastRatio(dim, surface))
      )
    }
    // The question field's placeholder on the input row.
    const row = over(rgba(token('--holo-input-fill')), base)
    assert.ok(L.contrastRatio(hex(token('--holo-placeholder')), row) >= 4.5)
    // Error text on its own panel.
    const error = over(rgba('rgba(58, 12, 20, 0.82)'), base)
    assert.ok(L.contrastRatio(hex('#ffe8e8'), error) >= 4.5)
    assert.ok(L.contrastRatio(hex('#f7d3d3'), error) >= 4.5)
  }
  // Without backdrop-filter support the denser chat fill carries it alone.
  const fallback = rgba(
    /@supports not[\s\S]*?\.chat \{\s*background: ([^;]+);/.exec(css)[1]
  )
  const plain = L.glassOver(WHITE, 1, fallback.rgb, fallback.a)
  assert.ok(L.contrastRatio(dim, over({ rgb: WHITE, a: 0.11 }, plain)) >= 4.5)
})

test('cards carry no backdrop filter and keep text at 4.5:1 on their own tint', () => {
  // Backdrop filters on moving layers over the WebGL canvas stalled frames.
  const cardRules = css.match(/(^|\n)\.card[^{,]*\{[^}]*\}/g) ?? []
  assert.ok(cardRules.length > 0)
  for (const rule of cardRules) assert.doesNotMatch(rule, /backdrop-filter/)
  const dim = hex(token('--holo-text-dim'))
  const text = hex(token('--holo-text'))
  const core = hex(token('--holo-core'))
  const fill = rgba(token('--holo-card-fill'))
  const expanded = rgba(
    /\.card\[data-expanded='true'\] \{[^}]*?background:[^;]+,\s*(var\(--holo-expanded-fill\));/.exec(
      css
    )[1]
  )
  for (const tint of [fill, expanded])
    for (const backdrop of [WHITE, AMBER]) {
      const base = L.glassOver(backdrop, 1, tint.rgb, tint.a)
      const top = over({ rgb: WHITE, a: 0.1 }, base)
      for (const surface of [base, top]) {
        assert.ok(
          L.contrastRatio(dim, surface) >= 4.5,
          String(L.contrastRatio(dim, surface))
        )
        assert.ok(L.contrastRatio(text, surface) >= 4.5)
        assert.ok(L.contrastRatio(core, surface) >= 4.5)
      }
    }
})

test('stylesheet: 44px targets, lamp-coloured focus rings, the phone sheet and reduced motion', () => {
  const rule = (selector) => {
    const i = css.indexOf(`${selector} {`)
    assert.ok(i >= 0, `${selector} rule exists`)
    return css.slice(i, css.indexOf('}', i))
  }
  for (const selector of ['.close', '.send']) {
    assert.match(rule(selector), /width: 44px/)
    assert.match(rule(selector), /height: 44px/)
  }
  assert.match(
    rule('.retry,\n.example,\n.cancel,\n.openSource,\n.back'),
    /min-height: 44px/
  )
  assert.match(rule('.cardFace'), /min-height: 44px/)
  assert.match(rule('.question'), /min-height: 44px/)
  assert.match(rule('.entry'), /min-height: 48px/)
  assert.match(
    css,
    /\.stage :where\(a, button, textarea\):focus-visible \{\s*outline: 3px solid var\(--holo-core\)/
  )
  assert.deepEqual(hex(token('--holo-core')), hex('#ffd696'))
  // The phone sheet uses the same query as the layout's compact flag.
  assert.ok(css.includes(`@media ${L.COMPACT_QUERY} {`))
  assert.match(css, /padding-bottom: env\(safe-area-inset-bottom\)/)
  assert.match(css, /bottom: calc\(10px \+ var\(--kb-inset, 0px\)\)/)
  const reduced = css.slice(
    css.indexOf('@media (prefers-reduced-motion: reduce)')
  )
  assert.match(reduced, /\.chat::after,\s*\.card::after \{\s*animation: none;/)
  assert.match(reduced, /\.threadFlow \{\s*display: none;/)
  assert.match(reduced, /\.progressBeam \{[^}]*animation: none;/)
})

// Robots as the desktop framing places them in a short window: head at 62% and 40% of the
// window, and a head-to-tray span of a fifth of its height (180 px at 900 px tall).
function shortRobot(w, h) {
  const k = h / 900
  const head = { x: Math.round(w * 0.62), y: Math.round(h * 0.4) }
  return { head, tray: { x: head.x - 8 * k, y: head.y + 180 * k }, pxPerUnit: 300 * k }
}

test('short windows: compact cards stack beside the robot, clear of it, the chat and each other', () => {
  const rule = createLoader()(path.join(root, 'lib/studio-layout.ts'))
  for (const [w, h] of [
    [844, 390],
    [932, 430],
    [667, 375],
  ]) {
    assert.equal(rule.isShortLayout(w, h), true, `${w}x${h} is short`)
    assert.equal(rule.isCompactLayout(w, h), false, `${w}x${h} keeps the desktop framing`)
    const view = { w, h, compact: false, short: true, bottomInset: 0 }
    const robot = shortRobot(w, h)
    const screen = { x: 0, y: 0, w, h }
    assert.equal(L.canOrbit(view, robot, h), false, 'cards never orbit')
    for (const mode of ['orbit', 'fallback']) {
      // The chat spans the height and scrolls inside; a tall thread is clipped to maxH.
      const p = L.chatPlacement(view, mode, 2000)
      assert.equal(p.kind, 'window')
      const m = L.edgeMargin(view)
      assert.deepEqual([p.y, p.maxH], [m, h - 2 * m])
      const chat = { x: p.x, y: p.y, w: p.w, h: p.maxH }
      assert.ok(inside(chat, screen), `${w}x${h}: the chat fits`)
      const keepOut = [L.robotBox(robot), L.robotBody(robot), ...L.robotSilhouette(robot)]
      for (const part of keepOut)
        assert.equal(L.overlaps(chat, part, -0.5), false, `${w}x${h}: the chat clears the robot`)
      for (const expanded of [-1, 0, 3]) {
        // The open card as measured: taller than the window, then shorter than it.
        for (const openH of expanded >= 0 ? [600, 200] : [0]) {
          const cards = [0, 1, 2, 3].map((i) => ({ w: 192, h: i === expanded ? openH : 40 }))
          const result = L.computeLayout({ view, mode, robot, chat, cards, expanded })
          const label = `${w}x${h} ${mode} expanded ${expanded} (${openH})`
          assert.equal(result.mode, 'fallback', label)
          assert.equal(result.origin, null, 'the short stack launches in place')
          assert.equal(result.avoid, null, 'the short stack has no threads')
          assert.ok(result.cardW >= L.SHORT_CARD_MIN_W && result.cardW <= L.SHORT_CARD_MAX_W, label)
          assertNoOverlaps(result.boxes, label, L.SHORT_CARD_GAP)
          // The collapsed cards: one column, centred in the height, clear of everything.
          const stack = result.boxes.filter((_, i) => i !== expanded)
          for (const box of stack) {
            assert.deepEqual([box.x, box.w], [stack[0].x, result.cardW], label)
            assert.ok(inside(box, screen), `${label}: inside the window`)
            assert.equal(L.overlaps(box, chat, -0.5), false, `${label}: clear of the chat`)
            for (const part of keepOut)
              assert.equal(L.overlaps(box, part, -0.5), false, `${label}: clear of the robot`)
          }
          const last = stack.at(-1)
          assert.ok(
            Math.abs(stack[0].y - m - (h - m - (last.y + last.h))) < 0.5,
            `${label}: the stack is centred`
          )
          for (let i = 1; i < stack.length; i++)
            assert.equal(
              stack[i].y - (stack[i - 1].y + stack[i - 1].h),
              L.SHORT_CARD_GAP,
              `${label}: ${L.SHORT_CARD_GAP}px between cards`
            )
          if (expanded < 0) continue
          // The open card takes the chat's place, as it takes the sheet's on a phone: its
          // width, its top-left corner, and no more than its height. The column stays put.
          assert.deepEqual(
            result.boxes[expanded],
            { x: p.x, y: p.y, w: p.w, h: Math.min(openH, p.maxH) },
            label
          )
          assert.deepEqual(result.focus, { w: p.w, maxH: p.maxH }, label)
          const closed = L.computeLayout({
            view, mode, robot, chat, expanded: -1,
            cards: cards.map(() => ({ w: 192, h: 40 })),
          })
          assert.equal(stack[0].x, closed.boxes[0].x, `${label}: the column does not move`)
          assert.equal(result.cardW, closed.cardW, label)
        }
      }
    }
  }
})

// ---------- Card headings: the sizes the layout relies on, read from the stylesheet ----------

/** A media block's text, from its opening line to the brace that closes it. */
function block(open) {
  const start = css.indexOf(open)
  assert.ok(start >= 0, `${open} exists`)
  let depth = 0
  for (let i = css.indexOf('{', start); i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return css.slice(start, i + 1)
  }
  return assert.fail(`${open} is never closed`)
}
/** A declaration's value in the first rule of `source` whose whole selector is `selector`. */
function declared(source, selector, property) {
  const rule = new RegExp(`(?:^|\\n)[ \\t]*${escape(selector)} \\{([^}]*)\\}`).exec(source)
  assert.ok(rule, `${selector} rule exists`)
  const value = new RegExp(`(?:^|[\\s;])${escape(property)}:\\s*([^;]+);`).exec(rule[1])
  assert.ok(value, `${selector} declares ${property}`)
  return value[1].trim().replace(/\s+/g, ' ')
}
const inRem = (value) => {
  const m = /^(-?[\d.]+)rem$/.exec(value)
  assert.ok(m, `${value} is in rem`)
  return Number(m[1])
}
const SHORT_BLOCK = '@media not all and (max-width: 640px) {'

test('short windows: the card heights the layout assumes are the stylesheet\'s', () => {
  const short = block(SHORT_BLOCK)
  const border = Number(/^(\d+)px solid/.exec(declared(css, '.card', 'border'))[1])
  const minFace = Number(/^(\d+)px$/.exec(declared(css, '.cardFace', 'min-height'))[1])
  assert.equal(L.CARD_FACE_MIN_H, minFace)
  // One row: the numeral (line-height 1) beside the heading, inside the face's padding.
  const [padY] = declared(short, '.cardFace', 'padding').split(' ').map(inRem)
  const numeral = inRem(declared(short, '.numeral', 'font-size'))
  assert.equal(declared(css, '.numeral', 'line-height'), '1')
  const title = inRem(declared(short, '.cardTitle', 'font-size'))
  const leading = Number(declared(css, '.cardTitle', 'line-height'))
  assert.match(declared(short, '.cardFace', 'grid-template-columns'), /^auto /)
  for (const rem of [16, 20, 24])
    for (const lines of [1, 2]) {
      const face = rem * (2 * padY + Math.max(numeral, lines * title * leading))
      assert.equal(
        L.shortCardHeight(lines, rem),
        Math.ceil(2 * border + Math.max(minFace, face)),
        `${lines} line(s) at a ${rem}px root size`
      )
    }
  // As measured in the browser at 667 x 375: 46px with one line, 53px with two.
  assert.deepEqual([L.shortCardHeight(1), L.shortCardHeight(2)], [46, 53])
  // One line by default; two when the stage says the stack fits, and always in the open card.
  assert.equal(declared(short, '.cardTitle', '-webkit-line-clamp'), '1')
  assert.match(
    short,
    /\.stage\[data-holo-heading-lines='2'\] \.cardTitle,\s*\.card\[data-expanded='true'\] \.cardTitle \{\s*-webkit-line-clamp: 2;\s*line-clamp: 2;\s*\}/
  )
  // A selected passage takes the chat's place, so the chat hides, but only once the stage
  // places the cards: the static grid keeps it.
  assert.equal(
    declared(short, ".stage[data-holo-live='true'][data-passage-open='true'] .chat", 'visibility'),
    'hidden'
  )
  // Lines break between words at every size; a word breaks only when it is longer than the
  // line. The base rule says so, and no size overrides it.
  assert.equal(declared(css, '.cardTitle', 'overflow-wrap'), 'break-word')
  const titleRules = css.match(/\.cardTitle[^{}]*\{[^}]*\}/g) ?? []
  assert.ok(titleRules.length >= 4, 'the base, phone and short rules')
  assert.equal(
    titleRules.filter((rule) => /overflow-wrap|word-break|hyphens/.test(rule)).length,
    1,
    'only the base rule decides how a heading breaks'
  )
})

test('short windows: headings take two lines only while the whole stack still fits', () => {
  // The three landscape phones: four two-line cards need 4 x 53 + 3 x 8 = 236px, and all
  // three windows have more between their margins, with a card open or not.
  for (const [w, h, height] of [
    [667, 375, 341],
    [844, 390, 348],
    [932, 430, 384],
  ]) {
    const view = { w, h, compact: false, short: true, bottomInset: 0 }
    assert.equal(h - 2 * L.edgeMargin(view), height, `${w}x${h}`)
    assert.equal(L.shortHeadingLines(height, 4), 2, `${w}x${h}`)
    const p = L.chatPlacement(view, 'fallback', 2000)
    const chat = { x: p.x, y: p.y, w: p.w, h: p.maxH }
    for (const expanded of [-1, 0, 3]) {
      const cards = [0, 1, 2, 3].map((i) => ({ w: 192, h: i === expanded ? 600 : 53 }))
      const lines = (extra) =>
        L.computeLayout({
          view: { ...view, ...extra }, mode: 'fallback', robot: shortRobot(w, h), chat, cards, expanded,
        }).headingLines
      assert.equal(lines({}), 2, `${w}x${h} expanded ${expanded}`)
      // The on-screen keyboard takes the height away: back to one line.
      assert.equal(lines({ bottomInset: 240 }), 1, `${w}x${h} expanded ${expanded}, keyboard up`)
      // So does text large enough that four two-line cards outgrow the window.
      assert.equal(lines({ rem: 32 }), expanded < 0 ? 1 : 2, `${w}x${h} expanded ${expanded}, 32px root`)
    }
  }
  // The boundary, and the count: an open card leaves the stack, so three remain.
  assert.equal(L.shortHeadingLines(236, 4), 2)
  assert.equal(L.shortHeadingLines(235, 4), 1)
  assert.equal(L.shortHeadingLines(235, 3), 2)
  assert.equal(L.shortHeadingLines(53, 1), 2)
  assert.equal(L.shortHeadingLines(52, 1), 1)
  assert.equal(L.shortHeadingLines(0, 0), 2, 'nothing to fit')
  // The root font size scales the cards: 24px still fits 348px, 26px does not.
  assert.equal(L.shortHeadingLines(348, 4, 24), 2)
  assert.equal(L.shortHeadingLines(348, 4, 26), 1)
  // Everywhere else the heading always has two lines.
  const card = [CARD, CARD]
  const desktop = L.chatPlacement(DESKTOP, 'orbit', 400)
  for (const mode of ['orbit', 'fallback'])
    assert.equal(
      L.computeLayout({
        view: DESKTOP, mode, robot: FRAMED, expanded: -1, cards: card,
        chat: { x: desktop.x, y: desktop.y, w: desktop.w, h: 400 },
      }).headingLines,
      2
    )
  assert.equal(
    L.computeLayout({
      view: PHONE, mode: 'orbit', robot: PHONE_ROBOT, expanded: -1,
      chat: { x: 10, y: 414, w: 370, h: 420 }, cards: [PHONE_CARD, PHONE_CARD],
    }).headingLines,
    2
  )
})

// The phone Ask capture (390 x 844): head and tray anchors as drawn, 140 px apart.
const PHONE_ASK = { head: { x: 193, y: 170 }, tray: { x: 193, y: 310 }, pxPerUnit: 150 }

test('phones: no card covers the robot, mittens included, and the sheet keeps its height', () => {
  // The silhouette covers what the capture shows: the mittens span x 145-251 and
  // y 238-267, the visor x 143-243 and y 120-215, the tray rim x 153-244 down to y 328.
  const parts = L.robotSilhouette(PHONE_ASK)
  const covered = (x, y) => parts.some((p) => x >= p.x && x <= p.x + p.w && y >= p.y && y <= p.y + p.h)
  for (const [x, y] of [
    [145, 252], [251, 252], [198, 238], [198, 267], // mittens
    [143, 170], [243, 170], [193, 120], [193, 215], // visor
    [153, 312], [244, 312], [193, 328], // tray rim
  ])
    assert.ok(covered(x, y), `the silhouette covers (${x}, ${y})`)
  const sheet = L.chatPlacement(PHONE, 'orbit', 420)
  assert.deepEqual(sheet, { kind: 'sheet', maxH: Math.round(844 * L.PHONE_SHEET_RATIO) })
  const chat = { x: 10, y: 844 - 10 - 420, w: 370, h: 420 }
  // Card heights before and after the compact phone face (excerpt hidden): both fit.
  for (const h of [78, 127]) {
    for (const expanded of [-1, 2]) {
      const cards = [0, 1, 2, 3].map((i) => ({ w: 152, h: i === expanded ? 368 : h }))
      const result = L.computeLayout({ view: PHONE, mode: 'orbit', robot: PHONE_ASK, chat, cards, expanded })
      const label = `cards ${h} px, expanded ${expanded}`
      assert.equal(result.mode, 'orbit', label)
      assert.ok(result.cardW >= L.COMPACT_CARD_MIN_W && result.cardW <= 152, label)
      const others = result.boxes.filter((_, i) => i !== expanded)
      assertNoOverlaps(others, label, L.CARD_GAP)
      assert.deepEqual(result.origin, expectedTip(PHONE_ASK))
      for (const box of result.boxes) {
        for (const part of parts) assert.equal(L.overlaps(box, part), false, label)
      }
      for (const box of others) {
        assert.ok(box.x >= 10 - 0.5 && box.x + box.w <= 380 + 0.5, `${label}: on screen`)
        assert.ok(box.y >= 10 - 0.5 && box.y + box.h <= chat.y - L.CARD_GAP + 0.5, `${label}: above the sheet`)
        for (const part of parts)
          assert.equal(L.overlaps(box, part, L.COMPACT_ROBOT_GAP - 0.5), false, `${label}: clear of the robot`)
      }
      // Ranks alternate: 01 and 03 on the left of the robot, 02 and 04 on the right.
      for (const [i, box] of result.boxes.entries())
        if (i !== expanded)
          assert.equal(box.x + box.w / 2 < PHONE_ASK.head.x, i % 2 === 0, `${label}: card ${i + 1} side`)
    }
  }
  // Before this fix, card 03 covered the left mitten and card 04 the right one.
  const before = [
    { x: 7, y: 258, w: 151, h: 127 },
    { x: 233, y: 263, w: 152, h: 127 },
  ]
  for (const box of before) assert.ok(parts.some((p) => L.overlaps(box, p, 0)), 'the old placement fails this test')
})

test('phones: the lead line is sized so whole words fit, at every width the layout picks', () => {
  const phone = block(`@media ${L.COMPACT_QUERY} {`)
  const border = Number(/^(\d+)px solid/.exec(declared(css, '.card', 'border'))[1])
  const [, padX] = declared(phone, '.cardFace', 'padding').split(' ').map(inRem)
  // The number and the smaller line share the first row; the lead line has the second to itself.
  assert.deepEqual(
    ['.numeral', '.cardHeading', '.cardTitle'].map((s) => [
      declared(phone, s, 'grid-row'),
      declared(phone, s, 'grid-column'),
    ]),
    [['1', '1'], ['1', '2'], ['2', '1 / -1']]
  )
  const size = declared(phone, '.cardTitle', 'font-size')
  const m = /^clamp\(([\d.]+)rem, calc\(\(var\(--card-w\) - ([\d.]+)rem - (\d+)px\) \/ ([\d.]+)\), ([\d.]+)rem\)$/.exec(size)
  assert.ok(m, size)
  const [min, pad, edges, divisor, max] = m.slice(1).map(Number)
  // The formula takes off exactly what the card spends on its borders and side padding, and
  // divides by 14 letters of the widest phone monospace (0.62em a letter; SF Mono is 0.618em).
  const LETTER = 0.62
  assert.equal(pad, 2 * padX)
  assert.equal(edges, 2 * border)
  assert.ok(Math.abs(divisor - 14 * LETTER) < 1e-9, String(divisor))
  const text = (w) => w - pad * 16 - edges
  const font = (w) => L.clamp(text(w) / divisor, min * 16, max * 16)
  const letters = (w) => Math.floor(text(w) / (LETTER * font(w)) + 1e-9)
  const widest = inRem(/^min\(([\d.]+rem),/.exec(declared(phone, '.stage', '--card-w'))[1]) * 16
  assert.equal(widest, 152)
  let before = { font: 0, letters: 0 }
  for (let w = L.COMPACT_CARD_MIN_W; w <= widest; w++) {
    // 14 letters from 114px, 13 from 107px, and never fewer than 12: the longest words in
    // today's titles are 13 letters, so they stay whole on a 360px-wide phone (108px cards)
    // and keep room for the ellipsis from 375px (122px cards).
    assert.ok(letters(w) >= (w >= 114 ? 14 : w >= 107 ? 13 : 12), `${w}px fits ${letters(w)} letters`)
    // A wider card never fits fewer letters or shrinks its text, so a heading never gains a
    // line as its card widens.
    assert.ok(font(w) >= before.font && letters(w) >= before.letters, `${w}px`)
    before = { font: font(w), letters: letters(w) }
  }
  assert.deepEqual([100, 108, 122, 124, 152].map(letters), [12, 13, 14, 14, 16])
  assert.deepEqual([100, 108, 122, 152].map((w) => +font(w).toFixed(2)), [11, 11, 11.98, 13])
  // The line height is absolute, so a card's height follows its line count alone; with the
  // above, a wider card is never taller, and the layout's width search cannot flip.
  assert.equal(declared(phone, '.cardTitle', 'line-height'), '1rem')
  assert.equal(declared(css, '.cardTitle', '-webkit-line-clamp'), '2')
  // The open card is as wide as the sheet and keeps the full size.
  assert.equal(
    declared(phone, ".card[data-expanded='true'] .cardTitle", 'font-size'),
    `${max}rem`
  )
})

test('anchors: a reused store is written in place, and left alone when the anchors go', () => {
  const host = { x: 0, y: 0, w: 1440, h: 900 }
  const anchors = {
    visible: true,
    head: { x: 360, y: 150 },
    tray: { x: 355, y: 225 },
    pxPerUnit: 120,
    hostWidth: 720,
    hostHeight: 450,
  }
  const out = L.robotStore()
  const first = L.anchorsToViewport(anchors, host, out)
  assert.equal(first, out, 'no new object per frame')
  assert.deepEqual(out, { head: { x: 720, y: 300 }, tray: { x: 710, y: 450 }, pxPerUnit: 240 })
  assert.deepEqual(L.anchorsToViewport(anchors, host), out, 'the same values without a store')
  for (const gone of [null, { ...anchors, visible: false }, { ...anchors, pxPerUnit: NaN }])
    assert.equal(L.anchorsToViewport(gone, host, out), null)
  assert.deepEqual(out, { head: { x: 720, y: 300 }, tray: { x: 710, y: 450 }, pxPerUnit: 240 })
})

test('opened written citations leave the phone sheet and short-window controls in view', () => {
  const cases = [
    { view: PHONE, chat: { x: 10, y: 450, w: 370, h: 384 }, robot: PHONE_ROBOT },
    { view: PHONE, chat: { x: 10, y: 450, w: 370, h: 384 }, robot: null },
    { view: { w: 667, h: 375, short: true, compact: false }, chat: { x: 10, y: 10, w: 300, h: 350 }, robot: null },
  ]
  for (const { view, chat, robot } of cases) {
    const input = { view, chat, robot, mode: robot ? 'orbit' : 'fallback', expanded: 1,
      cards: [PHONE_CARD, { w: chat.w, h: 250 }, PHONE_CARD] }
    const layout = L.computeLayout({ ...input, keepChatVisible: true })
    const opened = layout.boxes[1]
    if (view.compact) {
      assert.ok(opened.y >= 0 && opened.y + opened.h <= chat.y)
      assert.ok(layout.focus.maxH <= chat.y)
      assert.ok(L.computeLayout(input).boxes[1].y + opened.h > chat.y)
    } else {
      assert.ok(opened.x >= chat.x + chat.w && opened.x + layout.focus.w <= view.w)
    }
  }
})

test('written-answer typography, plate, quote and motion use the specified tokens', () => {
  const token = (name) => declared(css, '.stage', '--holo-' + name)
  for (const [name, value] of Object.entries({
    'answer-size': '1rem', 'answer-leading': '1.5625', 'answer-time': '180ms', uncited: '0.72',
    'cite-target': '44px', 'cite-height': '1.5rem', 'cite-width': '1.75rem', 'cite-padding': '0 0.4rem',
    'cite-radius': '6px', 'cite-size': '0.75rem', 'cite-weight': '600', 'cite-tracking': '0.04em',
    'plate-padding': '0 0.35rem', 'quote-radius': '2px',
  })) assert.equal(token(name), value, name)
  const phone = block(`@media ${L.COMPACT_QUERY} {`)
  assert.equal(declared(phone, '.stage', '--holo-answer-size'), '0.9375rem')
  assert.equal(declared(phone, '.stage', '--holo-answer-leading'), '1.55')
  const own = (selector, prop) => declared(css.replace(/,\s*\n\s*/g, ', '), selector, prop)
  assert.equal(own('.answerText', 'color'), 'var(--holo-text)')
  assert.equal(own('.answerText', 'font-size'), 'var(--holo-answer-size)')
  assert.equal(own('.answerText', 'line-height'), 'var(--holo-answer-leading)')
  assert.equal(own('.citeRow', 'flex-wrap'), 'wrap')
  assert.equal(own('.cite', 'min-width'), 'var(--holo-cite-target)')
  assert.equal(own('.cite', 'min-height'), 'var(--holo-cite-target)')
  assert.equal(own('.cite span', 'background'), 'var(--holo-cite-fill)')
  assert.equal(own('.cite span', 'color'), 'var(--holo-cite-ink)')
  assert.equal(own(".card[data-cited='true'] .numeral", 'padding'), 'var(--holo-plate-padding)')
  assert.equal(own('.passageText mark', 'background'), 'var(--holo-quote)')
  assert.equal(own('.passageText mark', 'color'), 'inherit')
  assert.equal(own('.passageText mark', 'border-radius'), 'var(--holo-quote-radius)')
  assert.equal(own(".card[data-cited='false']", 'opacity'), 'var(--holo-uncited)')
  assert.equal(own(".card[data-cited='false']:not([data-dimmed='true']):is(:hover, :focus-within, [data-expanded='true'])", 'opacity'), '1')
  assert.match(own('.answerBlock', 'animation'), /holo-answer-in var\(--holo-answer-time\)/)
  assert.doesNotMatch(block('@keyframes holo-answer-in'), /transform|filter|translate/)
  const reduced = block('@media (prefers-reduced-motion: reduce)')
  assert.equal(declared(reduced, '.answerBlock', 'animation'), 'none')
  assert.equal(declared(reduced, '.card[data-cited] .numeral', 'transition'), 'none')
})
