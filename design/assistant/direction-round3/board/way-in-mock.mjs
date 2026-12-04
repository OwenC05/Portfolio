// Reference only: the coordinator's mock of the way into inspect mode, which made board/way-*.webp.
// It injected this markup and CSS into the live room; it does not run from the repository.
// Mocks the way into inspect mode on the live room (by injecting the proposed markup), and captures /writing.
// Usage: node inv-shoot.mjs <outDir> [port]
import { join } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
import { launch, connect, newPage, navigate, waitFor, evaluate, sleep } from './studio-cdp.mjs';

const outDir = process.argv[2];
const port = Number(process.argv[3] ?? 4342);
mkdirSync(outDir, { recursive: true });
const CANVAS = "document.querySelector('canvas')";
const NO_SCROLLBAR = "document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{scrollbar-width:none}'; document.head.appendChild(s) })";

const ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1.75 5.25v-3.5h3.5M10.75 1.75h3.5v3.5M14.25 10.75v3.5h-3.5M5.25 14.25h-3.5v-3.5"/><circle cx="8" cy="8" r="1.75"/></svg>';
const CSS = `
.way-in { grid-area: hint; justify-self: center; display: inline-flex; align-items: center; gap: 14px; min-height: 44px; pointer-events: auto; }
.way-in .lead { font-size: 0.92rem; font-weight: 500; text-shadow: 0 1px 12px rgba(0, 0, 0, 0.7); white-space: nowrap; }
.way-in button { display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 15px 0 12px; border-radius: 999px;
  border: 1px solid rgba(246, 236, 217, 0.3); background: rgba(14, 11, 9, 0.62); color: #f6ecd9; font: inherit; font-size: 0.875rem; font-weight: 600;
  white-space: nowrap; cursor: pointer; -webkit-backdrop-filter: blur(6px); backdrop-filter: blur(6px); }
.way-in button svg { width: 16px; height: 16px; fill: none; stroke: #ffc88a; stroke-width: 1.5; stroke-linecap: round; }
.way-in button[data-pulse] { box-shadow: 0 0 0 5px rgba(255, 185, 104, 0.16), 0 0 18px rgba(255, 170, 80, 0.22); border-color: rgba(255, 200, 138, 0.62); }
.way-in.leave button { border-color: rgba(255, 185, 104, 0.62); background: rgb(33, 23, 13); color: #ffe7c4; }
@media (max-width: 700px) { .way-in { gap: 10px; } .way-in .lead { font-size: 0.875rem; } .way-in button { height: 34px; padding: 0 13px 0 11px; } }
`;
const inject = (variant) => `(() => {
  const hint = document.querySelector('p[role="status"][data-kind]');
  if (!hint) return { error: 'no hint' };
  const cs = getComputedStyle(hint);
  if (!document.getElementById('way-css')) { const s = document.createElement('style'); s.id = 'way-css'; s.textContent = ${JSON.stringify(CSS)}; document.head.appendChild(s); }
  hint.style.display = 'none';
  document.querySelector('.way-in')?.remove();
  const way = document.createElement('div');
  way.className = 'way-in' + (${JSON.stringify(variant)} === 'leave' ? ' leave' : '');
  way.style.color = cs.color;
  way.innerHTML = ${JSON.stringify(variant)} === 'leave'
    ? '<button type="button" aria-pressed="true">' + ${JSON.stringify(ICON)} + '<span>Leave inspect mode</span></button>'
    : '<span class="lead">What\\u2019s on the screens?</span><button type="button" aria-pressed="false"' + (${JSON.stringify(variant)} === 'pulse' ? ' data-pulse' : '') + '>' + ${JSON.stringify(ICON)} + '<span>Inspect the studio</span></button>';
  hint.after(way);
  const r = way.getBoundingClientRect();
  return { hintColor: cs.color, font: cs.fontFamily.slice(0, 60), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), width: Math.round(r.width), vw: innerWidth };
})()`;

const RUNS = [
  { name: 'desk', width: 1440, height: 900, dpr: 2, touch: false },
  { name: 'phone', width: 390, height: 844, dpr: 2, touch: true },
];
const browser = await launch({ port: 9366, profile: join(process.env.TEMP, 'studio-cdp-profile-inv') });
const cdp = await connect(browser.wsUrl);
const log = {};
const shot = async (page, file, full = false) => {
  await page.s('Page.bringToFront');
  const opts = { format: 'png' };
  if (full) {
    const h = await evaluate(page, 'document.documentElement.scrollHeight');
    const w = await evaluate(page, 'innerWidth');
    Object.assign(opts, { captureBeyondViewport: true, clip: { x: 0, y: 0, width: w, height: Math.min(h, 4000), scale: 1 } });
  }
  const { data } = await page.s('Page.captureScreenshot', opts);
  writeFileSync(join(outDir, file), Buffer.from(data, 'base64'));
};
try {
  for (const run of RUNS) {
    const page = await newPage(cdp, { width: run.width, height: run.height, dpr: run.dpr, probe: NO_SCROLLBAR });
    try {
      if (run.touch) await page.s('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await navigate(page, `http://127.0.0.1:${port}/`);
      await waitFor(page, `Number(${CANVAS}?.dataset.studioRenderCount ?? 0) > 0`, 120000);
      await waitFor(page, `${CANVAS}?.dataset.studioArrival === 'settled'`, 60000);
      await sleep(2500);
      await shot(page, `${run.name}-before.png`);
      log[run.name] = { way: await evaluate(page, inject('rest')) };
      await sleep(300);
      await shot(page, `${run.name}-way.png`);
      await evaluate(page, inject('pulse'));
      await sleep(300);
      await shot(page, `${run.name}-way-pulse.png`);
      log[run.name].leave = await evaluate(page, inject('leave'));
      await sleep(300);
      await shot(page, `${run.name}-way-leave.png`);
      await navigate(page, `http://127.0.0.1:${port}/writing`);
      await waitFor(page, `document.readyState === 'complete' && document.fonts.status === 'loaded'`, 30000);
      await sleep(800);
      log[run.name].writing = await evaluate(page, `(() => ({ h: document.documentElement.scrollHeight, text: document.body.innerText.slice(0, 900) }))()`);
      await shot(page, `${run.name}-writing.png`, true);
    } catch (error) {
      log[run.name] = { ...(log[run.name] ?? {}), error: String(error) };
    } finally {
      await page.close();
    }
  }
} finally {
  writeFileSync(join(outDir, 'inv.json'), JSON.stringify(log, null, 1));
  cdp.close();
  browser.proc.kill();
}
console.log(JSON.stringify(log, null, 1));
