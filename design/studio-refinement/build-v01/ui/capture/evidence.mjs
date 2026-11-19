// Captures the UI-lane evidence set at desktop and phone sizes.
// Usage: SCRATCH=... node evidence.mjs <outDir> [desktop|phone|all]
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, sleep } from './cdp.mjs'

const OUT = process.argv[2]
const ONLY = process.argv[3] ?? 'all'
const BASE = 'http://127.0.0.1:4213'
const Q = 'What has Owen worked on at LexisNexis?'
mkdirSync(OUT, { recursive: true })
const b = await launch({ port: 9341 })
await b.send('DOM.enable')
const record = {}
const log = (...a) => console.log(...a)

async function key(name, modifiers = 0) {
  const map = { Enter: ['Enter', 13, '\r'], Escape: ['Escape', 27], Tab: ['Tab', 9] }
  const [code, keyCode, text] = map[name]
  const base = { key: name, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers }
  await b.send('Input.dispatchKeyEvent', text ? { type: 'keyDown', text, unmodifiedText: text, ...base } : { type: 'rawKeyDown', ...base })
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
  await sleep(80)
}
async function until(expr, ms = 25000) {
  for (let t = 0; t < ms; t += 120) {
    try {
      if (await b.eval(expr)) return true
    } catch {}
    await sleep(120)
  }
  throw new Error(`timed out: ${expr}`)
}
const state = () =>
  b.eval(`(()=>{const s=document.querySelector('[data-assistant-result]');const c=document.querySelector('canvas');return {mode:s?.dataset.holoMode,compact:s?.dataset.holoCompact,live:s?.dataset.holoLive,result:s?.dataset.assistantResult,passageOpen:s?.dataset.passageOpen,cards:document.querySelectorAll('[data-holo-card]').length,status:document.querySelector('dialog [role=status]')?.textContent,alert:document.querySelector('dialog [role=alert]')?.textContent,active:document.activeElement?.getAttribute('aria-label')||document.activeElement?.tagName,overflow:document.documentElement.scrollWidth>innerWidth,canvas:c?{...c.dataset}:null,viewport:[innerWidth,innerHeight]}})()`)
async function shot(name) {
  await b.shot(join(OUT, `${name}.png`))
  record[name] = await state()
  log('shot', name, JSON.stringify({ mode: record[name].mode, cards: record[name].cards, result: record[name].result }))
}
async function fresh(size, scene = 'canvas[data-assistant-revision]') {
  await b.viewport(size.w, size.h, size.mobile ? { mobile: true, touch: true } : {})
  await b.goto(`${BASE}/studio`)
  await until(`!!document.querySelector('${scene}')`, 60000)
  await sleep(3000)
}
async function openAsk() {
  await b.eval(`[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Ask about Owen')).focus()`)
  await key('Enter')
  await until(`document.querySelector('dialog')?.open&&document.activeElement===document.querySelector('dialog textarea')`)
  await sleep(700)
}
async function submit(question) {
  await b.eval(`(()=>{const f=document.querySelector('dialog textarea');f.focus();Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(f,${JSON.stringify(question)});f.dispatchEvent(new Event('input',{bubbles:true}))})()`)
  await sleep(60)
  await key('Enter')
}
async function finished() {
  await until(`document.querySelector('dialog [role=status]')?.textContent.includes('Finished in')`)
  await sleep(2600)
}
async function tabTo(test, max = 40) {
  for (let i = 0; i < max; i++) {
    if (await b.eval(test)) return
    await key('Tab')
  }
  throw new Error(`could not tab to ${test}`)
}
async function frameTiming(seconds = 5) {
  return b.eval(`new Promise(r=>{const d=[];let last=performance.now();const end=last+${seconds * 1000};const f=t=>{d.push(t-last);last=t;if(t<end)requestAnimationFrame(f);else{d.sort((a,b)=>a-b);const q=p=>+d[Math.min(d.length-1,Math.floor(p*d.length))].toFixed(1);r({frames:d.length,fps:+(d.length/${seconds}).toFixed(1),p50:q(0.5),p95:q(0.95),max:+d[d.length-1].toFixed(1)})}};requestAnimationFrame(f);setTimeout(()=>r({stalled:true,frames:d.length}),${seconds * 1000 + 4000})})`)
}
async function step(name, fn) {
  try {
    await fn()
  } catch (error) {
    log('FAILED', name, String(error?.message ?? error))
    record[`${name}-error`] = String(error?.message ?? error)
    try {
      await b.shot(join(OUT, `${name}-FAILED.png`))
    } catch {}
  }
}

