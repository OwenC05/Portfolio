// Run against the production site on port 4335. Set CHROME_PATH to select a local Chromium executable.
// node scripts/verify-studio-arrival-browser.mjs [--url=URL] [--runs=5] [--first-visit] [--profile-gl] [--throttle]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const args = process.argv.slice(2);
const url = new URL(args.find((arg) => arg.startsWith('--url='))?.slice(6) ?? 'http://127.0.0.1:4335/');
const throttle = args.includes('--throttle');
const runs = Number(args.find((arg) => arg.startsWith('--runs='))?.slice(7) ?? 5);
assert.ok(Number.isSafeInteger(runs) && runs >= 1);
const profileGL = args.includes('--profile-gl');
const firstVisitOnly = args.includes('--first-visit');
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync);
assert.ok(chrome, 'set CHROME_PATH to the local browser');

const assetName = 'assistant-apprentice-v03.glb';
const asset = readFileSync(new URL('../public/studio/' + assetName, import.meta.url));
const jsonSize = asset.readUInt32LE(12), json = JSON.parse(asset.toString('utf8', 20, 20 + jsonSize));
const headMesh = json.nodes.find((node) => node.name === 'APA_head').mesh;
const indices = json.accessors[json.meshes[headMesh].primitives[0].indices];
assert.equal(indices.componentType, 5123);
const offset = 28 + jsonSize + (json.bufferViews[indices.bufferView].byteOffset ?? 0) + (indices.byteOffset ?? 0);
const headBytes = asset.subarray(offset, offset + indices.count * 2);
let hash = 2166136261;
for (const value of headBytes) hash = Math.imul(hash ^ value, 16777619);
const head = { count: indices.count, bytes: headBytes.length, hash: hash >>> 0 };

// The DevTools pipe belongs to this process. There is no debugging listener or shared profile.
async function launch() {
  const profile = await mkdtemp(join(tmpdir(), 'portfolio-studio-arrival-'));
  const proc = spawn(chrome, ['--remote-debugging-pipe', '--headless=new', '--no-first-run',
    '--no-default-browser-check', '--disable-extensions', '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding',
    '--window-size=1600,1000', '--user-data-dir=' + profile, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true });
  const closed = once(proc, 'exit');
  const pending = new Map();
  let serial = 0, input = '', onHalfway, onPaused;
  function failPending(error) {
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  }
  proc.on('error', failPending);
  proc.stdio[3].on('error', failPending);
  proc.stdio[4].setEncoding('utf8');
  proc.stdio[4].on('end', () => failPending(new Error('Chrome closed the DevTools pipe')));
  proc.stdio[4].on('data', (chunk) => {
    input += chunk;
    let end;
    while ((end = input.indexOf('\0')) >= 0) {
      const message = JSON.parse(input.slice(0, end));
      input = input.slice(end + 1);
      if (message.method === 'Runtime.bindingCalled' && message.params.name === 'arrivalHalfway') onHalfway?.(message.sessionId, message.params.payload);
      if (message.method === 'Fetch.requestPaused') onPaused?.(message.sessionId, message.params.requestId);
      const request = pending.get(message.id);
      if (!request) continue;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(JSON.stringify(message.error)));
      else request.resolve(message.result);
    }
  });
  function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++serial;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('CDP timeout ' + method)); }, 60000);
      pending.set(id, {
        resolve(value) { clearTimeout(timer); resolve(value); },
        reject(error) { clearTimeout(timer); reject(error); },
      });
      proc.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
    });
  }
  return { send, paused(handler) { onPaused = handler; }, halfway(handler) { onHalfway = handler; }, async close() {
    if (proc.exitCode === null && proc.signalCode === null) {
      try { await send('Browser.close'); } catch { proc.kill(); }
    }
    await closed;
    assert.equal(dirname(resolve(profile)), resolve(tmpdir()));
    assert.ok(basename(profile).startsWith('portfolio-studio-arrival-'));
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  } };
}

