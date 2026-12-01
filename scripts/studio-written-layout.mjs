import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// Run in the page. Capture the last displayed boxes at activation, before React expands the card.
async function watchOpening(face) {
  const cards = [...document.querySelectorAll('[data-holo-card]')]
  const positions = () => cards.map(el => {
    const {x, y} = el.getBoundingClientRect()
    const place = el.dataset.dimmedPlace || 'current'
    const old = el.previousElementSibling
    let blend = null
    if (old?.inert && old.getAttribute('aria-hidden') === 'true') {
      const duration = (node, id) => node.getAnimations().find(a => a.id === id)?.effect.getTiming().duration
      blend = { out: duration(old, 'passage-form-out'), in: duration(el, 'passage-form-in'),
        mixed: [el, old].every(node => { const opacity = +getComputedStyle(node).opacity; return opacity > 0 && opacity < 1 }) }
    }
    return {x, y, place, form: place === 'current' ? 'full' : place, blend}
  })
  const frame = () => new Promise(done => requestAnimationFrame(done))
  // Exercise an opening from the returned orbit, including its actual incoming velocity.
  const ready = performance.now() + 1200
  while (performance.now() < ready) await frame()
  let previous = {time: await frame(), cards: positions()}
  let last = {time: await frame(), cards: positions()}
  const frames = []
  let ticket, clickTime
  function sample(time) {
    previous = last
    last = {time, cards: positions()}
    if (frames.length) frames.push(last)
    ticket = requestAnimationFrame(sample)
  }
  ticket = requestAnimationFrame(sample)
  face.addEventListener('click', () => {
    clickTime = performance.now()
    window.__openingClick = clickTime
    frames.push(previous, {time: last.time, cards: positions()})
  }, {capture: true, once: true})
  window.__finishOpening = () => {
    cancelAnimationFrame(ticket)
    return {clickTime, frames}
  }
}

function openingMotion({clickTime, frames}, settled, open, reduced) {
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
  assert.ok(frames.length > 3 && frames.at(-1).time - settled >= 4000, 'four seconds of presented frames after settle')
  // stage.ts uses k=150, damping=17, semi-implicit Euler at <=1/120 s and <=50 ms/frame.
  // A unit step from rest peaks at 5.74 units/s (5.65 in continuous time). Allow 10%
  // plus the measured incoming speed, one integration substep of frame phase and 2px rounding/bob.
  const peak = 5.74 * 1.10
  const cards = frames[1].cards.map((start, i) => {
    const end = frames.at(-1).cards[i]
    const inherited = distance(frames[0].cards[i], start) / Math.max(0.001, (frames[1].time - frames[0].time) / 1000)
    const speed = peak * distance(start, end) + inherited
    let largest = {move: 0, bound: 0, at: 0, dt: 0}, excess = 0, after = 0, moves = 0
    const forms = [start.form]
    for (let j = 2; j < frames.length; j++) {
      const before = frames[j - 1], current = frames[j], card = current.cards[i]
      const move = distance(before.cards[i], card)
      const dt = current.time - before.time
      const bound = speed * Math.min(0.05, Math.max(0, dt) / 1000 + 1 / 120) + 2
      if (move > largest.move) largest = {move, bound, at: current.time - clickTime, dt}
      if (move > 0.02) moves++ // two 0.01px transform quanta
      if (card.form !== forms.at(-1)) forms.push(card.form)
      if (before.time >= settled) after = Math.max(after, move)
      excess = Math.max(excess, move - bound)
    }
    const blends = frames.flatMap(f => f.cards[i].blend ? [f.cards[i].blend] : [])
    const fadeOK = reduced ? !blends.length : forms.length === 1 ||
      blends.some(b => b.mixed && b.out >= 150 && b.out <= 200 && b.in === b.out)
    return {rank: i + 1, end, forms, largest, excess, after, moves, fadeOK,
      passed: fadeOK && (reduced || excess === 0) && (i === open || (forms.length <= 2 && after <= 0.5 && (!reduced || moves <= 1)))}
  })
  return {samples: frames.length - 1, holdMs: frames.at(-1).time - settled, cards}
}

