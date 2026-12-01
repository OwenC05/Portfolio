import assert from 'node:assert/strict'
// Private Chrome against a local production build (PowerShell, from the repository root):
// $env:ORCA_BIN='./scripts/studio-browser-chrome.mjs'; $env:STUDIO_BASE='http://127.0.0.1:4335'
// node scripts/verify-studio-assistant-lifecycle.mjs private <evidence-directory>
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
 // The DOM can finish before the renderer publishes the source count for its next frame.
 const lastDraw = Number(scene().studioRenderCount)
 waitFor(`Number(document.querySelector('canvas').dataset.studioRenderCount) > ${lastDraw}`, 'A scene frame after the completed source search')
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
function restingHeading(id) {
  read(() => { window.__qaHeading = null })
  waitFor(`(() => {
    const heading = window.__studioView(${JSON.stringify(id)}).heading
    if (!heading) return false
    const signature = JSON.stringify(heading)
    const now = performance.now()
    if (window.__qaHeading?.signature !== signature) window.__qaHeading = { signature, since: now }
    return now - window.__qaHeading.since >= 120
  })()`, 'Visitor camera heading stopped moving')
  return view(id).heading
}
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
function changeView(id, from, to, input, width = 1440, height = 900, atTop = false) {
  const label = to === 'screen' ? 'Reading view' : 'Room view'
  const button = 'dialog:modal button[aria-label="' + label + '"]'
  const before = read(({ button, atTop }) => {
    const control = document.querySelector(button)
    const article = control.closest('article')
    const main = article.lastElementChild
    const areas = [main, ...main.children]
    for (const area of areas) area.scrollTop = 0
    let heading = main.querySelector('h2')
    if (!atTop) {
      const target = main.querySelector('h3')
      const area = areas.find(node => node.contains(target) && getComputedStyle(node).overflowY === 'auto')
      area.scrollTop = target.getBoundingClientRect().top - area.getBoundingClientRect().top
      if (area.scrollTop === 0) throw Error('Expected a scrolled reading area')
      const top = area.getBoundingClientRect().top
      heading = [...area.querySelectorAll('h2, h3')].sort((a, b) =>
        Math.abs(a.getBoundingClientRect().top - top) - Math.abs(b.getBoundingClientRect().top - top))[0]
    }
    const status = article.querySelector('[role=status][aria-live=polite]')
    const switchTrace = window.__sheetSwitch = { control, heading, url: location.href, notices: [], fades: [] }
    const animate = main.animate
    main.animate = function (...args) {
      const animation = animate.apply(this, args)
      switchTrace.fades.push({ view: article.dataset.sheet, duration: animation.effect.getTiming().duration,
        opacity: animation.effect.getKeyframes().map(frame => Number(frame.opacity)) })
      return animation
    }
    switchTrace.observer = new MutationObserver(() => switchTrace.notices.push(status.textContent))
    switchTrace.observer.observe(status, { childList: true, characterData: true, subtree: true })
    control.addEventListener('click', event => { switchTrace.click = { trusted: event.isTrusted, detail: event.detail } }, { once: true })
    control.addEventListener('keydown', event => { switchTrace.key = { trusted: event.isTrusted, key: event.key } }, { once: true })
    return { heading: heading.id, previous: article.dataset.sheet }
  }, { button, atTop })
  assert.equal(before.previous, from === 'screen' ? 'screen' : 'rail')
  let hit
  if (input === 'pointer') hit = pointer(button)
  else keyControl('button', new RegExp('^' + label + '$'))
  waitFor(`document.querySelector('dialog:modal article')?.dataset.sheet === '${to === 'screen' ? 'screen' : 'rail'}'`, 'View changed on the open project')
  const name = width + '×' + height + ' ' + input + ' to ' + label
  camera(name, id, to, width, height)
  const after = read(() => {
    const { control, heading, url, click, key, notices, fades, observer } = window.__sheetSwitch
    observer.disconnect()
    const article = document.querySelector('dialog:modal article')
    const main = article.lastElementChild
    const areas = [main, ...main.children]
    const area = areas.find(node => node.contains(heading) && getComputedStyle(node).overflowY === 'auto')
    delete main.animate
    const box = area.getBoundingClientRect(), h = heading.getBoundingClientRect()
    return { focus: document.activeElement === control && article.contains(control), url: location.href === url,
      click, key, notices, fades, reduced: matchMedia('(prefers-reduced-motion: reduce)').matches, status: article.querySelector('[role=status]').textContent, heading: heading.id,
      inside: h.top >= box.top - 1 && h.bottom <= box.bottom + 1, atTop: areas.every(node => node.scrollTop === 0) }
  })
  check(name + ' receives trusted ' + input + ' activation', after.click?.trusted &&
    (input === 'pointer' ? hit.hit && after.click.detail > 0 : after.key?.trusted && after.key.key === 'Enter' && after.click.detail === 0), { hit, ...after })
  const oldView = from === 'screen' ? 'screen' : 'rail', newView = to === 'screen' ? 'screen' : 'rail'
  const expected = after.reduced ? [] : [
    { view: oldView, duration: 120, opacity: [1, 0] }, { view: newView, duration: 180, opacity: [0, 1] },
  ]
  check(name + ' uses the view fade timings for the motion preference', JSON.stringify(after.fades) === JSON.stringify(expected), after.fades)
  check(name + ' keeps focus on the same button and the same address', after.focus && after.url, after)
  check(name + ' keeps the nearest heading in the reading area', after.inside && before.heading === after.heading && (!atTop || after.atTop), { before, after })
  check(name + ' announces the chosen view exactly once', after.status === label && after.notices.length === 1 && after.notices[0] === label, after)
}

