import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'
import { privateChrome } from './studio-browser-chrome.mjs'

export const tag = '#studio > button[aria-haspopup=dialog]'
export const phoneButton = '#studio [data-projects-open] button[aria-haspopup=dialog]'

// Orca keeps its embedded tabs visible when switching between them. Chromium's
// back/forward cache gives one real hide/show pair on the same live document.
// Use its DevTools pipe, with a private profile and no additional listening port.
export async function nativeVisibility(base) {
  const executable = process.env.STUDIO_CHROME_BIN || [
    join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe'),
    join(process.env['ProgramFiles(x86)'] || '', 'Microsoft/Edge/Application/msedge.exe'),
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
  ].find(existsSync)
  assert.ok(executable && existsSync(executable), 'Set STUDIO_CHROME_BIN to a local Chromium executable')
  const profile = mkdtempSync(join(tmpdir(), 'studio-visibility-'))
  const child = spawn(executable, ['--headless', '--remote-debugging-pipe', '--no-first-run', '--disable-extensions',
    '--disable-background-networking', '--no-default-browser-check', '--user-data-dir=' + profile, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true, shell: false })
  const exited = new Promise(done => { child.once('exit', done); child.once('error', done) })
  const pending = new Map()
  let buffer = '', sequence = 0, sessionId
  child.stdio[4].setEncoding('utf8').on('data', data => {
    const messages = (buffer + data).split('\0')
    buffer = messages.pop()
    for (const message of messages) {
      const packet = JSON.parse(message)
      pending.get(packet.id)?.(packet)
    }
  })
  function send(method, params = {}, session = sessionId) {
    return new Promise((accept, reject) => {
      const id = ++sequence
      const timer = setTimeout(() => { pending.delete(id); reject(Error('DevTools timed out at ' + method)) }, 12000)
      pending.set(id, reply => {
        clearTimeout(timer)
        pending.delete(id)
        if (reply.error) reject(Error(method + ': ' + reply.error.message))
        else accept(reply.result)
      })
      child.stdio[3].write(JSON.stringify({ id, method, params, sessionId: session }) + '\0')
    })
  }
  async function js(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (result.exceptionDetails) throw Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text)
    return result.result.value
  }
  async function until(expression) {
    const end = Date.now() + 15000
    while (Date.now() < end) {
      if (await js('Boolean(' + expression + ')')) return
      await delay(80)
    }
    throw Error('Visibility probe timed out waiting for ' + expression)
  }
  try {
    const { targetInfos } = await send('Target.getTargets')
    const { targetId } = targetInfos.find(t => t.type === 'page')
    const attached = await send('Target.attachToTarget', { targetId, flatten: true })
    sessionId = attached.sessionId
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false })
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    await send('Page.navigate', { url: base + '/#project-dissertation' })
    await until("document.querySelector('[data-arrival=settled] dialog:modal button[aria-label=Close]')")
    await js("document.querySelector('dialog:modal button[aria-label=Close]').click()")
    await until("document.querySelector('#studio[data-robot-in-view] canvas') && !document.querySelector('dialog').open")
    await delay(900)
    await js(`(${() => {
      const canvas = document.querySelector('canvas')
      const record = e => ({ type: e.type, trusted: e.isTrusted, persisted: e.persisted,
        at: performance.now(), visibility: document.visibilityState, mode: canvas.dataset.studioLoopMode,
        count: Number(canvas.dataset.studioRenderCount) })
      window.__visibilityTrace = []
      for (const type of ['pagehide', 'pageshow']) window.addEventListener(type, e => window.__visibilityTrace.push(record(e)))
      document.addEventListener('visibilitychange', e => window.__visibilityTrace.push(record(e)))
      window.__priorCount = Number(canvas.dataset.studioRenderCount)
      setTimeout(() => location.assign('/work'), 0)
    }})()`)
    await until("location.pathname === '/work'")
    await delay(1500)
    await js('history.back()')
    await until("location.pathname === '/' && document.querySelector('[data-arrival=settled]')")
    await until("Number(document.querySelector('canvas').dataset.studioRenderCount) > window.__visibilityTrace?.at(-1)?.count")
    return await js(`({ events: window.__visibilityTrace, before: window.__priorCount,
      after: Number(document.querySelector('canvas').dataset.studioRenderCount) })`)
  } finally {
    if (child.exitCode === null) {
      // Browser.close may close the pipe before replying. Await the owned process itself.
      child.stdio[3].end(JSON.stringify({ id: ++sequence, method: 'Browser.close' }) + '\0')
      const timeout = setTimeout(() => child.kill(), 5000)
      await exited
      clearTimeout(timeout)
    }
    assert.equal(dirname(resolve(profile)), resolve(tmpdir()))
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 })
  }
}

