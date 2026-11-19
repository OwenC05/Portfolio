// Studio render performance: rAF request delay, per-frame GL work, cold transfer.
// Usage: node perf.mjs <out.json> <label> [runs] [port]. Production server on the port; local Chrome, local files only.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, connect, newPage, navigate, evaluate, waitFor, sleep, canvasData, WEBGL_RENDERER } from './studio-cdp.mjs';

const [out, label = 'run', runs = '2', port = '4211'] = process.argv.slice(2);
const WINDOW_MS = Number(process.env.WINDOW_MS ?? 10500);
const windows = [['desktop', 1440, 900, 2], ['phone', 390, 844, 1.5]].filter(([n]) => (process.env.SIZES ?? 'desktop,phone').split(',').includes(n));

// Same probe as design/assistant/robot/integration/final-browser-v01/performance.run.mjs: the rAF wrapper
// records request and start times; raw WebGL draw entry points count calls and triangles per callback.
const PROBE = `(() => {
  performance.setResourceTimingBufferSize(4000);
  const probe = window.__perf = { frames: [], longTasks: [], contexts: [], phase: 'load', current: null };
  try { new PerformanceObserver((list) => { for (const e of list.getEntries()) probe.longTasks.push({ start: e.startTime, duration: e.duration, phase: probe.phase }); }).observe({ type: 'longtask', buffered: true }); } catch {}
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (callback) => { const requested = performance.now(); return raf((time) => {
    const f = { requested, started: performance.now(), phase: probe.phase, calls: 0, triangles: 0 }; probe.current = f;
    try { callback(time); } finally { f.duration = performance.now() - f.started; probe.current = null; if (f.calls) probe.frames.push(f); } }); };
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const gl = original.call(this, type, ...args);
    if (type !== 'webgl2' || !gl || probe.contexts.includes(gl)) return gl;
    probe.contexts.push(gl);
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) {
      const draw = gl[name].bind(gl);
      gl[name] = (...a) => { const f = probe.current; if (f) { f.calls++; if (a[0] === gl.TRIANGLES) f.triangles += (name.startsWith('drawElements') ? a[1] : a[2]) / 3 * (name.endsWith('Instanced') ? a.at(-1) : 1); } return draw(...a); };
    }
    return gl;
  };
})();`;

const p95 = (values) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.ceil(sorted.length * 0.95) - 1] : null; };
const round = (v) => (v === null ? null : Math.round(v * 10) / 10);
const CANVAS = "document.querySelector('canvas')";
const click = (page, selector) => evaluate(page, `document.querySelector(${JSON.stringify(selector)}).click()`);

async function measure(page, phase, action) {
  const start = await evaluate(page, `(() => { window.__perf.phase = ${JSON.stringify(phase)}; return { t: performance.now(), i: window.__perf.frames.length }; })()`);
  const modes = new Map();
  const begin = Date.now();
  const acting = action ? action() : Promise.resolve();
  while (Date.now() - begin < WINDOW_MS) {
    const mode = await evaluate(page, `${CANVAS}?.dataset.studioLoopMode`).catch(() => 'n/a');
    modes.set(mode, (modes.get(mode) ?? 0) + 1);
    await sleep(250);
  }
  await acting;
  const end = await evaluate(page, `(() => { const s = ${JSON.stringify(start)}; return { duration: performance.now() - s.t, frames: window.__perf.frames.slice(s.i) }; })()`);
  const delays = end.frames.map((f) => f.started - f.requested);
  const work = end.frames.map((f) => f.duration);
  return {
    phase, windowMs: Math.round(end.duration), frames: end.frames.length, fps: round(end.frames.length / (end.duration / 1000)),
    requestDelayP95: round(p95(delays)), requestDelayMax: round(Math.max(...delays)), callbackP95: round(p95(work)), callbackMedian: round([...work].sort((a, b) => a - b)[Math.floor(work.length / 2)]),
    peakCalls: Math.max(...end.frames.map((f) => f.calls)), peakTriangles: Math.max(...end.frames.map((f) => f.triangles)),
    medianCalls: [...end.frames.map((f) => f.calls)].sort((a, b) => a - b)[Math.floor(end.frames.length / 2)],
    loopModeSamples: Object.fromEntries(modes),
  };
}