async function waitForOpenCard() {
  const card = document.querySelector('[data-holo-card][data-expanded=true]')
  const started = performance.now()
  let last, quietSince = started
  while (performance.now() - started < 12_000) {
    await new Promise(done => requestAnimationFrame(done))
    const box = card.getBoundingClientRect()
    if (!last || ['left', 'top', 'right', 'bottom'].some(k => Math.abs(last[k] - box[k]) > 0.5)) {
      last = box
      quietSince = performance.now()
    }
    if (performance.now() - started >= 550 && performance.now() - quietSince >= 150) return performance.now()
  }
  throw new Error('The opened passage did not settle')
}

async function measureOpenCard() {
  const card = document.querySelector('[data-holo-card][data-expanded=true]')
  const stage = card.closest('[data-holo-mode]')
  const passage = card.querySelector('[role=region] p')
  const style = getComputedStyle(passage)
  const lineHeight = parseFloat(style.lineHeight)
  const modes = new Set()
  const rect = el => {
    const {left, top, right, bottom} = el.getBoundingClientRect()
    return {left, top, right, bottom}
  }
  const union = boxes => ({
    left: Math.min(...boxes.map(b => b.left)), top: Math.min(...boxes.map(b => b.top)),
    right: Math.max(...boxes.map(b => b.right)), bottom: Math.max(...boxes.map(b => b.bottom)),
  })
  const dimmed = [...stage.querySelectorAll('[data-holo-card][data-dimmed=true]')]
  const panelNode = stage.querySelector('[data-holo-chat]')
  const intersects = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom
  // Use the painted lines: a short title need not occupy its whole grid track.
  function letters(span) {
    const range = document.createRange()
    range.selectNodeContents(span)
    const clip = rect(span)
    return [...range.getClientRects()].filter(r => intersects(r, clip)).map(r => ({
      left: Math.max(r.left, clip.left), top: Math.max(r.top, clip.top),
      right: Math.min(r.right, clip.right), bottom: Math.min(r.bottom, clip.bottom),
    }))
  }
  function dimmedSample() {
    return dimmed.map(el => {
      const button = el.querySelector('button')
      const [badge, title] = button.children
      const place = el.dataset.dimmedPlace || 'current'
      const shown = node => node.getClientRects().length > 0
      const labels = [...button.children].slice(1, -1)
      const face = rect(button), style = getComputedStyle(button)
      const scale = (face.right - face.left) / parseFloat(style.width)
      const content = { left: face.left + parseFloat(style.paddingLeft) * scale,
        right: face.right - parseFloat(style.paddingRight) * scale, top: face.top + parseFloat(style.paddingTop) * scale,
        bottom: face.bottom - parseFloat(style.paddingBottom) * scale }
      const formOK = shown(badge) && labels.every(label => shown(label) === (place !== 'badge')) &&
        shown(button.lastElementChild) === (place !== 'badge' && place !== 'heading')
      return {box: rect(el), content, ink: [...(el.dataset.cited === 'true' ? [rect(badge)] : letters(badge)), ...letters(title)],
        z: Number(getComputedStyle(el).zIndex), place, formOK}
    })
  }
  const samples = []
  const started = performance.now()
  await new Promise((resolve, reject) => {
    let timer
    function sample() {
      try {
        const {headBounds, bodyBounds, glowBounds, head, tray} = window.__studioView('copilot', 'body')
        modes.add(stage.dataset.holoMode)
        samples.push({ at: performance.now() - started, card: rect(card), head: headBounds, body: bodyBounds, glow: glowBounds, anchors: {head, tray},
          panel: rect(panelNode), dimmed: dimmedSample() })
        if (samples.length >= 81 && samples.at(-1).at >= 4000) { clearInterval(timer); resolve() }
      } catch (error) { clearInterval(timer); reject(error) }
    }
    timer = setInterval(sample, 50)
    sample()
  })
  const head = union(samples.map(s => s.head))
  const body = union(samples.map(s => s.body)), glow = union(samples.map(s => s.glow))
  const distance = (a, b) => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right),
    Math.max(0, a.top - b.bottom, b.top - a.bottom))
  const gap = Math.min(...samples.map(s => distance(s.card, head)))
  const panel = rect(panelNode)
  const panelGap = Math.min(...samples.map(s => distance(s.card, panel)))
  const edgeGap = Math.min(...samples.map(({card: b}) => Math.min(b.left, innerWidth - b.right, b.top, innerHeight - b.bottom)))
  const firstHead = samples[0].head
  const movement = Math.max(...samples.flatMap(s =>
    ['left', 'top', 'right', 'bottom'].map(k => Math.abs(s.head[k] - firstHead[k]))))
  const line = passage.querySelector('mark')?.getClientRects()[0]
  const bounds = passage.getBoundingClientRect()
  const visibleLines = (passage.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom)) / lineHeight
  const face = card.querySelector('button'), actions = passage.nextElementSibling
  const headerHeight = face.offsetHeight, actionHeight = actions.offsetHeight
  const maxHeight = parseFloat(getComputedStyle(card).maxHeight)
  // Compare the same card immediately with its natural height, between paints.
  const saved = card.style.maxHeight
  card.style.maxHeight = 'none'
  const naturalHeader = face.offsetHeight, naturalActions = actions.offsetHeight
  card.style.maxHeight = saved
  const otherCards = dimmed.map((el, i) => {
    const poses = samples.map(s => s.dimmed[i])
    const placements = [...new Set(poses.map(p => p.place))]
    const headGap = Math.min(...poses.map(p => distance(p.box, head)))
    const edge = Math.min(...poses.map(({box: b}) => Math.min(b.left, innerWidth - b.right, b.top, innerHeight - b.bottom)))
    const crossing = samples.find(s => intersects(s.dimmed[i].box, s.card))
    const openOverlap = !!crossing
    const panelOverlap = samples.some(s => intersects(s.dimmed[i].box, s.panel))
    const interiorOverlap = samples.some(s => s.dimmed.some((p, j) => j !== i && intersects(p.content, s.dimmed[i].content)))
    const hides = dimmed.filter((_, j) => j !== i && samples.some(s => {
      const a = s.dimmed[i], b = s.dimmed[j]
      return (a.z > b.z || (a.z === b.z && i > j)) && b.ink.some(line => intersects(a.box, line))
    })).map(other => other.dataset.rank)
    const rowOK = samples.every(({dimmed: group}) => !group.some(p => p.place === 'badge') ||
      group.every((p, j) => p.place === 'badge' && (!j || (Math.abs(p.box.left - group[j - 1].box.right - 8) < 0.06 &&
        Math.abs(p.box.top - group[0].box.top) < 0.06))))
    const place = el.dataset.dimmedPlace
    const button = el.querySelector('button'), numeral = button.firstElementChild
    const badgeType = () => {
      const s = getComputedStyle(numeral)
      return [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight, s.padding, s.color, s.backgroundColor].join('|')
    }
    const type = badgeType(), padding = getComputedStyle(button).padding
    if (place) delete el.dataset.dimmedPlace
    const treatmentOK = type === badgeType() && (place !== 'heading' || padding === getComputedStyle(button).padding)
    if (place) el.dataset.dimmedPlace = place
    const clear = headGap >= 16 && !panelOverlap && !openOverlap && !interiorOverlap && !hides.length &&
      poses.every(p => p.place === 'current' || Math.min(p.box.left, innerWidth - p.box.right,
        p.box.top, innerHeight - p.box.bottom) >= 16) && poses.every(p => p.formOK) && rowOK && treatmentOK
    return {rank: el.dataset.rank, box: union(poses.map(p => p.box)), gap: headGap, edge, placements, coversBody: poses.some(p => intersects(p.box, body)),
      name: button.getAttribute('aria-label'), openOverlap, panelOverlap, interiorOverlap, hides, rowOK, treatmentOK, clear,
      ...(crossing && {crossing: {open: crossing.card, dimmed: crossing.dimmed[i].box}})}
  })
  return {card: union(samples.map(s => s.card)), head, body, glow, gap, panel, panelGap, edgeGap, modes: [...modes], otherCards,
    visibleLines, maxHeight, headerHeight, naturalHeader, actionHeight, naturalActions,
    overflow: passage.scrollHeight > passage.clientHeight, scrollbar: style.scrollbarWidth,
    gutter: passage.offsetWidth - passage.clientWidth, scrollName: passage.getAttribute('aria-label'),
    title: passage.parentElement.getAttribute('aria-label').replace(/^Passage from source \d+: /, ''),
    tabIndex: passage.tabIndex, firstQuoteVisible: !line || (line.top >= bounds.top && line.bottom <= bounds.bottom),
    anchors: samples[0].anchors, samples: samples.length, duration: samples.at(-1).at,
    longestInterval: Math.max(...samples.slice(1).map((s, i) => s.at - samples[i].at)), movement,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches}
}

