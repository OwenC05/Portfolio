// From a production build, run --off or --on to check the corresponding server-rendered page.
// With no argument, build and check both. The fixture owns only ports 4333 and 4334.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { createStubServer, STUB_BASE_URL } from './assistant-stub-claude.mjs'
import { observeScene } from './studio-browser-helpers.mjs'
import { checkWrittenLayout } from './studio-written-layout.mjs'

const origin = 'http://127.0.0.1:4333'
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync)
assert.ok(chrome, 'Set CHROME_PATH to a local Chromium executable.')
const next = resolve('node_modules/next/dist/bin/next')
const viewports = [[1440, 900], [390, 844]]
const desktopLayouts = [[1440, 900], [1280, 720], [1024, 768], [1024, 600], [960, 540], [900, 650], [800, 500], [641, 481]]
const fallbackNote = 'A written answer is not available right now. These are matching published passages. They do not confirm a premise in your question; check what each source establishes.'

async function until(read, label, timeout = 45_000) {
  const end = Date.now() + timeout
  while (Date.now() < end) {
    const value = await read()
    if (value) return value
    await sleep(80)
  }
  throw new Error('Timed out waiting for ' + label)
}

function child(executable, args, options) {
  const proc = spawn(executable, args, { windowsHide: true, ...options })
  const closed = new Promise((res, rej) => { proc.once('exit', res); proc.once('error', rej) })
  return { proc, closed, async stop() {
    if (proc.exitCode === null && proc.signalCode === null) proc.kill()
    await closed
  } }
}

async function service(args, env, ready) {
  const server = child(process.execPath, args, { env, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  for (const pipe of [server.proc.stdout, server.proc.stderr]) pipe.on('data', (chunk) => { log = (log + chunk).slice(-8000) })
  try {
    await until(() => {
      if (server.proc.exitCode !== null || /EADDRINUSE/.test(log)) throw new Error(log)
      return ready.test(log)
    }, 'owned service ' + args[0])
    return server
  } catch (error) { await server.stop(); throw error }
}

async function launch() {
  const profile = await mkdtemp(join(tmpdir(), 'portfolio-written-answers-'))
  const browser = child(chrome, ['--remote-debugging-pipe', '--headless=new', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--disable-dev-shm-usage', '--window-size=1600,1000', '--user-data-dir=' + profile, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  const pending = new Map()
  let buffer = '', serial = 0, onEvent = () => {}
  function rejectAll(error) {
    for (const message of pending.values()) message.reject(error)
    pending.clear()
  }
  browser.proc.stdio[3].on('error', rejectAll)
  browser.proc.stdio[4].setEncoding('utf8').on('end', () => rejectAll(new Error('DevTools pipe closed')))
  browser.proc.stdio[4].on('data', (chunk) => {
    buffer += chunk
    let end
    while ((end = buffer.indexOf('\0')) >= 0) {
      const msg = JSON.parse(buffer.slice(0, end))
      buffer = buffer.slice(end + 1)
      const request = pending.get(msg.id)
      if (!request) { if (msg.method) onEvent(msg); continue }
      pending.delete(msg.id)
      if (msg.error) request.reject(new Error(msg.error.message))
      else request.resolve(msg.result)
    }
  })
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++serial
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('DevTools timeout: ' + method)) }, 45_000)
      pending.set(id, {
        resolve(value) { clearTimeout(timer); resolve(value) },
        reject(error) { clearTimeout(timer); reject(error) },
      })
      browser.proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
    })
  }
  return { send, listen(handler) { onEvent = handler }, async close() {
    try { await send('Browser.close') } catch { await browser.stop() }
    await browser.closed
    assert.equal(dirname(resolve(profile)), resolve(tmpdir()))
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 })
  } }
}