// Installed before the application in every document, including reload. Read one sample per rAF,
// independently of the scene loop. Include ancestor opacity: the first visit used to fade its wrapper.
function probe({ home, mode, head, openAsk, profileGL }) {
  const rows = [], stages = [], reports = [], presses = [], tasks = [], calls = [], longTasks = [];
  const data = window.arrivalRecording = { rows, stages, reports, presses, tasks, calls, longTasks };
  const raf = window.requestAnimationFrame.bind(window);
  const canvas = () => document.querySelector('[data-scene-status] canvas');

  // Identify the live head's actual indexed WebGL draw, including its VAO. A loaded GLB alone
  // cannot prove that this geometry was submitted in the first visible frame.
  const gl = WebGL2RenderingContext.prototype;
  const headBuffers = new WeakSet(), elementByVAO = new WeakMap(), vaoByGL = new WeakMap();
  let draws = 0, drawnHead = false, stamp = null;
  function observe(name, observeCall) {
    const original = gl[name];
    gl[name] = function (...args) { const result = original.apply(this, args); observeCall(this, ...args); return result; };
  }
  observe('bindVertexArray', (ctx, vao) => vaoByGL.set(ctx, vao ?? ctx));
  observe('bindBuffer', (ctx, target, buffer) => {
    if (target === ctx.ELEMENT_ARRAY_BUFFER) elementByVAO.set(vaoByGL.get(ctx) ?? ctx, buffer);
  });
  observe('bufferData', (ctx, target, bytes) => {
    if (target !== ctx.ELEMENT_ARRAY_BUFFER || bytes?.byteLength !== head.bytes || !ArrayBuffer.isView(bytes)) return;
    const values = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let hash = 2166136261;
    for (const value of values) hash = Math.imul(hash ^ value, 16777619);
    const buffer = elementByVAO.get(vaoByGL.get(ctx) ?? ctx);
    if (buffer && (hash >>> 0) === head.hash) headBuffers.add(buffer);
  });
  observe('drawElements', (ctx, mode, count) => {
    if (count === head.count && mode === ctx.TRIANGLES && headBuffers.has(elementByVAO.get(vaoByGL.get(ctx) ?? ctx))) draws++;
  });
  const glMethods = ['getProgramInfoLog', 'getShaderInfoLog', 'getShaderParameter', 'getError', 'getProgramParameter', 'getUniformLocation', 'getActiveUniform', 'getActiveAttrib',
    'getAttribLocation', 'linkProgram', 'compileShader', 'shaderSource', 'texImage2D', 'texSubImage2D',
    'getParameter', 'checkFramebufferStatus', 'drawElements', 'drawArrays', 'useProgram', 'bufferData', 'blitFramebuffer'];
  if (profileGL) {
    new PerformanceObserver((list) => {
      for (const task of list.getEntries()) longTasks.push({ start: task.startTime, ms: task.duration });
    }).observe({ type: 'longtask' });
    for (const method of glMethods) {
      const prototype = WebGL2RenderingContext.prototype;
      const original = prototype[method];
      prototype[method] = function (...args) {
        const start = performance.now();
        try { return original.apply(this, args); }
        finally {
          const ms = performance.now() - start;
          if (ms > 4) calls.push({ method, start, ms, frame: this.canvas.dataset?.studioRenderCount ?? '0' });
        }
      };
    }
  }
  window.requestAnimationFrame = (callback) => raf((time) => {
    const c = canvas(), frame = c?.dataset.studioRenderCount, before = draws;
    const start = profileGL ? performance.now() : 0;
    try { callback(time); } finally {
      if (c && c.dataset.studioRenderCount !== frame) { stamp = time; drawnHead = draws > before; }
      if (profileGL) tasks.push({ start, ms: performance.now() - start, frame: c?.dataset.studioRenderCount, robot: c?.dataset.assistantCardCount !== undefined });
    }
  });
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.attributeName === 'data-studio-arrival' && record.target.dataset.studioArrival === 'settled') reports.push(performance.now());
      if (record.attributeName === 'data-arrival') stages.push([performance.now(), record.oldValue, record.target.dataset.arrival]);
    }
  });
  observer.observe(document, { subtree: true, attributes: true, attributeOldValue: true, attributeFilter: ['data-arrival', 'data-studio-arrival'] });
  document.addEventListener('pointerdown', (event) => {
    if (event.isTrusted) presses.push({ t: performance.now(), yaw: Number(canvas()?.dataset.studioYaw) });
  }, { capture: true });
  if (openAsk) {
    // Open through the HTML entry as soon as React mounts it. This click is untrusted,
    // so the scene's trusted-input listener cannot make the skip pass by accident.
    const entryObserver = new MutationObserver(() => {
      const entry = document.querySelector('[data-arrival="loading"][data-enhanced="true"] #studio [data-projects-open] button[aria-haspopup="dialog"]');
      if (!entry) return;
      entryObserver.disconnect();
      entry.focus({ preventScroll: true });
      data.entryFocused = document.activeElement === entry;
      entry.click();
    });
    entryObserver.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-enhanced'] });
    const panelObserver = new MutationObserver(() => {
      if (document.querySelector('[data-arrival="loading"][data-assistant-open="true"] dialog[open]')) {
        data.askOpenedBeforeRoom = true;
        panelObserver.disconnect();
      }
    });
    panelObserver.observe(document, { subtree: true, attributes: true, attributeFilter: ['data-assistant-open', 'open'] });
  }
  const visible = (el) => Boolean(el?.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  function sample() {
    const c = canvas(), shell = document.querySelector('[data-arrival]');
    const yaw = c?.dataset.studioRenderCount ? Number(c.dataset.studioYaw) : null;
    let opacity = 0;
    if (yaw !== null) {
      opacity = 1;
      for (let el = c; el && el !== shell; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
    }
    const tag = document.querySelector('#studio > button[aria-haspopup="dialog"]');
    const ask = document.querySelector('#studio [data-projects-open] button[aria-haspopup="dialog"]');
    // checkVisibility omits CSS filters. During loading the real tag is rasterised fully transparent.
    const tagVisible = visible(tag) && !tag.hidden && getComputedStyle(tag).filter !== 'opacity(0)';
    const rect = tagVisible && tag.getBoundingClientRect();
    const x = rect && rect.x + rect.width / 2, y = rect && rect.y + rect.height / 2;
    const pressable = tagVisible && !tag.inert && !tag.disabled && tag.contains(document.elementFromPoint(x, y));
    const row = { t: performance.now(), stamp, yaw, pitch: Number(c?.dataset.studioPitch), opacity, stage: shell?.dataset.arrival,
      robot: c?.dataset.assistantCardCount !== undefined, headDraw: drawnHead, inShot: document.getElementById('studio')?.hasAttribute('data-robot-in-view'),
      tag: tagVisible, pressable, ask: visible(ask), dialog: shell?.dataset.assistantOpen === 'true' && !!document.querySelector('dialog[open]') };
    rows.push(row);
    const desktopMidway = mode === 'interrupt' && yaw >= home - 1.5 && yaw < home;
    const phoneHold = (mode === 'hold' || mode === 'tag') && yaw === 17 && pressable;
    const phoneTurn = mode === 'turn' && yaw <= 2 && yaw > -3;
    if (!data.signalled && row.stage === 'arriving' && yaw !== null && (desktopMidway || phoneHold || phoneTurn)) {
      data.signalled = true;
      window.arrivalHalfway(JSON.stringify(mode === 'tag' ? { x, y } : { x: 2, y: 2 }));
    }
    raf(sample);
  }
  raf(sample);
}

async function pageIn(browser, width, height, mode) {
  const { browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: true });
  const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true });
  const send = (method, params) => browser.send(method, params, sessionId);
  await send('Page.enable');
  await send('Runtime.enable');
  if (throttle) await send('Network.emulateNetworkConditions', { offline: false, latency: 40, downloadThroughput: 1000000, uploadThroughput: 375000, connectionType: 'cellular4g' });
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: mode === 'reduced' ? 'reduce' : 'no-preference' }] });
  const home = width === 390 ? -13 : -4;
  await send('Runtime.addBinding', { name: 'arrivalHalfway' });
  let press, intercepted = 0, fetchAction;
  browser.halfway((id, payload) => {
    if (id !== sessionId || press) return;
    const point = JSON.parse(payload);
    const event = { button: 'left', clickCount: 1, ...point };
    press = send('Input.dispatchMouseEvent', { ...event, type: 'mousePressed', buttons: 1 })
      .then(() => send('Input.dispatchMouseEvent', { ...event, type: 'mouseReleased', buttons: 0 }));
    press.catch(() => {});
  });
  if (mode === 'delay' || mode === 'fail') {
    browser.paused((id, requestId) => {
      if (id !== sessionId) return;
      intercepted++;
      fetchAction = mode === 'fail'
        ? send('Fetch.failRequest', { requestId, errorReason: 'Failed' })
        : sleep(3000).then(() => send('Fetch.continueRequest', { requestId }));
      fetchAction.catch(() => {});
    });
    await send('Fetch.enable', { patterns: [{ urlPattern: '*/' + assetName, requestStage: 'Request' }] });
  }
  const options = { home, mode, head, openAsk: mode === 'ask', profileGL: profileGL && mode === 'natural' };
  await send('Page.addScriptToEvaluateOnNewDocument', { source: '(' + probe + ')(' + JSON.stringify(options) + ')' });
  await send('Page.bringToFront');
  async function read(expression) {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  }
  return { async record(reload = false) {
    const oldOrigin = await read('performance.timeOrigin');
    if (reload) await send('Page.reload');
    else await send('Page.navigate', { url: url + (mode === 'project' ? '#project-copilot' : '') });
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
      const tail = mode === 'natural' && !reload ? 1550 : 400;
      const done = 'r.stage === "settled" && ' + (mode === 'fail' ? 'true' : 'r.robot');
      const ready = await read('performance.timeOrigin !== ' + oldOrigin + ' && !!window.arrivalRecording?.rows.some(r => ' + done + ' && performance.now() - r.t > ' + tail + ')').catch(() => false);
      if (ready) {
        await press;
        await fetchAction;
        if (mode === 'delay' || mode === 'fail') assert.equal(intercepted, 1, 'one intercepted robot request');
        return read(`({ ...window.arrivalRecording, robotRequest: performance.getEntriesByType('resource')
          .find(entry => entry.name.endsWith('/' + ${JSON.stringify(assetName)}))?.startTime })`);
      }
      await sleep(75);
    }
    throw new Error('Room/robot did not settle: ' + JSON.stringify(await read('window.arrivalRecording?.rows.at(-1)')));
  }, async closePanelTo(home) {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    const deadline = Date.now() + 5000;
    while (Date.now() < deadline) {
      if (await read('!document.querySelector(\'dialog[open]\') && window.arrivalRecording.rows.at(-1).yaw === ' + home)) return;
      await sleep(50);
    }
    assert.fail('closing the initial panel must return to the resting desk');
  }, async close() { browser.halfway(undefined); browser.paused(undefined); await browser.send('Target.disposeBrowserContext', { browserContextId }); } };
}