function bar(label, textShown, shortCount = false, closeText = true) {
  const state = read(() => {
    const dialog = document.querySelector('dialog:modal')
    const bar = dialog.querySelector('article > div')
    const items = [...bar.querySelectorAll('button, a')]
    const rects = items.map(node => node.getBoundingClientRect().toJSON())
    const bounds = bar.getBoundingClientRect()
    const count = bar.querySelector('p').lastElementChild
    const name = items[0].getAttribute('aria-label')
    return { widths: rects.map(r => r.width), heights: rects.map(r => r.height),
      order: items.map(node => node.getAttribute('aria-label')), name, text: items[0].innerText.trim(),
      closeText: items.at(-1).innerText.trim(), count: count.textContent.trim(), shortCount: count.firstElementChild.offsetWidth <= 1,
      oneLine: rects.every(r => Math.abs((r.top + r.bottom) / 2 - (rects[0].top + rects[0].bottom) / 2) <= 1),
      fits: rects.every((r, i) => r.left >= Math.max(0, bounds.left) && r.right <= Math.min(innerWidth, bounds.right) &&
        r.top >= bounds.top && r.bottom <= bounds.bottom && (!i || r.left >= rects[i - 1].right)) &&
        count.getBoundingClientRect().right <= rects[0].left &&
        [bar, dialog, document.documentElement].every(node => node.scrollWidth <= node.clientWidth + 1) }
  })
  const controls = tree()
  const names = state.order
  const hasNames = ref(controls, 'button', new RegExp('^' + state.name + '$')) && ref(controls, 'button', /^Close$/)
  check(label + ' shows the specified text and accessible names', hasNames &&
    (textShown ? state.text === state.name : !state.text) && state.shortCount === shortCount &&
    (closeText ? state.closeText === 'Close' : !state.closeText) && /^Project [123] of 3$/.test(state.count), state)
  check(label + ' keeps four unclipped 44px controls on one line', names.length === 4 &&
    /^(Reading|Room) view$/.test(names[0]) && names[1].startsWith('Previous project:') && names[2].startsWith('Next project:') &&
    names[3] === 'Close' && state.oneLine && state.fits &&
    state.widths.every(w => w >= 44) && state.heights.every(h => h >= 44), state)
}

function chooseReadingForVisit() {
  const id = 'copilot'
  const open = shortcut(id)
  check('Reading preference starts from a trusted project shortcut', open.hit, open)
  camera('Reading preference opens beside the monitor', id, 'docked')
  changeView(id, 'docked', 'screen', 'pointer')
  keyControl('button', /^Close$/)
  waitFor(() => !document.querySelector('dialog').open, 'Reading preference survives Close')
}

function sheetFlow(variant, width, height, layout) {
  prepare('', width, height)
  const start = restingHeading(ids[0])
  if (variant === 'screen') chooseReadingForVisit()
  const address = base + '/'
  keyControl('button', /^Look right$/)
  const heading = restingHeading(ids[0])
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
  const layout = variant === 'rail' ? 'docked' : 'screen'
  scenario(variant + ' shortcut, paging and resize complete', () => sheetFlow(variant, 1440, 900, layout))
  scenario(variant + ' monitor, Close and Back complete', () => {
    prepare()
    if (variant === 'screen') chooseReadingForVisit()
    const address = base + '/'
    keyControl('button', /^Look left$/)
    const heading = restingHeading('dissertation')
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
    prepare('#project-typeforge')
    const address = base + '/'
    read(() => { window.__qaSheet = document.querySelector('dialog') })
    assertProject(variant + ' visit starts on a direct link beside the screen', 'typeforge', 'rail', address)
    camera(variant + ' direct link opens beside the monitor', 'typeforge', 'docked')
    if (variant === 'screen') changeView('typeforge', 'docked', 'screen', 'keyboard')
    keyControl('button', /^Close$/)
    waitFor(() => !document.querySelector('dialog').open, 'Direct project dismissed')
    const closed = read(() => ({ address: location.href, focus: document.activeElement.id }))
    check(variant + ' direct-link Close returns to #studio and its project shortcut',
      closed.address === address + '#studio' && closed.focus === 'studio-shortcut-typeforge', closed)
  })
}
scenario('Default stacked rail shortcut and paging complete', () => sheetFlow('rail', 740, 900, 'stacked'))

