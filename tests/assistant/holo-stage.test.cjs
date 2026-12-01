/* eslint-disable @typescript-eslint/no-require-imports -- Existing Node/TypeScript test-loader convention. */
// The hologram stage (components/studio/assistant/holo/stage.ts), the seam between the
// scene's anchors and the glass windows, run against a fake window, ResizeObserver,
// rAF and the real anchor channel: scaling, the orbit/fallback switch and its delays,
// the first placement while the scene eases into Ask, the robot's bob, reduced motion,
// the failure path and disposal.
// Usage: node --test tests/assistant/holo-stage.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createLoader } = require('../helpers/assistant-loader.cjs')

const root = path.resolve(__dirname, '../..')
const load = createLoader()
// One loader, so the stage and these tests share the layout module (and its spy).
const L = load(path.join(root, 'components/studio/assistant/holo/layout.ts'))
const { createHoloStage } = load(
  path.join(root, 'components/studio/assistant/holo/stage.ts')
)
const { createAnchorChannel } = load(path.join(root, 'lib/studio-anchors.ts'))

let solves = 0
const computeLayout = L.computeLayout
L.computeLayout = (input) => {
  solves++
  return computeLayout(input)
}

/** Listener bookkeeping shared by the fake window, visual viewport and media queries. */
function target(extra = {}) {
  const listeners = new Map()
  return Object.assign(
    {
      addEventListener(type, fn) {
        if (!listeners.has(type)) listeners.set(type, new Set())
        listeners.get(type).add(fn)
      },
      removeEventListener(type, fn) {
        listeners.get(type)?.delete(fn)
      },
      emit(type) {
        for (const fn of [...(listeners.get(type) ?? [])]) fn({ type })
      },
      get listenerCount() {
        let n = 0
        for (const set of listeners.values()) n += set.size
        return n
      },
    },
    extra
  )
}

const CARD = { w: 216, h: 193 }
const PHONE_CARD = { w: 152, h: 110 }
// The assistant framing at 1440 x 900, as the layout tests use it.
const FRAMED = {
  head: { x: 893, y: 360 },
  tray: { x: 885, y: 540 },
  pxPerUnit: 300,
}

/**
 * A fake window and stage DOM. The host spans the viewport, and the scene publishes
 * anchors at half the host's resolution, so the stage must scale them by two.
 */
