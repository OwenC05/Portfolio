// Production browser check. Build with written answers enabled for the local fixture first.
// node scripts/verify-answer-trace.mjs [--baseline] <capture-directory>
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import net from 'node:net'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { createStubServer } from './assistant-stub-claude.mjs'
import { observeScene } from './studio-browser-helpers.mjs'
import { connect, newPage, navigate, evaluate, sleep, waitFor } from '../design/studio-refinement/build-v01/render/method/studio-cdp.mjs'
import { createLoader } from '../tests/helpers/assistant-loader.cjs'
const { publishedKnowledge } = createLoader()(resolve('lib/knowledge/catalog.ts'))
const sitePort = Number(process.env.STUDIO_TRACE_PORT ?? 4360)
const fixturePort = sitePort + 1
const debugPort = Number(process.env.STUDIO_TRACE_DEBUG_PORT ?? 9371)
const loopback = port => 'http://127.0.0.1:' + port
const base = loopback(sitePort), fixture = loopback(fixturePort), debug = loopback(debugPort)
const baseline = process.argv.includes('--baseline')
const directory = resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) ?? join(tmpdir(), 'portfolio-trace-captures'))
const chromePath = process.env.STUDIO_CHROME_BIN ?? [
  join(process.env.ProgramFiles ?? '', 'Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
].find(existsSync)
const question = 'What has Owen worked on at LexisNexis?'
const studioSizes = baseline ? [[1440, 900], [390, 844]] :
  [[1440, 900], [1280, 720], [1024, 768], [390, 844], [360, 800]]
const report = { checks: [], frames: [], layout: [], settledSheets: [] }
const check = (name, condition) => { assert.ok(condition, name); report.checks.push(name) }
const read = (page, fn, arg = null) => evaluate(page, '(' + fn + ')(' + JSON.stringify(arg) + ')')
const until = (page, fn) => waitFor(page, '(' + fn + ')()', 45000)
const twoPaints = page => evaluate(page, 'new Promise(ok => requestAnimationFrame(() => requestAnimationFrame(ok)))')

async function ensureAvailable(port) {
  const probe = net.createServer()
  await new Promise((ok, fail) => probe.once('error', fail).listen(port, '127.0.0.1', ok))
  await new Promise(ok => probe.close(ok))
}
async function ready(child, url) {
  for (let n = 0; n < 160; n++) {
    if (child.exitCode !== null || child.signalCode) throw Error('Process exited before serving ' + url)
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(1000) })
      if (response.ok) return response
    } catch { /* Starting. */ }
    await sleep(150)
  }
  throw Error('Timed out starting ' + url)
}
async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode) return
  const closed = once(child, 'exit')
  child.kill()
  await closed
}

