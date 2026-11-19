// Minimal Chrome DevTools Protocol driver (no Playwright). Local Chrome, local server, local files.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function launch({ port = 9333, profile, headless = true, extraArgs = [] }) {
  mkdirSync(profile, { recursive: true });
  const args = [
    `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--window-size=1600,1000',
    ...(headless ? ['--headless=new'] : []), ...extraArgs, 'about:blank',
  ];
  const proc = spawn(CHROME, args, { stdio: 'ignore' });
  for (let i = 0; i < 150; i++) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (response.ok) { const version = await response.json(); return { proc, wsUrl: version.webSocketDebuggerUrl, version: version.Browser }; }
    } catch { /* not up yet */ }
    await sleep(100);
  }
  proc.kill();
  throw new Error('Chrome did not start');
}

export async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(JSON.stringify(message.error))); else resolve(message.result);
    } else listeners.forEach((listener) => listener(message));
  };
  // Node's WebSocket does not keep the process alive on its own.
  const keepAlive = setInterval(() => {}, 1000);
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    const messageId = ++id;
    const timer = setTimeout(() => { pending.delete(messageId); reject(new Error(`CDP timeout: ${method}`)); }, 30000);
    pending.set(messageId, { resolve: (value) => { clearTimeout(timer); resolve(value); }, reject: (error) => { clearTimeout(timer); reject(error); } });
    ws.send(JSON.stringify({ id: messageId, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  return { send, on: (listener) => listeners.add(listener), close: () => { clearInterval(keepAlive); ws.close(); } };
}

/** A page in a fresh, isolated browser context (cold HTTP cache), with emulated metrics. */
export async function newPage(cdp, { width, height, dpr, reducedMotion = false, probe = '' }) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const s = (method, params) => cdp.send(method, params, sessionId);
  await s('Page.enable');
  await s('Runtime.enable');
  await s('Network.enable');
  await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: dpr, mobile: false });
  await s('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }] });
  await s('Emulation.setFocusEmulationEnabled', { enabled: true });
  if (probe) await s('Page.addScriptToEvaluateOnNewDocument', { source: probe });
  return {
    s, sessionId,
    async close() {
      await cdp.send('Target.closeTarget', { targetId }).catch(() => {});
      await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
    },
  };
}

export async function evaluate(page, expression) {
  const result = await page.s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${result.exceptionDetails.exception?.description ?? result.exceptionDetails.text}`);
  return result.result.value;
}

export async function waitFor(page, expression, timeout = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await evaluate(page, expression).catch(() => false)) return Date.now() - start;
    await sleep(100);
  }
  throw new Error(`Timed out: ${expression}`);
}

export async function screenshot(page, path) {
  // Headless captures hang unless the target is the foreground surface.
  await page.s('Page.bringToFront');
  const jpeg = /.jpe?g$/.test(path);
  const { data } = await page.s('Page.captureScreenshot', jpeg ? { format: 'jpeg', quality: 90 } : { format: 'png' });
  writeFileSync(path, Buffer.from(data, 'base64'));
}

export async function navigate(page, url) {
  await page.s('Page.navigate', { url });
  await waitFor(page, "document.readyState === 'complete'");
}

const CANVAS = "document.querySelector('canvas')";
export const canvasData = (page) => evaluate(page, `(() => { const c = ${CANVAS}; return c ? { ...c.dataset } : null })()`);
export const waitForRoom = (page) => waitFor(page, `Number(${CANVAS}?.dataset.studioRenderCount ?? 0) > 0`);
export const waitForRobot = (page) => waitFor(page, `${CANVAS}?.dataset.assistantCardCount !== undefined`);

/** Opens the assistant, asks a question, and waits for the four sources and the settled framing. */
export async function ask(page, question) {
  await evaluate(page, "document.querySelector('button[aria-haspopup=dialog]').click()");
  await waitFor(page, "!!document.querySelector('textarea')");
  await evaluate(page, "document.querySelector('textarea').focus()");
  await page.s('Input.insertText', { text: question });
  await evaluate(page, "[...document.querySelectorAll('button[type=submit]')].find((b) => /Search sources/.test(b.textContent)).click()");
  await waitFor(page, "document.querySelectorAll('[aria-label^=\"Source \"]').length >= 4");
  await waitFor(page, `${CANVAS}?.dataset.studioAssistantView === '1.000'`);
}

export const WEBGL_RENDERER = `(() => { const gl = document.createElement('canvas').getContext('webgl2');
  const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl ? gl.getParameter(gl.RENDERER) : 'no webgl2' })()`;
