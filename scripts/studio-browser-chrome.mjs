// Private Chromium transport for the Studio verifiers. Commands share one page and profile.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { isMainThread, MessageChannel, parentPort, receiveMessageOnPort, Worker, workerData } from 'node:worker_threads'

export async function launchChrome(prefix = 'studio-private-chrome-') {
  const executable = process.env.STUDIO_CHROME_BIN || process.env.CHROME_PATH || [
    join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].find(existsSync)
  assert.ok(executable && existsSync(executable), 'Set STUDIO_CHROME_BIN or CHROME_PATH to a local Chromium executable')
  const profile = await mkdtemp(join(tmpdir(), prefix))
  assert.equal(dirname(resolve(profile)), resolve(tmpdir()))
  assert.ok(basename(profile).startsWith(prefix))
  const chrome = spawn(executable, ['--headless=new', '--remote-debugging-pipe', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    '--disable-background-timer-throttling', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--disable-dev-shm-usage', '--window-size=1600,1000', '--user-data-dir=' + profile, 'about:blank'],
  { windowsHide: true, shell: false, stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] })
  const pending = new Map()
  let sequence = 0, buffer = '', listener = () => {}, gone = false
  function disconnected(error) {
    for (const request of pending.values()) request.reject(error)
    pending.clear()
  }
  const exited = new Promise(done => {
    function end() { gone = true; disconnected(Error('Chromium exited')); done() }
    chrome.once('exit', end)
    chrome.once('error', end)
  })
  chrome.stdio[3].on('error', disconnected)
  chrome.stdio[4].setEncoding('utf8').on('end', () => disconnected(Error('DevTools pipe closed')))
    .on('data', bytes => {
      const messages = (buffer + bytes).split('\0')
      buffer = messages.pop()
      for (const message of messages) {
        const packet = JSON.parse(message)
        const request = pending.get(packet.id)
        if (!request) { if (packet.method) listener(packet); continue }
        pending.delete(packet.id)
        if (packet.error) request.reject(Error(packet.error.message))
        else request.resolve(packet.result)
      }
    })
  function send(method, params = {}, sessionId) {
    return new Promise((accept, reject) => {
      if (gone) return reject(Error('Chromium exited before ' + method))
      const id = ++sequence
      const timer = setTimeout(() => { pending.delete(id); reject(Error('DevTools timed out at ' + method)) }, 45_000)
      pending.set(id, {
        resolve(value) { clearTimeout(timer); accept(value) },
        reject(error) { clearTimeout(timer); reject(error) },
      })
      chrome.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0')
    })
  }
  return { send, listen(handler) { listener = handler }, profile, async close() {
    try {
      if (!gone) {
        const kill = setTimeout(() => chrome.kill(), 5000)
        try { await send('Browser.close').catch(() => {}); await exited } finally { clearTimeout(kill) }
      }
    } finally { await rm(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 200 }) }
  } }
}

const keys = {
  Enter: ['Enter', 13, '\r'], ' ': ['Space', 32, ' '], Tab: ['Tab', 9], Escape: ['Escape', 27],
  ArrowLeft: ['ArrowLeft', 37], ArrowUp: ['ArrowUp', 38], ArrowRight: ['ArrowRight', 39], ArrowDown: ['ArrowDown', 40],
}
const interactive = new Set(['button', 'textbox', 'link', 'checkbox', 'combobox', 'searchbox', 'tab', 'menuitem'])