const round = (n) => n == null ? null : Math.round(n * 10) / 10;

function timing(data) {
  const rows = data.rows.filter((r) => r.yaw !== null);
  const first = rows.find((r) => r.opacity > 0), rest = rows.find((r) => r.stage === 'settled');
  assert.ok(first && rest, 'visible room and settlement');
  const settleTime = data.reports[0] ?? rest.t;
  const longest = (from, crossing = false) => Math.max(0, ...rows.slice(1).map((r, i) =>
    (crossing ? r.t > from : rows[i].t >= from) && rows[i].t < settleTime + 1500 ? r.t - rows[i].t : 0));
  const report = { firstVisible: round(first.t), longest: round(longest(first.t)), post: round(longest(settleTime, true)),
    firstYaw: round(first.yaw), firstHeadDraw: first.headDraw, firstHeadInShot: first.inShot, settled: round(rest.t),
    firstRobot: round(rows.find((r) => r.robot)?.t), robotRequest: round(data.robotRequest) };
  console.log(JSON.stringify({ timings: report }));
  if (data.tasks.length) {
    const active = data.tasks.filter((task) => task.start >= first.t && task.start < settleTime);
    const longTasks = data.longTasks.filter((task) => task.start >= rows[0].t && task.start < settleTime);
    console.log(JSON.stringify({ longestArrivalCallback: round(Math.max(0, ...active.map((task) => task.ms))),
      longTasks, slowRafs: data.tasks.filter((task) => task.ms >= 12), slowGL: data.calls }));
  }
  return { rows, first, rest, post: longest(settleTime, true) };
}

