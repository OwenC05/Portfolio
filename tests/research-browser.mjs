// node tests/research-browser.mjs <evidence-directory> [approved-mock.html]
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import sharp from 'sharp'
import { connect, evaluate, navigate, newPage, waitFor } from '../design/studio-refinement/build-v01/render/method/studio-cdp.mjs'

const base = process.env.STUDIO_BASE ?? 'http://127.0.0.1:4368'
const port = Number(process.env.STUDIO_INSPECT_DEBUG_PORT ?? 9375)
const output = resolve(process.argv[2])
const mock = process.argv[3] && pathToFileURL(resolve(process.argv[3])).href
const names = ['Latest', 'The question', 'The plan', 'The practice run']
const papers = JSON.parse(readFileSync(new URL('../lib/research/papers.json', import.meta.url), 'utf8'))
const results = { checks: [], viewports: {}, cards: {} }
function check(label, ok) {
  assert.ok(ok, label)
  results.checks.push(label)
  console.log('PASS  ' + label)
}
async function capture(page, file, clip) {
  await page.s('Page.bringToFront')
  const { data } = await page.s('Page.captureScreenshot', {
    format: 'png', captureBeyondViewport: Boolean(clip), ...(clip && { clip }),
  })
  await sharp(Buffer.from(data, 'base64')).webp({ quality: 85 }).toFile(join(output, file + '.webp'))
}
async function press(page, key, code, keyCode) {
  const event = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode }
  const text = key === 'Enter' ? '\r' : key === ' ' ? ' ' : ''
  await page.s('Input.dispatchKeyEvent', text
    ? { type: 'keyDown', text, unmodifiedText: text, ...event }
    : { type: 'rawKeyDown', ...event })
  await page.s('Input.dispatchKeyEvent', { type: 'keyUp', ...event })
}

// Compare the authored words and the marks independently of CSS module names and JSX whitespace.
function copyAndCharts() {
  const main = document.querySelector('main').cloneNode(true)
  main.querySelector('#budget-prediction')?.remove()
  const rows = [...document.querySelectorAll('#dissertation-practice [aria-hidden=true]')].filter(row => row.querySelector('i'))
  const bars = rows.map(row => [...row.children].map(mark => {
    const colour = getComputedStyle(mark).backgroundColor
    return colour === 'rgb(48, 37, 30)' ? '1' : '0'
  }).join(''))
  const lanes = document.querySelector('#budget-caption').previousElementSibling
  const chart = rows[0].parentElement.parentElement
  function box(el, origin) {
    const r = el.getBoundingClientRect(), start = origin.getBoundingClientRect()
    return [r.x - start.x, r.y - start.y, r.width, r.height]
  }
  const layout = [
    ...[...lanes.children].slice(1).flatMap(strip => [...strip.lastElementChild.children].map(el => box(el, lanes))),
    ...rows.flatMap(row => [row.previousElementSibling, row, row.nextElementSibling].map(el => box(el, chart))),
  ].flat()
  return { words: main.textContent.replace(/\s/g, ''), bars, layout }
}

