import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const page = process.argv[2]
if (!page) throw new Error('Pass the owned Orca browser page ID')
const output = process.argv[3] || 'design/studio-refinement/build-v01/ui/browser-smoke'
mkdirSync(output, { recursive: true })
const cli = process.env.ORCA_BIN || 'orca'
const checks = []
function call(command, ...args) {
  const reply = JSON.parse(execFileSync(cli, [command, ...args, '--page', page, '--json'], {
    windowsHide: true, shell: false, encoding: 'utf8', timeout: 25000,
  }))
  if (!reply.ok) throw new Error(JSON.stringify(reply.error))
  return reply.result
}
function evaluate(source) {
  const result = call('eval', '--expression', source).result
  return typeof result === 'string' ? JSON.parse(result) : result
}
function snapshot() { return call('snapshot', '--interactive') }
function ref(tree, role, name) {
  const match = Object.entries(tree.refs).find(([, item]) => item.role === role && name.test(item.name))
  assert.ok(match, `Missing ${role}: ${name}`)
  return `@${match[0]}`
}
function check(name, value) {
  checks.push({ name, passed: Boolean(value) })
  assert.ok(value, name)
}
function capture(name) {
  const shot = call('screenshot')
  copyFileSync(shot.path, `${output}/${name}.png`)
}
function clickAsk() {
  // This Orca desktop host scales injected coordinates 2.5x despite DPR=1.
  // Observe two trusted moves afresh; do not assume that scale on other hosts.
  evaluate(`window.__studioQAMoves=[];window.__studioQAMove=e=>window.__studioQAMoves.push({x:e.clientX,y:e.clientY,trusted:e.isTrusted});document.addEventListener('pointermove',window.__studioQAMove,true);JSON.stringify(true)`)
  call('mouse', 'move', '--x', '100', '--y', '100')
  call('mouse', 'move', '--x', '200', '--y', '150')
  const points = evaluate(`document.removeEventListener('pointermove',window.__studioQAMove,true);JSON.stringify(window.__studioQAMoves)`)
  assert.ok(points.length >= 2 && points.every(point => point.trusted), 'Trusted coordinate calibration')
  const [first, second] = points.slice(-2)
  const scaleX = (second.x - first.x) / 100
  const scaleY = (second.y - first.y) / 50
  assert.ok(scaleX > 0 && scaleY > 0, 'Positive injection scale')
  const offsetX = first.x - 100 * scaleX
  const offsetY = first.y - 100 * scaleY
  const center = evaluate(`(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Ask about Owen'));const r=b.getBoundingClientRect();window.__studioQAClick=null;b.addEventListener('click',e=>window.__studioQAClick={trusted:e.isTrusted,x:e.clientX,y:e.clientY},{once:true});return JSON.stringify({x:r.x+r.width/2,y:r.y+r.height/2})})()`)
  call('mouse', 'move', '--x', String((center.x-offsetX)/scaleX), '--y', String((center.y-offsetY)/scaleY))
  call('mouse', 'down', '--button', 'left')
  call('mouse', 'up', '--button', 'left')
  const click = evaluate(`JSON.stringify(window.__studioQAClick)`)
  check('Corrected native pointer click reaches the Ask button', click?.trusted && Math.abs(click.x-center.x)<2 && Math.abs(click.y-center.y)<2)
  writeFileSync(`${output}/pointer-calibration.json`, JSON.stringify({points,scaleX,scaleY,offsetX,offsetY,center,click},null,2))
}

