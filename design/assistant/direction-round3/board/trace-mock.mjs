// Reference only: the coordinator's mock of the answer trace, which made board/trace-*.webp.
// It injected this markup and CSS into the live answer view; it does not run from the repository.
// Mocks "How this answer was made" in the Studio's answer view, by injecting the proposed markup into the live page,
// and captures it closed and open at desktop and phone sizes.
// Usage: node trace-shoot.mjs <outDir> [port]
// The site must be built with written answers aimed at the loopback stub (orch/env-stub-written.sh).
// The passages, scores and search time are this question's real ones from the local API. The stand-in answers
// instantly, so the writing time is the one from the owner's live test on 1 December (1.25 s), as the preview showed.
import { join } from 'node:path';
import { writeFileSync, mkdirSync } from 'node:fs';
import { launch, connect, newPage, navigate, waitFor, evaluate, sleep } from './studio-cdp.mjs';

const outDir = process.argv[2];
const port = Number(process.argv[3] ?? 4340);
mkdirSync(outDir, { recursive: true });
const QUESTION = 'What has Owen worked on at LexisNexis?';
const CANVAS = "document.querySelector('canvas')";
const NO_SCROLLBAR = "document.addEventListener('DOMContentLoaded', () => { const s = document.createElement('style'); s.textContent = 'html{scrollbar-width:none}'; document.head.appendChild(s) })";

const TRACE = {
  sources: 7,
  searchMs: 1,
  passages: [
    ['01', 'Placement and continuing work', '8.36'],
    ['02', 'Evidence and disclosure', '3.41'],
    ['03', 'From demonstration to internal pilot', '3.41'],
    ['04', 'ML tooling for the team', '3.41'],
  ],
  cited: 3,
  writeSeconds: '1.25',
  record: '25 test questions on 1 December: 20 answered, 5 declined before any model call, none failed the checks. All 36 quotes exact.',
};

const CHEVRON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 3.5 10 8l-4.5 4.5"/></svg>';
const CSS = `
.tr-toggle { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; margin: 2px 0 0 -2px; padding: 0 8px 0 2px; border: 0; border-radius: 6px;
  background: none; color: rgb(255, 214, 160); font: inherit; font-size: 14px; font-weight: 600; cursor: pointer; text-align: left; }
.tr-toggle span { text-decoration: underline; text-decoration-color: rgba(255, 200, 138, 0.45); text-underline-offset: 3px; }
.tr-toggle svg { width: 14px; height: 14px; fill: none; stroke: #ffc88a; stroke-width: 1.7; stroke-linecap: round; stroke-linejoin: round; transition: transform 0.2s; }
.tr-toggle[aria-expanded="true"] svg { transform: rotate(90deg); }
.tr { margin-top: 8px; padding-top: 14px; border-top: 1px solid rgba(240, 168, 92, 0.3); }
.tr ol { margin: 0; padding: 0; list-style: none; counter-reset: trstep; display: grid; gap: 12px; }
.tr li { counter-increment: trstep; display: grid; grid-template-columns: 24px minmax(0, 1fr); column-gap: 10px; }
.tr li::before { content: counter(trstep); display: grid; place-items: center; width: 22px; height: 22px; margin-top: 1px; border-radius: 50%;
  border: 1px solid rgba(255, 185, 104, 0.6); font: 600 11.5px/1 var(--tr-mono); color: #ffc88a; }
.tr .d { margin: 1px 0 0; font-size: 14px; line-height: 1.45; color: rgba(255, 244, 226, 0.86); }
.tr .d b { font-size: 14.5px; font-weight: 600; color: #ffe7c4; }
.tr .rows { margin-top: 7px; display: grid; gap: 3px; }
.tr .rec { margin: 12px 0 0; padding-top: 10px; border-top: 1px solid rgba(240, 168, 92, 0.18); font-size: 13px; line-height: 1.45; color: rgba(238, 214, 182, 0.82); }
.tr .rec b { font-weight: 600; color: rgb(255, 228, 190); }
.tr .row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; align-items: center; gap: 8px; min-height: 26px; padding: 2px 8px 2px 3px;
  border-radius: 6px; background: rgba(255, 185, 104, 0.06); font: 400 12.5px/1.35 var(--tr-mono); color: rgb(238, 214, 182); }
.tr .row .h { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tr .row .s { font-variant-numeric: tabular-nums; color: rgba(238, 214, 182, 0.8); }
.tr .row .n { display: inline-grid; place-items: center; min-width: 24px; height: 20px; padding: 0 4px; border-radius: 4px;
  background: var(--tr-chip-bg); color: var(--tr-chip-fg); font: 600 11.5px/1 var(--tr-mono); }
.tr .row.dim .n { background: transparent; color: rgba(255, 200, 138, 0.75); box-shadow: inset 0 0 0 1px rgba(255, 185, 104, 0.45); }
`;

