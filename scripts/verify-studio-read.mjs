// Run against the local production build, from the repository root:
// $env:ORCA_BIN='./scripts/studio-browser-chrome.mjs'; $env:STUDIO_BASE='http://127.0.0.1:4350'
// node scripts/verify-studio-read.mjs private [evidence-directory]
import assert from 'node:assert/strict'
import { join } from 'node:path'
import sharp from 'sharp'
import { browser, tag } from './studio-browser-helpers.mjs'

process.env.STUDIO_BASE ??= 'http://127.0.0.1:4350'
const { base, call, check, evaluate, finish, observations, output, read, settle, viewport, waitFor } =
  browser('design/assistant/direction-round3/r3-read')
const sizes = [
  [1920, 1080], [2560, 1440], [1440, 900], [1366, 768], [1280, 720], [1024, 768],
  [390, 844], [360, 800], [414, 896], [430, 932],
]

// As in the written-layout verifier, use the camera that actually drew the room.
// Keep the reference to the whole scene: a side screen may be outside the phone frustum.
function observeScreens() {
  const devtools = window.__THREE_DEVTOOLS__ ??= new EventTarget()
  devtools.addEventListener('observe', ({ detail: scene }) => {
    if (!scene.isScene) return
    const before = scene.onBeforeRender
    scene.onBeforeRender = function (renderer, world, camera, ...rest) {
      if (camera.isPerspectiveCamera && !window.__readScreenBoxes && world.getObjectByName('studio monitor')) {
        window.__readScreenBoxes = () => {
          const host = renderer.domElement.getBoundingClientRect()
          return Object.fromEntries(['copilot', 'dissertation', 'studio', 'typeforge'].map(id => {
            const group = world.getObjectByName(id + ' monitor')
            const face = group.children.find(mesh => mesh.geometry?.type === 'PlaneGeometry' && mesh.material.map)
            if (!face) throw Error('Missing textured screen in ' + group.name)
            const point = face.position.clone()
            const vertices = face.geometry.getAttribute('position')
            const xs = [], ys = []
            for (let i = 0; i < vertices.count; i++) {
              point.fromBufferAttribute(vertices, i).applyMatrix4(face.matrixWorld).project(camera)
              xs.push(host.left + (1 + point.x) * host.width / 2)
              ys.push(host.top + (1 - point.y) * host.height / 2)
            }
            return [id, { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) }]
          }))
        }
      }
      return before.call(this, renderer, world, camera, ...rest)
    }
  })
}

function measureHeader(tagSelector) {
  const header = document.querySelector('#studio > header')
  const heading = header.querySelector('h1')
  const list = header.querySelector('dl')
  const [role, lede] = header.querySelectorAll('p')
  const roleVisible = role.checkVisibility({ visibilityProperty: true })
  const ledeVisible = lede.checkVisibility({ visibilityProperty: true })
  const rows = [...list.children].map(row => {
    const [term, description] = row.children
    const line = row.getBoundingClientRect()
    // Keep the full line height, but exclude the empty end of a short value's grid track.
    const range = document.createRange()
    range.selectNodeContents(description)
    const ink = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0)
    if (!ink.length) throw Error('No visible value for ' + term.innerText)
    return { label: term.innerText, text: description.innerText,
      left: line.left, right: Math.max(...ink.map(rect => rect.right)), top: line.top, bottom: line.bottom }
  })
  const button = document.querySelector(tagSelector)
  const tagVisible = button.getClientRects().length > 0
  const screenBoxes = window.__readScreenBoxes()
  const obstacles = Object.entries(screenBoxes)
  const tagBox = button.getBoundingClientRect().toJSON()
  if (tagVisible) obstacles.push(['tag', tagBox])
  const gap = (a, b) => Math.hypot(Math.max(0, a.left - b.right, b.left - a.right),
    Math.max(0, a.top - b.bottom, b.top - a.bottom))
  const gaps = rows.flatMap(row => obstacles.map(([name, box]) => ({ row: row.label, obstacle: name, px: gap(row, box) })))
  const term = list.querySelector('dt'), value = list.querySelector('dd')
  const termStyle = getComputedStyle(term), valueStyle = getComputedStyle(value)
  const shade = getComputedStyle(header, '::before')
  const shadeBottom = header.getBoundingClientRect().top + parseFloat(shade.top) + parseFloat(shade.height)
  return { viewport: [innerWidth, innerHeight], roleVisible, ledeVisible, rows, shadeBottom, screenBoxes, tagBox, tagVisible,
    robotInView: document.querySelector('#studio canvas').dataset.studioRobotInView === 'true',
    gaps, labelColumn: term.getBoundingClientRect().width, label: parseFloat(termStyle.fontSize),
    value: parseFloat(valueStyle.fontSize), line: parseFloat(valueStyle.lineHeight),
    nameFont: getComputedStyle(heading).fontFamily,
    labelFont: termStyle.fontFamily, labelWeight: termStyle.fontWeight, valueWeight: valueStyle.fontWeight,
    labelColour: termStyle.color, valueColour: valueStyle.color,
    rowGap: rows[1].top - rows[0].bottom, topGap: rows[0].top - (ledeVisible ? lede : heading).getBoundingClientRect().bottom }
}