// Read the ordinary DOM. The server response is read independently from the browser network log.
function inspect() {
  const chat = document.querySelector('[data-holo-chat]')
  if (!chat) return null
  const dialog = chat.closest('dialog')
  const live = chat.querySelector('[aria-live="polite"]:not([role="status"])')
  const text = live?.querySelector('p')
  const body = chat.querySelector('[role="status"]').parentElement
  const style = (el) => getComputedStyle(el)
  const controls = [...(live?.querySelectorAll('button') ?? [])]
  const px = (el) => {
    const { x, y, width, height } = el.getBoundingClientRect()
    return { x, y, width, height }
  }
  return {
    title: chat.querySelector('h2 [aria-hidden]').textContent,
    intro: body.querySelector('p:first-child')?.textContent,
    status: chat.querySelector('[role="status"]').textContent,
    answerType: text && [parseFloat(style(text).fontSize), parseFloat(style(text).lineHeight)],
    answerInset: text && text.getBoundingClientRect().top - body.getBoundingClientRect().top,
    hint: chat.querySelector('form p').textContent,
    send: chat.querySelector('[type="submit"]').textContent,
    text: text ? [...text.parentElement.children].map((p) => p.textContent) : [],
    from: live?.querySelector('button')?.parentElement.firstElementChild.textContent,
    notes: [...body.querySelectorAll('p[class*="_note"]')].map((p) => p.textContent),
    contact: !!body.querySelector('a[href^="mailto:"]'),
    liveCount: chat.querySelectorAll('[aria-live=polite]').length,
    inAsk: dialog.open && dialog.contains(document.activeElement),
    overflow: document.documentElement.scrollWidth > innerWidth || body.scrollWidth > body.clientWidth ||
      // The existing glass pseudo-element paints into the 1px border.
      chat.scrollWidth > chat.offsetWidth,
    widths: { page: [document.documentElement.scrollWidth, innerWidth], body: [body.scrollWidth, body.clientWidth], chat: [chat.scrollWidth, chat.clientWidth, chat.offsetWidth] },
    scrolls: body.scrollHeight > body.clientHeight, scrollTop: body.scrollTop, scrollMax: body.scrollHeight - body.clientHeight,
    firstLineVisible: text ? text.getBoundingClientRect().top >= body.getBoundingClientRect().top - 1 &&
      text.getBoundingClientRect().top + parseFloat(style(text).lineHeight) <= body.getBoundingClientRect().bottom + 1 : null,
    pxPerRem: parseFloat(style(document.documentElement).fontSize),
    chips: controls.map((c) => ({ name: c.getAttribute('aria-label'), number: c.textContent,
      controls: c.getAttribute('aria-controls'), expanded: c.getAttribute('aria-expanded') === 'true',
      focused: c === document.activeElement, box: px(c), plate: px(c.firstElementChild),
      ink: style(c.firstElementChild).color, fill: style(c.firstElementChild).backgroundColor })),
    cards: [...dialog.querySelectorAll('[data-holo-card]')].map((c) => {
      const face = c.querySelector('button'), num = face.querySelector('span'), mark = c.querySelector('mark')
      return { key: JSON.parse(c.dataset.hitKey), name: face.getAttribute('aria-label'), controls: face.getAttribute('aria-controls'),
        cited: c.dataset.cited, dim: c.dataset.dimmed, opacity: Number(style(c).opacity),
        uncitedOpacity: Number(style(c).getPropertyValue('--holo-uncited')), ink: style(num).color, fill: style(num).backgroundColor,
        expanded: face.getAttribute('aria-expanded') === 'true', mark: mark?.textContent,
        passage: c.querySelector('[role=region] p')?.textContent,
        visibleMark: !!mark && [...mark.getClientRects()].some((r) =>
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === mark) }
    }),
  }
}

const askButton = `[...document.querySelectorAll('button')].find(b => /^Ask (about|me about)/.test(b.textContent.trim()) &&
  !b.hidden && !b.inert && b.checkVisibility({visibilityProperty:true,opacityProperty:true}) && b.getBoundingClientRect().width >= 40)`
const chip = (i) => `document.querySelectorAll('[data-holo-chat] button[aria-controls]')[${i}]`