const inject = (open) => `(() => {
  const chat = document.querySelector('[data-holo-chat]');
  const block = chat && chat.querySelector('[class*="answerBlock"]');
  if (!block) return { error: 'no answer block' };
  const note = block.querySelector(':scope > p[class*="note"]');
  const chip = block.querySelector('[class*="cite"]:not([class*="citeRow"])');
  const label = block.querySelector('[class*="citeRow"] [class*="label"]');
  const cs = (el) => el ? getComputedStyle(el) : null;
  if (!document.getElementById('tr-css')) {
    const s = document.createElement('style'); s.id = 'tr-css'; s.textContent = ${JSON.stringify(CSS)}; document.head.appendChild(s);
  }
  chat.style.setProperty('--tr-mono', cs(label)?.fontFamily ?? 'monospace');
  chat.style.setProperty('--tr-chip-bg', cs(chip)?.backgroundColor ?? '#ffc88a');
  chat.style.setProperty('--tr-chip-fg', cs(chip)?.color ?? '#2a1a0c');
  block.querySelector('.tr-toggle')?.remove();
  block.querySelector('.tr')?.remove();
  const T = ${JSON.stringify(TRACE)};
  const cited = new Set([...block.querySelectorAll('[class*="cite"]:not([class*="citeRow"])')].map((b) => b.textContent.trim()));
  const esc = (t) => t.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const toggle = document.createElement('button');
  toggle.type = 'button'; toggle.className = 'tr-toggle'; toggle.setAttribute('aria-expanded', String(${open}));
  toggle.setAttribute('aria-controls', 'tr-panel');
  toggle.innerHTML = '<span>How this answer was made</span>' + ${JSON.stringify(CHEVRON)};
  (note ?? block.lastElementChild).after(toggle);
  if (${open}) {
    const panel = document.createElement('div');
    panel.className = 'tr'; panel.id = 'tr-panel';
    const rows = T.passages.map(([n, h, s]) => '<div class="row' + (cited.has(n) ? '' : ' dim') + '"><span class="n">' + n + '</span><span class="h">' + esc(h) + '</span><span class="s">' + s + '</span></div>').join('');
    panel.innerHTML = '<ol>' +
      '<li><div><p class="d"><b>Searched the ' + T.sources + ' published sources.</b> Found ' + T.passages.length + ' passages in ' + T.searchMs + ' ms, ranked by how closely they match the question:</p><div class="rows">' + rows + '</div></div></li>' +
      '<li><div><p class="d"><b>Given only those passages.</b> An AI model wrote the answer from them in ' + T.writeSeconds + ' s.</p></div></li>' +
      '<li><div><p class="d"><b>Checked every quote.</b> All ' + T.cited + ' quotes are word for word from the passage they cite. Open a numbered passage to see its quote marked.</p></div></li>' +
      '</ol><p class="rec"><b>Ask’s record.</b> ' + esc(T.record) + '</p>';
    toggle.after(panel);
  }
  if (${open} && innerWidth < 600) {
    const cards = [...document.querySelectorAll('ul[aria-label="Sources"] > li')].map((li) => li.getBoundingClientRect().bottom);
    const top = Math.round(Math.max(...cards) + 10);
    chat.style.setProperty('--chat-y', top + 'px');
    chat.style.setProperty('--chat-max-h', (innerHeight - top - 10) + 'px');
    chat.style.transition = 'none';
  }
  const body = chat.querySelector('[class*="chatBody"]');
  if (body) {
    const target = toggle.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
    body.scrollTop = ${open} ? Math.max(0, target - 12) : body.scrollHeight;
  }
  const r = (el) => { const b = el.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
  return { toggle: r(toggle), panel: document.getElementById('tr-panel') ? r(document.getElementById('tr-panel')) : null,
    body: body ? { ...r(body), scrollHeight: body.scrollHeight, scrollTop: body.scrollTop } : null, mono: cs(label)?.fontFamily.slice(0, 60), cited: [...cited] };
})()`;

const ASK = `(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const open = [...document.querySelectorAll('button')].find((b) => /Ask (me )?about/.test(b.textContent) && b.offsetParent !== null);
  if (!open) return { error: 'no ask button' };
  open.click();
  await wait(1800);
  const t = document.querySelector('[data-holo-chat] textarea, textarea');
  const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(t), 'value').set;
  set.call(t, ${JSON.stringify(QUESTION)});
  t.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(300);
  t.form.requestSubmit();
  return { ok: true };
})()`;

const RUNS = [
  { name: 'desk', width: 1440, height: 900, dpr: 2, touch: false },
  { name: 'phone', width: 390, height: 844, dpr: 2, touch: true },
];
const browser = await launch({ port: 9368, profile: join(process.env.TEMP, 'studio-cdp-profile-trace') });
const cdp = await connect(browser.wsUrl);
const log = { question: QUESTION };
const shot = async (page, file) => {
  await page.s('Page.bringToFront');
  const { data } = await page.s('Page.captureScreenshot', { format: 'png' });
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
      log[run.name] = { ask: await evaluate(page, ASK) };
      await waitFor(page, `!!document.querySelector('[data-holo-chat] [class*="answerText"] p')`, 60000);
      await sleep(5000);
      log[run.name].closed = await evaluate(page, inject(false));
      await sleep(400);
      await shot(page, `${run.name}-closed.png`);
      log[run.name].open = await evaluate(page, inject(true));
      await sleep(400);
      await shot(page, `${run.name}-open.png`);
    } finally {
      await page.close?.();
    }
  }
} finally {
  writeFileSync(join(outDir, 'trace.json'), JSON.stringify(log, null, 1));
  cdp.close();
  browser.proc.kill();
}
console.log(JSON.stringify(log, null, 1));