function setup({
  w = 1440,
  h = 900,
  compact = false,
  short = false,
  cards = 0,
  card = CARD,
} = {}) {
  const clock = { t: 1000 }
  const frames = new Map()
  let nextFrame = 1
  const queries = []
  const observers = []
  const visualViewport = target({ height: h, offsetTop: 0 })
  const win = target({
    innerWidth: w,
    innerHeight: h,
    visualViewport,
    performance: { now: () => clock.t },
    requestAnimationFrame(fn) {
      frames.set(nextFrame, fn)
      return nextFrame++
    },
    cancelAnimationFrame(id) {
      frames.delete(id)
    },
    matchMedia(media) {
      const query = target({
        media,
        matches: media === L.SHORT_QUERY ? short : compact,
      })
      queries.push(query)
      return query
    },
    ResizeObserver: class {
      constructor(callback) {
        this.callback = callback
        this.targets = new Set()
        this.disconnected = false
        observers.push(this)
      }
      observe(el) {
        this.targets.add(el)
        this.disconnected = false
      }
      disconnect() {
        this.targets.clear()
        this.disconnected = true
      }
    },
  })
  const vars = {}
  const part = () => ({
    attrs: {},
    style: {},
    setAttribute(name, value) {
      this.attrs[name] = value
    },
  })
  const chatHeight = 300
  const chat = {
    offsetHeight: chatHeight,
    getBoundingClientRect: () => ({
      left: 10,
      top: h - Math.round(h * 0.55) - 10,
      width: w - 20,
      height: Math.round(h * 0.55),
    }),
  }
  const cardEls = Array.from({ length: cards }, (_, i) => ({
    dataset: { runId: 'run-1', hitKey: `hit-${i + 1}`, rank: String(i + 1) },
    offsetWidth: card.w,
    offsetHeight: card.h,
    style: {},
  }))
  const threadEls = Array.from({ length: cards }, () => {
    const parts = { glow: part(), core: part(), flow: part(), spark: part() }
    return {
      dataset: { state: 'off' },
      parts,
      querySelector: (selector) => parts[/data-part=(\w+)/.exec(selector)[1]],
    }
  })
  const stage = {
    ownerDocument: { defaultView: win },
    dataset: {},
    style: {
      setProperty(name, value) {
        vars[name] = value
      },
    },
    querySelector: (selector) =>
      selector === '[data-holo-chat]' ? chat : null,
    querySelectorAll: (selector) =>
      selector === '[data-holo-card]'
        ? cardEls
        : selector === '[data-holo-thread]'
          ? threadEls
          : [],
  }
  const host = {
    getBoundingClientRect: () => ({ left: 0, top: 0, width: w, height: h }),
  }
  const channel = createAnchorChannel()
  /** Anchors in the scene's half-resolution host pixels. */
  const publish = (robot, extra = {}) =>
    channel.publish(
      robot && {
        visible: true,
        head: { x: robot.head.x / 2, y: robot.head.y / 2 },
        tray: { x: robot.tray.x / 2, y: robot.tray.y / 2 },
        pxPerUnit: robot.pxPerUnit / 2,
        hostWidth: w / 2,
        hostHeight: h / 2,
        ...extra,
      }
    )
  const items = cardEls.map((_, i) => ({ key: `hit-${i + 1}`, rank: i + 1 }))
  const state = (overrides = {}) => ({
    runId: 'run-1',
    items,
    selectedKey: null,
    reducedMotion: false,
    sceneReady: true,
    ...overrides,
  })
  /** Runs queued frames at `t`, as the browser would. */
  const flush = (t) => {
    clock.t = t
    const due = [...frames]
    frames.clear()
    for (const [, fn] of due) fn(t)
  }
  /** Steps frame by frame from the current time to `until`. */
  const runTo = (until, every = 16) => {
    while (clock.t + every <= until) flush(clock.t + every)
    flush(until)
  }
  const mount = (overrides) => {
    const holo = createHoloStage({ stage, channel, host: () => host })
    holo.update(state(overrides))
    return holo
  }
  return {
    clock,
    frames,
    queries,
    observers,
    win,
    visualViewport,
    stage,
    vars,
    cardEls,
    threadEls,
    channel,
    publish,
    state,
    flush,
    runTo,
    mount,
    chatHeight,
  }
}

function translate(el) {
  const m = /translate3d\((-?[\d.]+)px, (-?[\d.]+)px, 0\) scale\(([\d.]+)\)/.exec(
    el.style.transform
  )
  assert.ok(m, `transform: ${el.style.transform}`)
  return { x: Number(m[1]), y: Number(m[2]), scale: Number(m[3]) }
}

const DESKTOP = { w: 1440, h: 900, compact: false, bottomInset: 0 }

test('stage: scales the anchors to the host, orbits, and launches cards and threads from the body tip', () => {
  const s = setup({ cards: 2 })
  s.publish(FRAMED)
  const holo = s.mount()
  assert.equal(s.stage.dataset.holoLive, 'true')
  assert.equal(s.stage.dataset.holoMode, 'orbit', 'a framed robot orbits at once')
  const orbit = L.chatPlacement(DESKTOP, 'orbit', s.chatHeight)
  assert.equal(s.vars['--chat-x'], `${orbit.x}px`)
  assert.equal(s.vars['--chat-y'], `${orbit.y}px`)
  // The anchors were published at half resolution: the tip lands at (886.28, 511.2).
  const first = translate(s.cardEls[0])
  assert.deepEqual(first, {
    x: 886.28 - CARD.w / 2,
    y: 511.2 - CARD.h / 2,
    scale: 0.2,
  })
  assert.equal(s.frames.size, 1, 'the launch animates')
  s.runTo(4000)
  // Settled on the layout's boxes (give or take the gentle bob), at full size.
  const layout = L.computeLayout({
    view: DESKTOP,
    mode: 'orbit',
    robot: FRAMED,
    chat: { x: orbit.x, y: orbit.y, w: orbit.w, h: s.chatHeight },
    cards: [CARD, CARD],
    expanded: -1,
  })
  s.cardEls.forEach((el, i) => {
    const at = translate(el)
    assert.equal(at.scale, 1)
    assert.ok(Math.abs(at.x - layout.boxes[i].x) <= 3.01, `card ${i} x`)
    assert.ok(Math.abs(at.y - layout.boxes[i].y) <= 4.01, `card ${i} y`)
    assert.equal(el.style.opacity, '')
  })
  for (const thread of s.threadEls) {
    assert.equal(thread.dataset.state, 'on')
    for (const part of ['glow', 'core', 'flow']) {
      assert.match(thread.parts[part].attrs.d, /^M886\.3 511\.2C/, 'threads start at the tip')
    }
    assert.equal(thread.parts.core.style.strokeDashoffset, '0.0000')
  }
  holo.dispose()
})