async function checkPage(browser, width, height, enabled, pace, offReason, layout) {
  const { browserContextId } = await browser.send('Target.createBrowserContext')
  try {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId })
    const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
    const send = (m, p) => browser.send(m, p, sessionId)
    let receiveFrame
    const errors = [], responses = [], finished = new Set()
    browser.listen(({ method, params, sessionId: sid }) => {
      if (sid !== sessionId) return
      if (method === 'Page.screencastFrame') {
        receiveFrame?.(params)
        void send('Page.screencastFrameAck', {sessionId: params.sessionId})
      }
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text)
      if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map((a) => a.value || a.description).join(' '))
      if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(params.entry.text)
      if (method === 'Network.responseReceived' && params.response.url === origin + '/api/assistant')
        responses.push({ id: params.requestId, status: params.response.status, headers: params.response.headers })
      if (method === 'Network.loadingFinished') finished.add(params.requestId)
    })
    await Promise.all(['Page', 'Runtime', 'Log', 'Network', 'Accessibility'].map((domain) => send(domain + '.enable')))
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width === 390 })
    if (layout) {
      await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + observeScene.toString() + ')()' })
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: layout.motion }] })
    }
    async function read(expression) {
      const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
      if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text)
      return res.result.value
    }
    const state = () => read('(' + inspect + ')()')
    async function click(expression) {
      const point = await read(`(() => {const el=(${expression}); if(!el) return null;
        el.scrollIntoView({block:'nearest',inline:'nearest'}); const r=el.getBoundingClientRect();
        return {x:r.x+r.width/2,y:r.y+r.height/2}})()`)
      assert.ok(point, 'missing control: ' + expression)
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point })
      await send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, ...point })
      await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...point })
    }
    await send('Page.navigate', { url: origin + '/ask' })
    // The static heading can appear before React attaches the controlled form.
    await until(() => read("!!window.next?.router?.push && !!document.querySelector('article h2')"), 'hydrated Ask workbench')
    assert.equal(await read("document.querySelector('article h2').textContent.trim()"), enabled ? 'Answer' : 'Results')
    assert.equal(await read("document.body.innerText.includes('Source-search preview.')"), !enabled)
    await pace()
    await click("document.querySelector('form textarea')")
    await send('Input.insertText', { text: 'What has Owen worked on at LexisNexis?' })
    await until(() => read("!!document.querySelector('form button[type=submit]:enabled')"), 'workbench submit enabled')
    await click("document.querySelector('form button[type=submit]')")
    await until(() => responses.length === 1 && finished.has(responses[0].id), 'workbench answer')
    const workbenchBody = (await send('Network.getResponseBody', { requestId: responses[0].id })).body
    assert.doesNotMatch(workbenchBody + JSON.stringify(responses[0].headers), /claude|anthropic/i)
    const workbenchEvents = workbenchBody.trim().split('\n').map(JSON.parse)
    assert.equal(workbenchEvents.some(e => e.type === 'generation'), enabled)
    const workbenchAnswer = workbenchEvents.find(e => e.type === 'answer').answer
    assert.equal(workbenchAnswer.mode, enabled ? 'generated' : 'sources')
    assert.equal(workbenchAnswer.fallbackReason, enabled ? undefined : offReason)
    if (enabled) {
      assert.equal(workbenchAnswer.model, 'an AI model')
      const bannerSelector = 'article p[class*="bannerGenerated"] > span'
      await until(() => read('!!document.querySelector(' + JSON.stringify(bannerSelector) + ')'), 'rendered generated-answer banner')
      const labels = await read(`(() => {
        const step = [...document.querySelectorAll('ol > li')].find(li => li.firstElementChild?.textContent === 'Generate')
        return [step?.lastElementChild?.textContent, document.querySelector(${JSON.stringify(bannerSelector)}).textContent.trim()]
      })()`)
      assert.deepEqual(labels, ['an AI model', 'generated · an AI model'])
      assert.doesNotMatch(await read('document.body.innerText'), /claude|anthropic/i)
      const dest = process.env.ASSISTANT_BROWSER_STILLS_DIR
      if (dest) {
        await read(`document.fonts.ready.then(() => {
          const headings = [document.querySelector('article h2'), document.querySelector('h2[id$="-map"]')]
          const top = Math.min(...headings.map(el => el.getBoundingClientRect().top)) - 16
          window.scrollBy({ top, behavior: 'instant' })
        })`)
        const png = await send('Page.captureScreenshot', { format: 'png', fromSurface: true })
        await mkdir(dest, { recursive: true })
        await writeFile(join(dest, 'ask-' + width + 'x' + height + '.png'), Buffer.from(png.data, 'base64'), { flag: 'wx' })
      }
    } else assert.ok(!Object.hasOwn(workbenchAnswer, 'model'))
    console.log(width + 'x' + height + ' workbench ' + (enabled ? 'written' : offReason) + ': pass')
    await send('Page.navigate', { url: origin + '/' })
    await until(() => read(`!!(${askButton}) && (document.querySelector('[data-arrival]')?.dataset.arrival === 'settled' || !!document.querySelector('[data-scene-status="unavailable"]'))`), 'Studio Ask entry', 90_000)
    await click(askButton)
    await until(() => read("!!document.querySelector('dialog[open] [data-holo-chat] textarea')"), 'open Ask')
    const idle = await state()
    assert.equal(idle.title, enabled ? 'Ask · sourced answers' : 'Ask · source search')
    assert.equal(idle.send, enabled ? 'Ask' : 'Search sources')
    assert.equal(idle.liveCount, enabled ? 2 : 1)
    // Chrome applies the heading's existing CSS text-transform to its AX name.
    const idleAX = await send('Accessibility.getFullAXTree')
    assert.ok(idleAX.nodes.some((n) => n.role?.value === 'heading' && n.name?.value === 'ASK ABOUT OWEN’S WORK'))
    assert.equal(idle.hint, (enabled ? 'Written by an AI model · from sources only' : 'Source search only · no generated answers') + ' · 0/600')
    assert.equal(idle.intro, enabled
      ? 'This searches Owen’s published portfolio sources. An AI model then writes a short answer from the matching passages, which appear beside the robot. Your question is sent to that model.'
      : 'This searches Owen’s published portfolio sources and shows the matching passages beside the robot. It does not write an answer.')
    if (layout) {
      await pace()
      await checkWrittenLayout({ layout, width, height, read, click, send, until,
        onFilmFrame: handler => { receiveFrame = handler } })
      assert.deepEqual(errors, [])
      return
    }
    const cases = enabled ? ['good', 'thinking', 'abstain', 'empty', 'refusal', 'max-tokens', 'invalid-json', 'bad-quote', '400', '401', '429', '402', 'low-balance', '403', '500', '529', 'timeout', 'cancel'] : ['off']
    for (const mode of cases) {
      await pace()
      const before = responses.length
      const marker = mode === 'cancel' ? 'timeout' : mode
      // Wide words put the first answer line below the desktop fold within the question limit.
      const question = mode === 'empty' ? 'zzyxxqv' : 'What has Owen worked on at LexisNexis?' +
        (mode === 'good' ? ' WWWWWWWWWWWWWW'.repeat(34) : '') + (enabled ? ' [stub:' + marker + ']' : '')
      await click("document.querySelector('[data-holo-chat] textarea')")
      await send('Input.insertText', { text: question })
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
      if (mode === 'cancel') {
        await until(async () => /Retrieved \d+ passages? in .+\. Writing an answer…/.test((await state()).status), 'generating')
        await click("document.querySelector('[data-holo-cancel]')")
        await until(async () => (await state()).status === 'Cancelled. Your question is still in the box.', 'cancelled')
        assert.equal(await read("document.activeElement.value"), question)
      } else {
        await until(() => responses.length > before && finished.has(responses[before].id), mode + ' API response')
        assert.equal(responses[before].status, 200)
        const { body } = await send('Network.getResponseBody', { requestId: responses[before].id })
        assert.doesNotMatch(body + JSON.stringify(responses[before].headers), /claude|anthropic/i)
        const events = body.trim().split('\n').map(JSON.parse)
        const hits = events.find((e) => e.type === 'retrieval').hits
        const answer = events.find((e) => e.type === 'answer').answer
        if (['good', 'thinking', 'abstain'].includes(mode)) assert.equal(answer.model, 'an AI model')
        else assert.ok(!Object.hasOwn(answer, 'model'))
        assert.equal(events.some((e) => e.type === 'generation'), enabled && hits.length > 0)
        const expectedStatus = answer.mode === 'generated' ? /^Written answer from / : /Finished in /
        await until(async () => expectedStatus.test((await state()).status), mode + ' final status')
        const ui = await state()
        assert.deepEqual(ui.cards.map((c) => c.key), hits.map((h) => [h.sourceId, h.chunkId]))
        if (mode === 'good' || mode === 'thinking') {
          assert.equal(answer.mode, 'generated')
          assert.equal(await read("document.activeElement === document.querySelector('[data-holo-chat] textarea')"), true,
            'answer arrival preserves question-field focus')
          assert.equal(answer.citations.length, 2)
          assert.deepEqual(ui.text, answer.text.split('\n\n'))
          assert.equal(ui.from, `From ${answer.citations.length} of ${hits.length} passages`)
          assert.equal(ui.contact, false)
          assert.deepEqual(ui.notes, ['Check each claim against the numbered passages.'])
          assert.equal(ui.status, `Written answer from ${answer.citations.length} of ${hits.length} passages.`)
          assert.deepEqual(ui.answerType, width === 390 ? [15, 23.25] : [16, 25])
          assert.ok(ui.firstLineVisible, 'first answer line is visible before any chip interaction')
          if (width === 390) assert.ok(Math.abs(ui.answerInset - 10) <= 1, 'phone first answer line at 10px: ' + ui.answerInset)
          else if (mode === 'good') assert.ok(ui.scrolls && ui.scrollTop > 0 && ui.scrollTop < ui.scrollMax,
            'long question reveals the first line without jumping to the bottom')
          await checkCitations({ state, read, send, click, hits, answer, width })
        } else {
          assert.deepEqual(ui.chips, [])
          assert.deepEqual(ui.text, [])
          assert.ok(ui.cards.every((card) => card.cited === undefined && card.dim === 'false'))
          assert.ok(ui.contact)
          if (mode === 'abstain') {
            assert.equal(answer.mode, 'abstained')
            assert.ok(hits.length > 0)
            assert.match(ui.status, /^No answer in these sources Finished in .+ · no answer\.$/)
            assert.deepEqual(ui.notes, ['These passages do not establish an answer, so the assistant will not guess.'])
          } else if (mode === 'empty') {
            assert.equal(answer.fallbackReason, 'no-sources')
            assert.deepEqual(hits, [])
            assert.match(ui.status, /^No matching sources /)
            assert.deepEqual(ui.notes, ['Owen’s portfolio sources don’t support an answer to this, so the assistant won’t guess.'])
          } else {
            const reason = { off: offReason, 'invalid-json': 'invalid-output', 'bad-quote': 'invalid-output', 429: 'rate-limited',
              refusal: 'invalid-output', 'max-tokens': 'invalid-output', 400: 'provider-error', 401: 'authentication-error',
              402: 'provider-error', 'low-balance': 'provider-error', 403: 'authentication-error', 500: 'provider-error', 529: 'provider-error', timeout: 'timeout' }[mode]
            assert.equal(answer.mode, 'sources')
            assert.equal(answer.fallbackReason, reason)
            assert.deepEqual(ui.notes, [enabled ? fallbackNote : fallbackNote.slice(fallbackNote.indexOf('These are'))])
            assert.ok(!ui.status.includes(reason))
          }
        }
      }
      const end = await state()
      assert.equal(end.inAsk, true, 'focus inside Ask after ' + mode)
      assert.equal(end.overflow, false, 'horizontal overflow after ' + mode + ' ' + JSON.stringify(end.widths))
      assert.deepEqual(errors, [])
      console.log(`${width}x${height} ${mode}: pass`)
    }
  } finally {
    browser.listen(() => {})
    await browser.send('Target.disposeBrowserContext', { browserContextId })
  }
}

