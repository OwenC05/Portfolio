import assert from 'node:assert/strict'
import { browser, nativeVisibility, tag, phoneButton } from './studio-browser-helpers.mjs'

const { base, observations, call, read, evaluate, check, waitFor, viewport, prepare, pointer,
  key, keyControl, tabActivate, capture, ref, snapshot: tree, scenario, finish } = browser()
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const fieldFocused = () => "document.activeElement===document.querySelector('dialog textarea')"
const assistantFocused = () => evaluate(`JSON.stringify(document.querySelector('dialog:modal')?.dataset.panelVariant==='assistant'&&${fieldFocused()})`)
function open() {
  keyControl('button', /^Ask me about Owen/)
  check('Keyboard Ask focuses the question field', assistantFocused())
}
function ask(question){const s=tree();call('fill','--element',ref(s,'textbox',/question/i),'--value',question);call('keypress','--key','Control+Enter')}
function scene(){return evaluate(`JSON.stringify({...document.querySelector('canvas')?.dataset})`)}
function realFetch(){evaluate(`if(window.__lifecycleRealFetch)window.fetch=window.__lifecycleRealFetch;JSON.stringify(true)`)}
function traceFocus(){evaluate(`window.__lifecycleFocus=[];window.__lifecycleFocusListener=e=>{window.__lifecycleFocus.push({id:e.target.id,tag:e.target.tagName,text:e.target.textContent?.slice(0,80),ask:e.target.matches('${tag}, ${phoneButton}')});sessionStorage.setItem('studio-lifecycle-focus',JSON.stringify(window.__lifecycleFocus));};document.addEventListener('focusin',window.__lifecycleFocusListener,true);sessionStorage.setItem('studio-lifecycle-focus','[]');JSON.stringify(true)`)}
function clearFocusTrace(){evaluate(`document.removeEventListener('focusin',window.__lifecycleFocusListener,true);JSON.stringify(true)`)}

function sample() {
  return read(() => {
    const canvas = document.querySelector('#studio canvas')
    const { head, host } = window.__studioView()
    return { at: performance.now(), count: Number(canvas.dataset.studioRenderCount),
      mode: canvas.dataset.studioLoopMode, visible: document.visibilityState, head,
      headInView: head.x >= host.left && head.x <= host.right && head.y >= host.top && head.y <= host.bottom,
      reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      tagged: document.querySelector('#studio').hasAttribute('data-robot-in-view') }
  })
}
function idleWindow(name, duration) {
  const before = sample()
  sleep(duration)
  const after = sample()
  observations[name] = { before, after }
  return { before, after }
}
scenario('Idle rendering windows complete', () => {
  prepare()
  call('mouse', 'move', '--x', '0', '--y', '0')
  const samples = [sample()]
  for (let i = 0; i < 3; i++) {
    sleep(500)
    samples.push(sample())
  }
  observations.visible = samples
  check('Moving robot in the settled desktop view draws throughout three idle windows',
    samples.every((s, i) => s.tagged && s.headInView && s.visible === 'visible' && !s.reduced &&
      ['continuous', 'idle-throttled'].includes(s.mode) && (!i || s.count > samples[i - 1].count)) &&
    Math.max(...samples.map(s => s.head.y)) - Math.min(...samples.map(s => s.head.y)) > 1, samples)
  capture('desktop-idle')
  call('set', 'media', '--reduced-motion', 'reduce')
  try {
    waitFor(() => document.querySelector('canvas').dataset.studioLoopMode === 'on-demand', 'Reduced motion settled')
    const { before, after } = idleWindow('reduced', 1500)
    check('Settled reduced motion keeps the visible robot still and submits zero frames',
      before.reduced && after.reduced && before.tagged && before.headInView && after.headInView &&
      after.count === before.count && after.head.x === before.head.x && after.head.y === before.head.y, { before, after })
  } finally { call('set', 'media', '--reduced-motion', 'no-preference') }
  prepare('', 390, 844)
  waitFor(() => document.querySelector('canvas').dataset.studioLoopMode === 'on-demand', 'Offscreen phone robot settled')
  const { before, after } = idleWindow('offscreen', 30000)
  check('Out-of-view robot submits zero frames in 30 seconds on a visible phone-size page',
    before.visible === 'visible' && after.visible === 'visible' && !before.reduced && !after.reduced &&
    !before.tagged && !before.headInView && !after.headInView && before.mode === 'on-demand' &&
    after.mode === 'on-demand' && after.at - before.at >= 30000 && before.count === after.count, { before, after })
})

