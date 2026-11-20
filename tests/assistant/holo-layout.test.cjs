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
const css = fs.readFileSync(
  path.join(root, 'components/studio/assistant/assistant.module.css'),
  'utf8'
)

const DESKTOP = { w: 1440, h: 900, compact: false, bottomInset: 0 }
const PHONE = { w: 390, h: 844, compact: true, bottomInset: 0 }
const CARD = { w: 216, h: 193 }
const PHONE_CARD = { w: 152, h: 110 }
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
      assert.deepEqual(result.origin, robot.tray)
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

test('threads: from the tray to the nearest card edge, rising first; none from inside a card', () => {
  const card = { x: 500, y: 100, w: 200, h: 150 }
  const tray = { x: 885, y: 540 }
  const end = L.nearestEdgePoint(card, tray)
  assert.deepEqual(end, { x: 700, y: 250 })
  assert.equal(L.nearestEdgePoint(card, { x: 600, y: 150 }), null)
  const { d, points } = L.threadCurve(tray, end)
  assert.match(d, /^M885 540C/)
  assert.match(d, / 700 250$/)
  assert.ok(points[1].y < tray.y)
  assert.deepEqual(L.cubicPoint(points, 0), tray)
  assert.deepEqual(L.cubicPoint(points, 1), end)
  const mid = L.cubicPoint(points, 0.5)
  assert.ok(mid.x < tray.x && mid.x > end.x)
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
    const body = L.robotBody(robot)
    assert.ok(body.y < robot.head.y && body.y + body.h < robot.tray.y)
    for (const card of cards) {
      const path = L.threadPath(robot.tray, card, body)
      assert.ok(path, 'a thread for every card outside the tray')
      for (const segment of path.segments)
        assert.equal(L.cubicCrosses(segment, body, 200), false, path.d)
      assert.deepEqual(path.segments[0][0], robot.tray)
      const end = path.segments[path.segments.length - 1][3]
      assert.equal(L.nearestEdgePoint(card, end), null, 'ends on the card')
      assert.deepEqual(L.pathPoint(path.segments, 0), robot.tray)
      assert.deepEqual(L.pathPoint(path.segments, 1), end)
    }
  }
  // Without a robot to avoid, the thread is the plain rising curve.
  const card = { x: 500, y: 100, w: 200, h: 150 }
  const plain = L.threadPath({ x: 885, y: 540 }, card, null)
  assert.equal(plain.d, L.threadCurve({ x: 885, y: 540 }, { x: 700, y: 250 }).d)
  // Side cards that already clear the body keep the rim-hugging curve.
  const side = { x: 1019, y: 328, w: 216, h: 212 }
  const sidePath = L.threadPath(FRAMED.tray, side, L.robotBody(FRAMED))
  assert.equal(sidePath.segments.length, 1)
  // The direct curve to a card above the robot does cross it: the router matters.
  const above = { x: 652, y: 38, w: 216, h: 212 }
  const direct = L.threadCurve(FRAMED.tray, L.nearestEdgePoint(above, FRAMED.tray))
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
    queries.filter((q) => /max-width|aspect-ratio|pointer/.test(q)),
    [rule.COMPACT_QUERY]
  )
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

test('launch: cards stagger by 90ms and, from the tray, start just past the shard glow peak', () => {
  assert.equal(L.LAUNCH_STAGGER_MS, 90)
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => L.launchDelay(i, false)),
    [0, 90, 180, 270]
  )
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => L.launchDelay(i, true)),
    [180, 270, 360, 450]
  )
  // Motion-lane shard i rises for 0.9s from i * 70ms; its glow peaks at 12% of
  // the rise. Each card starts after its shard's peak and before it is gone.
  for (let i = 0; i < 4; i++) {
    const shardStart = i * 70
    const age = L.launchDelay(i, true) - shardStart
    assert.ok(age > 0.12 * 900 && age < 900, `card ${i} at shard age ${age}`)
  }
})

// ---------- Contrast against the brightest room pixels ----------

const hex = (value) => {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value.trim())
  return [1, 2, 3].map((i) => parseInt(m[i], 16))
}
const rgba = (value) => {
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
    const row = over(rgba('rgba(3, 18, 23, 0.72)'), base)
    assert.ok(L.contrastRatio(hex('#93d3db'), row) >= 4.5)
    // Error text on its own panel.
    const error = over(rgba('rgba(58, 12, 20, 0.82)'), base)
    assert.ok(L.contrastRatio(hex('#ffe8e8'), error) >= 4.5)
    assert.ok(L.contrastRatio(hex('#f7d3d3'), error) >= 4.5)
  }
  // Without backdrop-filter support the denser chat fill carries it alone.
  const fallback = rgba(
    /@supports not[\s\S]*?\.chat \{\s*background: (rgba\([^)]+\))/.exec(css)[1]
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
    /\.card\[data-expanded='true'\] \{[^}]*?(rgba\(6, 22, 28, [\d.]+\))/.exec(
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

test('stylesheet: 44px targets, cyan focus rings, the phone sheet and reduced motion', () => {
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
  assert.equal(token('--holo-core').toLowerCase(), '#7ff3ff')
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