function verifyPhone(data, rows) {
  const visible = rows.slice(rows.findIndex((r) => r.opacity > 0));
  const first = visible[0];
  assert.ok(Math.abs(first.yaw - 17) <= 0.1 && first.pitch === -8, 'phone opens at 17/-8');
  // Reconstruct elapsed time from presented rAF timestamps. Seed only the first fractional
  // step from opacity. A slow draw earns at most 50 ms throughout the hold and turn.
  let elapsed = 900 * (1 - Math.cbrt(1 - first.opacity)), previous = first.stamp;
  let tenth, midpoint, taggedAt, turnStart, rest, entries = 0;
  for (const r of visible) {
    elapsed += Math.min(50, Math.max(0, r.stamp - previous));
    previous = r.stamp;
    if (r.stage === 'arriving') {
      assert.equal(r.pitch, -8);
      const t = Math.max(0, Math.min(1, (elapsed - 1400) / 1800));
      const progress = t < 0.5 ? 4 * t ** 3 : 1 - 4 * (1 - t) ** 3;
      assert.ok(Math.abs(r.yaw - (17 - 30 * progress)) <= 0.1, 'phone heading follows the capped cubic at ' + elapsed);
      const fade = 1 - (1 - Math.min(elapsed / 900, 1)) ** 3;
      assert.ok(Math.abs(r.opacity - fade) < 0.001, 'phone fades at the opening view');
      if (elapsed < 1399.9) assert.equal(r.yaw, 17, 'hold through 1400');
      if (elapsed < 899.9) assert.ok(!r.tag && !r.pressable, 'tag waits for 900');
      if (elapsed > 900.1 && r.inShot) assert.ok(r.tag && r.pressable, 'tag follows the visible robot and accepts a press');
      if (r.inShot) assert.equal(r.ask, false, 'robot owns the invitation in shot');
      else if (elapsed > 900.1) assert.ok(r.ask && !r.tag, 'dock takes over outside the shot');
      if (t > 0 && t < 1) entries++;
      if (!tenth || Math.abs(t - 0.1) < Math.abs(tenth.t - 0.1)) tenth = { t, yaw: r.yaw };
      if (!midpoint || Math.abs(t - 0.5) < Math.abs(midpoint.t - 0.5)) midpoint = { t, yaw: r.yaw };
    }
    if (r.tag && taggedAt === undefined) taggedAt = elapsed;
    if (r.yaw === 17) turnStart = r.t;
    if (r.yaw === -13 && !rest) rest = r;
  }
  assert.ok(taggedAt >= 899.9 && taggedAt <= 950.1, 'phone invitation at fade completion: ' + taggedAt);
  assert.ok(entries >= 20 && rest && turnStart && Math.abs(rest.t - turnStart - 1800) <= 90, '30 degrees in 1800 ms ±5%: ' + (rest?.t - turnStart));
  assert.ok(Math.abs(tenth.t - 0.1) < 0.025 && (17 - tenth.yaw) / 30 <= 0.03, 'first tenth covers up to 3%');
  assert.ok(Math.abs(midpoint.t - 0.5) < 0.025 && Math.abs((17 - midpoint.yaw) / 30 - 0.5) <= 0.03, 'midpoint covers half within 3%');
  assert.ok(visible.at(-1).ask && !visible.at(-1).tag && !visible.at(-1).inShot);
  console.log(JSON.stringify({ holdUntil: round(turnStart - first.t), turnMs: round(rest.t - turnStart), tagAt: round(taggedAt),
    tenthTravel: round((17 - tenth.yaw) * 100 / 30), midpointTravel: round((17 - midpoint.yaw) * 100 / 30) }));
}