const record = { label, method: 'CDP, headless Chrome, fresh browser context per run (cold HTTP cache), production build', runs: [] };
const browser = await launch({ port: 9350, profile: join(process.env.TEMP, `studio-perf-${label}`) });
record.browser = browser.version;
const cdp = await connect(browser.wsUrl);
try {
  for (let run = 1; run <= Number(runs); run++) {
    for (const [name, width, height, dpr] of windows) {
      const result = { run, window: name, viewport: `${width}x${height}@${dpr}` };
      record.runs.push(result);
      const page = await newPage(cdp, { width, height, dpr, probe: PROBE });
      try {
        await page.s('Network.setCacheDisabled', { cacheDisabled: false });
        await navigate(page, `http://localhost:${port}/studio`);
        await waitFor(page, `Number(${CANVAS}?.dataset.studioRenderCount ?? 0) > 0`);
        await waitFor(page, `${CANVAS}?.dataset.assistantCardCount !== undefined`);
        result.webgl = await evaluate(page, WEBGL_RENDERER);
        // The robot must be on screen: the phone's default view leaves it to the right.
        for (let i = 0; i < 10 && Number(await evaluate(page, `${CANVAS}.dataset.studioYaw`)) < (name === 'phone' ? 16 : -10); i++) {
          await click(page, 'button[aria-label="Look right"]');
          await sleep(350);
        }
        await sleep(1500);
        result.start = await canvasData(page);
        result.idle = await measure(page, 'idle');
        result.ask = await measure(page, 'ask', async () => {
          await click(page, 'button[aria-haspopup=dialog]');
          await waitFor(page, "!!document.querySelector('textarea')");
          await evaluate(page, "document.querySelector('textarea').focus()");
          await page.s('Input.insertText', { text: 'What have you built with retrieval?' });
          await evaluate(page, "[...document.querySelectorAll('button[type=submit]')].find((b) => /Search sources/.test(b.textContent)).click()");
          await waitFor(page, "document.querySelectorAll('[aria-label^=\"Source \"]').length >= 4");
          result.askSources = await evaluate(page, "document.querySelectorAll('[aria-label^=\"Source \"]').length");
        });
        result.end = await canvasData(page);
        const all = await evaluate(page, 'window.__perf.frames.map((f) => [f.calls, f.triangles, f.phase])');
        result.peakAll = { calls: Math.max(...all.map((f) => f[0])), triangles: Math.max(...all.map((f) => f[1])),
          loadPeakCalls: Math.max(0, ...all.filter((f) => f[2] === 'load').map((f) => f[0])) };
        result.longTasks = await evaluate(page, 'window.__perf.longTasks');
        const resources = await evaluate(page, "performance.getEntriesByType('resource').map((r) => ({ url: r.name, initiator: r.initiatorType, encoded: r.encodedBodySize, transfer: r.transferSize }))");
        const nav = await evaluate(page, "(() => { const n = performance.getEntriesByType('navigation')[0]; return { encoded: n.encodedBodySize, transfer: n.transferSize }; })()");
        const kind = (url) => { const path = new URL(url).pathname; if (/\.js$/.test(path)) return 'js'; if (/\.glb$/.test(path)) return 'glb';
          if (/\.(png|jpe?g|webp|avif|ktx2|svg)$/.test(path)) return 'image'; if (/\.(woff2?|ttf|otf)$/.test(path)) return 'font'; if (/\.css$/.test(path)) return 'css'; return 'other'; };
        const totals = { html: nav.encoded };
        for (const r of resources) totals[kind(r.url)] = (totals[kind(r.url)] ?? 0) + r.encoded;
        result.encodedBytes = { ...totals, sceneJsAndAssets: (totals.js ?? 0) + (totals.glb ?? 0) + (totals.image ?? 0),
          glbFiles: resources.filter((r) => kind(r.url) === 'glb').map((r) => ({ file: new URL(r.url).pathname, encoded: r.encoded })),
          largestJs: resources.filter((r) => kind(r.url) === 'js').sort((a, b) => b.encoded - a.encoded).slice(0, 6).map((r) => ({ file: new URL(r.url).pathname.split('/').pop(), encoded: r.encoded })) };
      } catch (error) {
        result.failure = String(error?.stack ?? error);
        result.failureState = await canvasData(page).catch(() => null);
      } finally {
        await page.close();
      }
      const s = result;
      console.log(`run ${run} ${name}: idle p95 ${s.idle?.requestDelayP95} ms (${s.idle?.fps} fps, cb p95 ${s.idle?.callbackP95}, draws ${s.idle?.peakCalls}/${s.idle?.peakTriangles}) | ask p95 ${s.ask?.requestDelayP95} ms (${s.ask?.fps} fps, cb p95 ${s.ask?.callbackP95}, draws ${s.ask?.peakCalls}/${s.ask?.peakTriangles}) | peak ${s.peakAll?.calls}/${s.peakAll?.triangles} | bytes ${s.encodedBytes?.sceneJsAndAssets} ${s.failure ? 'FAILED ' + s.failure.split('\n')[0] : ''}`);
    }
  }
} finally {
  writeFileSync(out, JSON.stringify(record, null, 2));
  cdp.close();
  browser.proc.kill();
}