scenario('Reading and room views retain the top and selected heading', () => {
  prepare()
  shortcut('copilot')
  camera('Toggle starts beside the monitor', 'copilot', 'docked')
  bar('1440px rail', true)
  capture('rail-1440x900')
  changeView('copilot', 'docked', 'screen', 'pointer', 1440, 900, true)
  capture('reading-1440x900')
  changeView('copilot', 'screen', 'docked', 'keyboard')
  viewport(1024, 768)
  camera('Narrow desktop rail', 'copilot', 'docked', 1024, 768)
  bar('1024px rail', false)
  read(() => { document.querySelector('dialog article').lastElementChild.scrollTop = 0 })
  capture('rail-1024x768')
  viewport(800, 1100)
  camera('Upright rail', 'copilot', 'stacked', 800, 1100)
  bar('Upright stacked rail', false)
})

scenario('A fresh project URL opens beside its monitor', () => {
  call('goto', '--url', base + '/work')
  call('goto', '--url', base + '/#project-copilot')
  waitFor(() => document.querySelector('[data-arrival=settled] dialog:modal article[data-sheet=rail]'), 'Fresh project opened in the room')
  read(() => { window.__qaSheet = document.querySelector('dialog') })
  assertProject('Hard navigation to a project', 'copilot', 'rail', base + '/')
  const top = read(() => document.querySelector('#studio canvas').getBoundingClientRect().top)
  check('Hard navigation keeps the room at the viewport origin', Math.abs(top) <= 2, top)
})

function checkProjectRoom(label) {
  waitFor(() => document.querySelector('[data-arrival=settled] dialog:modal article[data-project=copilot]') &&
    document.querySelector('#studio canvas')?.dataset.studioLoopMode, 'Project and room ready')
  const room = read(() => {
    const canvas = document.querySelector('#studio canvas')
    return { top: canvas.getBoundingClientRect().top, mode: canvas.dataset.studioLoopMode,
      drawn: Number(canvas.dataset.studioRenderCount), visible: document.visibilityState }
  })
  check(label, Math.abs(room.top) <= 2 && room.mode !== 'suspended' && room.drawn > 0 &&
    room.visible === 'visible', room)
}

scenario('Opening a project from a scrolled page keeps its room in view', () => {
  prepare()
  read(() => window.scrollTo({ top: 180, behavior: 'instant' }))
  waitFor(() => window.scrollY === 180, 'Partially scrolled room')
  const click = shortcut('copilot')
  check('Project shortcut receives a trusted pointer on a scrolled page', click.hit, click)
  checkProjectRoom('Project shortcut on a scrolled page pins the visible room')
  key('Escape')
  waitFor(() => !document.querySelector('dialog').open, 'Project closed')
  check('Closing the scrolled shortcut restores its document position', read(() => window.scrollY) === 180)

  prepare()
  const contact = pointer('#studio nav[aria-label="Studio sections"] a[href="#contact"]')
  waitFor(() => location.hash === '#contact' && document.querySelector('#studio canvas').getBoundingClientRect().bottom < 0,
    'Contact navigation scrolled the entire room out of view')
  check('The Contact link reaches the section below the room', contact.hit, contact)
  call('goto', '--url', base + '/#project-copilot')
  checkProjectRoom('Project address opened from Contact restores the visible room')
})

scenario('Reduced motion switches the sheet immediately', () => {
  prepare('#project-copilot')
  call('set', 'media', '--reduced-motion', 'reduce')
  try {
    waitFor(() => matchMedia('(prefers-reduced-motion: reduce)').matches, 'Reduced motion is active')
    changeView('copilot', 'docked', 'screen', 'keyboard', 1440, 900, true)
    changeView('copilot', 'screen', 'docked', 'pointer')
  } finally {
    call('set', 'media', '--reduced-motion', 'no-preference')
  }
})

for (const width of [390, 320]) {
  scenario(width + 'px sheet controls complete', () => {
    prepare('', width, 844)
    if (width === 390) {
      check('390px opening words precede the first move', read(() => document.querySelector('[data-intro]').dataset.intro === 'open'))
      capture('opening-390x844')
    }
    shortcut('copilot')
    camera(width + 'px stacked sheet opens', 'copilot', 'stacked', width, 844)
    bar(width + 'px rail', false, true, width === 390)
    capture('rail-' + width + 'x844')
    changeView('copilot', 'stacked', 'screen', 'pointer', width, 844, true)
    bar(width + 'px screen', false, true, width === 390)
    capture('reading-' + width + 'x844')
    changeView('copilot', 'screen', 'stacked', 'keyboard', width, 844)
  })
}

finish('checks.json')
