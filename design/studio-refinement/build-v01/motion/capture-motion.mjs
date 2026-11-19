// Browser evidence for the robot motion lane.
// Drives Orca's embedded browser through the `orca` CLI against a local `npx next dev -p 4212`,
// records 8-10 WebGL frames per state (cropped around the robot, read right after each render,
// before compositing clears the drawing buffer) and writes per-state contact sheets.
//
//   node design/studio-refinement/build-v01/motion/capture-motion.mjs <browserPageId> [http://localhost:4212]
//
// Evidence-only page hooks, installed after load and never shipped:
// - requestAnimationFrame is wrapped so a capture runs after the app's render in the same task;
// - fetch('/api/assistant') can be held so the brief thinking state lasts long enough to film.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const page = process.argv[2];
if (!page) throw new Error('Pass the Orca browser page ID');
const base = process.argv[3] || 'http://localhost:4212';
const out = fileURLToPath(new URL('.', import.meta.url));
mkdirSync(`${out}frames`, { recursive: true });
const cli = process.env.ORCA_BIN || 'orca';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
/** Robot crop in CSS pixels at the 1440 x 900 desktop layout (the base controller does not reframe on open). */
const CROP = { x: 975, y: 180, w: 300, h: 300 };

function call(command, ...args) {
  const reply = JSON.parse(execFileSync(cli, [command, ...args, '--page', page, '--json'], {
    windowsHide: true, shell: false, encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024,
  }));
  if (!reply.ok) throw new Error(JSON.stringify(reply.error));
  return reply.result;
}
function evaluate(source) {
  const result = call('eval', '--expression', source).result;
  return typeof result === 'string' ? JSON.parse(result) : result;
}
/** Full-viewport screenshot (CSS pixels); JPEG for context shots, PNG where bytes are compared. */
function screenshot(name, format = 'jpeg') {
  const path = call('screenshot', '--format', format).path;
  if (name) copyFileSync(path, `${out}${name}.${format === 'jpeg' ? 'jpg' : 'png'}`);
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

const INSTALL = `(() => {
  if (!window.__motion) {
    const m = window.__motion = { frames: {}, after: null, delay: 0, renders: 0 };
    const raf = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (callback) => raf((time) => { callback(time); m.renders++; if (m.after) m.after(time); });
    const fetch0 = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (m.delay > 0 && String(url).includes('/api/assistant')) await new Promise((resolve) => setTimeout(resolve, m.delay));
      return fetch0(input, init);
    };
    m.capture = (name, count, interval, crop) => new Promise((resolve) => {
      const canvas = document.querySelector('canvas');
      const box = canvas.getBoundingClientRect(), sx = canvas.width / box.width, sy = canvas.height / box.height;
      const r = { x: (crop.x - box.left) * sx, y: (crop.y - box.top) * sy, w: crop.w * sx, h: crop.h * sy };
      const frames = m.frames[name] = [];
      let start = null, next = 0, done = false, timer = 0;
      const hook = (time) => {
        if (start === null) start = time;
        if (time - start + 1 < next) return;
        const c = document.createElement('canvas'); c.width = Math.round(r.w); c.height = Math.round(r.h);
        c.getContext('2d').drawImage(canvas, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height);
        frames.push({ ms: Math.round(time - start), url: c.toDataURL('image/jpeg', 0.9),
          cards: canvas.dataset.assistantCardCount, run: canvas.dataset.assistantRunId, open: Boolean(document.querySelector('dialog')?.open) });
        next += interval;
        if (frames.length >= count) finish();
      };
      const finish = () => {
        if (done) return;
        done = true; clearTimeout(timer);
        if (m.after === hook) m.after = null;
        resolve(JSON.stringify(frames.map(({ url, ...rest }) => ({ ...rest, bytes: url.length }))));
      };
      timer = setTimeout(finish, count * interval + 5000);
      m.after = hook;
    });
    m.sheet = async (name, title) => {
      const frames = m.frames[name];
      const images = await Promise.all(frames.map((f) => new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.src = f.url; })));
      const cols = 5, w = 280, h = Math.round(w * images[0].height / images[0].width), label = 26, head = 34;
      const c = document.createElement('canvas'); c.width = cols * w; c.height = head + Math.ceil(images.length / cols) * (h + label);
      const g = c.getContext('2d'); g.fillStyle = '#101010'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#e8e8e8'; g.font = '15px monospace'; g.fillText(title, 10, 22);
      images.forEach((image, i) => {
        const x = (i % cols) * w, y = head + Math.floor(i / cols) * (h + label);
        g.drawImage(image, x, y, w, h); g.fillText('+' + frames[i].ms + ' ms', x + 8, y + h + 18);
      });
      return c.toDataURL('image/jpeg', 0.88);
    };
    m.renderRate = (ms) => new Promise((resolve) => { const from = m.renders; setTimeout(() => resolve(JSON.stringify({ ms, renders: m.renders - from })), ms); });
  }
  return JSON.stringify(true);
})()`;

const button = (scope, text) => `[...document.querySelectorAll(${JSON.stringify(scope)})].find((b) => b.textContent.trim().startsWith(${JSON.stringify(text)}))`;
const ask = (question) => `(() => {
  const ta = document.querySelector('dialog textarea');
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, ${JSON.stringify(question)});
  ta.dispatchEvent(new Event('input', { bubbles: true }));
})()`;
const leave = `document.querySelector('canvas').dispatchEvent(new PointerEvent('pointerleave', { bubbles: false, relatedTarget: null }))`;

const report = { base, page, viewport: { width: 1440, height: 900, scale: 2 }, crop: CROP, states: {} };
/** Runs `trigger` in the page, optionally waits for `until`, then records frames from the next render on. */
async function record(name, title, { count = 10, interval = 220, trigger = '', until = '' } = {}) {
  const wait = until ? `for (let i = 0; i < 1000 && !(${until}); i++) await new Promise((r) => setTimeout(r, 10));` : '';
  const frames = evaluate(`(async () => { ${trigger}; ${wait} return await window.__motion.capture(${JSON.stringify(name)}, ${count}, ${interval}, ${JSON.stringify(CROP)}); })()`);
  frames.forEach((frame, i) => {
    const url = evaluate(`JSON.stringify(window.__motion.frames[${JSON.stringify(name)}][${i}].url)`);
    writeFileSync(`${out}frames/${name}-${String(i).padStart(2, '0')}.jpg`, Buffer.from(url.split(',')[1], 'base64'));
  });
  const sheet = evaluate(`(async () => JSON.stringify(await window.__motion.sheet(${JSON.stringify(name)}, ${JSON.stringify(title)})))()`);
  writeFileSync(`${out}${name}.jpg`, Buffer.from(sheet.split(',')[1], 'base64'));
  report.states[name] = { title, frames };
  console.log(name, frames.length, 'frames over', frames.at(-1)?.ms, 'ms');
}

call('goto', '--url', `${base}/studio`);
call('viewport', '--width', '1440', '--height', '900', '--scale', '2');
call('exec', '--command', 'set media light no-preference');
await sleep(9000);
evaluate(INSTALL);
evaluate(`(() => { ${leave}; return JSON.stringify(true); })()`);
await sleep(2500);
report.dpr = evaluate(`JSON.stringify(document.querySelector('canvas').dataset.studioDpr)`);
report.idleRendersOver2s = evaluate('window.__motion.renderRate(2000)');

await record('idle', 'idle, panel closed: bob, sway, blink, saccades, ribbon (no pointer)', { count: 9, interval: 260 });
screenshot('idle-full');
// Pointer gaze: the window-level pointer sweeps left -> right across the canvas, then leaves.
await record('gaze', 'pointer gaze: pointer sweeps left to right (high), head and pupils follow, pupils lead', { count: 8, interval: 250,
  trigger: `const canvas = document.querySelector('canvas'), box = canvas.getBoundingClientRect(), t0 = performance.now();
    const move = (u) => window.dispatchEvent(new PointerEvent('pointermove', { clientX: box.left + box.width * u, clientY: box.top + box.height * 0.2, pointerType: 'mouse' }));
    move(0.02); await new Promise((r) => setTimeout(r, 600));
    const sweep = setInterval(() => { const u = Math.min((performance.now() - t0 - 600) / 1800, 1); move(0.02 + 0.96 * u); if (u >= 1) clearInterval(sweep); }, 30)` });
evaluate(`(() => { ${leave}; return JSON.stringify(true); })()`);
await sleep(1500);
await record('summoned', 'summoned: panel opens, small hop into attention, mittens', { count: 10, interval: 200,
  trigger: `${button('button', 'Ask about Owen')}.click()` });
await sleep(1500);
evaluate(`(() => { ${leave}; window.__motion.delay = 3200; ${ask('How was TypeForge evaluated?')}; return JSON.stringify(true); })()`);
await sleep(200);
await record('thinking', 'thinking (request held 3.2 s): head tilt, eyes up and aside, projector pulses', { count: 10, interval: 220,
  trigger: `${button('dialog button', 'Search sources')}.click()` });
await record('presenting', 'presenting: hits arrive, tray tilts, mittens open, shards rise and fade, bright steady ring', { count: 10, interval: 200,
  until: `document.querySelector('canvas').dataset.assistantCardCount !== '0'` });
screenshot('presenting-full');
await sleep(1500);
await record('selection', 'selection: source 3 chosen, glance toward its shard and nod', { count: 8, interval: 200,
  trigger: `[...document.querySelectorAll('dialog button[aria-pressed]')].find((b) => b.textContent.trim() === '3').click()` });
await sleep(1500);
evaluate(`(() => { window.__motion.delay = 0; ${ask('zqxj wombat kazoo telescope 7731')}; return JSON.stringify(true); })()`);
await sleep(200);
await record('no-match', 'no-match: glance down, shrug, two head shakes', { count: 10, interval: 180,
  trigger: `${button('dialog button', 'Search sources')}.click()` });
screenshot('no-match-full');
await sleep(1500);
await record('goodbye', 'goodbye: panel closes, bow on dismissal, then neutral', { count: 10, interval: 220,
  trigger: `${button('dialog button', 'Close')}.click()` });

// Reduced motion: the controller stops scheduling frames and the robot holds a settled pose.
await sleep(2000);
call('exec', '--command', 'set media light reduced-motion');
await sleep(1500);
report.reducedMotion = {
  matches: evaluate(`JSON.stringify(matchMedia('(prefers-reduced-motion: reduce)').matches)`),
  rendersOver2s: evaluate('window.__motion.renderRate(2000)'),
};
// Two lossless screenshots 1.5 s apart: identical bytes mean not one pixel moved.
const stillA = screenshot('reduced-motion-still', 'png');
await sleep(1500);
const stillB = screenshot(null, 'png');
report.reducedMotion.stillSha256 = [stillA, stillB];
report.reducedMotion.identical = stillA === stillB;
call('exec', '--command', 'set media light no-preference');
await sleep(1500);
report.afterReducedOff = { rendersOver2s: evaluate('window.__motion.renderRate(2000)') };
// The controller does not invalidate when reduced motion turns off (controller.ts, render lane);
// any ordinary invalidation (here a one-pixel viewport nudge) restarts idle life.
call('viewport', '--width', '1440', '--height', '899', '--scale', '2');
await sleep(500);
call('viewport', '--width', '1440', '--height', '900', '--scale', '2');
await sleep(800);
report.afterInvalidation = { rendersOver2s: evaluate('window.__motion.renderRate(2000)') };
writeFileSync(`${out}capture.json`, JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify({ idle: report.idleRendersOver2s, reducedMotion: report.reducedMotion, afterReducedOff: report.afterReducedOff, afterInvalidation: report.afterInvalidation }));