async function attachPage(browser) {
  const { targetInfos } = await browser.send('Target.getTargets')
  const { targetId } = targetInfos.find(t => t.type === 'page')
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => browser.send(method, params, sessionId)
  await Promise.all(['Page', 'DOM', 'Runtime', 'Accessibility'].map(domain => send(domain + '.enable')))
  const evaluate = async expression => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text)
    return reply.result.value
  }
  // A fragment URL or media query can change before its page listeners and
  // IntersectionObserver have seen a rendered frame. Complete the command
  // after the browser has presented the resulting update.
  const presented = () => evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(done, 0))))')
  async function until(expression) {
    const end = Date.now() + 22_000
    let error
    do {
      try { if (await evaluate(expression)) return } catch (cause) { error = cause }
      await sleep(60)
    } while (Date.now() < end)
    throw Error('Timed out waiting for ' + expression, { cause: error })
  }
  async function press(spec) {
    const parts = spec === ' ' ? [' '] : spec.split('+')
    const key = parts.pop()
    let modifiers = 0
    for (const part of parts) modifiers |= { Alt: 1, Control: 2, Meta: 4, Shift: 8 }[part] || 0
    const [code, keyCode, text] = keys[key] || ['Key' + key.toUpperCase(), key.toUpperCase().charCodeAt(0), key]
    const event = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers }
    if (text && !(modifiers & 6)) await send('Input.dispatchKeyEvent', { type: 'keyDown', text, unmodifiedText: text, ...event })
    else await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...event })
    await send('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
  }
  let mouse = { x: 0, y: 0 }
  return async function command([name, ...args]) {
    const arg = option => args[args.indexOf(option) + 1]
    const nodeId = () => {
      const ref = /^@e(\d+)$/.exec(arg('--element'))
      assert.ok(ref, 'Expected an accessibility-tree reference')
      return Number(ref[1])
    }
    switch (name) {
      case 'eval': return { result: await evaluate(arg('--expression')) }
      case 'snapshot': {
        const { nodes } = await send('Accessibility.getFullAXTree')
        const refs = {}
        for (const n of nodes) if (!n.ignored && n.backendDOMNodeId && interactive.has(n.role?.value))
          refs['e' + n.backendDOMNodeId] = { role: n.role.value, name: n.name?.value || '' }
        return { refs }
      }
      case 'focus': await send('DOM.focus', { backendNodeId: nodeId() }); break
      case 'fill': {
        const { object } = await send('DOM.resolveNode', { backendNodeId: nodeId() })
        try {
          const result = await send('Runtime.callFunctionOn', { objectId: object.objectId,
            functionDeclaration: 'function(){this.focus();this.select()}' })
          if (result.exceptionDetails) throw Error(result.exceptionDetails.text)
          await send('Input.insertText', { text: arg('--value') })
        } finally { await send('Runtime.releaseObject', { objectId: object.objectId }) }
        break
      }
      case 'keypress': await press(arg('--key')); await sleep(60); break
      case 'set':
        assert.deepEqual(args.slice(0, 2), ['media', '--reduced-motion'])
        await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: args[2] }] })
        await presented()
        break
      case 'viewport': {
        const mobile = args.includes('--mobile')
        await send('Emulation.setDeviceMetricsOverride', { width: Number(arg('--width')), height: Number(arg('--height')),
          deviceScaleFactor: Number(arg('--scale')), mobile })
        await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 })
        await sleep(250)
        break
      }
      case 'mouse': {
        const action = args[0]
        if (action === 'move') {
          mouse = { x: Number(arg('--x')), y: Number(arg('--y')) }
          await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...mouse })
        } else {
          assert.ok(action === 'down' || action === 'up')
          await send('Input.dispatchMouseEvent', { type: action === 'down' ? 'mousePressed' : 'mouseReleased',
            ...mouse, button: arg('--button'), clickCount: 1 })
        }
        await sleep(40)
        break
      }
      case 'goto': {
        const url = new URL(arg('--url'))
        assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname), 'The private test page must be local')
        const navigation = await send('Page.navigate', { url: url.href })
        if (navigation.errorText) throw Error(navigation.errorText)
        await until('document.readyState === "complete" && location.href === ' + JSON.stringify(url.href))
        await presented()
        break
      }
      case 'back':
      case 'forward': {
        const { currentIndex, entries } = await send('Page.getNavigationHistory')
        await send('Page.navigateToHistoryEntry', { entryId: entries[currentIndex + (name === 'back' ? -1 : 1)].id })
        await sleep(100)
        break
      }
      case 'wait': {
        if (args.includes('--text')) await until('document.body.innerText.includes(' + JSON.stringify(arg('--text')) + ')')
        else {
          assert.ok(args.includes('--selector'))
          await until('document.querySelector(' + JSON.stringify(arg('--selector')) + ')?.checkVisibility({visibilityProperty:true})')
        }
        break
      }
      case 'screenshot': {
        const shot = await send('Page.captureScreenshot', { format: 'png', fromSurface: true })
        const path = join(browser.profile, 'verifier-capture.png')
        await writeFile(path, Buffer.from(shot.data, 'base64'))
        return { path }
      }
      default: throw Error('Unsupported private Chrome command ' + name)
    }
    return {}
  }
}

// Keep the existing verifier's synchronous command interface. A worker services
// the DevTools pipe while each caller waits on its own reply port. No TCP port is used.
export function privateChrome() {
  const worker = new Worker(new URL(import.meta.url), { workerData: 'studio-private-chrome' })
  worker.unref()
  let closed = false
  function request(args) {
    const signal = new Int32Array(new SharedArrayBuffer(4))
    const { port1, port2 } = new MessageChannel()
    try {
      worker.postMessage({ args, signal, port: port2 }, [port2])
      if (Atomics.wait(signal, 0, 0, 50_000) === 'timed-out') throw Error('Private Chrome timed out at ' + args[0])
      const { result, error } = receiveMessageOnPort(port1).message
      if (error) throw Error(error)
      return result
    } finally { port1.close() }
  }
  function close() {
    if (closed) return
    closed = true
    process.removeListener('exit', close)
    try { request(['close']) } finally { worker.terminate() }
  }
  process.once('exit', close)
  return { command: (...args) => request(args), close }
}

if (!isMainThread && workerData === 'studio-private-chrome') {
  let browser, page
  parentPort.on('message', async ({ args, signal, port }) => {
    try {
      if (args[0] === 'close') { await browser?.close(); port.postMessage({ result: {} }) }
      else {
        browser ??= await launchChrome()
        page ??= await attachPage(browser)
        port.postMessage({ result: await page(args) })
      }
    } catch (error) { port.postMessage({ error: error.message }) }
    finally { port.close(); Atomics.store(signal, 0, 1); Atomics.notify(signal, 0) }
  })
}