const sizes = [
  { id: 'desktop', w: 1440, h: 900 },
  { id: 'phone', w: 390, h: 844, mobile: true },
].filter((s) => ONLY === 'all' || ONLY === s.id)

for (const size of sizes) {
  const v = size.id
  await b.send('Network.setBlockedURLs', { urls: [] })
  await b.media([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
  await step(`${v}-main`, async () => {
    await fresh(size)
    await shot(`${v}-01-entry-closed`)
    await tabTo(`document.activeElement?.textContent?.startsWith('Ask about Owen')`)
    await sleep(300)
    await shot(`${v}-02-focus-entry`)
    await key('Enter')
    await until(`document.querySelector('dialog')?.open`)
    await sleep(900)
    await shot(`${v}-03-open-idle`)
    // Hold the request so the searching state stays on screen.
    await b.eval(`window.__realFetch=window.fetch;window.fetch=(u,o)=>String(u).includes('/api/assistant')?new Promise((_,j)=>o.signal.addEventListener('abort',()=>j(new DOMException('aborted','AbortError')))):window.__realFetch(u,o)`)
    await submit(Q)
    await sleep(900)
    await shot(`${v}-04-searching`)
    await b.eval(`[...document.querySelectorAll('dialog button')].find(b=>b.textContent.trim()==='Cancel').click()`)
    await sleep(300)
    await b.eval(`window.fetch=window.__realFetch`)
    await key('Enter') // The cancelled question is back in the focused field.
    await finished()
    await shot(`${v}-05-four-sources`)
    if (v === 'desktop') record.frameTimingFourSources = await frameTiming()
    await tabTo(`!!document.activeElement?.dataset?.hitKey`)
    await sleep(400)
    await shot(`${v}-06-focus-card`)
    await key('Enter')
    await sleep(1600)
    await shot(`${v}-07-selected-passage`)
    if (v === 'desktop') record.frameTimingPassage = await frameTiming()
    await key('Escape')
    await sleep(500)
    await submit('Which submarines explored Neptune?')
    await until(`!!document.querySelector('[data-assistant-result="no-match"]')`)
    await sleep(900)
    await shot(`${v}-08-no-match`)
    await b.send('Network.setBlockedURLs', { urls: ['*/api/assistant*'] })
    await submit('How was TypeForge evaluated?')
    await until(`!!document.querySelector('dialog [role=alert]')`)
    await sleep(900)
    await shot(`${v}-09-error`)
    await b.send('Network.setBlockedURLs', { urls: [] })
    await key('Escape')
    await sleep(500)
    if (v === 'desktop') record.frameTimingClosed = await frameTiming(3)
  })
  await step(`${v}-reduced`, async () => {
    await b.media([{ name: 'prefers-reduced-motion', value: 'reduce' }])
    await fresh(size)
    await openAsk()
    await submit(Q)
    await finished()
    await shot(`${v}-10-reduced-motion`)
    record[`${v}-reduced-animations`] = await b.eval(`document.getAnimations().map(a=>a.animationName||a.constructor.name).filter((n,i,all)=>all.indexOf(n)===i)`)
  })
  await step(`${v}-fallback`, async () => {
    await b.media([{ name: 'prefers-reduced-motion', value: 'no-preference' }])
    await b.send('Network.setBlockedURLs', { urls: ['*assistant-apprentice-v03.glb*'] })
    // Without the robot the canvas never reports an assistant revision.
    await fresh(size, 'canvas')
    await sleep(5000)
    await openAsk()
    await submit(Q)
    await finished()
    await shot(`${v}-11-fallback-no-robot`)
    await b.send('Network.setBlockedURLs', { urls: [] })
  })
}
writeFileSync(join(OUT, ONLY === 'all' ? 'states.json' : `states-${ONLY}.json`), JSON.stringify(record, null, 2))
log('done')
await b.close()