async function checkPage(cdp, w, h) {
  const page = await newPage(cdp, { width: w, height: h, dpr: 1, reducedMotion: true })
  const size = w + 'x' + h
  try {
    let approved
    if (mock) {
      await navigate(page, mock)
      await waitFor(page, "document.querySelectorAll('details.note').length === 16")
      approved = await evaluate(page, '(' + copyAndCharts + ')()')
    }
    await navigate(page, base + '/work/dissertation')
    await waitFor(page, "location.pathname === '/research' && !!document.querySelector('#dissertation-reading')")
    check(size + ' legacy URL lands on the research page', true)
    const actual = await evaluate(page, '(' + copyAndCharts + ')()')
    if (approved) {
      assert.equal(actual.words, approved.words, size + ' authored words')
      check(size + ' approved copy across the page and all 16 notes', true)
      check(size + ' figure blocks, chart marks, labels and counts match the mock geometry',
        actual.layout.length === approved.layout.length && actual.layout.every((value, i) => Math.abs(value - approved.layout[i]) <= 1))
    }
    const expected = ['1111110011100011', '0000000000000010', '1'.repeat(8) + '0'.repeat(35)]
    check(size + ' chart marks match the approved patterns', actual.bars.join() === expected.join() && (!approved || approved.bars.join() === actual.bars.join()))
    const layout = await evaluate(page, `(() => {
      const strips = [...document.querySelectorAll('#budget-title + span + div > div')].slice(1)
      const lane = strips[0].lastElementChild, [first, second, , last, edge, label, past] = lane.children
      const box = el => {const r = el.getBoundingClientRect(); return {x:r.x,y:r.y,w:r.width,h:r.height,bottom:r.bottom}}
      const chartRows = [...document.querySelectorAll('#dissertation-practice [aria-hidden=true]')].filter(row=>row.querySelector('i'))
      const notes = [...document.querySelectorAll('#dissertation-reading details')]
      return {
        width: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth,
        first: box(first), second: box(second), last: box(last), edge: box(edge), past: box(past),
        outLabel: getComputedStyle(label).display !== 'none', endText: label.textContent,
        counts: chartRows.map(row => row.nextElementSibling.textContent),
        marksBelow: chartRows.map(row => box(row).y >= box(row.previousElementSibling).bottom),
        notes: notes.length, urls: [...document.querySelectorAll('#dissertation-reading li > a')].map(a=>a.href),
        title: document.title, description: document.querySelector('meta[name=description]').content,
        nav: [...document.querySelectorAll('main nav a')].map(a=>a.getAttribute('href')),
        updated: document.querySelector('main time').textContent,
      }
    })()`)
    results.viewports[size] = layout
    check(size + ' full viewport width and no sideways overflow', layout.width === w && layout.scroll === w)
    check(size + ' budget line, left-out blocks and label follow the viewport',
      layout.first.y === layout.second.y && (w <= 640
        ? layout.edge.y >= layout.last.bottom && layout.past.y > layout.edge.y && layout.outLabel && layout.endText === 'Left out'
        : layout.past.y === layout.first.y && layout.past.x > layout.edge.x && !layout.outLabel))
    check(size + ' three chart counts have the matching row layout',
      layout.counts.join('/') === '11 of 16/1 of 16/8 of 43' && layout.marksBelow.every(below => below === (w <= 640)))
    check(size + ' title, description, date, navigation and paper destinations',
      layout.title === 'Research | Owen Cheung' && layout.description === 'A retrieval system can hand a language model only so much text.' &&
      layout.updated === '1 Dec 2026' && layout.nav.join(' ') === '/ /work /writing /ask' && layout.notes === 16 &&
      layout.urls.join('\n') === papers.map(p => p.url).join('\n'))
    if (w === 1440 || w === 390) await capture(page, size + '-opening')
    await evaluate(page, "document.querySelector('#dissertation-reading li > a').focus()")
    await press(page, 'Tab', 'Tab', 9)
    const focused = await evaluate(page, `(() => {
      const el = document.activeElement, css = getComputedStyle(el)
      return el.tagName === 'SUMMARY' && el.matches(':focus-visible') && css.outlineStyle !== 'none' && parseFloat(css.outlineWidth) >= 2
    })()`)
    check(size + ' keyboard focus is visible on the note summary', focused)
    for (const [key, code, keyCode] of [['Enter', 'Enter', 13], [' ', 'Space', 32]]) {
      for (const open of [true, false]) {
        await press(page, key, code, keyCode)
        await waitFor(page, `document.activeElement.parentElement.open === ${open}`)
        check(size + ' ' + code + (open ? ' opens' : ' closes') + ' the note', true)
      }
    }
    if (w === 390) {
      await evaluate(page, "document.activeElement.blur(); document.getElementById('dissertation-reading').scrollIntoView({behavior:'instant'})")
      await capture(page, size + '-papers')
    }
    if (w === 1440) {
      await evaluate(page, `document.activeElement.blur(); for(const item of document.querySelectorAll('#dissertation-reading li')) {
        if (['Lewis et al.','Dong et al.'].includes(item.querySelector(':scope > strong')?.textContent)) item.querySelector('details').open=true
      } window.scrollTo({top:0,behavior:'instant'})`)
      check(size + ' Lewis and Dong notes open together', await evaluate(page, "document.querySelectorAll('#dissertation-reading details[open]').length===2"))
      const { cssContentSize } = await page.s('Page.getLayoutMetrics')
      assert.equal(cssContentSize.width, w)
      await capture(page, size + '-two-notes-full', { ...cssContentSize, scale: 1 })
    }
    await evaluate(page, "document.querySelectorAll('details').forEach(d=>{d.open=true})")
    check(size + ' expanded reading notes stay within the page', await evaluate(page, 'document.documentElement.scrollWidth === document.documentElement.clientWidth'))
  } finally {
    await page.close()
  }
}