try {
  // Navigation resets this host's emulation; establish the desktop explicitly.
  call('viewport', '--width', '1440', '--height', '900', '--scale', '1')
  const baseline = evaluate(`JSON.stringify({url:location.href,canvas:document.querySelector('canvas')?.dataset,dialogs:document.querySelectorAll('dialog').length,viewport:[innerWidth,innerHeight],overflow:document.documentElement.scrollWidth>innerWidth})`)
  check('Studio has one canvas and one native dialog', baseline.canvas && baseline.dialogs === 1)
  check('Desktop has no horizontal overflow', !baseline.overflow)
  writeFileSync(`${output}/baseline.json`, JSON.stringify(baseline, null, 2))
  capture('desktop-closed')
  evaluate(`window.__studioQARealFetch=window.fetch; window.__studioQAFetchCount=0; window.__studioQATrace=[]; window.fetch=async(...args)=>{if(String(args[0])==='/api/assistant')window.__studioQAFetchCount++;const response=await window.__studioQARealFetch(...args); if(String(args[0])==='/api/assistant') response.clone().text().then(text=>window.__studioQATrace=text.trim().split('\\n').filter(Boolean).map(JSON.parse)); return response;}; JSON.stringify(true)`)
  clickAsk()
  const opening = evaluate(`JSON.stringify({open:document.querySelector('dialog').open,variant:document.querySelector('dialog').dataset.panelVariant,focus:document.activeElement===document.querySelector('dialog textarea'),url:location.href})`)
  check('Ask opens the assistant overlay and focuses the question field', opening.open && opening.variant === 'assistant' && opening.focus)
  check('Ask does not add a URL or history fragment', opening.url === baseline.url)
  capture('desktop-open')
  // This CLI action does not return refs on every host; obtain current controls.
  let tree = snapshot()
  call('fill', '--element', ref(tree, 'textbox', /question/i), '--value', 'What has Owen worked on at LexisNexis?')
  call('keypress', '--key', 'Control+Enter')
  call('wait', '--text', 'Finished in')
  const sources = evaluate(`JSON.stringify({trace:window.__studioQATrace,status:document.querySelector('dialog [role=status]')?.textContent,cards:[...document.querySelectorAll('dialog li[data-holo-card]')].map(card=>({key:card.dataset.hitKey,run:card.dataset.runId,text:card.textContent,label:card.querySelector('button[data-hit-key]')?.getAttribute('aria-label')})),faces:document.querySelectorAll('dialog button[data-hit-key]').length,canvas:document.querySelector('canvas')?.dataset,focus:document.activeElement.tagName})`)
  const hits = sources.trace.find((event) => event.type === 'retrieval')?.hits
  check('Real same-origin source-only request completes', hits && sources.trace.at(-1)?.type === 'done' && !sources.trace.some((event) => event.type === 'generation'))
  check('Glass cards, card buttons and rendered tray cards have the same real count', sources.cards.length === hits.length && sources.faces === hits.length && Number(sources.canvas.assistantCardCount) === hits.length)
  check('Rendered cards and glass cards use the same current run', sources.cards.every((card) => card.run === sources.canvas.assistantRunId))
  check('Every card is labelled by its rank, title and section and holds its full passage', hits.every((hit, index) => sources.cards[index].label === `Source ${index + 1} of ${hits.length}: ${hit.heading && hit.heading.trim() && hit.heading.trim() !== hit.title ? `${hit.title}, ${hit.heading.trim()}` : hit.title}` && sources.cards[index].text.includes(hit.text)))
  writeFileSync(`${output}/real-sources.json`, JSON.stringify(sources, null, 2))
  capture('desktop-sources')
  // The stage springs cards into place; give it time to settle before measuring.
  const settle = () => evaluate(`new Promise(resolve=>setTimeout(()=>resolve(JSON.stringify(true)),1500))`)
  evaluate(`document.querySelector('dialog button[data-hit-key]').focus();JSON.stringify(true)`)
  call('keypress', '--key', 'Enter')
  settle()
  const passage = evaluate(`(()=>{const face=document.querySelector('dialog button[data-hit-key]');const region=document.querySelector('dialog [role=region]');const link=region?.querySelector('a');return JSON.stringify({expanded:face.getAttribute('aria-expanded'),controls:face.getAttribute('aria-controls')===region?.id,focus:document.activeElement===face,text:region?.textContent,href:link?.getAttribute('href'),rect:region?.closest('li').getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight]})})()`)
  check('Enter expands the first card in place with its passage and source link', passage.expanded === 'true' && passage.controls && passage.focus && passage.text.includes(hits[0].text) && passage.href === hits[0].href)
  check('The expanded passage stays inside the viewport', passage.rect.x>=-1 && passage.rect.right<=1441 && passage.rect.top>=-1 && passage.rect.bottom<=901)
  capture('desktop-passage')
  call('keypress', '--key', 'Escape')
  const collapsed = evaluate(`JSON.stringify({open:document.querySelector('dialog').open,regions:document.querySelectorAll('dialog [role=region]').length,focus:document.activeElement===document.querySelector('dialog button[data-hit-key]')})`)
  check('Escape collapses the passage first, keeps Ask open and returns focus to the card', collapsed.open && collapsed.regions === 0 && collapsed.focus)
  for (const width of [390, 320]) {
    call('viewport', '--width', String(width), '--height', '844', '--scale', '1', '--mobile')
    settle()
    const layout = evaluate(`(()=>{const sheet=document.querySelector('dialog [data-holo-chat]');const field=document.querySelector('dialog textarea');return JSON.stringify({viewport:[innerWidth,innerHeight],overflow:document.documentElement.scrollWidth>innerWidth,compact:document.querySelector('dialog [data-assistant-result]').dataset.holoCompact,sheet:sheet.getBoundingClientRect().toJSON(),field:field.getBoundingClientRect().toJSON(),cards:[...document.querySelectorAll('dialog [data-holo-card]')].map(card=>card.getBoundingClientRect().toJSON()),rootFont:parseFloat(getComputedStyle(document.documentElement).fontSize)})})()`)
    check(`${width}px chat is a bottom sheet within the viewport, at most 55% tall`, layout.compact === 'true' && !layout.overflow && layout.sheet.x>=-1 && layout.sheet.right<=width+1 && layout.sheet.bottom<=845 && layout.sheet.height<=844*0.55+1)
    check(`${width}px cards stay on screen above the sheet without overlapping`, layout.cards.length===hits.length && layout.cards.every((card, i)=>card.x>=-1 && card.right<=width+1 && card.top>=-1 && card.bottom<=layout.sheet.top+1 && layout.cards.slice(i+1).every(other=>card.right<=other.left+1||other.right<=card.left+1||card.bottom<=other.top+1||other.bottom<=card.top+1)))
    check(`${width}px question field is visible in the sheet and compact`, layout.field.top>=layout.sheet.top && layout.field.bottom<=layout.sheet.bottom+1 && layout.field.height<=4.4*layout.rootFont+1)
    writeFileSync(`${output}/mobile-${width}.json`, JSON.stringify(layout,null,2))
    capture(`mobile-${width}-sources`)
  }
  tree = snapshot()
  const question = ref(tree, 'textbox', /question/i)
  call('fill', '--element', question, '--value', 'An edited question about project evidence. '.repeat(15).slice(0,600))
  const edited = evaluate(`(()=>{const field=document.querySelector('dialog textarea');const asked=[...document.querySelectorAll('dialog [data-holo-chat] p, dialog [data-holo-chat] div')].find(node=>/^You asked:/.test(node.textContent.trim()));return JSON.stringify({draft:field.value,scrollHeight:field.scrollHeight,clientHeight:field.clientHeight,asked:asked?.textContent,requests:window.__studioQAFetchCount,cards:document.querySelectorAll('dialog [data-holo-card]').length,run:document.querySelector('canvas').dataset.assistantRunId,focus:document.activeElement===field,overflow:document.documentElement.scrollWidth>innerWidth})})()`)
  check('Edited long phone draft scrolls in the field and keeps the asked question and current results without submitting', edited.draft.length===600 && edited.scrollHeight>edited.clientHeight && edited.asked?.includes('What has Owen worked on at LexisNexis?') && edited.requests===1 && edited.cards===hits.length && edited.run===sources.canvas.assistantRunId && edited.focus && !edited.overflow)
  writeFileSync(`${output}/mobile-edited-draft.json`, JSON.stringify(edited,null,2))
  capture('mobile-320-edited-draft')
  call('fill', '--element', question, '--value', '  What has Owen worked on at LexisNexis?  ')
  check('Draft edits never submit on their own', evaluate(`JSON.stringify(window.__studioQAFetchCount===1&&document.querySelectorAll('dialog [data-holo-card]').length===${hits.length})`))
  call('fill', '--element', question, '--value', 'What has Owen worked on at LexisNexis?')
  call('viewport', '--width', '1440', '--height', '900', '--scale', '1')
  call('keypress', '--key', 'Escape')
  for (const width of [390, 320]) {
    call('viewport', '--width', String(width), '--height', '844', '--scale', '1', '--mobile')
    const entry = evaluate(`(()=>{const button=[...document.querySelectorAll('button')].find(b=>b.textContent.startsWith('Ask about Owen'));return JSON.stringify({rect:button.getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight],overflow:document.documentElement.scrollWidth>innerWidth})})()`)
    check(`${width}px closed Studio keeps a visible 44px HTML Ask entry`, !entry.overflow && entry.rect.x>=-1 && entry.rect.right<=width+1 && entry.rect.top>=0 && entry.rect.bottom<=844 && entry.rect.height>=44)
    writeFileSync(`${output}/mobile-${width}-closed.json`, JSON.stringify(entry,null,2))
    capture(`mobile-${width}-closed`)
  }
  call('viewport', '--width', '1440', '--height', '900', '--scale', '1')
  const closed = evaluate(`JSON.stringify({open:document.querySelector('dialog').open,focus:document.activeElement.textContent,url:location.href,cards:document.querySelector('canvas')?.dataset.assistantCardCount})`)
  check('Escape closes and returns focus to the HTML Ask entry', !closed.open && /^Ask about Owen/.test(closed.focus))
  check('Closing clears rendered cards and preserves the URL', closed.cards === '0' && closed.url === baseline.url)
  clickAsk()
  const reopened = evaluate(`JSON.stringify({draft:document.querySelector('dialog textarea')?.value,cards:document.querySelectorAll('dialog [data-holo-card]').length,focus:document.activeElement===document.querySelector('dialog textarea')})`)
  check('Reopening retains the draft with no previous result and focuses the field', reopened.draft === 'What has Owen worked on at LexisNexis?' && reopened.cards === 0 && reopened.focus)
  call('keypress', '--key', 'Escape')
  const buildId = existsSync('.next/BUILD_ID') ? readFileSync('.next/BUILD_ID', 'utf8').trim() : 'next dev'
  writeFileSync(`${output}/smoke-checks.json`, JSON.stringify({ buildId, checks, limits: ['Desktop and phone source-search smoke with real retrieval; cancel, failure, no-match and navigation are in verify-studio-assistant-lifecycle.mjs.'] }, null, 2))
  console.log(JSON.stringify({ checks: checks.length, passed: checks.length, output }))
} catch (error) {
  writeFileSync(`${output}/smoke-failure.json`, JSON.stringify({ checks, error: String(error) }, null, 2))
  try { capture('failure') } catch { /* Preserve the original failure. */ }
  throw error
} finally {
  try { evaluate(`if(window.__studioQARealFetch)window.fetch=window.__studioQARealFetch; JSON.stringify(true)`) } catch { /* A navigation may have replaced this test context. */ }
}