async function checkCitations({ state, read, send, click, hits, answer, width }) {
  const indices = answer.citations.map((cite) => hits.findIndex((h) => h.chunkId === cite.chunkId)).sort((a, b) => a - b)
  const settled = await until(async () => {
    const s = await state()
    const painted = s.chips.every((chip, n) => {
      const card = s.cards[indices[n]]
      return card && card.ink === chip.ink && card.fill === chip.fill
    })
    return painted && s.cards.every((c, i) => Math.abs(c.opacity - (indices.includes(i) ? 1 : c.uncitedOpacity)) < 0.005) && s
  }, 'citation plate and opacity transitions')
  assert.ok(hits.length > indices.length)
  assert.deepEqual(settled.chips.map((c) => c.number), indices.map((i) => String(i + 1).padStart(2, '0')))
  assert.deepEqual(settled.cards.map((c) => c.cited), hits.map((_, i) => String(indices.includes(i))))
  for (const [n, i] of indices.entries()) {
    const c = settled.chips[n], card = settled.cards[i], cite = answer.citations.find(item => item.chunkId === hits[i].chunkId)
    const cardLabel = card.name.replace(/^Source \d+ of \d+: /, '').replace(/, quoted in the answer$/, '')
    assert.ok(card.name.endsWith(', quoted in the answer'))
    assert.equal(c.name, 'Source ' + (i + 1) + ': ' + cardLabel)
    assert.equal(c.controls, card.controls)
    assert.equal(c.expanded, false)
    assert.ok(c.box.width >= 44 && c.box.height >= 44)
    assert.equal(c.plate.height, 1.5 * settled.pxPerRem)
    assert.ok(c.plate.width >= 1.75 * settled.pxPerRem)
    assert.ok(Math.abs(c.plate.y + c.plate.height / 2 - c.box.y - c.box.height / 2) < 1)
    assert.equal(c.ink, card.ink)
    assert.equal(c.fill, card.fill)
    assert.notEqual(c.fill, 'rgba(0, 0, 0, 0)')
    await click(chip(n))
    const opened = await until(async () => {
      const s = await state()
      return s.chips[n].expanded && s.cards[i].expanded && s.cards[i].visibleMark && s
    }, 'chip opening its numbered passage')
    assert.equal(opened.chips[n].focused, true)
    assert.equal(opened.cards[i].mark, cite.quote)
    assert.equal(opened.cards[i].passage, hits[i].text)
    assert.ok(opened.cards.every((card, j) => card.dim === String(i !== j)))
    // Re-activate one chip by pointer and the other with a native Enter keypress.
    if (n === 0) await click(chip(n))
    else {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter',
        text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13 })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
    }
    const closed = await until(async () => { const s = await state(); return !s.chips[n].expanded && s }, 'chip closing its passage')
    assert.equal(closed.chips[n].focused, true)
    assert.equal(closed.cards[i].expanded, false)
    assert.equal(closed.overflow, false)
  }
  const uncited = settled.cards.findIndex((c) => c.cited === 'false')
  const face = `document.querySelectorAll('[data-holo-card]')[${uncited}].querySelector('button')`
  await read(face + '.focus({preventScroll:true})')
  await until(async () => (await state()).cards[uncited].opacity === 1, 'focused uncited card at full opacity')
  await read("document.querySelector('[data-holo-chat] textarea').focus({preventScroll:true})")
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
  await until(async () => Math.abs((await state()).cards[uncited].opacity - settled.cards[uncited].uncitedOpacity) < 0.005, 'blurred uncited card')
  if (width === 390) {
    // A phone has no persistent mouse hover. Exercise Chrome's actual hover
    // cascade on the compact card without racing the orbit's hit-testing.
    await send('DOM.enable')
    await send('CSS.enable')
    const { root } = await send('DOM.getDocument')
    const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector: '[data-holo-card][data-cited=false]' })
    await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: ['hover'] })
    await until(async () => (await state()).cards[uncited].opacity === 1, 'hovered compact card at full opacity')
    await send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] })
  } else {
    await until(async () => {
      const p = await read(`(() => {const el=(${face}), r=el.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
        return el.contains(document.elementFromPoint(x,y)) ? {x,y} : null})()`)
      if (!p) return false
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...p })
      return (await state()).cards[uncited].opacity === 1
    }, 'pointer-hovered desktop card at full opacity')
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
  }
  // Activate the native face while its orbit can still be moving.
  await read(face + '.focus({preventScroll:true})')
  const pressEnter = async () => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter',
      text: '\r', unmodifiedText: '\r', windowsVirtualKeyCode: 13 })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 })
  }
  await pressEnter()
  await until(async () => (await state()).cards[uncited].expanded, 'open uncited card')
  await read("document.querySelector('[data-holo-chat] textarea').focus({preventScroll:true})")
  const openUncited = await until(async () => {
    const s = await state()
    return s.cards[uncited].expanded && s.cards[uncited].opacity === 1 && s
  }, 'open uncited card at full opacity without hover or focus')
  assert.equal(openUncited.cards[uncited].mark, undefined)
  await read(face + '.focus({preventScroll:true})')
  await pressEnter()
  await until(async () => !(await state()).cards[uncited].expanded, 'uncited card closed')
  await read("document.querySelector('[data-holo-chat] textarea').focus({preventScroll:true})")
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 })
  await until(async () => Math.abs((await state()).cards[uncited].opacity - settled.cards[uncited].uncitedOpacity) < 0.005, 'uncited opacity restored')
  const { nodes } = await send('Accessibility.getFullAXTree')
  const live = nodes.filter((n) => n.properties?.some((p) => p.name === 'live' && p.value.value === 'polite'))
  assert.equal(live.length, 2, 'separate polite status and answer nodes')
  const byId = new Map(nodes.map((n) => [n.nodeId, n]))
  function strings(node) {
    if (node.role?.value === 'StaticText') return [node.name.value]
    return (node.childIds || []).flatMap((id) => strings(byId.get(id)))
  }
  const spoken = live.map(strings)
  for (const paragraph of answer.text.split('\n\n')) {
    assert.equal(spoken.filter((texts) => texts.includes(paragraph)).length, 1)
    assert.equal(spoken.flat().filter((s) => s === paragraph).length, 1)
  }
  const headings = nodes.filter((n) => n.role?.value === 'heading').map((n) => n.name.value)
  assert.ok(headings.includes('ASK ABOUT OWEN’S WORK'), JSON.stringify(headings))
  for (const c of settled.chips) assert.ok(nodes.some((n) => n.role?.value === 'button' && n.name?.value === c.name))
  const targets = await read(`(() => {const chat=document.querySelector('[data-holo-chat]'), reg=chat.querySelector('[aria-live]:not([role])'),
    card=document.querySelector('[data-cited=false]'), css=getComputedStyle(reg.firstElementChild);
    return {duration:css.animationDuration, card:getComputedStyle(card).transitionDuration,
      row:getComputedStyle(reg.querySelector('button').parentElement).flexWrap} })()`)
  assert.equal(targets.duration, '0.18s')
  assert.equal(targets.card, '0.18s')
  assert.equal(targets.row, 'wrap')
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  assert.ok(await read(`getComputedStyle(document.querySelector('[aria-live=polite]:not([role])').firstElementChild).animationName === 'none' &&
    getComputedStyle(document.querySelector('[data-cited=false]')).transitionDuration === '0s'`))
  await send('Emulation.setEmulatedMedia', { features: [] })
  if (width === 390) {
    const edge = await read("document.querySelector('[data-holo-chat]').getBoundingClientRect().bottom")
    assert.ok(edge > 800 && edge <= 844, 'answer remains in the bottom sheet')
  }
}