// Observe the words painted on the real offscreen card layers, then their composition on the monitor.
function observeCards() {
  const cards = new Map(), layers = new WeakMap()
  const fillText = CanvasRenderingContext2D.prototype.fillText
  CanvasRenderingContext2D.prototype.fillText = function(value, x, y, ...rest) {
    if (this.canvas.width === 708 && this.canvas.height === 290) {
      let card = layers.get(this.canvas)
      if (!card) {
        card = { title: value, words: [], left: Infinity, right: 0, top: Infinity, bottom: 0 }
        layers.set(this.canvas, card)
        cards.set(value, card)
      }
      const m = this.measureText(value)
      card.words.push(value)
      card.left = Math.min(card.left, x - m.actualBoundingBoxLeft)
      card.right = Math.max(card.right, x + m.actualBoundingBoxRight)
      card.top = Math.min(card.top, y - m.actualBoundingBoxAscent)
      card.bottom = Math.max(card.bottom, y + m.actualBoundingBoxDescent)
    }
    return fillText.call(this, value, x, y, ...rest)
  }
  let showing, mesh, camera
  const blit = CanvasRenderingContext2D.prototype.drawImage
  CanvasRenderingContext2D.prototype.drawImage = function(source, ...args) {
    if (this.canvas.width === 768 && this.canvas.height === 432 && layers.has(source))
      showing = this.globalAlpha === 1 ? layers.get(source).title : null
    return blit.call(this, source, ...args)
  }
  const three = window.__THREE_DEVTOOLS__ = new EventTarget()
  three.addEventListener('observe', ({ detail }) => {
    if (!detail.isScene) return
    const previous = detail.onBeforeRender
    detail.onBeforeRender = function(renderer, scene, cam, ...args) {
      if (cam.isPerspectiveCamera) {
        const target = scene.getObjectByName('studio monitor')?.children.find(c => c.material?.map?.isCanvasTexture)
        if (target) { mesh = target; camera = cam }
      }
      return previous.call(this, renderer, scene, cam, ...args)
    }
  })
  window.researchFace = () => {
    if (!camera || !mesh) return null
    const rect = document.querySelector('#studio canvas').getBoundingClientRect()
    const point = (x,y) => {
      const v = mesh.position.clone().set(x,y,0).applyMatrix4(mesh.matrixWorld).project(camera)
      return { x:rect.x + (1+v.x)*rect.width/2, y:rect.y + (1-v.y)*rect.height/2 }
    }
    const corners = [point(-.5,.5),point(.5,.5),point(-.5,-.5),point(.5,-.5)]
    return { cards: Object.fromEntries(cards), showing, centre: point(0,0), corners }
  }
}