try {
  const result = observations.visibility = await nativeVisibility(base)
  const leaving = result.events.find(e => e.type === 'pagehide')
  const hidden = result.events.find(e => e.type === 'visibilitychange' && e.visibility === 'hidden')
  const shown = result.events.find(e => e.type === 'pageshow' && e.persisted)
  check('Hidden document suspends drawing and resumes on return to the same visible robot',
    leaving?.trusted && leaving.persisted && leaving.visibility === 'visible' &&
    ['continuous', 'idle-throttled'].includes(leaving.mode) && hidden?.trusted && hidden.mode === 'suspended' &&
    shown?.trusted && shown.visibility === 'visible' &&
    shown.at - hidden.at >= 1500 && shown.count === hidden.count && result.after > shown.count, result)
} catch (error) { check('Native page visibility window complete', false, String(error)) }

scenario('Robot activation and focus return complete', () => {
  prepare()
  for (const via of ['mesh pointer', 'tag keyboard']) {
    const action = via === 'mesh pointer' ? pointer(() => read(() => window.__studioView().head)) :
      { hit: tabActivate(tag, '#studio nav[aria-label="Studio sections"] a:last-child') }
    check(via + ' opens Ask from the robot and focuses the question', action.hit && assistantFocused(), action)
    key('Escape')
    const focus = read(selector => ({ returned: document.activeElement === document.querySelector(selector),
      active: document.activeElement.outerHTML.slice(0, 120), closed: !document.querySelector('dialog').open }), tag)
    check(via + ' returns focus to the robot’s keyboard control on Escape', focus.closed && focus.returned, focus)
  }
})

