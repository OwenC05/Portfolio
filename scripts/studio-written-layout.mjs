import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

// These two functions run in the page. Read the drawn camera and meshes again for each sample.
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
    if (performance.now() - started >= 550 && performance.now() - quietSince >= 150) return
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
  const samples = []
  const started = performance.now()
  await new Promise((resolve, reject) => {
    let timer
    function sample() {
      try {
        const {headBounds, head, tray} = window.__studioView('copilot', true)
        modes.add(stage.dataset.holoMode)
        samples.push({ at: performance.now() - started, card: rect(card), head: headBounds, anchors: {head, tray} })
        if (samples.length >= 81 && samples.at(-1).at >= 4000) { clearInterval(timer); resolve() }
      } catch (error) { clearInterval(timer); reject(error) }
    }
    timer = setInterval(sample, 50)
    sample()
  })
  const head = union(samples.map(s => s.head))
  const distance = (a, b) => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right),
    Math.max(0, a.top - b.bottom, b.top - a.bottom))
  const gap = Math.min(...samples.map(s => distance(s.card, head)))
  const panel = rect(document.querySelector('[data-holo-chat]'))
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
  return {card: union(samples.map(s => s.card)), head, gap, panel, panelGap, edgeGap, modes: [...modes],
    visibleLines, maxHeight, headerHeight, naturalHeader, actionHeight, naturalActions,
    overflow: passage.scrollHeight > passage.clientHeight, scrollbar: style.scrollbarWidth,
    gutter: passage.offsetWidth - passage.clientWidth, scrollName: passage.getAttribute('aria-label'),
    title: passage.parentElement.getAttribute('aria-label').replace(/^Passage from source \d+: /, ''),
    tabIndex: passage.tabIndex, firstQuoteVisible: !line || (line.top >= bounds.top && line.bottom <= bounds.bottom),
    anchors: samples[0].anchors, samples: samples.length, duration: samples.at(-1).at,
    longestInterval: Math.max(...samples.slice(1).map((s, i) => s.at - samples[i].at)), movement,
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches}
}

export async function checkWrittenLayout({ layout, width, height, read, click, send, until }) {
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
    const face = `document.querySelectorAll('[data-holo-card] button[data-hit-key]')[${index}]`
    await read(face + '.focus({preventScroll:true})')
    await key('Enter', 13)
    await until(() => read(face + ".getAttribute('aria-expanded') === 'true'"), 'opened card ' + (index + 1))
    await read('(' + waitForOpenCard + ')()')
    if (index === 1) await still('start')
    const trace = await read('(' + measureOpenCard + ')()')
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
      trace.modes.length === 1 && trace.modes[0] === (fixed ? 'fallback' : 'orbit'), trace)
    await key('Escape', 27)
    await until(() => read(face + ".getAttribute('aria-expanded') === 'false'"), 'closed passage')
  }
}