// Install on /work before entering Studio in the same document. Three's devtools event
// supplies the production scene. Observe its render callback without changing the draw.
export function observeScene() {
  const draws = new Map()
  const monitors = new Map()
  const devtools = window.__THREE_DEVTOOLS__ ??= new EventTarget()
  devtools.addEventListener('observe', ({ detail: scene }) => {
    if (scene.isWebGLRenderer) {
      const submit = scene.renderBufferDirect
      scene.renderBufferDirect = function (camera, world, geometry, material, mesh, group) {
        const result = submit.call(this, camera, world, geometry, material, mesh, group)
        // Record the actual colour draw of this monitor, including its off-centre lens.
        // Robot-only passes can reuse a cached room. They cannot update this measurement.
        if (mesh.userData.projectId && camera.isPerspectiveCamera && material === mesh.material) {
          const centre = mesh.position.clone().setFromMatrixPosition(mesh.matrixWorld)
          const fitted = mesh.getWorldScale(mesh.scale.clone()).y * camera.projectionMatrix.elements[5]
            / (2 * camera.position.distanceTo(centre))
          monitors.set(mesh.userData.projectId, { ndc: centre.project(camera), fitted,
            heading: camera.quaternion.toArray(), fov: camera.fov, at: performance.now() })
        }
        return result
      }
    }
    if (!scene.isScene) return
    const before = scene.onBeforeRender
    scene.onBeforeRender = function (renderer, drawn, camera, ...rest) {
      if (camera.isPerspectiveCamera) draws.set(drawn, camera)
      return before.call(this, renderer, drawn, camera, ...rest)
    }
  })
  window.__studioView = (id = 'dissertation', measureHead = false) => {
    const canvas = document.querySelector('#studio canvas')
    for (const [scene, camera] of draws) {
      const monitor = scene.getObjectByName(id + ' monitor')?.children.find(child => child.userData.projectId === id)
      if (!monitor || !canvas) continue
      const box = canvas.getBoundingClientRect()
      const pixel = p => ({ x: box.left + (1 + p.x) * box.width / 2, y: box.top + (1 - p.y) * box.height / 2 })
      const joint = name => {
        const mesh = scene.getObjectByName(name)
        if (!mesh?.geometry) return null
        if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox()
        return pixel(mesh.geometry.boundingBox.getCenter(mesh.position.clone()).applyMatrix4(mesh.matrixWorld).project(camera))
      }
      const head = joint('APA_face')
      const tray = joint('APA_tray')
      function meshBounds(names) {
        let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
        for (const name of names) {
          const mesh = scene.getObjectByName(name)
          const positions = mesh.geometry.getAttribute('position')
          const point = mesh.position.clone()
          for (let i = 0; i < positions.count; i++) {
            const p = pixel(point.fromBufferAttribute(positions, i).applyMatrix4(mesh.matrixWorld).project(camera))
            left = Math.min(left, p.x); right = Math.max(right, p.x)
            top = Math.min(top, p.y); bottom = Math.max(bottom, p.y)
          }
        }
        return { left, top, right, bottom }
      }
      const headBounds = measureHead && meshBounds(['APA_head', 'APA_face'])
      const bodyBounds = measureHead === 'body' && meshBounds(['APA_body', 'APA_body_cap', 'APA_collar', 'APA_mitten_L', 'APA_mitten_R'])
      const glowBounds = measureHead === 'body' && meshBounds(['HologramTip'])
      const last = monitors.get(id)
      return {
        centre: last && pixel(last.ndc), head, tray, headBounds, bodyBounds, glowBounds,
        tip: head && tray && { x: head.x + .84 * (tray.x - head.x), y: head.y + .84 * (tray.y - head.y) },
        fittedHeight: last && last.fitted * box.height, drawnAt: last?.at,
        host: box.toJSON(), heading: last?.heading, fov: last?.fov,
      }
    }
    return null
  }
}