scenario('Assistant results, cancel, failure and no-match complete', () => {
 prepare()
 open()
 call('keypress','--key','Tab')
 check('Tab remains inside the native assistant dialog',evaluate(`JSON.stringify(document.querySelector('dialog').contains(document.activeElement))`))
 evaluate(`window.__lifecycleRealFetch=window.fetch;JSON.stringify(true)`)
 ask('What has Owen worked on at LexisNexis?');call('wait','--text','Finished in')
 const chips=evaluate(`JSON.stringify([...document.querySelectorAll('dialog [data-holo-card] button[data-hit-key]')].map(b=>({key:b.dataset.hitKey,label:b.getAttribute('aria-label'),expanded:b.getAttribute('aria-expanded')})))`)
 check('Real source query renders four labelled glass cards and four scene cards',chips.length===4&&chips.every((c,i)=>c.label.startsWith(`Source ${i+1} of 4: `)&&c.expanded==='false')&&scene().assistantCardCount==='4')
 keyControl('button',/^Source 1 of 4:/,'ArrowLeft')
 check('Left arrow wraps focus without selecting or submitting',evaluate(`JSON.stringify(document.activeElement.dataset.hitKey===${JSON.stringify(chips[3].key)}&&[...document.querySelectorAll('dialog button[data-hit-key]')].every(b=>b.getAttribute('aria-expanded')==='false'))`))
 call('keypress','--key','Enter')
 check('Enter expands source four in place with its passage and keeps focus on it',evaluate(`JSON.stringify(document.activeElement.dataset.hitKey===${JSON.stringify(chips[3].key)}&&document.activeElement.getAttribute('aria-expanded')==='true'&&document.querySelector('dialog li[data-expanded=true]')?.dataset.hitKey===${JSON.stringify(chips[3].key)}&&document.getElementById(document.activeElement.getAttribute('aria-controls'))?.getAttribute('role')==='region'&&[...document.querySelectorAll('dialog li[data-dimmed=true]')].length===3)`))
 evaluate(`new Promise(resolve=>setTimeout(()=>resolve(JSON.stringify(true)),1200))`)
 observations.selected=scene();capture('desktop-selected-source-4')
 call('keypress','--key','Escape')
 check('Escape collapses the passage first, keeps Ask open and returns focus to source four',evaluate(`JSON.stringify(document.querySelector('dialog').open&&document.querySelectorAll('dialog [role=region]').length===0&&document.activeElement.dataset.hitKey===${JSON.stringify(chips[3].key)})`))
 // An abortable held request deliberately exposes pending/cancel behavior.
 evaluate(`window.__lifecycleAborted=false;window.fetch=(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>{window.__lifecycleAborted=true;reject(new DOMException('aborted','AbortError'))},{once:true}));JSON.stringify(true)`)
 ask('Pending lifecycle test')
 check('Submitting pending work clears every previous row and rendered card',evaluate(`JSON.stringify(document.querySelectorAll('dialog li[data-hit-key]').length===0&&document.querySelector('canvas').dataset.assistantCardCount==='0')`))
 capture('desktop-pending')
 keyControl('button',/^Cancel$/)
 check('Cancel aborts, puts the question back in the field and focuses it',evaluate(`JSON.stringify(window.__lifecycleAborted&&${fieldFocused()}&&document.activeElement.value==='Pending lifecycle test'&&document.querySelector('dialog [role=status]').textContent.startsWith('Cancelled.')&&![...document.querySelectorAll('dialog button')].some(b=>b.textContent.trim()==='Cancel'))`))
 evaluate(`window.fetch=async()=>Response.json({error:'Lifecycle fixture: try again.'},{status:429});JSON.stringify(true)`)
 ask('Error lifecycle test');call('wait','--text','Lifecycle fixture: try again.')
 check('Failure has one alert, no stale sources and no duplicate status text',evaluate(`JSON.stringify(document.querySelectorAll('dialog [role=alert]').length===1&&document.querySelector('dialog [role=status]').textContent===''&&document.querySelectorAll('dialog li[data-hit-key]').length===0&&document.querySelector('canvas').dataset.assistantCardCount==='0')`))
 capture('desktop-error-fixture')
 realFetch();ask('Which submarines explored Neptune?');call('wait','--selector','[data-assistant-result="no-match"]')
 check('Real unsupported topic presents no-match with no cards and a contact link',evaluate(`JSON.stringify(document.querySelector('[data-assistant-result]').dataset.assistantResult==='no-match'&&document.querySelectorAll('dialog li[data-hit-key]').length===0&&document.querySelector('canvas').dataset.assistantCardCount==='0'&&!!document.querySelector('dialog a[href^="mailto:"]'))`))
 capture('desktop-no-match')
 // Test same-document history navigation with native hashchange delivery.
 traceFocus();evaluate(`location.hash='#contact';JSON.stringify(true)`)
 waitFor(() => !document.querySelector('dialog').open, 'Hash destination dismissed Ask')
 observations.history=evaluate(`JSON.stringify({focus:window.__lifecycleFocus,open:document.querySelector('dialog').open,active:{id:document.activeElement.id,tag:document.activeElement.tagName},hash:location.hash,bodyPosition:document.body.style.position,cards:document.querySelector('canvas').dataset.assistantCardCount})`)
 check('Native hash navigation closes Ask without restoring it',!observations.history.open&&observations.history.hash==='#contact'&&observations.history.cards==='0'&&observations.history.bodyPosition===''&&!observations.history.focus.some(f=>f.ask))
 clearFocusTrace()
})

scenario('Project takeover complete', () => {
 prepare()
 open();evaluate(`window.__lifecycleRealFetch=window.fetch;window.__lifecycleAborted=false;window.__lifecycleDialog=document.querySelector('dialog');window.fetch=(_url,options)=>new Promise((_resolve,reject)=>options.signal.addEventListener('abort',()=>{window.__lifecycleAborted=true;reject(new DOMException('aborted','AbortError'))},{once:true}));JSON.stringify(true)`)
 ask('Project takeover pending test');traceFocus();evaluate(`location.hash='#project-typeforge';JSON.stringify(true)`)
 call('wait','--selector','dialog[data-panel-variant=project]')
 observations.takeover=evaluate(`JSON.stringify({sameDialog:window.__lifecycleDialog===document.querySelector('dialog'),aborted:window.__lifecycleAborted,focus:window.__lifecycleFocus,active:document.activeElement.id,cards:document.querySelector('canvas').dataset.assistantCardCount,interaction:document.querySelector('canvas').dataset.studioInteractionEnabled})`)
 check('Project takeover aborts Ask, reuses the dialog and focuses only its heading',observations.takeover.sameDialog&&observations.takeover.aborted&&observations.takeover.active==='panel-project-typeforge-heading'&&observations.takeover.cards==='0'&&observations.takeover.interaction==='false'&&!observations.takeover.focus.some(f=>f.ask))
 capture('desktop-project-takeover');clearFocusTrace();realFetch();call('keypress','--key','Escape')
})