test('stage: leaves orbit 350 ms after the robot goes, and returns 120 ms after it comes back', () => {
  const s = setup({ cards: 1 })
  s.publish(FRAMED)
  const holo = s.mount()
  s.runTo(2000)
  assert.equal(s.stage.dataset.holoMode, 'orbit')
  s.publish({ ...FRAMED }, { visible: false })
  s.runTo(2000 + 330)
  assert.equal(s.stage.dataset.holoMode, 'orbit', 'a brief loss holds orbit')
  s.runTo(2000 + 370)
  assert.equal(s.stage.dataset.holoMode, 'fallback')
  const fallback = L.chatPlacement(DESKTOP, 'fallback', s.chatHeight)
  assert.equal(s.vars['--chat-x'], `${fallback.x}px`)
  assert.equal(s.threadEls[0].dataset.state, 'off', 'no threads without the robot')
  s.publish(FRAMED)
  s.runTo(2400 + 100)
  assert.equal(s.stage.dataset.holoMode, 'fallback')
  s.runTo(2400 + 140)
  assert.equal(s.stage.dataset.holoMode, 'orbit')
  // Threads draw on again from the moment orbit returns.
  assert.notEqual(s.threadEls[0].parts.core.style.strokeDashoffset, '0.0000')
  holo.dispose()
})

test('stage: opening from a turned view waits for the settled framing, so the chat never slides across the robot', () => {
  const s = setup({ cards: 1 })
  // The snapshot at mount was drawn at the visitor's pose, before the panel opened.
  s.publish(FRAMED, { visible: false })
  const holo = s.mount()
  assert.equal(s.stage.dataset.holoMode, 'pending')
  assert.equal(s.vars['--chat-x'], undefined, 'the chat is not placed yet')
  assert.equal(s.cardEls[0].style.transform, undefined, 'nor are the cards')
  assert.equal(s.frames.size, 1, 'the stage keeps checking')
  // The camera eases in; the robot is not orbitable yet, and fallback is not taken mid-ease.
  s.publish(FRAMED, { visible: false, settling: true })
  s.runTo(1400)
  assert.equal(s.stage.dataset.holoMode, 'pending')
  // About 560 ms into the ease the robot can be orbited: orbit is safe to take at once.
  s.publish(FRAMED, { settling: true })
  s.flush(1416)
  assert.equal(s.stage.dataset.holoMode, 'orbit')
  assert.equal(s.vars['--chat-x'], `${L.chatPlacement(DESKTOP, 'orbit').x}px`)
  assert.equal(s.stage.dataset.holoPlaced, undefined, 'the first position does not slide')
  assert.ok(translate(s.cardEls[0]).scale < 0.3, 'cards still launch from the tip')
  s.runTo(1600)
  assert.equal(s.stage.dataset.holoPlaced, 'true', 'later moves animate')
  holo.dispose()

  // An ease that ends with the robot still unorbitable falls back once settled, not before.
  const t = setup()
  t.publish(FRAMED, { visible: false })
  const other = t.mount()
  t.publish(FRAMED, { visible: false, settling: true })
  t.runTo(1600)
  assert.equal(t.stage.dataset.holoMode, 'pending')
  t.publish(FRAMED, { visible: false, settling: false })
  t.flush(1616)
  assert.equal(t.stage.dataset.holoMode, 'fallback')
  assert.equal(t.vars['--chat-x'], `${L.chatPlacement(DESKTOP, 'fallback', t.chatHeight).x}px`)
  assert.equal(t.stage.dataset.holoPlaced, undefined, 'placed without sliding')
  other.dispose()
})