const fixtureKey = 'portfolio-local-only-build-sentinel-de4ab2'
async function verifyBuildBoundary() {
  const dir = '.next/static'
  const assets = (await readdir(dir, { recursive: true, withFileTypes: true }))
    .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name))
  const pages = ['ask', 'index'].flatMap(name => ['html', 'rsc'].map(ext => '.next/server/app/' + name + '.' + ext))
  for (const file of [...assets, ...pages]) {
    const bytes = await readFile(file)
    assert.ok(!bytes.includes(fixtureKey), 'fixture key in ' + file)
    if (file.endsWith('.js')) for (const marker of ['api.anthropic.com', '@anthropic-ai/sdk']) {
      assert.ok(!bytes.includes(marker), 'server SDK marker in ' + file)
    }
  }
  console.log('Client boundary: ' + assets.length + ' static files and ' + pages.length + ' prerendered HTML/RSC files passed')
}

async function verify(enabled, rebuild, overrides = {}, offReason = 'disabled', layout) {
  const env = { ...process.env, VERCEL: '', ANTHROPIC_API_KEY: fixtureKey,
    ASSISTANT_MODEL: 'claude-haiku-5-5', ASSISTANT_CLAUDE_BASE_URL: STUB_BASE_URL,
    ASSISTANT_GENERATION_ENABLED: String(enabled), NEXT_TELEMETRY_DISABLED: '1', ...overrides }
  if (rebuild) {
    const build = child(process.execPath, [next, 'build', '--no-lint'], { env, stdio: 'inherit' })
    assert.equal(await build.closed, 0, 'production build')
  }
  await verifyBuildBoundary()
  const stub = createStubServer(layout?.mode)
  let calls = 0
  stub.on('request', () => { calls++ })
  await new Promise((ready, reject) => {
    stub.once('error', reject)
    stub.listen(4334, '127.0.0.1', ready)
  })
  try {
    const site = await service([next, 'start', '--hostname', '127.0.0.1', '--port', '4333'], env, /Ready in/)
    try {
      const browser = await launch()
      try {
        const starts = []
        const pace = async () => {
          // Exercise the normal 12/minute route throttle without changing or bypassing it.
          if (starts.length === 12) await sleep(Math.max(0, starts.shift() + 62_000 - Date.now()))
          starts.push(Date.now())
        }
        const sizes = layout?.mode === 'layout-long'
          ? (layout.motion === 'reduce' ? [...desktopLayouts, [390, 844]] : desktopLayouts) : viewports
        for (const [w, h] of sizes) await checkPage(browser, w, h, enabled, pace, offReason, layout)
        assert.ok(enabled ? calls > 0 : calls === 0, 'provider call count for ' + offReason + ': ' + calls)
        console.log((enabled ? 'written' : offReason) + ': ' + calls + ' requests reached the loopback fixture')
      } finally { await browser.close() }
    } finally { await site.stop() }
  } finally { await new Promise(done => stub.close(done)) }
}