function verifyVisit(data, home, entry, mode) {
  const { rows, first, post } = timing(data);
  const early = mode === 'natural';
  assert.ok(data.robotRequest < rows[0].t, 'robot file requested while the room loads');
  assert.equal(data.stages.filter(([, before, after]) => before === 'arriving' && after === 'settled').length, 1);
  assert.equal(data.reports.length, 1, 'one controller settlement notification');
  if (early) {
    assert.ok(first.robot && first.headDraw && first.inShot, 'first visible frame draws the robot head in shot');
    assert.ok(rows.some((r) => r.t < first.t && r.opacity === 0 && r.headDraw && r.inShot), 'the head has already drawn behind the dark canvas');
    if (home === -13) { verifyPhone(data, rows); return; }
    const tag = rows.find((r) => r.tag);
    assert.ok(tag?.pressable && tag.stage === 'settled' && tag.t - data.reports[0] <= 100, 'desktop tag accepts a press at settlement');
    assert.ok(post <= 100, 'longest frame in the 1500 ms after settling: ' + post);
  }
  verifyPlain(data, home, entry, early, mode === 'fail');
}

function verifyPlain(data, home, entry, early, failed) {
  const rows = data.rows.filter((r) => r.yaw !== null);
  const start = rows[0], rest = rows.find((r) => r.yaw === home);
  assert.ok(start && rest, 'room must draw both ends of the move');
  const move = rows.slice(0, rows.indexOf(rest) + 1);
  const changes = move.filter((r, i) => i && r.yaw !== move[i - 1].yaw);
  const intervals = move.slice(1).map((r, i) => r.t - move[i].t);
  const steps = move.slice(1).map((r, i) => r.yaw - move[i].yaw);
  const unique = new Set(move.map((r) => r.yaw)).size;
  const duration = changes.length ? rest.t - changes[0].t : 0;
  const first = (pred) => rows.find(pred)?.t;
  const firstVisible = first((r) => r.opacity > 0);
  const settled = first((r) => r.stage === 'settled');
  console.log(JSON.stringify({ measured: { firstDraw: round(start.t), firstVisible: round(firstVisible),
    longestMoveFrame: round(Math.max(0, ...intervals)), firstRobotFrame: round(first((r) => r.robot)),
    firstEntry: round(first((r) => r[entry])), settled: round(settled), robotRequest: round(data.robotRequest),
    arrivalValues: unique, changeDuration: round(duration), largestStep: round(Math.max(0, ...steps)),
    fullOpacity: round(first((r) => r.opacity === 1)) } }));
  assert.equal(start.yaw, home - 12);
  assert.ok(unique - 2 >= 20, 'at least 20 intermediate headings; observed ' + (unique - 2));
  assert.ok(duration >= 1300, 'first to last change in at least 1300 ms');
  assert.ok(steps.every((step) => step >= 0 && step <= 3), 'no reversal or step over a quarter of the travel');
  assert.equal(start.opacity, 0);
  assert.ok(move.some((r) => r.yaw > start.yaw && r.yaw < home && r.opacity > 0 && r.opacity < 1));
  assert.ok(move.some((r) => r.yaw < home && r.opacity === 1), 'fade reaches one before rest');
  for (const [i, r] of move.entries()) {
    if (i) assert.ok(r.opacity >= move[i - 1].opacity, 'fade only rises');
    if (r.yaw !== start.yaw && r.yaw !== home) {
      assert.equal(r.stage, 'arriving');
      const elapsed = 1400 * (1 - Math.cbrt((home - r.yaw) / 12));
      const expected = 1 - (1 - Math.min(1, elapsed / 900)) ** 3;
      assert.ok(Math.abs(r.opacity - expected) < 0.001, 'camera and room share the same eased fade clock');
    }
    if (r.yaw !== home) { if (!early) assert.equal(r.robot, false); assert.equal(r[entry], false); }
  }
  assert.ok(data.rows.every((r) => r.stage === 'settled' || (!r[entry] && (early || !r.robot))), 'plain invitation and any late robot wait for settlement');
  assert.ok(rows.slice(rows.indexOf(rest)).every((r) => r.yaw === home));
  assert.equal(rows.at(-1)[entry], !failed || entry === 'ask', 'settled invitation follows robot availability');
  if (!early) {
    if (failed) assert.ok(rows.every((r) => !r.robot && !r.headDraw && !r.tag), 'failed robot stays unavailable');
    else assert.ok(first((r) => r.robot) >= data.reports[0], 'late attachment draws after settlement');
  }
}

