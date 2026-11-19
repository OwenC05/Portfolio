// Ask transition diagnosis: main-thread time in shader compile/link queries, frame callback
// durations and room renders, per window, desktop first then phone then desktop again (one browser).
import { join } from 'node:path';
import { launch, connect, newPage, navigate, waitForRoom, waitForRobot, ask, evaluate, sleep } from './studio-cdp.mjs';

const PROBE = `(() => {
  const probe = window.__d = { phase: 'load', gl: [], frames: [] };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (cb) => { const requested = performance.now(); return raf((t) => { const started = performance.now();
    try { cb(t); } finally { probe.frames.push({ phase: probe.phase, delay: started - requested, duration: performance.now() - started,
      rooms: Number(document.querySelector('canvas')?.dataset.studioRoomRenders ?? 0) }); } }); };
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const gl = original.call(this, type, ...args);
    if (type !== 'webgl2' || !gl || !args.length || gl.__wrapped) return gl;
    gl.__wrapped = true;
    for (const name of ['compileShader', 'linkProgram', 'getProgramParameter', 'getShaderParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'texImage2D', 'texSubImage2D', 'readPixels', 'getError', 'checkFramebufferStatus']) {
      const fn = gl[name].bind(gl);
      gl[name] = (...a) => { const t = performance.now(); try { return fn(...a); } finally { probe.gl.push({ phase: probe.phase, name, ms: performance.now() - t }); } };
    }
    return gl;
  };
})();`;

const browser = await launch({ port: 9358, profile: join(process.env.TEMP, 'studio-diag-ask') });
const cdp = await connect(browser.wsUrl);
try {
  for (const [label, width, height, dpr] of [['desktop', 1440, 900, 2], ['phone', 390, 844, 1.5], ['desktop-again', 1440, 900, 2]]) {
    const page = await newPage(cdp, { width, height, dpr, probe: PROBE });
    await navigate(page, 'http://localhost:4211/studio');
    await waitForRoom(page); await waitForRobot(page);
    await sleep(1500);
    await evaluate(page, "window.__d.phase = 'ask'");
    await ask(page, 'What have you built with retrieval?');
    await sleep(1500);
    const summary = await evaluate(page, `(() => {
      const d = window.__d; const by = {};
      for (const e of d.gl.filter((e) => e.phase === 'ask')) { const s = by[e.name] ??= { calls: 0, ms: 0, max: 0 }; s.calls++; s.ms += e.ms; s.max = Math.max(s.max, e.ms); }
      for (const s of Object.values(by)) { s.ms = Math.round(s.ms); s.max = Math.round(s.max); }
      const frames = d.frames.filter((f) => f.phase === 'ask');
      const roomFrames = frames.filter((f, i) => i > 0 && f.rooms > frames[i - 1].rooms);
      const slow = frames.filter((f) => f.duration > 20).map((f) => Math.round(f.duration));
      return { gl: by, frames: frames.length, roomFrameDurations: roomFrames.map((f) => Math.round(f.duration)), slowCallbacks: slow,
        maxDelay: Math.round(Math.max(...frames.map((f) => f.delay))) };
    })()`);
    console.log('==', label, JSON.stringify(summary));
    await page.close();
  }
} finally { cdp.close(); browser.proc.kill(); }