export function browser(defaultOutput) {
  const [page, output = defaultOutput] = process.argv.slice(2)
  if (!page || !output) throw Error('Pass a page handle and an evidence directory')
  mkdirSync(output, { recursive: true })
  const executable = process.env.ORCA_BIN || process.env.ORCA_CLI_COMMAND || 'orca'
  const adapter = fileURLToPath(new URL('./studio-browser-chrome.mjs', import.meta.url))
  const chrome = process.env.ORCA_BIN && resolve(executable) === adapter ? privateChrome() : null
  const checks = []
  const observations = {}
  const write = (file, value) => writeFileSync(join(output, file), JSON.stringify(value, null, 2))
  function orca(...args) {
    if (chrome) return chrome.command(...args)
    const reply = JSON.parse(execFileSync(executable, [...args, '--json'], {
      encoding: 'utf8', windowsHide: true, shell: false, timeout: 45000, maxBuffer: 4 * 1024 * 1024,
    }))
    if (!reply.ok) throw Error(JSON.stringify(reply.error))
    return reply.result
  }
  const call = (...args) => orca(...args, '--page', page)
  function evaluate(source) {
    const result = call('eval', '--expression', source).result
    return typeof result === 'string' ? JSON.parse(result) : result
  }
  const read = (fn, arg) => evaluate(`JSON.stringify((${fn})(${JSON.stringify(arg) ?? ''}) ?? null)`)
  function waitFor(predicate, description, timeout = 12000) {
    const source = typeof predicate === 'function' ? `(${predicate})()` : predicate
    const ok = evaluate(`new Promise(resolve => {
      const end = performance.now() + ${timeout}
      function poll() {
        if (${source}) resolve(true)
        else if (performance.now() > end) resolve(false)
        else setTimeout(poll, 40)
      }
      poll()
    })`)
    assert.ok(ok, description)
  }
  const settle = () => waitFor(() => document.querySelector('[data-arrival=settled]'), 'Studio arrival settled')
  const viewport = (w, h, mobile = false) => call('viewport', '--width', String(w), '--height', String(h), '--scale', '1', ...(mobile ? ['--mobile'] : []))
  const key = value => call('keypress', '--key', value)
  const snapshot = () => call('snapshot', '--interactive')
  function ref(tree, role, name) {
    const pair = Object.entries(tree.refs).find(([, item]) => item.role === role && name.test(item.name))
    assert.ok(pair, `Missing ${role} ${name}`)
    return '@' + pair[0]
  }
  const keyControl = (role, name, value = 'Enter') => {
    call('focus', '--element', ref(snapshot(), role, name))
    key(value)
  }
  function tabActivate(selector, previous) {
    read(start => document.querySelector(start).focus(), previous)
    for (let i = 0; i < 15; i++) {
      key('Tab')
      if (read(target => document.activeElement.matches(target), selector)) {
        key('Enter')
        return true
      }
    }
    return false
  }
  const capture = name => copyFileSync(call('screenshot').path, join(output, name + '.png'))
  const base = process.env.STUDIO_BASE || read(() => /^https?:$/.test(location.protocol) && location.origin) || 'http://127.0.0.1:4336'
  let visited = false
  function prepare(search = '', width = 1440, height = 900) {
    if (!visited) {
      call('goto', '--url', base + '/#project-dissertation')
      settle()
      visited = true
    }
    call('goto', '--url', base + '/work')
    viewport(width, height)
    waitFor(() => window.next?.router?.push, 'Same-tab navigation ready')
    read(observeScene)
    // This instrumented same-document entry keeps the canvas at the viewport origin.
    // A separate hard navigation covers the browser's actual project-fragment scrolling.
    read(url => { window.next.router.push(url, { scroll: !url.includes('#') }) }, '/' + search)
    settle()
    waitFor(() => window.__studioView?.()?.head, 'Production room, drawn camera and robot attached')
  }

  // Keep exact native input. Orca's window-to-page scale can change after a viewport change.
  function pointer(target) {
    read(() => {
      window.__qaMoves = []
      window.__qaMove = e => window.__qaMoves.push({ x: e.clientX, y: e.clientY, trusted: e.isTrusted })
      document.addEventListener('pointermove', window.__qaMove, true)
    })
    call('mouse', 'move', '--x', '20', '--y', '35')
    call('mouse', 'move', '--x', '60', '--y', '55')
    const points = read(() => {
      document.removeEventListener('pointermove', window.__qaMove, true)
      return window.__qaMoves
    })
    const [a, b] = points.slice(-2)
    const sx = (b?.x - a?.x) / 40, sy = (b?.y - a?.y) / 20
    assert.ok(a?.trusted && b?.trusted && sx > 0 && sy > 0, 'Trusted native coordinate calibration')
    const centre = typeof target === 'string' ? read(selector => {
      const r = document.querySelector(selector).getBoundingClientRect()
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
    }, target) : target()
    read(selector => {
      window.__qaClick = null
      document.addEventListener('click', e => {
        window.__qaClick = { x: e.clientX, y: e.clientY, trusted: e.isTrusted,
          target: e.target.tagName, matched: !!e.target.closest(selector) }
      }, { once: true, capture: true })
    }, typeof target === 'string' ? target : 'canvas')
    call('mouse', 'move', '--x', String(20 + (centre.x - a.x) / sx), '--y', String(35 + (centre.y - a.y) / sy))
    call('mouse', 'down', '--button', 'left')
    call('mouse', 'up', '--button', 'left')
    const click = read(() => window.__qaClick)
    const hit = click?.trusted && click.matched && Math.abs(click.x - centre.x) < 2 && Math.abs(click.y - centre.y) < 2
    return { points, centre, click, hit: !!hit }
  }
  function check(name, value, detail) {
    waitFor(() => location.pathname !== '/' || document.querySelector('[data-arrival=settled]'), 'Settled Studio for ' + name)
    checks.push({ name, passed: Boolean(value), ...(detail !== undefined && { detail }) })
    console.log(`${value ? 'PASS' : 'FAIL'}  ${name}${!value && detail ? '  ' + JSON.stringify(detail) : ''}`)
  }
  function scenario(name, work) {
    try { work() }
    catch (error) {
      check(name, false, String(error))
      try { capture('failure-' + checks.length) } catch { /* Keep the original failure. */ }
    }
  }
  function finish(file) {
    chrome?.close()
    const passed = checks.filter(check => check.passed).length
    const buildId = readFileSync('.next/BUILD_ID', 'utf8').trim()
    write(file, { buildId, checks, observations })
    console.log(JSON.stringify({ buildId, passed, failed: checks.length - passed, output }))
    if (passed !== checks.length) process.exitCode = 1
  }
  return { page, output, base, observations, write, orca, call, evaluate, read, waitFor, settle, viewport,
    key, snapshot, ref, keyControl, tabActivate, capture, prepare, pointer, check, scenario, finish }
}