for (const [width, height] of sizes) {
  const name = width + 'x' + height
  const phone = width < 768
  try {
    viewport(width, height, phone)
    call('goto', '--url', base + '/work')
    waitFor(() => window.next?.router?.push, 'Studio navigation ready')
    read(observeScreens)
    read(() => { window.next.router.push('/') })
    settle()
    waitFor(() => window.__readScreenBoxes && document.querySelector('#studio canvas')?.dataset.assistantCardCount !== undefined,
      'The live room, camera and robot are ready')
    waitFor(() => getComputedStyle(document.querySelector('#studio [data-projects-open]')).opacity === '1',
      'The room controls have finished fading in')
    evaluate('document.fonts.ready.then(() => true)')
    const layout = read(measureHeader, tag)
    observations[name] = layout
    assert.deepEqual(layout.viewport, [width, height])
    const shot = await sharp(call('screenshot').path).webp({ quality: 86 }).toFile(join(output, name + '.webp'))
    assert.deepEqual([shot.width, shot.height], [width, height])

    const expected = [
      ['Now', 'AI engineer at LexisNexis Risk Solutions'],
      ['Before', phone ? 'Data scientist there, 2025 to 2026' : 'Data scientist there, 2025 to 2026, on fraud models'],
      ['Study', 'Computer Science and AI at Bath, final year'],
    ]
    assert.deepEqual(layout.rows.map(row => [row.label, row.text]), expected)
    assert.equal(layout.roleVisible, !phone)
    assert.equal(layout.ledeVisible, !phone)
    assert.equal(layout.tagVisible, layout.robotInView)
    assert.ok(layout.rows.every(row => row.left >= 0 && row.right <= width && row.top >= 0 && row.bottom <= height))
    check(name + ' shows the room copy and the correct tag state', true)
    if (width === 1440 || phone) {
      const actual = [layout.labelColumn, layout.label, layout.value, layout.line, layout.rowGap, layout.topGap]
      const target = phone ? [54, 12.5, 14, 19, 2, 8] : [56, 13.6, 15.2, 21, 2, 11]
      const typeMatches = layout.nameFont.includes('Besley') && layout.labelFont.includes('Hanken') &&
        layout.labelWeight === '600' && layout.valueWeight === '400' &&
        layout.labelColour === 'rgba(246, 236, 217, 0.58)' && layout.valueColour === 'rgb(246, 236, 217)'
      check(name + ' matches the reference type and spacing', typeMatches && actual.every((n, i) => Math.abs(n - target[i]) <= 0.1),
        { actual, nameFont: layout.nameFont, labelFont: layout.labelFont, labelColour: layout.labelColour, valueColour: layout.valueColour })
    }
    if (phone) {
      const shadeTail = layout.shadeBottom - layout.rows.at(-1).bottom
      check(name + ' ends the header fade 35 CSS px below Study', Math.abs(shadeTail - 35) <= 0.1, { shadeTail })
    }
    const near = layout.gaps.filter(pair => !(pair.px >= 12))
    check(name + ' leaves 12 CSS px between every row and screen or visible tag', near.length === 0, near)
  } catch (error) {
    check(name + ' read measurement', false, String(error))
  }
}
finish('measurements.json')