test('stage: the first placement waits only while it must', () => {
  // No robot at all: fallback at once.
  {
    const s = setup()
    s.publish(null)
    const holo = s.mount()
    assert.equal(s.stage.dataset.holoMode, 'fallback')
    holo.dispose()
  }
  // A scene that is not ready: fallback at once.
  {
    const s = setup()
    s.publish(FRAMED, { visible: false })
    const holo = s.mount({ sceneReady: false })
    assert.equal(s.stage.dataset.holoMode, 'fallback')
    holo.dispose()
  }
  // A scene that never publishes again (the robot stays out of view): decided by the cap.
  {
    const s = setup()
    s.publish(FRAMED, { visible: false })
    const holo = s.mount()
    s.runTo(1000 + 1150)
    assert.equal(s.stage.dataset.holoMode, 'pending')
    s.runTo(1000 + 1220)
    assert.equal(s.stage.dataset.holoMode, 'fallback')
    holo.dispose()
  }
  // A publisher without the settling flag: the first publish after mount decides.
  {
    const s = setup()
    s.publish(FRAMED, { visible: false })
    const holo = s.mount()
    s.publish(FRAMED, { visible: false })
    s.flush(1016)
    assert.equal(s.stage.dataset.holoMode, 'fallback')
    holo.dispose()
  }
})

test('stage: the idle bob translates the solved layout instead of solving it again', () => {
  const s = setup({ cards: 3 })
  s.publish(FRAMED)
  const holo = s.mount()
  s.runTo(4000)
  const before = solves
  const settled = translate(s.cardEls[0])
  // Sixty frames of a +/-9 px bob, the robot moving bodily.
  for (let i = 0; i < 60; i++) {
    const dy = 9 * Math.sin(i / 4)
    s.publish({
      ...FRAMED,
      head: { x: FRAMED.head.x, y: FRAMED.head.y + dy },
      tray: { x: FRAMED.tray.x, y: FRAMED.tray.y + dy },
    })
    s.flush(4000 + (i + 1) * 16)
  }
  assert.equal(solves - before, 0, 'no re-solve while the robot bobs')
  // The cards follow the robot: hold it 8 px lower and they settle 8 px lower.
  const low = (robot) => ({
    ...robot,
    head: { x: robot.head.x, y: robot.head.y + 8 },
    tray: { x: robot.tray.x, y: robot.tray.y + 8 },
  })
  s.publish(low(FRAMED))
  s.runTo(4000 + 60 * 16 + 3000)
  const followed = translate(s.cardEls[0])
  assert.ok(Math.abs(followed.y - settled.y - 8) <= 8.02, 'the card follows the tray')
  assert.match(s.threadEls[0].parts.core.attrs.d, /^M886\.3 519\.2C/, 'threads leave the live tip')
  assert.equal(solves - before, 0)
  // A real move, or the head turning against the tray, solves again.
  s.publish({
    ...FRAMED,
    head: { x: FRAMED.head.x - 40, y: FRAMED.head.y },
    tray: { x: FRAMED.tray.x - 40, y: FRAMED.tray.y },
  })
  s.flush(clock(s) + 16)
  assert.equal(solves - before, 1, 'moving 40 px solves again')
  s.publish({
    ...FRAMED,
    head: { x: FRAMED.head.x - 34, y: FRAMED.head.y },
    tray: { x: FRAMED.tray.x - 40, y: FRAMED.tray.y },
  })
  s.flush(clock(s) + 16)
  assert.equal(solves - before, 2, 'the head turning against the tray solves again')
  holo.dispose()
})

function clock(s) {
  return s.clock.t
}