async function checkStudio(cdp) {
  const page = await newPage(cdp, { width: 1440, height: 900, dpr: 2, probe: '(' + observeCards + ')()' })
  try {
    await navigate(page, base + '/')
    await waitFor(page, "researchFace()?.showing && !!document.querySelector('[data-arrival=settled]')")
    for (const [index, name] of names.entries()) {
      await waitFor(page, 'researchFace()?.showing === ' + JSON.stringify(name))
      const { cards, corners } = await evaluate(page, 'researchFace()')
      const x = Math.floor(Math.min(...corners.map(p => p.x))) - 14
      const y = Math.floor(Math.min(...corners.map(p => p.y))) - 14
      const width = Math.ceil(Math.max(...corners.map(p => p.x))) - x + 14
      const height = Math.ceil(Math.max(...corners.map(p => p.y))) - y + 14
      await capture(page, 'raised-' + (index + 1) + '-' + name.toLowerCase().replaceAll(' ', '-'), { x, y, width, height, scale: 1 })
      const c = cards[name]
      results.cards[name] = c
      check(name + ' paints fully inside its 708 by 290 card layer', c.left >= 0 && c.top >= 0 && c.right <= 708 && c.bottom <= 290)
    }
    const target = await evaluate(page, 'researchFace().centre')
    await page.s('Input.dispatchMouseEvent', { type: 'mouseMoved', ...target })
    await page.s('Input.dispatchMouseEvent', { type: 'mousePressed', button: 'left', clickCount: 1, ...target })
    await page.s('Input.dispatchMouseEvent', { type: 'mouseReleased', button: 'left', clickCount: 1, ...target })
    await waitFor(page, "location.pathname === '/research' && !!document.querySelector('#dissertation-question')")
    check('selecting the raised monitor opens the research page', true)
  } finally {
    await page.close()
  }
}

await mkdir(output, { recursive: true })
const endpoint = 'http://127.0.0.1:' + port + '/json/version'
assert.equal(await fetch(endpoint).then(() => true, () => false), false, 'Assigned Chrome port is occupied')
const chrome = process.env.STUDIO_CHROME_BIN || [
  join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome',
].find(existsSync)
assert.ok(chrome, 'Set STUDIO_CHROME_BIN to the Chrome executable')
const profile = await mkdtemp(join(tmpdir(), 'portfolio-research-chrome-'))
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port='+port, '--user-data-dir='+profile,
  '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', 'about:blank'],
{ windowsHide: true, shell: false, stdio: 'ignore' })
const exited = new Promise(done => { browser.once('exit', done); browser.once('error', done) })
let cdp
try {
  let version
  for (let i=0; i<100 && !version; i++) {
    version = await fetch(endpoint).then(r => r.json(), () => null)
    if (!version) await sleep(120)
  }
  assert.ok(version?.webSocketDebuggerUrl, 'Private Chrome did not start')
  cdp = await connect(version.webSocketDebuggerUrl)
  const html = await (await fetch(base + '/research')).text()
  check('the complete reading list and disclosures arrive in server-rendered HTML',
    (html.match(/<details\b/g) || []).length === 17 && papers.every(p => html.includes(p.url)))
  const redirect = await fetch(base + '/work/dissertation', { redirect: 'manual' })
  check('permanent HTTP redirect to the research page', redirect.status === 308 && new URL(redirect.headers.get('location'), base).pathname === '/research')
  for (const [w,h] of [[1440,900],[1024,768],[390,844],[320,568]]) await checkPage(cdp,w,h)
  await checkStudio(cdp)
} finally {
  if (cdp) { await cdp.send('Browser.close').catch(() => {}); cdp.close() } else browser.kill()
  await Promise.race([exited, sleep(3000)])
  if (browser.exitCode === null) { browser.kill(); await exited }
  assert.equal(dirname(resolve(profile)), resolve(tmpdir()))
  assert.ok(basename(profile).startsWith('portfolio-research-chrome-'))
  await rm(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 })
  await writeFile(join(output, 'verification.json'), JSON.stringify(results, null, 2)+'\n')
}
console.log(results.checks.length + ' research browser checks passed')
