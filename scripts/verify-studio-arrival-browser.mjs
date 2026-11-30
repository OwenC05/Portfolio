// Run against a production /studio on 4331. Set CHROME_PATH to select a local Chromium executable.
// node scripts/verify-studio-arrival-browser.mjs [--runs=5] [--first-visit] [--profile-gl]
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const url = 'http://127.0.0.1:4331/studio';
const args = process.argv.slice(2);
const runs = Number(args.find((arg) => arg.startsWith('--runs='))?.slice(7) ?? 5);
assert.ok(Number.isSafeInteger(runs) && runs >= 1);
const profileGL = args.includes('--profile-gl');
const firstVisitOnly = args.includes('--first-visit');
const chrome = process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe', '/usr/bin/google-chrome',
  '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync);
assert.ok(chrome, 'set CHROME_PATH to the local browser');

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
  let serial = 0, input = '', onHalfway;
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
      if (message.method === 'Runtime.bindingCalled' && message.params.name === 'arrivalHalfway') onHalfway?.(message.sessionId);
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
  return { send, halfway(handler) { onHalfway = handler; }, async close() {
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
function probe({ home, interrupt, openAsk, profileGL }) {
  const rows = [], stages = [], reports = [], presses = [], tasks = [], calls = [], longTasks = [];
  const data = window.arrivalRecording = { rows, stages, reports, presses, tasks, calls, longTasks };
  const raf = window.requestAnimationFrame.bind(window);
  const canvas = () => document.querySelector('[data-scene-status] canvas');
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
    window.requestAnimationFrame = (callback) => raf((time) => {
      const start = performance.now();
      try { callback(time); } finally {
        const ms = performance.now() - start;
        tasks.push({ start, ms, frame: canvas()?.dataset.studioRenderCount, robot: canvas()?.dataset.assistantCardCount !== undefined });
      }
    });
  }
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
    const row = { t: performance.now(), yaw, opacity, stage: shell?.dataset.arrival, robot: c?.dataset.assistantCardCount !== undefined,
      tag: visible(tag), ask: visible(ask) };
    rows.push(row);
    // Half the move's time is seven eighths of the cubic's distance.
    if (interrupt && !data.signalled && yaw !== null && yaw >= home - 1.5 && yaw < home && row.stage === 'arriving') {
      data.signalled = true;
      window.arrivalHalfway('');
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
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: mode === 'reduced' ? 'reduce' : 'no-preference' }] });
  const home = width === 390 ? -13 : -4;
  await send('Runtime.addBinding', { name: 'arrivalHalfway' });
  let press;
  browser.halfway((id) => {
    if (id === sessionId && !press) {
      press = send('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', buttons: 1, clickCount: 1, x: 2, y: 2 });
      press.catch(() => {});
    }
  });
  const options = { home, interrupt: mode === 'interrupt', openAsk: mode === 'ask', profileGL: profileGL && mode === 'natural' };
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
      const ready = await read('performance.timeOrigin !== ' + oldOrigin + ' && !!window.arrivalRecording?.rows.some(r => r.robot && r.stage === "settled" && performance.now() - r.t > 400)').catch(() => false);
      if (ready) {
        if (press) {
          await press;
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', buttons: 0, clickCount: 1, x: 2, y: 2 });
        }
        return read(`({ ...window.arrivalRecording, robotRequest: performance.getEntriesByType('resource')
          .find(entry => entry.name.endsWith('/assistant-apprentice-v03.glb'))?.startTime })`);
      }
      await sleep(75);
    }
    throw new Error('Room/robot did not settle: ' + JSON.stringify(await read('window.arrivalRecording?.rows.at(-1)')));
  }, async close() { browser.halfway(undefined); await browser.send('Target.disposeBrowserContext', { browserContextId }); } };
}