test('stage: under reduced motion cards appear in place, threads are drawn whole, and the loop stops', () => {
  const s = setup({ cards: 2 })
  s.publish(FRAMED)
  const holo = s.mount({ reducedMotion: true })
  s.runTo(2000)
  for (const el of s.cardEls) assert.equal(translate(el).scale, 1, 'no launch from the tip')
  for (const thread of s.threadEls) {
    assert.equal(thread.parts.core.style.strokeDashoffset, '0.0000', 'drawn whole')
    assert.equal(thread.parts.spark.style.opacity, '0', 'no travelling spark')
  }
  const placed = s.cardEls.map((el) => el.style.transform)
  s.runTo(2500)
  assert.equal(s.frames.size, 0, 'nothing moves, so no frame is queued')
  assert.deepEqual(s.cardEls.map((el) => el.style.transform), placed, 'no bob')
  // A new publish draws one frame and stops again.
  s.publish(FRAMED)
  assert.equal(s.frames.size, 1)
  s.flush(2516)
  assert.equal(s.frames.size, 0)
  holo.dispose()
})

test('stage: a failure hands the windows back to the static layout and stops the loop', async () => {
  const s = setup({ cards: 1 })
  s.publish(FRAMED)
  const errors = []
  const queue = globalThis.queueMicrotask
  globalThis.queueMicrotask = (fn) => {
    try {
      fn()
    } catch (error) {
      errors.push(error)
    }
  }
  try {
    const holo = s.mount()
    s.runTo(1500)
    assert.ok(s.cardEls[0].style.transform)
    assert.equal(s.stage.dataset.holoHeadingLines, '2')
    s.threadEls[0].parts.glow.setAttribute = () => {
      throw new Error('broken thread')
    }
    // Move the robot so the thread path changes and is written.
    s.publish({
      ...FRAMED,
      head: { x: FRAMED.head.x - 60, y: FRAMED.head.y },
      tray: { x: FRAMED.tray.x - 60, y: FRAMED.tray.y },
    })
    s.flush(1516)
    assert.deepEqual(errors.map((error) => error.message), ['broken thread'], 'reported, not thrown')
    assert.equal(s.stage.dataset.holoLive, undefined)
    assert.equal(s.stage.dataset.holoMode, undefined)
    assert.equal(s.stage.dataset.holoHeadingLines, undefined, 'the static grid keeps one line')
    assert.equal(s.cardEls[0].style.transform, '')
    assert.equal(s.cardEls[0].style.opacity, '')
    assert.equal(s.frames.size, 0, 'no frame queued')
    // Later anchors and updates leave the static layout alone.
    s.publish(FRAMED)
    holo.update(s.state())
    assert.equal(s.frames.size, 0)
    assert.equal(s.cardEls[0].style.transform, '')
    holo.dispose()
  } finally {
    globalThis.queueMicrotask = queue
  }
})

test('stage: disposal leaves no listener, observer, subscription or frame behind', () => {
  const s = setup({ cards: 2 })
  s.publish(FRAMED)
  const holo = s.mount()
  assert.ok(s.win.listenerCount > 0 && s.visualViewport.listenerCount > 0)
  assert.deepEqual(
    s.queries.map((q) => [q.media, q.listenerCount]),
    [
      [L.COMPACT_QUERY, 1],
      [L.SHORT_QUERY, 1],
    ]
  )
  assert.equal(s.observers.length, 1)
  assert.equal(s.observers[0].targets.size, 4, 'host, chat and both cards')
  assert.equal(s.frames.size, 1)
  holo.dispose()
  holo.dispose()
  assert.equal(s.win.listenerCount, 0)
  assert.equal(s.visualViewport.listenerCount, 0)
  assert.deepEqual(
    s.queries.map((q) => q.listenerCount),
    [0, 0]
  )
  assert.equal(s.observers[0].disconnected, true)
  assert.equal(s.frames.size, 0, 'the queued frame is cancelled')
  s.publish(FRAMED)
  assert.equal(s.frames.size, 0, 'the channel no longer reaches the stage')
})

test('stage: a compact viewport uses the bottom sheet, sized from the viewport', () => {
  const s = setup({ w: 390, h: 844, compact: true, cards: 2, card: PHONE_CARD })
  s.publish({ head: { x: 200, y: 170 }, tray: { x: 196, y: 260 }, pxPerUnit: 160 })
  const holo = s.mount()
  assert.equal(s.stage.dataset.holoCompact, 'true')
  assert.equal(s.vars['--chat-x'], undefined, 'the sheet is placed by CSS')
  assert.equal(s.vars['--chat-max-h'], `${Math.round(844 * L.PHONE_SHEET_RATIO)}px`)
  holo.dispose()
})