function verifyInterrupt(data, home, mode) {
  assert.equal(data.presses.length, 1, 'one trusted midway pointer press');
  const [press] = data.presses;
  const fraction = 1 - Math.cbrt((home - press.yaw) / 12);
  if (mode === 'hold' || mode === 'tag') assert.equal(press.yaw, 17);
  else if (mode === 'turn') assert.ok(press.yaw >= -4 && press.yaw <= 2, 'press during the phone turn');
  else assert.ok(fraction >= 0.44 && fraction <= 0.75, 'press during the middle of the turn');
  const after = data.rows.filter((r) => r.t >= press.t && r.yaw !== null);
  if (mode === 'tag') { assert.ok(after.some((r) => r.dialog), 'a trusted press on the opening tag opens Ask'); assert.equal(data.reports.length, 1); return; }
  assert.ok(after.length && after.every((r) => Math.abs(r.yaw - press.yaw) <= 0.5), 'hold the presented heading');
  const full = after.find((r) => r.opacity === 1);
  assert.ok(full && full.t - press.t <= 200, 'interrupted room reaches full opacity within 200 ms');
  assert.equal(after.at(-1).stage, 'settled');
  if (mode === 'hold') assert.ok(after.at(-1).tag && after.at(-1).pressable, 'tag stays when the held robot is in shot');
  console.log(JSON.stringify({ interruptedAtYaw: round(press.yaw), heldYaw: round(after.at(-1).yaw), fullOpacityAfterMs: round(full.t - press.t) }));
  assert.equal(data.reports.length, 1);
}

