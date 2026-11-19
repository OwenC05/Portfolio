import { join } from 'node:path';
import { launch, connect, newPage, navigate, evaluate, waitFor, sleep } from './studio-cdp.mjs';
// GPU time per framebuffer segment: a TIME_ELAPSED query runs from one framebuffer bind to the next.
const PROBE = `(() => {
  const probe = window.__g = { frames: [], frame: null };
  const raf = window.requestAnimationFrame.bind(window);
  let gl = null, ext = null, active = null; const pending = []; const ids = new Map();
  const close = () => { if (active) { gl.endQuery(ext.TIME_ELAPSED_EXT); pending.push(active); active = null; } };
  const open = (label) => { close(); const q = gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); active = { q, label, frame: probe.frame, draws: 0 }; probe.frame.segments.push(active); };
  window.requestAnimationFrame = (cb) => raf((t) => {
    probe.frame = { segments: [] };
    try { cb(t); } finally { if (gl && probe.frame.segments.length) { close(); probe.frames.push(probe.frame); } probe.frame = null;
      for (let i = pending.length - 1; i >= 0; i--) { const s = pending[i]; if (gl.getQueryParameter(s.q, gl.QUERY_RESULT_AVAILABLE)) {
        s.ms = gl.getQueryParameter(s.q, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(s.q); s.q = null; pending.splice(i, 1); } } }
  });
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const ctx = original.call(this, type, ...args);
    if (type !== 'webgl2' || !ctx || gl || !args.length) return ctx; // skip the controller's attribute-less capability probe
    gl = ctx; ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    const bind = gl.bindFramebuffer.bind(gl);
    gl.bindFramebuffer = (target, fb) => { if (probe.frame && ext) { if (fb && !ids.has(fb)) ids.set(fb, 'fb' + ids.size); open((target === gl.READ_FRAMEBUFFER ? 'read:' : target === gl.DRAW_FRAMEBUFFER ? 'draw:' : '') + (fb ? ids.get(fb) : 'canvas')); } return bind(target, fb); };
    for (const name of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'blitFramebuffer', 'clear']) {
      const fn = gl[name].bind(gl); gl[name] = (...a) => { if (active) active.draws += name === 'blitFramebuffer' ? 1000 : name === 'clear' ? 100000 : 1; return fn(...a); };
    }
    return ctx;
  };
})();`;
const DIRECT = `(() => { const hidden = new Set(['EXT_color_buffer_float', 'EXT_color_buffer_half_float']); const o = WebGL2RenderingContext.prototype.getExtension;
  WebGL2RenderingContext.prototype.getExtension = function (n) { return hidden.has(n) ? null : o.call(this, n); }; })();`;
const browser = await launch({ port: 9352, profile: join(process.env.TEMP, 'studio-gpu') });
const cdp = await connect(browser.wsUrl);
try {
  for (const [name, extra] of [['post', ''], ['direct', DIRECT]]) {
    const page = await newPage(cdp, { width: 1440, height: 900, dpr: 2, probe: PROBE + extra });
    await navigate(page, 'http://localhost:4211/studio');
    await waitFor(page, "Number(document.querySelector('canvas')?.dataset.studioRenderCount ?? 0) > 0");
    await waitFor(page, "document.querySelector('canvas')?.dataset.assistantCardCount !== undefined");
    await sleep(2000);
    const i = await evaluate(page, 'window.__g.frames.length');
    await sleep(4000);
    const summary = await evaluate(page, `(() => {
      const frames = window.__g.frames.slice(${i}).filter((f) => f.segments.every((s) => s.ms !== undefined));
      const rows = new Map();
      for (const f of frames) f.segments.forEach((s, k) => { const key = k + ' ' + s.label + ' d' + (s.draws % 1000) + (s.draws >= 100000 ? ' +clear' : '') + (s.draws % 100000 >= 1000 ? ' +blit' : '');
        const r = rows.get(key) ?? { n: 0, ms: [] }; r.n++; r.ms.push(s.ms); rows.set(key, r); });
      const med = (v) => { const s = [...v].sort((a, b) => a - b); return Math.round(s[Math.floor(s.length / 2)] * 100) / 100; };
      const totals = frames.map((f) => f.segments.reduce((a, s) => a + s.ms, 0));
      return { frames: frames.length, totalMedian: med(totals), rows: [...rows].map(([k, r]) => k + '  n=' + r.n + '  median ' + med(r.ms) + ' ms') };
    })()`);
    console.log('==', name, 'frames', summary.frames, 'GPU total median', summary.totalMedian, 'ms');
    console.log(summary.rows.slice(0, 30).join('\n'));
    await page.close();
  }
} finally { cdp.close(); browser.proc.kill(); }