test('stage: a short window stacks compact cards clear of the robot, at once, with no orbit', () => {
  // 844 x 390, a landscape phone: not compact, so the desktop framing; the robot's
  // head at 62% and 40% of the window, as the desktop framing puts it.
  const robot = { head: { x: 523, y: 156 }, tray: { x: 520, y: 234 }, pxPerUnit: 130 }
  const s = setup({ w: 844, h: 390, short: true, cards: 4, card: { w: 192, h: 46 } })
  s.publish(robot, { settling: true })
  const holo = s.mount()
  assert.equal(s.stage.dataset.holoShort, 'true')
  assert.equal(s.stage.dataset.holoMode, 'fallback', 'no wait for the framing, and no orbit')
  const view = { w: 844, h: 390, compact: false, short: true, bottomInset: 0 }
  const placement = L.chatPlacement(view, 'fallback', s.chatHeight)
  assert.equal(s.vars['--chat-y'], `${placement.y}px`)
  assert.equal(s.vars['--chat-max-h'], `${placement.maxH}px`)
  const layout = L.computeLayout({
    view,
    mode: 'fallback',
    robot,
    chat: { x: placement.x, y: placement.y, w: placement.w, h: Math.min(s.chatHeight, placement.maxH) },
    cards: Array.from({ length: 4 }, () => ({ w: 192, h: 46 })),
    expanded: -1,
  })
  assert.equal(s.vars['--card-w'], `${layout.cardW}px`, 'the column sets the card width')
  s.runTo(4000)
  s.cardEls.forEach((el, i) => {
    const at = translate(el)
    // Centred on its box (the fake card keeps its own width; the browser applies --card-w).
    const box = layout.boxes[i]
    assert.ok(Math.abs(at.x + 96 - (box.x + box.w / 2)) < 0.5, `card ${i} x`)
    assert.ok(Math.abs(at.y + 23 - (box.y + box.h / 2)) < 0.5, `card ${i} y`)
  })
  holo.dispose()
})