const option = process.argv[2]
assert.ok(!option || ['--off', '--on', '--config', '--layout'].includes(option), 'Use --off, --on, --config, --layout, or no argument for both builds.')
if (option === '--layout') {
  const samples = []
  for (const [mode, motion] of [['layout-long', 'no-preference'], ['layout-long', 'reduce'], ['layout-short', 'reduce']])
    await verify(true, false, {}, 'disabled', { mode, motion, samples })
  for (const sample of samples) assert.ok(sample.passed, JSON.stringify(sample))
  const movement = samples.filter(s => s.name.startsWith('motion '))
  for (const ordinary of movement.filter(s => s.motion === 'no-preference')) {
    const reduced = movement.find(s => s.motion === 'reduce' && s.width === ordinary.width &&
      s.height === ordinary.height && s.name === ordinary.name)
    for (const [i, card] of ordinary.detail.cards.entries()) {
      const a = card.end, b = reduced.detail.cards[i].end
      assert.ok(a.form === b.form && Math.hypot(a.x - b.x, a.y - b.y) <= 0.1,
        `neutral seat at ${ordinary.width}x${ordinary.height} ${ordinary.name}, rank ${card.rank}: ${JSON.stringify({a,b})}`)
    }
  }
  console.log('Matched neutral positions and forms in both motion settings for ' + movement.length / 2 + ' openings')
  console.log(samples.length + ' written layout checks passed')
} else if (option === '--config') {
  await verify(false, true, { ASSISTANT_GENERATION_ENABLED: 'true', ANTHROPIC_API_KEY: '' }, 'missing-credential')
  await verify(false, true, { ASSISTANT_GENERATION_ENABLED: 'true', ASSISTANT_MODEL: 'unlisted' }, 'invalid-config')
} else {
  for (const enabled of option ? [option === '--on'] : [false, true]) await verify(enabled, !option)
}