scenario('Keyboard source navigation complete', () => {
 prepare()
 open();ask('What has Owen worked on at LexisNexis?');call('wait','--text','Finished in')
 // A source link lives in its card's passage: expand the card, then follow it.
 keyControl('button',/^Source 1 of 4: LexisNexis Risk Solutions, Placement and continuing work$/)
 const links=tree();call('focus','--element',ref(links,'link',/^Open source: LexisNexis Risk Solutions$/));traceFocus();call('keypress','--key','Enter')
 waitFor(() => location.pathname === '/work/lexisnexis', 'Keyboard navigation reached the source article')
 observations.route=evaluate(`JSON.stringify({url:location.href,focus:JSON.parse(sessionStorage.getItem('studio-lifecycle-focus')||'[]'),active:{tag:document.activeElement.tagName,id:document.activeElement.id}})`)
 check('Keyboard source navigation reaches its article without an intermediate Ask return',observations.route.url.endsWith('/work/lexisnexis#lexisnexis-role')&&!observations.route.focus.some(f=>f.ask))
 capture('source-route-destination')
})

const ids = ['dissertation', 'copilot', 'typeforge']
const sameHeading = (a, b) => 1 - Math.abs(a.reduce((sum, v, i) => sum + v * b[i], 0)) < 1e-8
function view(id) { return read(project => window.__studioView(project), id) }
function projectState(id, variant, address) {
  return read(({ id, variant, address }) => {
    const dialog = document.querySelector('dialog:modal')
    const article = dialog?.querySelector('article[data-project]')
    const heading = document.getElementById('panel-project-' + id + '-heading')
    return { open: !!dialog, same: dialog === window.__qaSheet, variant: dialog?.dataset.sheet, id: article?.dataset.project,
      heading: !!heading && document.activeElement === heading && dialog.getAttribute('aria-labelledby') === heading.id,
      url: location.href, expected: address + '#project-' + id,
      correct: article?.dataset.project === id && article.dataset.sheet === variant }
  }, { id, variant, address })
}
function assertProject(label, id, variant, address) {
  const s = projectState(id, variant, address)
  check(label + ' shows the named project, focuses its heading and preserves the address',
    s.open && s.same && s.variant === variant && s.correct && s.heading && s.url === s.expected, s)
}
function camera(label, id, layout, width = 1440, height = 900) {
  // The longest specified turn is 700 ms. Wait for the actual perspective projection to
  // stop changing as well. A camera stuck at the wrong endpoint still fails the coordinates.
  sleep(800)
  waitFor(`(() => {
    const v = window.__studioView(${JSON.stringify(id)})
    const now = performance.now()
    const signature = JSON.stringify([v.centre, v.host, v.fov])
    if (window.__qaPose?.signature !== signature) window.__qaPose = { signature, since: now }
    return now - window.__qaPose.since >= 120
  })()`, 'Project camera stopped moving')
  const v = view(id)
  const box = read(() => document.querySelector('dialog').getBoundingClientRect().toJSON())
  let expected, correctLayout
  if (layout === 'docked') {
    expected = { x: (v.host.left + box.left) / 2, y: v.host.top + .475 * v.host.height }
    correctLayout = box.left > v.host.left && Math.abs(box.top - v.host.top) <= 2 && Math.abs(box.right - v.host.right) <= 2
  } else if (layout === 'stacked') {
    expected = { x: v.host.left + v.host.width / 2, y: v.host.top + .04 * v.host.height + v.fittedHeight / 2 }
    correctLayout = box.top > v.host.top && v.centre.y < box.top
  } else {
    expected = { x: v.host.left + .5 * v.host.width, y: v.host.top + .49 * v.host.height }
    correctLayout = true
  }
  const measured = { id, layout, viewport: read(() => [innerWidth, innerHeight]), host: v.host, sheet: box,
    actual: v.centre, expected, fittedHeight: v.fittedHeight, fov: v.fov }
  observations[label] = measured
  check(label + ' frames the selected monitor within 2 CSS pixels per axis',
    correctLayout && measured.viewport[0] === width && measured.viewport[1] === height &&
    Math.abs(v.centre.x - expected.x) <= 2 && Math.abs(v.centre.y - expected.y) <= 2, measured)
}
function assertClosed(label, address, owner, heading) {
  waitFor(() => !document.querySelector('dialog').open, 'Sheet dismissed')
  sleep(850)
  const restored = read(() => ({ focus: document.activeElement.id, url: location.href, count: document.querySelectorAll('dialog').length }))
  check(label + ' returns focus and the original address', restored.count === 1 &&
    restored.focus === 'studio-shortcut-' + owner && restored.url === address, restored)
  const after = view(owner)
  check(label + ' restores the visitor’s own heading', sameHeading(heading, after.heading), { before: heading, after: after.heading })
}
function shortcut(id) {
  const selector = '#studio-shortcut-' + id
  const toggle = read(() => document.querySelector('button[aria-controls=studio-projects]').offsetWidth > 0 &&
    document.querySelector('[data-projects-open]').dataset.projectsOpen === 'false')
  if (toggle) keyControl('button', /^Projects$/)
  return pointer(selector)
}
function sheetFlow(variant, search, width, height, layout) {
  prepare(search, width, height)
  const address = base + '/studio' + search
  const start = view(ids[0]).heading
  keyControl('button', /^Look right$/)
  const heading = view(ids[0]).heading
  assert.ok(!sameHeading(start, heading), 'Visitor chose a non-default heading')
  read(() => { window.__qaSheet = document.querySelector('dialog') })
  const prefix = layout === 'screen' ? 'screen' : layout + ' rail'
  const open = shortcut(ids[0])
  check(prefix + ' shortcut receives the trusted pointer', open.hit, open)
  assertProject(prefix + ' shortcut', ids[0], variant, address)
  camera(prefix + ' open', ids[0], layout, width, height)
  keyControl('link', /^Next project:/)
  assertProject(prefix + ' next', ids[1], variant, address)
  camera(prefix + ' next', ids[1], layout, width, height)
  if (width === 1440) {
    width = 1024
    height = 768
    viewport(width, height)
    camera(prefix + ' resize 1024x768', ids[1], layout, width, height)
    if (layout === 'docked') {
      viewport(740, 900)
      camera(prefix + ' resize to stacked', ids[1], 'stacked', 740, 900)
      viewport(width, height)
      camera(prefix + ' resize back to docked', ids[1], layout, width, height)
    }
  }
  keyControl('link', /^Previous project:/)
  assertProject(prefix + ' previous', ids[0], variant, address)
  camera(prefix + ' previous', ids[0], layout, width, height)
  // Close on a different project from the opener. A return to the last pager target must fail.
  keyControl('link', /^Previous project:/)
  assertProject(prefix + ' wrap to last', ids[2], variant, address)
  camera(prefix + ' wrap to last', ids[2], layout, width, height)
  key('Escape')
  assertClosed(prefix + ' Escape', address, ids[0], heading)
}