test("stage: a short window says how many lines a heading may take, and seats the open card in the chat's place", () => {
  const robot = { head: { x: 523, y: 156 }, tray: { x: 520, y: 234 }, pxPerUnit: 130 }
  const view = { w: 844, h: 390, compact: false, short: true, bottomInset: 0 }
  // Four closed cards fit the 348px between the margins with two lines each.
  const s = setup({ w: 844, h: 390, short: true, cards: 4, card: { w: 192, h: 53 } })
  s.publish(robot, { settling: true })
  const holo = s.mount()
  assert.equal(s.stage.dataset.holoHeadingLines, '2')
  // An open card sits where the chat sits (the stylesheet hides the chat meanwhile) and may
  // grow to the chat's height; the three left in the column close ranks and keep two lines.
  const place = L.chatPlacement(view, 'fallback', s.chatHeight)
  s.cardEls[1].offsetHeight = 300
  holo.update(s.state({ selectedKey: 'hit-2' }))
  assert.equal(s.vars['--focus-w'], `${place.w}px`)
  assert.equal(s.vars['--focus-max-h'], `${place.maxH}px`)
  assert.equal(s.vars['--chat-x'], `${place.x}px`, 'the chat keeps its place underneath')
  assert.equal(s.stage.dataset.holoHeadingLines, '2')
  const layout = L.computeLayout({
    view,
    mode: 'fallback',
    robot,
    chat: { x: place.x, y: place.y, w: place.w, h: Math.min(s.chatHeight, place.maxH) },
    cards: [53, 300, 53, 53].map((h) => ({ w: 192, h })),
    expanded: 1,
  })
  assert.deepEqual(layout.boxes[1], { x: place.x, y: place.y, w: place.w, h: 300 })
  s.runTo(4000)
  s.cardEls.forEach((el, i) => {
    const at = translate(el)
    // Centred on its box (the fake card keeps its own width; the browser applies the
    // chat's width to the open card and --card-w to the others). Each box is as tall as
    // its card, so the tops meet.
    const box = layout.boxes[i]
    assert.ok(Math.abs(at.x + 96 - (box.x + box.w / 2)) < 0.5, `card ${i} x`)
    assert.ok(Math.abs(at.y - box.y) < 0.5, `card ${i} y`)
  })
  // Closing it hands the place back and restacks all four.
  s.cardEls[1].offsetHeight = 53
  holo.update(s.state())
  assert.equal(s.vars['--card-w'], `${layout.cardW}px`)
  assert.equal(s.stage.dataset.holoHeadingLines, '2')
  holo.dispose()

  // Text large enough that four two-line cards outgrow the window: one line each, until a
  // card opens and three remain. The size is read from the root element.
  const big = setup({ w: 844, h: 390, short: true, cards: 4, card: { w: 192, h: 46 } })
  const rootEl = {}
  let fontSize = '26px'
  big.stage.ownerDocument.documentElement = rootEl
  big.win.getComputedStyle = (el) => {
    assert.equal(el, rootEl)
    return { fontSize }
  }
  big.publish(robot, { settling: true })
  const large = big.mount()
  assert.equal(big.stage.dataset.holoHeadingLines, '1')
  large.update(big.state({ selectedKey: 'hit-1' }))
  assert.equal(big.stage.dataset.holoHeadingLines, '2')
  large.update(big.state())
  assert.equal(big.stage.dataset.holoHeadingLines, '1')
  // Back at the usual size (read again when the window changes), two lines fit; a size
  // that cannot be read counts as 16px.
  for (const size of ['16px', '']) {
    fontSize = '26px'
    big.win.emit('resize')
    big.flush(big.clock.t + 16)
    assert.equal(big.stage.dataset.holoHeadingLines, '1')
    fontSize = size
    big.win.emit('resize')
    big.flush(big.clock.t + 16)
    assert.equal(big.stage.dataset.holoHeadingLines, '2', `root font size "${size}"`)
  }
  large.dispose()

  // Every other layout always allows two.
  const desktop = setup({ cards: 2 })
  desktop.publish(FRAMED)
  const wide = desktop.mount()
  assert.equal(desktop.stage.dataset.holoHeadingLines, '2')
  wide.dispose()
  const phone = setup({ w: 390, h: 844, compact: true, cards: 2, card: PHONE_CARD })
  phone.publish({ head: { x: 200, y: 170 }, tray: { x: 196, y: 260 }, pxPerUnit: 160 })
  const narrow = phone.mount()
  assert.equal(phone.stage.dataset.holoHeadingLines, '2')
  narrow.dispose()
})

test('written citations give CSS control of opacity even during card launch', () => {
  for (const reducedMotion of [false, true]) {
    const s = setup({ cards: 3 })
    const control = { reducedMotion, sceneReady: false }
    const holo = s.mount(control)
    assert.ok(s.cardEls.some((el) => el.style.opacity !== ''))
    holo.update(s.state({ ...control, writtenAnswer: true }))
    assert.ok(s.cardEls.every((el) => el.style.opacity === ''))
    s.flush(s.clock.t + 16)
    assert.ok(s.cardEls.every((el) => el.style.opacity === ''))
    holo.dispose()
  }
})

test('an enabled desktop chooses one layout for all cards until its window is resized', () => {
  const s = setup({ w: 800, h: 500, cards: 4 })
  const options = { generationEnabled: true, reducedMotion: true }
  const robot = { head: { x: 495, y: 200 }, tray: { x: 495, y: 298 }, pxPerUnit: 170 }
  s.publish(robot)
  const stage = s.mount(options)
  s.runTo(2500)
  assert.equal(s.stage.dataset.holoMode, 'fallback')
  for (const selectedKey of ['hit-1', 'hit-4', null]) {
    stage.update(s.state({ ...options, selectedKey, writtenAnswer: !!selectedKey }))
    s.publish({ ...robot, head: { x: 520, y: 185 } })
    s.runTo(s.clock.t + 500)
    assert.equal(s.stage.dataset.holoMode, 'fallback')
  }
  s.win.innerWidth = 1024
  s.win.emit('resize')
  s.runTo(s.clock.t + 500)
  assert.equal(s.stage.dataset.holoMode, 'orbit')
  s.publish({ ...robot, head: { x: 380, y: 190 } })
  s.runTo(s.clock.t + 500)
  assert.equal(s.stage.dataset.holoMode, 'orbit')
  stage.dispose()
})