const round = (n) => n == null ? null : Math.round(n * 10) / 10;
function verifyNatural(data, home, entry) {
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
  const activeCalls = data.tasks.filter((task) => Number(task.frame) > 1 && !task.robot && task.start < (data.reports[0] ?? settled));
  const maxRender = Math.max(0, ...activeCalls.map((task) => task.ms));
  const longTasks = data.longTasks.filter((task) => task.start >= start.t && task.start < settled);
  const slowRafs = data.tasks.filter((task) => task.ms >= 12);
  console.log(JSON.stringify({ measured: { firstDraw: round(start.t), firstVisible: round(firstVisible),
    longestMoveFrame: round(Math.max(0, ...intervals)), firstRobotFrame: round(first((r) => r.robot)),
    firstEntry: round(first((r) => r[entry])), settled: round(settled), robotRequest: round(data.robotRequest),
    arrivalValues: unique, changeDuration: round(duration), largestStep: round(Math.max(0, ...steps)),
    fullOpacity: round(first((r) => r.opacity === 1)) }, ...(profileGL ? { longestArrivalCallback: round(maxRender), longTasks, slowRafs, slowGL: data.calls } : {}) }));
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
    if (r.yaw !== home) { assert.equal(r.robot, false); assert.equal(r[entry], false); }
  }
  assert.ok(data.rows.every((r) => r.stage === 'settled' || (!r.robot && !r[entry])), 'invitation and robot wait for settlement');
  assert.ok(rows.slice(rows.indexOf(rest)).every((r) => r.yaw === home));
  assert.ok(rows.some((r) => r.stage === 'settled' && r[entry]), 'settled invitation is visible');
  assert.equal(data.stages.filter(([, before, after]) => before === 'arriving' && after === 'settled').length, 1);
  assert.equal(data.reports.length, 1, 'one controller settlement notification');
  assert.ok(first((r) => r.robot) > rest.t, 'robot draws after the final heading');
  assert.ok(data.robotRequest >= data.reports[0], 'robot fetch starts after the controller reports settlement');
}

function verifyInterrupt(data, home) {
  assert.equal(data.presses.length, 1, 'one trusted midway pointer press');
  const [press] = data.presses;
  const fraction = 1 - Math.cbrt((home - press.yaw) / 12);
  assert.ok(fraction >= 0.44 && fraction <= 0.75, 'press during the middle of the turn');
  const after = data.rows.filter((r) => r.t >= press.t && r.yaw !== null);
  assert.ok(after.length && after.every((r) => Math.abs(r.yaw - press.yaw) <= 0.5), 'hold the presented heading');
  const full = after.find((r) => r.opacity === 1);
  assert.ok(full && full.t - press.t <= 200, 'interrupted room reaches full opacity within 200 ms');
  assert.equal(after.at(-1).stage, 'settled');
  console.log(JSON.stringify({ interruptedAtYaw: round(press.yaw), heldYaw: round(after.at(-1).yaw), fullOpacityAfterMs: round(full.t - press.t) }));
  assert.equal(data.reports.length, 1);
}

function verifySkip(data, home) {
  const rows = data.rows.filter((r) => r.yaw !== null);
  assert.ok(rows.length);
  assert.ok(!data.stages.some(([, before, after]) => before === 'arriving' || after === 'arriving'));
  assert.ok(data.rows.every((r) => r.stage !== 'arriving'));
  assert.ok(rows.every((r) => r.yaw !== home - 12), 'skip stays off the start heading');
  assert.ok(rows.every((r) => r.yaw === rows[0].yaw), 'skip opens in place');
  assert.equal(rows.at(-1).stage, 'settled');
  const ready = rows.find((r) => r.stage === 'settled');
  assert.ok(rows.find((r) => r.opacity === 1)?.t <= ready.t + 200, 'skip shows the full room within 200 ms');
  assert.equal(data.reports.length, 1);
}

let failures = 0;
for (let run = 1; run <= runs; run++) {
  for (const [width, height, home, entry] of [[1440, 900, -4, 'tag'], [390, 844, -13, 'ask']]) {
    console.log('Run ' + run + ' at ' + width + ' x ' + height);
    const browser = await launch();
    try {
      const modes = firstVisitOnly ? ['natural'] : ['natural', 'interrupt', 'reduced', 'project'];
      if (!firstVisitOnly && width === 390) modes.push('ask');
      for (const mode of modes) {
        const page = await pageIn(browser, width, height, mode);
        try {
          const data = await page.record();
          if (mode === 'natural') {
            verifyNatural(data, home, entry);
            if (!firstVisitOnly) verifySkip(await page.record(true), home);
          } else if (mode === 'interrupt') verifyInterrupt(data, home);
          else {
            if (mode === 'ask') assert.ok(data.entryFocused && data.askOpenedBeforeRoom, 'the loading phone entry can focus and open Ask before the room');
            verifySkip(data, home);
          }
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
