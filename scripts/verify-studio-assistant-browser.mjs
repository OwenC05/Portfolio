// Private Chrome against a local production build (PowerShell, from the repository root):
// $env:ORCA_BIN='./scripts/studio-browser-chrome.mjs'; $env:STUDIO_BASE='http://127.0.0.1:4335'
// node scripts/verify-studio-assistant-browser.mjs private <evidence-directory>
import { browser, tag, phoneButton } from './studio-browser-helpers.mjs'

const { observations, call, check, read, evaluate, capture, pointer, prepare, waitFor,
  write, key, tabActivate, viewport, scenario, snapshot, ref, finish } = browser('design/studio-refinement/build-v01/ui/browser-smoke')
const tagged = () => pointer(tag)
const askFocused = () => read(() => document.querySelector('dialog:modal')?.dataset.panelVariant === 'assistant' &&
  document.activeElement === document.querySelector('dialog textarea'))

function watchLaunches() {
  const stage = document.querySelector('dialog [data-assistant-result]')
  const launches = window.__studioLaunches = {}
  const observer = new MutationObserver(() => {
    for (const card of stage.querySelectorAll('[data-holo-card]')) {
      if (launches[card.dataset.hitKey] || !card.style.transform) continue
      const rect = card.getBoundingClientRect()
      const { head, tray, tip } = window.__studioView()
      const centre = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
      launches[card.dataset.hitKey] = { head, tray, tip, centre, scale: new DOMMatrix(card.style.transform).a,
        error: Math.hypot(centre.x - tip.x, centre.y - tip.y) }
    }
  })
  observer.observe(stage, { subtree: true, childList: true, attributes: true, attributeFilter: ['style'] })
  window.__stopLaunchTrace = () => observer.disconnect()
}

function threadOrigins() {
  const { head, tray, tip } = window.__studioView()
  const groups = [...document.querySelectorAll('dialog [data-holo-thread]')].map(group => ({
    state: group.dataset.state,
    strokes: [...group.querySelectorAll('path')].map(path => {
      const p = path.getPointAtLength(0).matrixTransform(path.getScreenCTM())
      return { part: path.dataset.part, x: p.x, y: p.y, error: Math.hypot(p.x - tip.x, p.y - tip.y) }
    }),
  }))
  return { head, tray, tip, groups }
}

// Perturb the actual stage palette, then read Chromium's resolved styles on every rank.
// A copied literal that matches today's palette still fails. Restore it before taking evidence.
function paletteResponse() {
  const stage = document.querySelector('dialog [data-assistant-result]')
  const style = getComputedStyle(stage)
  const variables = [...style].filter(name => name.startsWith('--holo-') && CSS.supports('color', style.getPropertyValue(name)))
  const swatch = document.createElement('span')
  swatch.hidden = true
  stage.append(swatch)
  const tokens = () => Object.fromEntries(['--holo-card-fill', '--holo-text', '--holo-core'].map(name => {
    swatch.style.color = 'var(' + name + ')'
    return [name, getComputedStyle(swatch).color]
  }))
  const take = () => [...stage.querySelectorAll('[data-holo-card]')].map((card, i) => {
    const paint = getComputedStyle(card)
    const thread = stage.querySelector('[data-holo-thread="' + i + '"]')
    const part = name => getComputedStyle(thread.querySelector('[data-part="' + name + '"]'))
    return { fill: paint.backgroundColor, text: paint.color, border: paint.borderTopColor, shadow: paint.boxShadow,
      highlight: paint.backgroundImage, scanlines: getComputedStyle(card, '::before').backgroundImage,
      shimmer: getComputedStyle(card, '::after').backgroundImage, core: part('core').stroke,
      glow: part('glow').stroke, flow: part('flow').stroke, spark: part('spark').fill, halo: part('spark').filter }
  })
  const before = take()
  const originalTokens = tokens()
  const saved = stage.style.cssText
  try {
    for (const [i, name] of variables.entries()) stage.style.setProperty(name, 'hsl(' + (110 + 31 * i) + 'deg 70% 45%)')
    return { variables, before, changed: take(), originalTokens, changedTokens: tokens() }
  } finally {
    stage.style.cssText = saved
    swatch.remove()
  }
}

