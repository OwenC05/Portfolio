// Isolates frame cost in the four-sources orbit state by hiding layers in turn.
import { launch, sleep } from './cdp.mjs'

const b = await launch({ port: 9342 })
await b.viewport(1440, 900)
await b.goto('http://127.0.0.1:4213/studio')
for (let i = 0; i < 400 && !(await b.eval(`!!document.querySelector('canvas[data-assistant-revision]')`)); i++) await sleep(150)
await sleep(3000)
await b.eval(`[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Ask about Owen')).click()`)
await sleep(800)
await b.eval(`(()=>{const f=document.querySelector('dialog textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(f,'What has Owen worked on at LexisNexis?');f.dispatchEvent(new Event('input',{bubbles:true}));f.form.requestSubmit()})()`)
for (let i = 0; i < 200 && !(await b.eval(`document.querySelector('dialog [role=status]')?.textContent.includes('Finished in')`)); i++) await sleep(150)
await sleep(3000)
const timing = (s = 4) =>
  b.eval(`new Promise(r=>{const d=[];let last=performance.now();const end=last+${s * 1000};const f=t=>{d.push(t-last);last=t;if(t<end)requestAnimationFrame(f);else{d.sort((a,b)=>a-b);const q=p=>+d[Math.floor(p*d.length)].toFixed(1);r({fps:+(d.length/${s}).toFixed(1),p50:q(0.5),p95:q(0.95)})}};requestAnimationFrame(f)})`)
const style = (css) => b.eval(`(()=>{let s=document.getElementById('iso');if(!s){s=document.createElement('style');s.id='iso';document.head.appendChild(s)}s.textContent=${JSON.stringify(css)}})()`)
const runs = [
  ['baseline', ''],
  ['no threads', '[data-holo-thread]{display:none!important}'],
  ['no thread glow', '[data-holo-thread] [data-part=glow]{display:none!important}'],
  ['no thread flow', '[data-holo-thread] [data-part=flow],[data-holo-thread] [data-part=spark]{display:none!important}'],
  ['no card shimmer/scanlines', '[data-holo-card]::after,[data-holo-card]::before{display:none!important}'],
  ['no chat backdrop', '[data-holo-chat]{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}'],
  ['no card shadows', '[data-holo-card]{box-shadow:none!important}'],
  ['baseline again', ''],
]
for (const [name, css] of runs) {
  await style(css)
  await sleep(600)
  console.log(name.padEnd(28), JSON.stringify(await timing()))
}
await b.close()