export async function checkWrittenLayout({ layout, width, height, read, click, send, until, onFilmFrame }) {
  const length = layout.mode === 'layout-long' ? 527 : 303
  const ranks = length === 527 ? ['01', '03', '04'] : ['01']
  const record = (name, passed, detail) => {
    const sample = { width, height, length, motion: layout.motion, name, passed, detail }
    layout.samples.push(sample)
    console.log('LAYOUT ' + JSON.stringify(sample))
  }
  async function key(value, code) {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: value, code: value, windowsVirtualKeyCode: code,
        ...(type === 'keyDown' && value === 'Enter' && { text: '\r', unmodifiedText: '\r' }) })
    }
  }
  await click("document.querySelector('[data-holo-chat] textarea')")
  await send('Input.insertText', { text: 'What has Owen worked on at LexisNexis?' })
  await key('Enter', 13)
  await until(() => read("!!document.querySelector('[data-written-answer][data-holo-placed=true] [data-holo-chat] button[aria-controls]') && !!window.__studioView?.()?.head"), 'placed written answer')
  await read('document.fonts.ready.then(() => true)')
  const box = await read(`(() => {
    const chat = document.querySelector('[data-holo-chat]')
    const status = chat.querySelector('[role=status]')
    const answer = chat.querySelector('[aria-live=polite]:not([role=status]) p')
    const from = chat.querySelector('button[aria-controls]').parentElement
    const rect = el => {
      const {left, top, right, bottom} = el.getBoundingClientRect()
      return {left, top, right, bottom}
    }
    return { body: rect(status.parentElement), answer: rect(answer), from: rect(from), note: rect(from.nextElementSibling),
      textLength: answer.textContent.length, focus: document.activeElement === chat.querySelector('textarea'),
      status: status.textContent, ranks: [...from.querySelectorAll('button')].map(el => el.textContent),
      type: [getComputedStyle(answer).fontSize, getComputedStyle(answer).lineHeight] }
  })()`)
  assert.equal(box.textLength, length)
  assert.equal(box.status, `Written answer from ${ranks.length} of 4 passages.`)
  assert.deepEqual(box.ranks, ranks)
  assert.deepEqual(box.type, width === 390 ? ['15px', '23.25px'] : ['16px', '25px'])
  assert.ok(box.focus)
  const inside = r => r.top >= box.body.top && r.bottom <= box.body.bottom + 1
  record('answer', width !== 390 || (Math.abs(box.answer.top - box.body.top - 10) <= 1 &&
    inside(box.answer) && (length === 527 || (inside(box.from) && inside(box.note)))), box)

  const dir = process.env.ASSISTANT_LAYOUT_STILLS_DIR
  if (dir && layout.motion === 'reduce' && (width === 390 || width === 1440)) {
    const shot = await send('Page.captureScreenshot', { format: 'webp', quality: 78, fromSurface: true })
    const bytes = Buffer.from(shot.data, 'base64')
    assert.ok(bytes.length < 300_000, 'review still size')
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, `r2-join-${length}-${width}x${height}.webp`), bytes)
  }
  if (length !== 527 || width === 390) return
  const names = await read("[...document.querySelectorAll('[data-holo-card] button')].map(b => b.getAttribute('aria-label'))")
  const faceAt = index => `document.querySelectorAll('[data-holo-card] button[data-hit-key]')[${index}]`
  const review = layout.motion === 'no-preference' && process.env.STUDIO_SETTLED_STILLS_DIR
  async function saveReview(dest, name, bytes) {
    assert.ok(bytes.length < 300_000, 'review still size')
    await mkdir(dest, { recursive: true })
    await writeFile(join(dest, name + '.webp'), bytes)
  }
  async function holdStill(settled, delay, label) {
    await read(`new Promise(done => setTimeout(done, ${settled + delay} - performance.now()))`)
    const boxes = await read("[...document.querySelectorAll('[data-holo-card]')].map(el=>el.getBoundingClientRect().toJSON())")
    const shot = await send('Page.captureScreenshot', {format: 'webp', quality: 78, fromSurface: true})
    await saveReview(review, 'r2-finish3-hold-1024x768-' + label, Buffer.from(shot.data, 'base64'))
    return boxes
  }
  // Use compositor timestamps to select the frame the visitor could actually see
  // at each offset, including the frame already on screen at the moment of the click.
  async function startGlide() {
    const film = []
    onFilmFrame(({metadata, data}) => { film.push({time: metadata.timestamp * 1000, data}) })
    await send('Page.startScreencast', {format: 'jpeg', quality: 94, everyNthFrame: 1})
    await until(() => film.length, 'first compositor frame before the click')
    return async clickTime => {
      await send('Page.stopScreencast')
      onFilmFrame(undefined)
      const sharp = (await import('sharp')).default
      const offsets = []
      for (const delay of [0, 120, 250, 500]) {
        const frame = film.findLast(f => f.time <= clickTime + delay)
        assert.ok(frame, 'compositor frame at ' + delay)
        const bytes = await sharp(Buffer.from(frame.data, 'base64')).webp({quality: 78}).toBuffer()
        await saveReview(review, 'r2-finish3-glide-1440x900-' + delay, bytes)
        offsets.push({delay, frameMs: Math.round(frame.time - clickTime)})
      }
      assert.ok(new Set(offsets.map(o => o.frameMs)).size === 4, 'four distinct presented samples')
      console.log('GLIDE ' + JSON.stringify(offsets))
    }
  }
  async function dimmedStill(index) {
    const dest = review || process.env.STUDIO_DIMMED_STILLS_DIR
    const cards = { '1440x900': [1, 2, 3], '1280x720': [1, 3], '1024x768': [1], '900x650': [1], '960x540': [1] }
    if (!dest || layout.motion !== 'no-preference' || !cards[`${width}x${height}`]?.includes(index)) return
    const shot = await send('Page.captureScreenshot', { format: 'webp', quality: 78, fromSurface: true })
    const bytes = Buffer.from(shot.data, 'base64')
    assert.ok(bytes.length < 300_000, 'dimmed card still size')
    await mkdir(dest, { recursive: true })
    await writeFile(join(dest, `${review ? 'r2-finish3' : 'r2-finish'}-dimmed-0${index + 1}-${width}x${height}.webp`), bytes)
  }
  async function still(when) {
    const dest = process.env.STUDIO_PASSAGE_STILLS_DIR
    if (!dest || layout.motion !== 'no-preference' || ![900, 720, 768, 650, 500].includes(height)) return
    const shot = await send('Page.captureScreenshot', { format: 'webp', quality: 78, fromSurface: true })
    const bytes = Buffer.from(shot.data, 'base64')
    assert.ok(bytes.length < 300_000, 'passage review still size')
    await mkdir(dest, { recursive: true })
    await writeFile(join(dest, `02-${width}x${height}-${when}.webp`), bytes)
  }
  for (let index = 0; index < 4; index++) {
    const face = faceAt(index)
    await read(face + '.focus({preventScroll:true})')
    await read('(' + watchOpening + ')(' + face + ')')
    const finishGlide = review && width === 1440 && index === 1 ? await startGlide() : null
    await key('Enter', 13)
    await until(() => read(face + ".getAttribute('aria-expanded') === 'true'"), 'opened card ' + (index + 1))
    const settled = await read('(' + waitForOpenCard + ')()')
    if (finishGlide) await finishGlide(await read('performance.timeOrigin + window.__openingClick'))
    const holds = review && width === 1024 && height === 768 && index === 1
      ? Promise.all([holdStill(settled, 1000, 'a'), holdStill(settled, 3000, 'b')]) : null
    if (index === 1) await still('start')
    const trace = await read('(' + measureOpenCard + ')()')
    if (holds) {
      const [first, second] = await holds
      assert.deepEqual(first, second, 'all four full-frame card rectangles are identical at one and three seconds')
    }
    const frames = await read('new Promise(done => requestAnimationFrame(() => done(window.__finishOpening())))')
    const motion = openingMotion(frames, settled, index, trace.reduced)
    record('motion ' + (index + 1), motion.cards.every(card => card.passed), motion)
    await dimmedStill(index)
    if (index === 1) await still('end')
    assert.equal(trace.reduced, layout.motion === 'reduce')
    assert.ok(trace.samples >= 81 && trace.duration >= 4000)
    assert.ok(trace.reduced || trace.movement > 0.5, 'ordinary-motion samples include a moving head')
    const fixed = width === 800 || width === 641
    const capped = width === 900
    const reading = !(capped || fixed) || trace.visibleLines >= 4
    let tabReached = false
    if (capped) {
      await key('Tab', 9)
      tabReached = await read("document.activeElement === document.querySelector('[data-expanded=true] [role=region] p')")
      await read(face + '.focus({preventScroll:true})')
    }
    const accessible = !capped || (trace.overflow && tabReached && trace.tabIndex === 0 && trace.scrollName === trace.title &&
      trace.firstQuoteVisible && trace.scrollbar === 'thin' && trace.gutter > 0 &&
      trace.headerHeight === trace.naturalHeader && trace.actionHeight === trace.naturalActions)
    const headBottom = !capped || trace.card.top >= trace.head.bottom + 16
    const clear = trace.gap >= 16 && (fixed || (trace.panelGap >= 16 && trace.edgeGap >= 16))
    record('card ' + (index + 1), clear && headBottom && reading && accessible &&
      (fixed || (trace.otherCards.length === 3 && trace.otherCards.every(other => other.clear &&
        other.name === names[Number(other.rank) - 1] && other.name.startsWith('Source ' + other.rank + ' of ')))) &&
      trace.modes.length === 1 && trace.modes[0] === (fixed ? 'fallback' : 'orbit'), trace)
    if (width === 1024 && height === 768 && index === 1) {
      const resting = "[...document.querySelectorAll('[data-holo-card]')].map(el => {const r=el.getBoundingClientRect(); return [el.dataset.dimmedPlace||'current',r.x,r.y]})"
      const before = await read(resting)
      await read(faceAt(3) + '.focus({preventScroll:true})')
      await read('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))')
      assert.deepEqual(await read(resting), before, 'focus holds every seat')
      const resize = (w, h) => send('Emulation.setDeviceMetricsOverride', {width: w, height: h, deviceScaleFactor: 1, mobile: false})
      await resize(960, 540)
      await until(() => read("document.querySelectorAll('[data-holo-card][data-dimmed-place=badge]').length === 3"), 'resize chooses a badge row')
      await resize(width, height)
      await until(async () => JSON.stringify(await read(resting)) === JSON.stringify(before), 'resize restores the neutral composition')
      await read(face + '.focus({preventScroll:true})')
      record('focus and resize', true, {rest: before})
    }
    await key('Escape', 27)
    await until(() => read(face + ".getAttribute('aria-expanded') === 'false'"), 'closed passage')
  }
  if (width === 960 && height === 540) {
    await read(faceAt(1) + '.focus()')
    await key('Enter', 13)
    const badges = "document.querySelectorAll('[data-dimmed-place=badge]').length === 3"
    for (const [index, input] of [[2, 'click'], [3, 'tap'], [0, 'keyboard']]) {
      await read('(' + waitForOpenCard + ')()')
      await until(() => read(badges), 'three numbered source buttons')
      const face = faceAt(index)
      assert.equal(await read(face + ".getAttribute('aria-label')"), names[index])
      assert.ok(await read(`(() => { const b = ${face}, r = b.getBoundingClientRect(); return b.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) })()`), input + ' can reach the badge')
      if (input === 'click') await click(face)
      else if (input === 'tap') {
        const point = await read(`(() => { const r = ${face}.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2} })()`)
        await send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[point]})
        await send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]})
      } else {
        await key('Tab', 9)
        await read(face + '.focus()')
        assert.ok(await read(`${face}.matches(':focus-visible') && parseFloat(getComputedStyle(${face}).outlineWidth) > 0`))
        await key('Enter', 13)
      }
      await until(() => read(face + ".getAttribute('aria-expanded') === 'true'"), input + ' opened source')
    }
    await key('Escape', 27)
    await until(() => read("![...document.querySelectorAll('[data-holo-card]')].some(el => el.dataset.dimmedPlace || !el.querySelector('button').lastElementChild.getClientRects().length)"), 'restored full cards')
    record('badge activation and restoration', true, {inputs: ['click', 'tap', 'keyboard']})
  }
}