scenario('Desktop source search and responsive layout complete', () => {
  prepare()
  const baseline = evaluate(`JSON.stringify({url:location.href,canvas:document.querySelector('canvas')?.dataset,dialogs:document.querySelectorAll('dialog').length,viewport:[innerWidth,innerHeight],overflow:document.documentElement.scrollWidth>innerWidth})`)
  check('Studio has one canvas and one native dialog', new URL(baseline.url).pathname === '/' && baseline.canvas && baseline.dialogs === 1 && read(() => document.querySelectorAll('canvas').length === 1))
  check('Desktop has no horizontal overflow', !baseline.overflow)
  check('Desktop offers the visible robot tag and hides the phone button', read(([robot, phone]) =>
    document.querySelector(robot).offsetWidth > 0 && !document.querySelector(robot).inert &&
    document.querySelector(phone).getClientRects().length === 0, [tag, phoneButton]))
  write(`baseline.json`, baseline)
  capture('desktop-closed')
  evaluate(`window.__studioQARealFetch=window.fetch; window.__studioQAFetchCount=0; window.__studioQATrace=[]; window.fetch=async(...args)=>{if(String(args[0])==='/api/assistant')window.__studioQAFetchCount++;const response=await window.__studioQARealFetch(...args); if(String(args[0])==='/api/assistant') response.clone().text().then(text=>window.__studioQATrace=text.trim().split('\\n').filter(Boolean).map(JSON.parse)); return response;}; JSON.stringify(true)`)
  const click = tagged()
  check('Trusted desktop pointer hits the visible robot tag', click.hit, click)
  write('pointer-calibration.json', click)
  const opening = evaluate(`JSON.stringify({open:document.querySelector('dialog').open,variant:document.querySelector('dialog').dataset.panelVariant,focus:document.activeElement===document.querySelector('dialog textarea'),url:location.href})`)
  check('Ask opens the assistant overlay and focuses the question field', opening.open && opening.variant === 'assistant' && opening.focus)
  check('Ask does not add a URL or history fragment', opening.url === baseline.url)
  capture('desktop-open')
  // This CLI action does not return refs on every host; obtain current controls.
  waitFor(() => document.querySelector('dialog [data-holo-mode=orbit][data-holo-placed=true]'), 'Robot and Ask stage in orbit')
  read(watchLaunches)
  let tree = snapshot()
  call('fill', '--element', ref(tree, 'textbox', /question/i), '--value', 'What has Owen worked on at LexisNexis?')
  call('keypress', '--key', 'Control+Enter')
  call('wait', '--text', 'Finished in')
  waitFor(() => window.__studioQATrace?.at(-1)?.type === 'done', 'Complete response trace')
  const sources = evaluate(`JSON.stringify({trace:window.__studioQATrace,status:document.querySelector('dialog [role=status]')?.textContent,cards:[...document.querySelectorAll('dialog li[data-holo-card]')].map(card=>({key:card.dataset.hitKey,run:card.dataset.runId,text:card.textContent,label:card.querySelector('button[data-hit-key]')?.getAttribute('aria-label')})),faces:document.querySelectorAll('dialog button[data-hit-key]').length,canvas:document.querySelector('canvas')?.dataset,focus:document.activeElement.tagName})`)
  const hits = sources.trace.find((event) => event.type === 'retrieval')?.hits
  check('Real same-origin source-only request completes', hits && sources.trace.at(-1)?.type === 'done' && !sources.trace.some((event) => event.type === 'generation'))
  check('Glass cards, card buttons and scene rank frames have the same real count', sources.cards.length === hits.length && sources.faces === hits.length && Number(sources.canvas.assistantCardCount) === hits.length)
  check('Scene rank frames and glass cards use the same current run', sources.cards.every((card) => card.run === sources.canvas.assistantRunId))
  check('Every card is labelled by its rank, title and section and holds its full passage', hits.every((hit, index) => sources.cards[index].label === `Source ${index + 1} of ${hits.length}: ${hit.heading && hit.heading.trim() && hit.heading.trim() !== hit.title ? `${hit.title}, ${hit.heading.trim()}` : hit.title}` && sources.cards[index].text.includes(hit.text)))
  write(`real-sources.json`, sources)
  capture('desktop-sources')
  observations.launches = read(() => { window.__stopLaunchTrace(); return window.__studioLaunches })
  check('Every card first appears at the projected body tip at one fifth scale', hits.length > 0 &&
    hits.every((_, i) => {
      const launch = observations.launches[sources.cards[i].key]
      return launch && Math.abs(launch.scale - 0.2) < 0.001 && launch.error <= 2
    }), observations.launches)
  waitFor(() => [...document.querySelectorAll('dialog [data-holo-thread]')].every(g => g.dataset.state === 'on'), 'All four light threads drawn')
  observations.threads = read(threadOrigins)
  check('Glow, core and flow of every thread start at the projected body tip',
    observations.threads.groups.length === hits.length && observations.threads.groups.every(g =>
      g.strokes.length === 3 && g.strokes.every(p => p.error <= 2)), observations.threads)
  const palette = observations.palette = read(paletteResponse)
  for (const [name, parts] of Object.entries({
    'Card accents': ['border', 'shadow', 'highlight', 'scanlines', 'shimmer'],
    'Thread glow, flow and spark': ['glow', 'flow', 'spark', 'halo'],
  })) {
    const fixed = parts.filter(part => !palette.before.every((row, i) => row[part] === 'none' || row[part] !== palette.changed[i][part]))
    check('Every rank uses stylesheet colour properties for ' + name.toLowerCase(),
      palette.variables.length > 0 && palette.before.length === hits.length && !fixed.length, { fixed })
  }
  for (const [part, token] of Object.entries({ fill: '--holo-card-fill', text: '--holo-text', core: '--holo-core' })) {
    check('Every rank takes ' + part + ' from ' + token, palette.variables.includes(token) &&
      palette.originalTokens[token] !== palette.changedTokens[token] && palette.before.every((row, i) =>
        row[part] === palette.originalTokens[token] && palette.changed[i][part] === palette.changedTokens[token]))
  }
  // The stage springs cards into place; give it time to settle before measuring.
  const settle = () => evaluate(`new Promise(resolve=>setTimeout(()=>resolve(JSON.stringify(true)),1500))`)
  evaluate(`document.querySelector('dialog button[data-hit-key]').focus();JSON.stringify(true)`)
  call('keypress', '--key', 'Enter')
  settle()
  const passage = evaluate(`(()=>{const face=document.querySelector('dialog button[data-hit-key]');const region=document.querySelector('dialog [role=region]');const link=region?.querySelector('a');return JSON.stringify({expanded:face.getAttribute('aria-expanded'),controls:face.getAttribute('aria-controls')===region?.id,focus:document.activeElement===face,text:region?.textContent,href:link?.getAttribute('href'),rect:region?.closest('li').getBoundingClientRect().toJSON(),viewport:[innerWidth,innerHeight]})})()`)
  check('Enter expands the first card in place with its passage and source link', passage.expanded === 'true' && passage.controls && passage.focus && passage.text.includes(hits[0].text) && passage.href === hits[0].href)
  check('The expanded passage stays inside the viewport', passage.rect.x>=-1 && passage.rect.right<=1441 && passage.rect.top>=-1 && passage.rect.bottom<=901)
  const expandedPaint = observations.expandedPalette = read(paletteResponse)
  const fixedPaint = ['fill', 'border', 'shadow', 'highlight'].filter(part =>
    expandedPaint.before[0][part] !== 'none' && expandedPaint.before[0][part] === expandedPaint.changed[0][part])
  check('The expanded card surface follows the palette', !fixedPaint.length, { fixed: fixedPaint })
  check('Dimmed card borders follow the palette', expandedPaint.before.slice(1).every((row, i) =>
    row.border !== expandedPaint.changed[i + 1].border))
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
    write(`mobile-${width}.json`, layout)
    capture(`mobile-${width}-sources`)
  }
  tree = snapshot()
  const question = ref(tree, 'textbox', /question/i)
  call('fill', '--element', question, '--value', 'An edited question about project evidence. '.repeat(15).slice(0,600))
  const edited = evaluate(`(()=>{const field=document.querySelector('dialog textarea');const asked=[...document.querySelectorAll('dialog [data-holo-chat] p, dialog [data-holo-chat] div')].find(node=>/^You asked:/.test(node.textContent.trim()));return JSON.stringify({draft:field.value,scrollHeight:field.scrollHeight,clientHeight:field.clientHeight,asked:asked?.textContent,requests:window.__studioQAFetchCount,cards:document.querySelectorAll('dialog [data-holo-card]').length,run:document.querySelector('canvas').dataset.assistantRunId,focus:document.activeElement===field,overflow:document.documentElement.scrollWidth>innerWidth})})()`)
  check('Edited long phone draft scrolls in the field and keeps the asked question and current results without submitting', edited.draft.length===600 && edited.scrollHeight>edited.clientHeight && edited.asked?.includes('What has Owen worked on at LexisNexis?') && edited.requests===1 && edited.cards===hits.length && edited.run===sources.canvas.assistantRunId && edited.focus && !edited.overflow)
  write(`mobile-edited-draft.json`, edited)
  capture('mobile-320-edited-draft')
  call('fill', '--element', question, '--value', '  What has Owen worked on at LexisNexis?  ')
  check('Draft edits never submit on their own', evaluate(`JSON.stringify(window.__studioQAFetchCount===1&&document.querySelectorAll('dialog [data-holo-card]').length===${hits.length})`))
  call('fill', '--element', question, '--value', 'What has Owen worked on at LexisNexis?')
  call('viewport', '--width', '1440', '--height', '900', '--scale', '1')
  call('keypress', '--key', 'Escape')
  const closed = evaluate(`JSON.stringify({open:document.querySelector('dialog').open,focus:document.activeElement===document.querySelector('${tag}'),url:location.href,cards:document.querySelector('canvas')?.dataset.assistantCardCount})`)
  check('Desktop Escape closes Ask and returns focus to the original robot tag', !closed.open && closed.focus, closed)
  check('Closing clears rendered cards and preserves the URL', closed.cards === '0' && closed.url === baseline.url)
  const repeat = tagged()
  check('Second trusted pointer activation reaches the robot tag', repeat.hit, repeat)
  const reopened = evaluate(`JSON.stringify({draft:document.querySelector('dialog textarea')?.value,cards:document.querySelectorAll('dialog [data-holo-card]').length,focus:document.activeElement===document.querySelector('dialog textarea')})`)
  check('Reopening retains the draft with no previous result and focuses the field', reopened.draft === 'What has Owen worked on at LexisNexis?' && reopened.cards === 0 && reopened.focus)
  call('keypress', '--key', 'Escape')
  read(() => { window.fetch = window.__studioQARealFetch })
})

