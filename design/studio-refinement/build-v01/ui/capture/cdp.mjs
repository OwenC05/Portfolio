// Minimal local Chrome DevTools Protocol driver (Node built-ins only).
import { spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

export async function launch({ port = 9333, gpu = true } = {}) {
  const profile = mkdtempSync(join(process.env.SCRATCH ?? tmpdir(), 'chrome-'))
  const args = [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--hide-scrollbars',
    '--mute-audio',
    '--window-size=1440,900',
    gpu ? '--enable-gpu' : '--disable-gpu',
    '--use-angle=d3d11',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ]
  const proc = spawn(CHROME, args, { stdio: 'ignore' })
  let targets
  for (let i = 0; i < 100; i++) {
    try {
      targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
      if (targets.some((t) => t.type === 'page')) break
    } catch {}
    await sleep(100)
  }
  const page = targets.find((t) => t.type === 'page')
  const ws = new WebSocket(page.webSocketDebuggerUrl)
  await new Promise((r, j) => {
    ws.onopen = r
    ws.onerror = j
  })
  let id = 0
  const pending = new Map()
  const listeners = []
  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data)
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id)
      pending.delete(msg.id)
      msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result)
    } else if (msg.method) for (const l of listeners) l(msg)
  }
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const n = ++id
      pending.set(n, { resolve, reject })
      ws.send(JSON.stringify({ id: n, method, params }))
    })
  const api = {
    send,
    on: (fn) => listeners.push(fn),
    async eval(expression) {
      const r = await send('Runtime.evaluate', {
        expression,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      })
      if (r.exceptionDetails)
        throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
      return r.result.value
    },
    async viewport(width, height, { mobile = false, scale = 1, touch = false } = {}) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: scale,
        mobile,
      })
      await send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 })
    },
    async media(features) {
      await send('Emulation.setEmulatedMedia', { features })
    },
    async goto(url) {
      await send('Page.navigate', { url })
      for (let i = 0; i < 200; i++) {
        await sleep(100)
        try {
          if ((await api.eval('document.readyState')) === 'complete') return
        } catch {}
      }
    },
    async shot(path) {
      const r = await send('Page.captureScreenshot', { format: 'png' })
      writeFileSync(path, Buffer.from(r.data, 'base64'))
      return path
    },
    async key(key, code = key, keyCode = 0, modifiers = 0) {
      const base = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers }
      await send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base })
      if (key.length === 1) await send('Input.dispatchKeyEvent', { type: 'char', text: key, ...base })
      await send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
    },
    async click(x, y) {
      for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased'])
        await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 })
    },
    async close() {
      try {
        ws.send(JSON.stringify({ id: ++id, method: 'Browser.close' }))
      } catch {}
      await sleep(300)
      try {
        ws.close()
      } catch {}
      proc.kill()
      // Kill any child left on this port so the script can exit.
      spawn('powershell.exe', ['-NoProfile', '-Command',
        `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -match 'remote-debugging-port=${port}' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`],
        { stdio: 'ignore' }).unref()
      setTimeout(() => process.exit(0), 1500).unref()
    },
  }
  await send('Page.enable')
  await send('Runtime.enable')
  await send('Network.enable')
  return api
}

export { sleep }