for (const variant of ['rail', 'screen']) {
  const search = '?sheet=' + variant
  const layout = variant === 'rail' ? 'docked' : 'screen'
  scenario(variant + ' shortcut, paging and resize complete', () => sheetFlow(variant, search, 1440, 900, layout))
  scenario(variant + ' monitor, Close and Back complete', () => {
    prepare(search)
    const address = base + '/studio' + search
    keyControl('button', /^Look left$/)
    const heading = view('dissertation').heading
    read(() => { window.__qaSheet = document.querySelector('dialog') })
    for (const close of ['Close', 'Back']) {
      const name = variant + ' monitor ' + close
      const action = pointer(() => view('dissertation').centre)
      check(name + ' trusted pointer hits the room canvas', action.hit, action)
      assertProject(name, 'dissertation', variant, address)
      camera(name, 'dissertation', layout)
      if (close === 'Back') call('back')
      else keyControl('button', /^Close$/)
      assertClosed(name, address, 'dissertation', heading)
    }
  })
  scenario(variant + ' direct project address complete', () => {
    prepare(search + '#project-typeforge')
    const address = base + '/studio' + search
    read(() => { window.__qaSheet = document.querySelector('dialog') })
    assertProject(variant + ' direct link', 'typeforge', variant, address)
    keyControl('button', /^Close$/)
    waitFor(() => !document.querySelector('dialog').open, 'Direct project dismissed')
    const closed = read(() => ({ address: location.href, focus: document.activeElement.id }))
    check(variant + ' direct-link Close returns to #studio and its project shortcut',
      closed.address === address + '#studio' && closed.focus === 'studio-shortcut-typeforge', closed)
  })
}
scenario('Default stacked rail shortcut and paging complete', () => sheetFlow('rail', '', 740, 900, 'stacked'))
finish('checks.json')