for (const width of [390, 320]) {
  scenario(width + 'px phone entries complete', () => {
    prepare('', width, 844)
    viewport(width, 844, true)
    waitFor(() => document.querySelector('canvas')?.dataset.studioLoopMode === 'on-demand', 'Phone resting view')
    const entry = read(selector => {
      const button = document.querySelector(selector)
      const parent = button.closest('[data-projects-open]')
      const box = parent.getBoundingClientRect()
      const css = getComputedStyle(parent)
      return { rect: button.getBoundingClientRect().toJSON(), viewport: [innerWidth, innerHeight],
        left: box.left + parseFloat(css.paddingLeft), right: box.right - parseFloat(css.paddingRight),
        offscreen: !document.querySelector('#studio').hasAttribute('data-robot-in-view'),
        overflow: document.documentElement.scrollWidth > innerWidth }
    }, phoneButton)
    check(width + 'px closed Studio shows a full-width 44px Ask button with the robot out of view',
      entry.offscreen && !entry.overflow && entry.viewport[0] === width && entry.rect.height >= 44 &&
      entry.rect.top >= 0 && entry.rect.bottom <= 844 && Math.abs(entry.rect.left - entry.left) <= 1 &&
      Math.abs(entry.rect.right - entry.right) <= 1, entry)
    write('mobile-' + width + '-closed.json', entry)
    capture('mobile-' + width + '-closed')
    for (const via of ['pointer', 'keyboard']) {
      const action = via === 'pointer' ? pointer(phoneButton) :
        { hit: tabActivate(phoneButton, 'button[aria-controls=studio-projects]') }
      check(width + 'px phone ' + via + ' opens Ask and focuses the question',
        action.hit && askFocused(), action)
      waitFor(() => {
        const { head, tray, host } = window.__studioView()
        return [head, tray].every(point => point.x >= host.left && point.x <= host.right &&
          point.y >= host.top && point.y <= host.bottom)
      }, 'Phone Ask has brought the robot into view before Escape')
      key('Escape')
      // The camera returns from Ask to its resting view before the dock can be used again.
      waitFor(() => document.querySelector('canvas')?.dataset.studioLoopMode === 'on-demand', 'Phone returned to rest')
      const focus = read(selector => ({ returned: document.activeElement === document.querySelector(selector),
        active: document.activeElement.outerHTML.slice(0, 160), open: document.querySelector('dialog').open }), phoneButton)
      check(width + 'px Escape returns to the phone ' + via + ' opener', !focus.open && focus.returned, focus)
    }
    const inShot = () => read(() => {
      const { host, head, tray } = window.__studioView()
      return [head, tray].every(p => p.x >= host.left && p.x <= host.right && p.y >= host.top && p.y <= host.bottom)
    })
    call('focus', '--element', ref(snapshot(), 'button', /^Look right$/))
    for (let n = 0; n < 12 && !inShot(); n++) key('Enter')
    check(width + 'px looking towards the robot replaces the dock button with its tag', inShot() &&
      read(([robot, phone]) => !document.querySelector('dialog').open && !document.querySelector(robot).hidden &&
        document.querySelector(robot).offsetWidth > 0 && document.querySelector(phone).getClientRects().length === 0,
      [tag, phoneButton]))
  })
}
finish('smoke-checks.json')