function observeReplies() {
  const original = window.fetch
  window.fetch = async function (...args) {
    const response = await original.apply(this, args)
    if (new URL(response.url, location.href).pathname === '/api/assistant') {
      window.traceEvents = response.clone().text().then(text => text.trim().split('\n').map(line => JSON.parse(line)))
    }
    return response
  }
}
async function submit(page, text) {
  await read(page, () => {
    const field = document.querySelector('textarea')
    field.focus({ preventScroll: true })
    field.select()
  })
  await page.s('Input.insertText', { text })
  await read(page, () => document.querySelector('textarea').form.requestSubmit())
}
async function visit(page, studio) {
  await navigate(page, base + (studio ? '/' : '/ask'))
  await evaluate(page, 'document.fonts.ready.then(() => true)')
  if (studio) {
    await until(page, () => document.querySelector('[data-arrival="settled"]') &&
      Number(document.querySelector('canvas')?.dataset.studioRenderCount) > 0)
    await read(page, () => document.querySelector('button[aria-haspopup="dialog"]').click())
    await until(page, () => !!document.querySelector('[data-holo-placed="true"] textarea'))
  } else {
    await until(page, () => !!window.next?.router && !!document.querySelector('textarea'))
  }
  await submit(page, question)
  await until(page, () => document.querySelector('[class*="answerText"]') && window.traceEvents)
  await twoPaints(page)
  if (studio) await sleep(1500)
}
async function frameSample(page, size, state) {
  await page.s('Performance.enable')
  const metrics = async () => Object.fromEntries((await page.s('Performance.getMetrics')).metrics.map(m => [m.name, m.value]))
  const before = await metrics()
  const intervals = await read(page, () => new Promise(done => {
    const gaps = []
    let first, last
    function frame(t) {
      if (first === undefined) first = t
      else gaps.push(t - last)
      last = t
      if (t - first >= 4000) done(gaps)
      else requestAnimationFrame(frame)
    }
    requestAnimationFrame(frame)
  }))
  const after = await metrics()
  const ordered = intervals.slice().sort((a, b) => a - b)
  const percentile = p => +ordered[Math.ceil(ordered.length * p) - 1].toFixed(2)
  const sample = { size, state, frames: intervals.length, elapsedMs: +intervals.reduce((a,b) => a+b, 0).toFixed(1),
    medianIntervalMs: percentile(0.5), p95IntervalMs: percentile(0.95),
    mainThreadMsPerFrame: +((after.TaskDuration - before.TaskDuration) * 1000 / intervals.length).toFixed(2) }
  report.frames.push(sample)
  console.log('Frame sample', JSON.stringify(sample))
}
async function frameSamples(page, size, state) {
  for (let i = 0; i < 3; i++) await frameSample(page, size, state)
}
async function screenshot(page, name) {
  await page.s('Page.bringToFront')
  const {data} = await page.s('Page.captureScreenshot', { format: 'webp', quality: 85 })
  await writeFile(join(directory, name + '.webp'), Buffer.from(data, 'base64'))
}
function findToggle() {
  return Array.from(document.querySelectorAll('button')).find(b => b.textContent === 'How this answer was made')
}
function geometry() {
  const button = window.traceToggle()
  const chat = document.querySelector('[data-holo-chat]')
  const area = chat?.querySelector('[class*="chatBody"]') ?? document.querySelector('article [data-trace-open]')
  const top = el => el.getBoundingClientRect().top
  const bottom = el => el.getBoundingClientRect().bottom
  const cards = [...document.querySelectorAll('[data-holo-card]')]
  return {
    panelTop: chat ? top(chat) : null,
    cardsBottom: cards.length ? Math.max(...cards.map(bottom)) : null,
    titleBottom: cards.length ? Math.max(...cards.flatMap(card =>
      [...card.querySelectorAll('[class*="numeral"], [class*="cardTitle"]')].map(bottom))) : null,
    linkOffset: button ? top(button) - (area ? top(area) : 0) : null,
    viewport: [innerWidth, innerHeight],
  }
}
async function checkSettledSheet(page, label, reducedMotion, riseStart) {
  await until(page, () => !!window.__studioView?.('dissertation', true)?.headBounds)
  const sample = await read(page, () => new Promise(done => {
    const panel = document.querySelector('[data-holo-chat]')
    const cards = [...document.querySelectorAll('[data-holo-card]')]
    const slots = cards.map(() => ({ minWidth: Infinity, maxWidth: -Infinity, minY: Infinity, maxY: -Infinity }))
    const rowLimit = Math.min(...cards.map(card => card.offsetHeight)) / 2
    let first, frames = 0
    let minTop = Infinity, maxTop = -Infinity, minHeight = Infinity, maxHeight = -Infinity
    let minGap = Infinity, maxGap = -Infinity, minHeadGap = Infinity
    function sampleFrame(t) {
      first ??= t
      frames++
      const { top, height } = panel.getBoundingClientRect()
      const { headBounds: head, tray } = window.__studioView('dissertation', true)
      const rects = cards.map(card => card.getBoundingClientRect())
      const gap = top - Math.max(...rects.map(rect => rect.bottom))
      rects.forEach((rect, i) => {
        const dx = Math.max(head.left - rect.right, rect.left - head.right)
        const dy = Math.max(head.top - rect.bottom, rect.top - head.bottom)
        const separation = dx < 0 && dy < 0 ? Math.max(dx, dy) : Math.hypot(Math.max(0, dx), Math.max(0, dy))
        minHeadGap = Math.min(minHeadGap, separation)
        const y = rect.top - tray.y
        const slot = slots[i]
        slot.minWidth = Math.min(slot.minWidth, rect.width)
        slot.maxWidth = Math.max(slot.maxWidth, rect.width)
        slot.minY = Math.min(slot.minY, y)
        slot.maxY = Math.max(slot.maxY, y)
      })
      minTop = Math.min(minTop, top)
      maxTop = Math.max(maxTop, top)
      minHeight = Math.min(minHeight, height)
      maxHeight = Math.max(maxHeight, height)
      minGap = Math.min(minGap, gap)
      maxGap = Math.max(maxGap, gap)
      if (t - first >= 8000) done({ frames, elapsedMs: t - first, minTop, maxTop, minHeight, maxHeight,
        minGap, maxGap, minHeadGap, rowLimit, slots })
      else requestAnimationFrame(sampleFrame)
    }
    requestAnimationFrame(sampleFrame)
  }))
  const result = { label, ...riseStart, rise: riseStart.closedTop - sample.maxTop, ...sample }
  report.settledSheets.push(result)
  console.log('Settled sheet', label, JSON.stringify(result))
  check(label + ' stationary top and height for eight seconds',
    sample.frames > 1 && sample.maxTop - sample.minTop <= 0.5 && sample.maxHeight - sample.minHeight <= 0.5)
  check(label + ' ten pixels clear of the painted card edges', sample.minGap >= 9.5)
  check(label + ' cards clear the projected head and visor on every frame', sample.minHeadGap >= 0)
  check(label + ' steady card widths and rows', sample.slots.every(slot =>
    slot.maxWidth - slot.minWidth <= 0.05 && slot.maxY - slot.minY < sample.rowLimit))
  check(label + ' card float respects motion preference', reducedMotion
    ? sample.maxGap <= 10.5 && sample.maxGap - sample.minGap <= 0.5
    : sample.maxGap - sample.minGap > 0.5)
}
async function activate(page, touch, keyboard = false) {
  await read(page, () => window.traceToggle().scrollIntoView({block: 'nearest', behavior: 'instant'}))
  await twoPaints(page)
  if (keyboard) {
    await read(page, () => window.traceToggle().focus({preventScroll: true}))
    const key = {key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13}
    await page.s('Input.dispatchKeyEvent', {type: 'keyDown', text: '\r', unmodifiedText: '\r', ...key})
    await page.s('Input.dispatchKeyEvent', {type: 'keyUp', ...key})
    return
  }
  const {x, y} = await read(page, () => {
    const r = window.traceToggle().getBoundingClientRect()
    return {x: r.left + r.width / 2, y: r.top + r.height / 2}
  })
  if (touch) {
    await page.s('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]})
    await page.s('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []})
  } else {
    for (const type of ['mousePressed', 'mouseReleased'])
      await page.s('Input.dispatchMouseEvent', {type, x, y, button: 'left', clickCount: 1})
  }
}
async function verifyText(page, label) {
  const events = await evaluate(page, 'window.traceEvents')
  const {hits, durationMs} = events.find(e => e.type === 'retrieval')
  const answer = events.find(e => e.type === 'answer').answer
  const totalMs = events.find(e => e.type === 'done').durationMs
  const quoteCount = answer.citations.length
  const searchTime = durationMs < 1 ? 'under 1 ms' : Math.round(durationMs) + ' ms'
  const writingTime = totalMs - durationMs < 10 ? 'under 0.01 s' : ((totalMs - durationMs) / 1000).toFixed(2) + ' s'
  const data = await read(page, () => {
    const button = window.traceToggle()
    const panel = document.getElementById(button.getAttribute('aria-controls'))
    const ol = panel.querySelector('ol')
    const rows = [...ol.querySelectorAll('ul > li')]
    return {
      steps: [...ol.children].map(step => step.querySelector('p').innerText),
      rows: rows.map(row => ({parts: Array.from(row.children, span => span.textContent),
        cited: row.dataset.cited === 'true', name: row.getAttribute('aria-label'),
        outline: getComputedStyle(row.firstElementChild).boxShadow !== 'none'})),
      record: panel.lastElementChild.innerText, text: panel.innerText,
      note: button.parentElement.previousElementSibling?.textContent,
      expanded: button.ariaExpanded, chevron: getComputedStyle(button.querySelector('svg')).transform,
    }
  })
  const sources = publishedKnowledge.filter(record => record.publication === 'published').length
  check(label + ' retrieval count and time', data.steps[0] === 'Searched the ' + sources + ' published sources. Found ' +
    hits.length + (hits.length === 1 ? ' passage in ' : ' passages in ') + searchTime + ', ranked by how closely they match the question:')
  check(label + ' writing time', data.steps[1] === 'Given only those passages. An AI model wrote the answer from them in ' + writingTime + '.')
  const quoteLine = quoteCount === 1 ? 'The quote is word for word from the passage it cites.' :
    'All ' + quoteCount + ' quotes are word for word from the passage they cite.'
  check(label + ' exact quote count', data.steps.length === 3 && data.steps[2] === 'Checked every quote. ' + quoteLine + ' Open a numbered passage to see its quote marked.')
  check(label + ' disclosure placement and chevron', data.expanded === 'true' && data.chevron !== 'none' &&
    data.note === 'Check each claim against the numbered passages.')
  check(label + ' live-test footnote', data.record === 'Ask’s record. 25 test questions on 1 December: 20 answered, 5 declined before any model call, none failed the checks. All 36 quotes exact.')
  check(label + ' public writer label', !/anthropic|claude|haiku|sonnet|opus/i.test(data.text))
  const ax = await page.s('Accessibility.getFullAXTree')
  const names = ax.nodes.filter(node => node.role?.value === 'listitem').map(node => node.name?.value)
  check(label + ' ranked and named rows', data.rows.length === hits.length && hits.every((hit, index) => {
    const row = data.rows[index], rank = String(index + 1).padStart(2, '0'), score = hit.score.toFixed(2)
    const cited = answer.citations.some(c => c.sourceId === hit.sourceId && c.chunkId === hit.chunkId)
    return row.parts.join('|') === [rank, hit.heading, score].join('|') && row.cited === cited && row.outline === !cited &&
      row.name === 'Passage ' + rank + ': ' + hit.heading + ', relevance ' + score + ', ' + (cited ? 'cited' : 'uncited') && names.includes(row.name)
  }))
  return {hits, answer}
}
async function verifyLifecycle(page, label) {
  // Replay this local reply in separately released stream chunks to expose states
  // which the fast fixture normally passes between two paints.
  const events = await evaluate(page, 'window.traceEvents')
  await read(page, () => {
    const fetcher = window.fetch
    window.fetch = (input, options) => {
      if (new URL(input, location.href).pathname !== '/api/assistant') return fetcher(input, options)
      return Promise.resolve(new Response(new ReadableStream({
        start(controller) { window.releaseTrace = controller },
      }), {headers: {'Content-Type': 'application/x-ndjson'}}))
    }
  })
  const next = 'Another local question about LexisNexis'
  const start = async () => {
    await read(page, () => { window.releaseTrace = null })
    await submit(page, next)
    await until(page, () => !!window.releaseTrace && !window.traceToggle())
  }
  const send = async (batch, close = false) => {
    await read(page, ({batch, close}) => {
      for (const event of batch) window.releaseTrace.enqueue(new TextEncoder().encode(JSON.stringify(event) + '\n'))
      if (close) window.releaseTrace.close()
    }, {batch, close})
    await twoPaints(page)
  }
  const retrieval = events.find(e => e.type === 'retrieval')
  const prefix = [{type: 'retrieval-start', question: next}, retrieval]
  const originalAnswer = events.find(e => e.type === 'answer').answer
  const written = {type: 'answer', answer: {...originalAnswer, citations: originalAnswer.citations.slice(-1)}}
  const done = events.find(e => e.type === 'done')
  await start()
  check(label + ' next question closes open trace', !await read(page, () => !!window.traceToggle()))
  await send([...prefix, {type:'generation'}, written])
  check(label + ' answer awaiting done', !await read(page, () => !!window.traceToggle()))
  await send([done])
  check(label + ' done awaiting end of stream', !await read(page, () => !!window.traceToggle()))
  await send([], true)
  await until(page, () => window.traceToggle()?.ariaExpanded === 'false')
  check(label + ' next written answer starts closed', true)
  await activate(page, false, true)
  await until(page, () => window.traceToggle()?.ariaExpanded === 'true')
  check(label + ' singular quote wording', await read(page, () => {
    const panel = document.getElementById(window.traceToggle().getAttribute('aria-controls'))
    return panel.innerText.includes('The quote is word for word from the passage it cites.') &&
      panel.querySelectorAll('li[data-cited="true"]').length === 1
  }))
  const sources = {type:'answer', answer:{mode:'sources', text:'', citations:retrieval.hits.map(hit => ({
    sourceId:hit.sourceId, chunkId:hit.chunkId, title:hit.title, href:hit.href, quote:hit.text,
  }))}}
  for (const [state, batch] of [
    ['sources', [...prefix, sources, done]],
    ['abstained', [...prefix, {type:'generation'}, {type:'answer', answer:{mode:'abstained', text:'No answer.', citations:[]}}, done]],
    ['missing done', [...prefix, {type:'generation'}, written]],
    ['failed', [done]],
  ]) {
    await start()
    await send(batch, true)
    check(label + ' hides trace for ' + state, !await read(page, () => !!window.traceToggle()))
  }
}
async function checkPage(cdp, width, height, studio, reducedMotion = false) {
  const touch = width < 600
  const size = width + 'x' + height
  const label = (studio ? 'studio-' : 'ask-') + size + (reducedMotion ? '-reduced' : '')
  const timed = studio && (width === 1440 || width === 390) && !reducedMotion
  const page = await newPage(cdp, {width, height, dpr: 1, reducedMotion,
    probe: '(' + observeReplies + ')(); window.traceToggle = ' + findToggle + ';'})
  try {
    if (touch) await page.s('Emulation.setTouchEmulationEnabled', {enabled:true, maxTouchPoints:5})
    await page.s('Page.bringToFront')
    await visit(page, studio)
    if (timed) await frameSamples(page, size, 'written answer')
    if (baseline) return
    if (studio) await until(page, () => document.querySelector('canvas')?.dataset.studioAssistantView === '1.000')
    await until(page, () => window.traceToggle()?.ariaExpanded === 'false')
    const hidden = await read(page, () => {
      const b = window.traceToggle()
      return document.getElementById(b.getAttribute('aria-controls')).hidden
    })
    check(label + ' closed initially with controlled panel', hidden)
    if (studio) await read(page, () => {
      const area = document.querySelector('[data-holo-chat] [class*="chatBody"]')
      area.scrollTop = area.scrollHeight
    })
    await twoPaints(page)
    const before = await read(page, geometry)
    if (studio && !reducedMotion) await screenshot(page, label + '-closed')
    if (studio && touch) {
      await evaluate(page, 'window.traceGeometry = ' + geometry + '; window.traceRise = [];')
      await read(page, () => {
        let first
        function sample(t) {
          first ??= t
          window.traceRise.push(window.traceGeometry())
          if (t - first < 900) requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      })
    }
    await activate(page, touch)
    await until(page, () => window.traceToggle()?.ariaExpanded === 'true')
    await sleep(950)
    const {answer, hits} = await verifyText(page, label)
    const opened = await read(page, geometry)
    report.layout.push({label, before, opened})
    console.log('Trace geometry', label, JSON.stringify({before, opened}))
    check(label + ' link 12 px from top', Math.abs(opened.linkOffset - 12) <= 1)
    if (!studio) check(label + ' preceding note clears the reading area', await read(page, () => {
      const note = window.traceToggle().parentElement.previousElementSibling
      return note.getBoundingClientRect().bottom <= note.parentElement.getBoundingClientRect().top
    }))
    if (studio && touch) {
      const samples = await evaluate(page, 'window.traceRise')
      check(label + ' panel rises above its resting top', opened.panelTop < before.panelTop)
      check(label + ' number and title clear throughout rise', samples.length > 1 && samples.every(s => s.panelTop >= s.titleBottom))
      const durations = await read(page, () => getComputedStyle(document.querySelector('[data-holo-chat]')).transitionDuration)
      check(label + ' motion preference', reducedMotion ? durations.split(',').every(s => parseFloat(s) === 0) :
        samples.some(s => s.panelTop > opened.panelTop + 15 && s.panelTop < before.panelTop - 15))
    }
    if (!reducedMotion) await screenshot(page, label + '-open')
    if (timed) await frameSamples(page, size, 'open trace')
    if (studio && touch) {
      await read(page, () => document.querySelector('[data-holo-card][data-cited=true] > button').click())
      await until(page, () => !!document.querySelector('[data-holo-card][data-expanded=true] mark'))
      await sleep(700)
      const selected = await read(page, geometry)
      check(label + ' open passage title clears panel', selected.panelTop >= selected.titleBottom)
      check(label + ' expanded passage keeps its ten-pixel gap', Math.abs(selected.panelTop - selected.cardsBottom - 10) <= 0.5)
      await read(page, () => document.querySelector('[data-holo-card][data-expanded=true] > button').click())
      await sleep(700)
      check(label + ' footnote reachable', await read(page, () => {
        const area = document.querySelector('[data-holo-chat] [class*="chatBody"]')
        area.scrollTop = area.scrollHeight
        const panel = document.getElementById(window.traceToggle().getAttribute('aria-controls'))
        return panel.lastElementChild.getBoundingClientRect().bottom <= area.getBoundingClientRect().bottom + 1
      }))
      if (width === 390 && !reducedMotion) {
        const resize = async h => {
          await page.s('Emulation.setDeviceMetricsOverride', { width, height: h, deviceScaleFactor: 1, mobile: false })
          await twoPaints(page)
          await sleep(700)
          return read(page, geometry)
        }
        const original = await read(page, geometry)
        const taller = await resize(height + 64)
        check(label + ' open sheet adjusts to a taller viewport', Math.abs(taller.panelTop - original.panelTop) > 1 &&
          taller.panelTop - taller.cardsBottom >= 9.5)
        await resize(height)
      }
    }
    await activate(page, false, true)
    await until(page, () => window.traceToggle()?.ariaExpanded === 'false')
    await sleep(550)
    check(label + ' keyboard collapses disclosure', await read(page, () => window.traceToggle() === document.activeElement))
    if (studio && touch) check(label + ' restores resting sheet', Math.abs((await read(page, geometry)).panelTop - before.panelTop) <= 1)
    if (width === 1440 && !reducedMotion) {
      const citation = answer.citations.at(-1)
      const rank = hits.findIndex(h => h.sourceId === citation.sourceId && h.chunkId === citation.chunkId) + 1
      await read(page, ({studio, rank}) => {
        const btn = studio ? document.querySelector('[data-holo-card][data-rank="' + rank + '"] > button') :
          [...document.querySelectorAll('button')].find(b => b.textContent === 'Show passage ' + rank)
        btn.click()
      }, {studio, rank})
      await until(page, () => !!document.querySelector('mark'))
      check(label + ' cited passage marks exact quote', await read(page, () => document.querySelector('mark').textContent) === citation.quote)
      if (studio) await read(page, () => document.querySelector('[data-holo-card][data-expanded=true] > button').click())
      await activate(page, false, true)
      await until(page, () => window.traceToggle()?.ariaExpanded === 'true')
      await verifyLifecycle(page, label)
    }
    if (studio && touch) {
      // Project the actual head vertices on a fresh visit, outside the cost measurements.
      await page.s('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observeScene + ')(); window.traceGeometry = ' + geometry })
      await visit(page, true)
      // Prefer a card springing into a low row. A full robot turn also covers
      // layouts where all cards stay in the upper rows with the trace closed.
      const riseStart = await read(page, reduced => new Promise(done => {
        let first, opened, closedTop, startingCardBottom, previousBottom = 0, minTitleGap = Infinity
        function sample(t) {
          first ??= t
          const { panelTop, cardsBottom, titleBottom } = window.traceGeometry()
          if (opened === undefined && (reduced || t - first >= 7000 ||
              (cardsBottom > panelTop - 18 && cardsBottom > previousBottom))) {
            opened = t
            closedTop = panelTop
            startingCardBottom = cardsBottom
            window.traceToggle().click()
          }
          previousBottom = cardsBottom
          if (opened !== undefined) {
            minTitleGap = Math.min(minTitleGap, panelTop - titleBottom)
            if (t - opened >= 950) { done({ closedTop, startingCardBottom, minTitleGap }); return }
          }
          requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      }), reducedMotion)
      check(label + ' numbers and titles clear while entering the held rows', riseStart.minTitleGap >= 0)
      await checkSettledSheet(page, label, reducedMotion, riseStart)
    }
  } finally { await page.close() }
}
async function main() {
  assert.ok(chromePath, 'Set STUDIO_CHROME_BIN to Chromium')
  await mkdir(directory, { recursive: true })
  await Promise.all([sitePort, fixturePort, debugPort].map(ensureAvailable))
  const profile = await mkdtemp(join(tmpdir(), 'portfolio-r3-trace-chrome-'))
  const stub = createStubServer('layout-long')
  let server, chrome, cdp
  try {
    await new Promise((ok, fail) => stub.once('error', fail).listen(fixturePort, '127.0.0.1', ok))
    server = spawn(process.execPath, [resolve('node_modules/next/dist/bin/next'), 'start', '-H', '127.0.0.1', '-p', String(sitePort)], {
      windowsHide: true, stdio: 'inherit', env: { ...process.env, VERCEL: '0', NEXT_TELEMETRY_DISABLED: '1',
        ASSISTANT_GENERATION_ENABLED: 'true', ASSISTANT_MODEL: 'claude-haiku-5-5',
        ANTHROPIC_API_KEY: 'local-fixture', ASSISTANT_CLAUDE_BASE_URL: fixture },
    })
    await ready(server, base + '/ask')
    chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-port=' + debugPort, '--remote-debugging-address=127.0.0.1',
      '--user-data-dir=' + profile, '--no-first-run', '--no-default-browser-check', '--disable-extensions',
      '--disable-background-networking', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows', '--window-size=1600,1000', 'about:blank'], { windowsHide: true, stdio: 'ignore' })
    const version = await (await ready(chrome, debug + '/json/version')).json()
    cdp = await connect(version.webSocketDebuggerUrl)
    console.log(version.Browser, 'local fixture', fixture)
    for (const [width, height] of studioSizes) {
      await checkPage(cdp, width, height, true)
    }
    if (!baseline) {
      for (const [width, height] of [[1440, 900], [390, 844]]) await checkPage(cdp, width, height, false)
      await checkPage(cdp, 390, 844, true, true)
    }
  } finally {
    if (cdp) {
      await cdp.send('Browser.close').catch(() => {})
      cdp.close()
    }
    await stop(chrome)
    await stop(server)
    stub.closeAllConnections()
    await new Promise(ok => stub.close(ok))
    assert.equal(dirname(profile), resolve(tmpdir()))
    assert.ok(basename(profile).startsWith('portfolio-r3-trace-chrome-'))
    await rm(profile, {recursive: true, force: true, maxRetries: 15, retryDelay: 200})
  }
  console.log(JSON.stringify(report, null, 2))
  if (!baseline) console.log('Passed ' + report.checks.length + ' browser checks')
}
await main()