function verifySkip(data, home, mode) {
  const rows = data.rows.filter((r) => r.yaw !== null);
  assert.ok(rows.length);
  assert.ok(!data.stages.some(([, before, after]) => before === 'arriving' || after === 'arriving'));
  assert.ok(data.rows.every((r) => r.stage !== 'arriving'));
  assert.ok(rows.every((r) => r.yaw !== home - 12), 'skip stays off the start heading');
  assert.ok(rows.every((r) => r.yaw === rows[0].yaw), 'skip opens in place');
  if (mode !== 'project' && mode !== 'ask') assert.equal(rows[0].yaw, home, 'resting desk on reduced motion and reload');
  if (home === -13) assert.ok(rows.every((r) => r.yaw !== 17), 'skips do not use the phone opening');
  assert.equal(rows.at(-1).stage, 'settled');
  const ready = rows.find((r) => r.stage === 'settled');
  assert.ok(rows.find((r) => r.opacity === 1)?.t <= ready.t + 200, 'skip shows the full room within 200 ms');
  assert.equal(data.reports.length, 1);
}

const legacy = new URL('/studio?entry=project&next=%2Fwork', url);
const redirect = await fetch(legacy, { redirect: 'manual' });
assert.equal(redirect.status, 307);
assert.equal(new URL(redirect.headers.get('location'), legacy).href, url.origin + '/' + legacy.search);
await redirect.body?.cancel();
console.log('PASS legacy Studio redirect preserves the query');

let failures = 0;
for (let run = 1; run <= runs; run++) {
  for (const [width, height, home, entry] of [[1440, 900, -4, 'tag'], [390, 844, -13, 'ask']]) {
    console.log('Run ' + run + ' at ' + width + ' x ' + height);
    const browser = await launch();
    try {
      if (run === 1 && width === 1440) console.log((await browser.send('Browser.getVersion')).product);
      const modes = firstVisitOnly ? ['natural'] : ['natural', ...(width === 390 ? ['hold', 'turn', 'tag', 'ask'] : ['interrupt', 'ask']), 'delay', 'fail', 'reduced', 'project'];
      for (const mode of modes) {
        const page = await pageIn(browser, width, height, mode);
        try {
          const data = await page.record();
          if (['natural', 'delay', 'fail'].includes(mode)) {
            verifyVisit(data, home, entry, mode);
            if (!firstVisitOnly && mode === 'natural') verifySkip(await page.record(true), home, 'reload');
          } else if (['interrupt', 'hold', 'turn', 'tag'].includes(mode)) verifyInterrupt(data, home, mode);
          else {
            if (mode === 'ask') {
              assert.ok(data.askOpenedBeforeRoom, 'Ask is already open before the room');
              if (width === 390) assert.ok(data.entryFocused, 'the loading phone entry accepts focus');
            }
            verifySkip(data, home, mode);
            if (mode === 'project' || mode === 'ask') await page.closePanelTo(home);
          }
          console.log('  PASS ' + mode + (mode === 'natural' && !firstVisitOnly ? ' and reload' : ''));
        } finally { await page.close(); }
      }
      console.log('PASS');
    } catch (error) {
      failures++;
      console.error(error);
    } finally { await browser.close(); }
  }
}
if (failures) process.exitCode = 1;
