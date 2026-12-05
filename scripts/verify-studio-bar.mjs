// Run from the repository root against a local production server (STUDIO_BASE).
// node scripts/verify-studio-bar.mjs <output-dir> --record-baseline
// node scripts/verify-studio-bar.mjs <output-dir> <baseline.json>
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'
import { connect, evaluate, navigate, newPage, waitFor } from '../design/studio-refinement/build-v01/render/method/studio-cdp.mjs'

const [directory, reference] = process.argv.slice(2)
assert.ok(directory && reference, 'Provide an evidence directory and --record-baseline or the baseline JSON')
const recording = reference === '--record-baseline'
const rotationsOnly = process.argv.includes('--rotations-only')
const output = resolve(directory)
const baseline = recording ? null : JSON.parse(await readFile(reference, 'utf8'))
const buildId = (await readFile('.next/BUILD_ID','utf8')).trim()
const base = process.env.STUDIO_BASE || 'http://127.0.0.1:4362'
const tablets = ['768x1024', '820x1180', '834x1194', '912x1368', '1024x1366']
const unchanged = ['1180x820', '1280x800', '1366x1024', '1440x900', '390x844', '360x800', '844x390']
const sizes = [...[880, 920, 960, 1000, 1024, 1060, 1080, 1100].map(w => w + 'x800'),
  '1024x768', '960x940', ...tablets, ...unchanged]
const restShots = new Set(['1024x768', '960x940', '768x1024', '820x1180', '1024x1366',
  ...(recording ? [] : ['1280x800', '1440x900', '390x844'])])
const inspectShots = new Set(['1024x768', '820x1180'])
const checks = [], results = {}, referenceBoxes = {}
const prefix = recording ? 'before' : 'after'
const check = (label, pass, detail) => {
  checks.push({ label, pass: Boolean(pass), ...(!pass && {detail}) })
  if (!pass) console.error('FAIL', label, detail)
}

// Project the corners of the four actual faces with the settled render camera,
// using the surface coordinates from scene/inspect/anchors.ts.
function observeRoom() {
  window.barArrival = {samples:0, shown:0, hintSamples:0, minHintSpare:null}
  const sampleArrival = () => {
    const container = document.querySelector('[data-arrival]')
    if (container?.dataset.arrival === 'settled') return
    if (container?.dataset.arrival === 'arriving') {
      const ask = document.querySelector('#studio [data-projects-open] button[aria-haspopup="dialog"]')
      const hint = document.querySelector('#studio [data-projects-open] > p[role="status"]')
      if (hint?.getClientRects().length) {
        const grid = getComputedStyle(hint.parentElement)
        const row = [...grid.gridTemplateAreas.matchAll(/"([^"]+)"/g)].map(m=>m[1].split(/\s+/)).find(r=>r.includes('hint'))
        const track = parseFloat(grid.gridTemplateColumns.split(' ')[row.indexOf('hint')])
        const spare = track - hint.getBoundingClientRect().width
        window.barArrival.hintSamples++
        window.barArrival.minHintSpare = Math.min(window.barArrival.minHintSpare ?? Infinity,spare)
      }
      window.barArrival.samples++
      if (ask?.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) window.barArrival.shown++
    }
    requestAnimationFrame(sampleArrival)
  }
  requestAnimationFrame(sampleArrival)
  const hook = window.__THREE_DEVTOOLS__ ??= new EventTarget()
  hook.addEventListener('observe', ({detail: scene}) => {
    if (!scene.isScene) return
    const previous = scene.onBeforeRender
    scene.onBeforeRender = function(renderer, world, camera, ...rest) {
      if (!window.projectBarScreens && camera.isPerspectiveCamera && world.getObjectByName('studio monitor')) {
        window.projectBarScreens = () => {
          const host = renderer.domElement.getBoundingClientRect()
          return ['studio','dissertation','copilot','typeforge'].map(id => {
            const face = world.getObjectByName(id + ' monitor').children.find(o => o.material?.map?.isCanvasTexture)
            const points = [[-.5,.5],[.5,.5],[.5,-.5],[-.5,-.5]].map(([x,y]) => {
              const p = face.position.clone().set(x,y,0).applyMatrix4(face.matrixWorld).project(camera)
              return [host.x + (p.x+1)*host.width/2, host.y + (1-p.y)*host.height/2]
            })
            if (id!=='studio') return {id, points}
            // Static batching moves the rounded black housing out of its group.
            // Read its actual vertices inside the monitor-local bounds from build-studio.ts.
            const frame = [], inverse = face.parent.matrixWorld.clone().invert()
            const point = face.position.clone(), local = point.clone()
            world.traverse(mesh=>{
              if (!mesh.isMesh || mesh.isInstancedMesh || mesh.material?.name!=='black') return
              const positions = mesh.geometry.attributes.position
              for (let i=0;i<positions.count;i++) {
                point.fromBufferAttribute(positions,i).applyMatrix4(mesh.matrixWorld)
                local.copy(point).applyMatrix4(inverse)
                if (Math.abs(local.x)>(face.scale.x+.06)/2+.0001 || Math.abs(local.y)>(face.scale.y+.06)/2+.0001 ||
                    Math.abs(local.z+.005)>.0501) continue
                point.project(camera)
                frame.push([host.x+(point.x+1)*host.width/2,host.y+(1-point.y)*host.height/2])
              }
            })
            if (frame.length<12) throw Error('Could not identify the raised monitor housing')
            return {id, points, frame}
          })
        }
      }
      return previous.call(this, renderer, world, camera, ...rest)
    }
  })
}

function measureLayout() {
  const bar = document.querySelector('#studio [data-projects-open]')
  const header = document.querySelector('#studio > header')
  const rect = el => {
    const r = el.getBoundingClientRect()
    return [r.left, r.top, r.right, r.bottom]
  }
  const controlId = el => el.id || el.getAttribute('aria-label') || el.textContent.trim()
  const visible = el => {
    const [l,t,r,b] = rect(el)
    const nav = el.closest('#studio-projects')
    return el.checkVisibility({checkOpacity:true, checkVisibilityCSS:true}) && r>l && b>t &&
      r>0 && b>0 && l<innerWidth && t<innerHeight && (!nav || nav.getBoundingClientRect().width>1)
  }
  const controls = [...bar.querySelectorAll('button,a[href]')]
  const fallback = bar.querySelector('button[aria-haspopup="dialog"]')
  const robot = [...document.querySelectorAll('#studio button[aria-haspopup="dialog"]')].find(el => !bar.contains(el))
  const shown = [...controls, ...(robot ? [robot] : [])].filter(visible)
  const boxes = {
    header: [header,...header.querySelectorAll('*')].map(el => [el.tagName,rect(el)]),
    bar: Object.fromEntries(controls.map(el => [controlId(el), rect(el)])),
  }
  let askIntrinsic = null
  if (fallback && visible(fallback)) {
    const copy = fallback.cloneNode(true)
    copy.style.cssText = 'position:absolute;width:max-content;visibility:hidden'
    fallback.after(copy)
    askIntrinsic = copy.getBoundingClientRect().width
    copy.remove()
  }
  const inspect = document.getElementById('studio-inspect-switch')
  const look = bar.querySelector('[role="group"]')
  const projects = bar.querySelector('#studio-projects')
  const linkLines = [...projects.querySelectorAll('p,a')].map(el=>{
    const range = document.createRange()
    range.selectNodeContents(el)
    return Array.from(range.getClientRects(),r=>(r.top+r.bottom)/2)
  })
  const barRight = rect(bar)[2]-parseFloat(getComputedStyle(bar).paddingRight)-parseFloat(getComputedStyle(look).marginRight)
  return {
    controls: shown.map(el => ({id:controlId(el), box:rect(el)})),
    ask: [fallback && visible(fallback) && 'bar', robot && visible(robot) && 'robot'].filter(Boolean),
    inView: document.getElementById('studio').hasAttribute('data-robot-in-view'),
    navControls: [...header.querySelectorAll('a[href],button')].filter(visible).map(el=>({id:controlId(el),box:rect(el)})),
    notesLayout: !document.querySelector('[data-placed]') ? null : document.querySelector('[data-placed][data-reading-view]') ? 'reader' : 'individual',
    boxes, geometry: {look:rect(look), inspect:rect(inspect.parentElement), projects:rect(projects), linkLines,barRight,askIntrinsic,
      ask:fallback && visible(fallback) ? rect(fallback) : null},
  }
}

// DOM text ranges distinguish wrapped value lines from the unused space in the grid cell.
function copyLines() {
  const header = document.querySelector('#studio > header')
  const fields = [['name','h1'],['role','h1 + p'],['tagline','h1 + p + p']]
  const elements = fields.map(([key,selector]) => [key,header.querySelector(selector)])
  for (const term of header.querySelectorAll('dt')) {
    elements.push([term.textContent+' label',term],[term.textContent,term.nextElementSibling])
  }
  for (const el of header.querySelectorAll('nav a')) elements.push([el.textContent,el])
  const lines = []
  for (const [field,element] of elements) {
    const walker = document.createTreeWalker(element,NodeFilter.SHOW_TEXT)
    const rows = new Map()
    while (walker.nextNode()) {
      const node = walker.currentNode
      if (!node.parentElement.checkVisibility({checkVisibilityCSS:true})) continue
      for (const match of node.textContent.matchAll(/\S+/gu)) {
        const range = document.createRange()
        range.setStart(node,match.index)
        range.setEnd(node,match.index+match[0].length)
        for (const r of range.getClientRects()) {
          if (!r.width || !r.height) continue
          const row = rows.get(r.top) || {field,text:'',box:[r.left,r.top,r.right,r.bottom],
            color:getComputedStyle(node.parentElement).color}
          row.text += (row.text ? ' ' : '') + match[0]
          row.box[0] = Math.min(row.box[0],r.left)
          row.box[2] = Math.max(row.box[2],r.right)
          rows.set(r.top,row)
        }
      }
    }
    lines.push(...rows.values())
  }
  return lines
}

// Capture trusted centre clicks without navigating away between adjacent controls.
// The Inspect switch and Ask also run with their normal handlers below.
function startClickProbe() {
  const name = el => el?.id || el?.getAttribute('aria-label') || el?.textContent.trim() || null
  window.barClickTargets = []
  const controller = new AbortController()
  const options = {capture:true, signal:controller.signal}
  const stop = e => { e.preventDefault(); e.stopImmediatePropagation() }
  for (const event of ['pointerdown','mousedown','pointerup','mouseup']) window.addEventListener(event,stop,options)
  const controls = [...document.querySelectorAll('#studio [data-projects-open] :is(button,a[href]), #studio > button[aria-haspopup="dialog"]')]
  // A click must reach the control's own listener. Suppress its default action
  // before React handles it, so the next centre is tested in the same layout.
  for (const el of controls) el.addEventListener('click',e=>{
    window.barClickTargets[window.barClickTargets.length-1] = e.isTrusted ? name(el) : null
    stop(e)
  },options)
  window.addEventListener('click',e=>{
    if (!controls.includes(e.target.closest('button,a[href]'))) stop(e)
  },options)
  window.stopBarClicks = () => { controller.abort(); return window.barClickTargets }
}

async function click(page, box) {
  const [l,t,r,b] = box
  const position = {x:(l+r)/2, y:(t+b)/2, button:'left', clickCount:1}
  await page.s('Input.dispatchMouseEvent', {type:'mousePressed', ...position})
  await page.s('Input.dispatchMouseEvent', {type:'mouseReleased', ...position})
}

function reachableBox(selector) {
  const button = document.querySelector(selector)
  if (!button || button.inert || !button.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) return null
  const r = button.getBoundingClientRect()
  return button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)) ? [r.left,r.top,r.right,r.bottom] : null
}
const boxExpression = selector => '('+reachableBox+')('+JSON.stringify(selector)+')'

async function barState(page) {
  const state = await evaluate(page, '('+measureLayout+')()')
  await evaluate(page, '('+startClickProbe+')()')
  for (const item of state.controls) {
    await evaluate(page,'window.barClickTargets.push(null)')
    await click(page,item.box)
  }
  const targets = await evaluate(page, 'window.stopBarClicks()')
  const overlaps = []
  for (const [i,a] of state.controls.entries()) {
    for (const b of state.controls.slice(i+1)) {
      const w = Math.min(a.box[2],b.box[2])-Math.max(a.box[0],b.box[0])
      const h = Math.min(a.box[3],b.box[3])-Math.max(a.box[1],b.box[1])
      if (w>1 && h>1) overlaps.push({a:a.id,b:b.id,w,h})
    }
  }
  const projectRights = Object.entries(state.boxes.bar).filter(([id])=>id.startsWith('studio-shortcut-')).map(([,box])=>box[2])
  const [switchLeft,,switchRight] = state.boxes.bar['studio-inspect-switch']
  const reserved = {left:switchLeft - Math.max(...projectRights), right:state.geometry.look[0]-switchRight}
  return {...state,overlaps,reserved, misses:state.controls.flatMap(({id},i) => id===targets[i] ? [] : [{id,hit:targets[i]??null}])}
}

async function pixels(page) {
  const {data} = await page.s('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
  return Buffer.from(data,'base64')
}
async function shot(page, name) {
  await sharp(await pixels(page)).webp({quality:85,lossless:false}).toFile(join(output, prefix+'-'+name+'.webp'))
}

function intersection(box, points) {
  let clipped = points
  for (const [axis,limit,sign] of [[0,box[0],1],[1,box[1],1],[0,box[2],-1],[1,box[3],-1]]) {
    const next = []
    for (let i=0; i<clipped.length; i++) {
      const a = clipped[i], b = clipped[(i+1)%clipped.length]
      const aIn = (a[axis]-limit)*sign >= 0, bIn = (b[axis]-limit)*sign >= 0
      if (aIn) next.push(a)
      if (aIn !== bIn) {
        const t = (limit-a[axis])/(b[axis]-a[axis])
        next.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])
      }
    }
    clipped = next
  }
  return clipped
}

function distanceToEdges(points, edges) {
  let minimum = Infinity
  for (const [x,y] of points) for (let i=0; i<edges.length; i++) {
    const [l,t] = edges[i], [r,b] = edges[(i+1)%edges.length], dx=r-l, dy=b-t
    const k = Math.max(0,Math.min(1,((x-l)*dx+(y-t)*dy)/(dx*dx+dy*dy)))
    minimum = Math.min(minimum,Math.hypot(x-l-k*dx,y-t-k*dy))
  }
  return minimum
}

// The projected silhouette of the convex, rounded monitor housing.
function convexHull(points) {
  const sorted = [...points].sort(([x,y],[u,v])=>x-u || y-v)
  function side(vertices) {
    const hull = []
    for (const p of vertices) {
      while (hull.length>=2) {
        const a=hull.at(-2), b=hull.at(-1)
        if ((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0])) break
        hull.pop()
      }
      hull.push(p)
    }
    return hull.slice(0,-1)
  }
  return [...side(sorted),...side(sorted.reverse())]
}

function clearance(box, screens) {
  const [l,t,r,b] = box, rect = [[l,t],[r,t],[r,b],[l,b]]
  return screens.map(({id,points}) => {
    const common = intersection(box,points)
    if (!common.length) return {id,gap:Math.min(distanceToEdges(rect,points),distanceToEdges(points,rect))}
    const xs = common.map(p=>p[0]), ys = common.map(p=>p[1])
    return {id, gap:0, width:Math.max(...xs)-Math.min(...xs), height:Math.max(...ys)-Math.min(...ys)}
  }).sort((a,b)=>a.gap-b.gap)[0]
}

const linear = v => (v /= 255) <= .04045 ? v/12.92 : ((v+.055)/1.055)**2.4
const luminance = ([r,g,b]) => .2126*linear(r)+.7152*linear(g)+.0722*linear(b)
function contrast(line, data, info) {
  const [l,t,r,b] = line.box, color = line.color.match(/[\d.]+/g).map(Number), alpha = color[3] ?? 1
  let max = -1, brightest, position
  const channel = Array.from({length:256},(_,i)=>linear(i))
  for (let y=Math.max(0,Math.ceil(t-.5)); y<Math.min(info.height,b-.5); y++) {
    for (let x=Math.max(0,Math.ceil(l-.5)); x<Math.min(info.width,r-.5); x++) {
      const i=(y*info.width+x)*info.channels
      const light=.2126*channel[data[i]]+.7152*channel[data[i+1]]+.0722*channel[data[i+2]]
      if (light>max) { max=light; brightest=[data[i],data[i+1],data[i+2]]; position=[x,y] }
    }
  }
  assert.ok(brightest,'No background pixels for '+line.text)
  const foreground=luminance(brightest.map((v,i)=>color[i]*alpha+v*(1-alpha)))
  return {ratio:(Math.max(foreground,max)+.05)/(Math.min(foreground,max)+.05), brightest, position}
}

async function style(page, id, css) {
  await evaluate(page,'(() => {const el=document.createElement("style"); el.id='+JSON.stringify(id)+
    '; el.textContent='+JSON.stringify(css)+'; document.head.append(el)})()')
}
const removeStyle = (page,id) => evaluate(page,'document.getElementById('+JSON.stringify(id)+')?.remove()')

// Isolate the header shadow on a white plane behind the header. This keeps the
// four projected footprints while eliminating animation from the pixel difference.
async function darkenedScreenPixels(page, screens) {
  const decode = async () => sharp(await pixels(page)).removeAlpha().raw().toBuffer({resolveWithObject:true})
  await style(page,'bar-white','#studio [data-scene-status]::after{content:"";position:absolute;inset:0;background:white;z-index:1;pointer-events:none}')
  try {
    const shaded = await decode()
    await style(page,'bar-no-shadow','#studio > header::before{visibility:hidden!important}')
    const clear = await decode()
    const {width,height,channels} = clear.info
    let changed=0, sampled=0, white=0
    for (const {points} of screens) {
      const xs=points.map(([x])=>x), ys=points.map(([,y])=>y)
      for (let y=Math.max(0,Math.ceil(Math.min(...ys)-.5)); y<Math.min(height,Math.max(...ys)-.5); y++) {
        const edges=[]
        for (let j=0;j<points.length;j++) {
          const [x1,y1]=points[j], [x2,y2]=points[(j+1)%points.length], mid=y+.5
          if ((y1<=mid && mid<y2)||(y2<=mid && mid<y1)) edges.push(x1+(mid-y1)*(x2-x1)/(y2-y1))
        }
        if(edges.length!==2) continue
        for(let x=Math.max(0,Math.ceil(Math.min(...edges)-.5)); x<Math.min(width,Math.max(...edges)-.5); x++) {
          const offset=(y*width+x)*channels
          sampled++
          if (clear.data[offset]===255 && clear.data[offset+1]===255 && clear.data[offset+2]===255) white++
          if ([0,1,2].some(c=>shaded.data[offset+c]<clear.data[offset+c])) changed++
        }
      }
    }
    assert.ok(sampled>0, 'No on-screen face pixels')
    assert.ok(white>sampled*.1,'White control did not cover the projected screen faces')
    return {changed,sampled}
  } finally {
    await removeStyle(page,'bar-no-shadow')
    await removeStyle(page,'bar-white')
  }
}

async function headerEvidence(page, tablet, size) {
  const lines = await evaluate(page,'('+copyLines+')()')
  const projected = await evaluate(page,'window.projectBarScreens()')
  const screens = projected.map(({id,points})=>({id,points}))
  const frame = {id:'raised housing',points:convexHull(projected.find(s=>s.id==='studio').frame)}
  const anchorBounds = screens.map(({id,points}) => {
    const xs=points.map(p=>p[0]), ys=points.map(p=>p[1])
    const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys)
    return {id,points:[[l,t],[r,t],[r,b],[l,b]]}
  })
  const backdrop = await evaluate(page, "(() => {const h=document.querySelector('#studio > header'),s=getComputedStyle(h,'::before');return {width:parseFloat(s.width),bottom:h.getBoundingClientRect().top+parseFloat(s.top)+parseFloat(s.height)}})()")
  await style(page,'bar-hide-copy','#studio > header > *{visibility:hidden!important}')
  try {
    const capture = await pixels(page)
    if (tablet) await sharp(capture).webp({quality:85,lossless:false}).toFile(join(output,prefix+'-'+size+'-background.webp'))
    const {data,info} = await sharp(capture).removeAlpha().raw().toBuffer({resolveWithObject:true})
    const pose = await evaluate(page,"(() => {const d=document.querySelector('#studio canvas').dataset;return {yaw:d.studioYaw,pitch:d.studioPitch}})()")
    return {screens,frame,backdrop,pose,lines:lines.map(line=>({...line,...contrast(line,data,info),
      nearest:clearance(line.box,screens),anchorNearest:clearance(line.box,anchorBounds),outerFrame:clearance(line.box,[frame])})),
      ...(tablet && {screenPixels:await darkenedScreenPixels(page,screens)})}
  } finally { await removeStyle(page,'bar-hide-copy') }
}

const ready = "document.querySelector('#studio canvas')?.dataset.studioArrival==='settled' && "+
  "document.querySelector('#studio canvas')?.dataset.assistantCardCount!==undefined && document.getElementById('studio-inspect-switch') && "+
  "typeof window.projectBarScreens==='function' && document.fonts.status==='loaded'"
const switchBox = state => state.controls.find(c=>c.id==='studio-inspect-switch').box
const stageReady = "document.getElementById('studio-inspect-switch').getAttribute('aria-pressed')==='true' && "+
  "!!document.querySelector('#studio [data-placed]') && +document.querySelector('#studio canvas').dataset.studioInspectMix===1"

function verifyTabletRows(id, geometry) {
  const {look,inspect,projects,linkLines,barRight,ask,askIntrinsic} = geometry
  const mid = box => (box[1]+box[3])/2
  const centres = linkLines.flat()
  check(id+' project label and three titles fit on one row',linkLines.length===4 && linkLines.every(lines=>lines.length===1) &&
    Math.max(...centres)-Math.min(...centres)<=2 && projects[3]<=inspect[1]-11,geometry)
  check(id+' Inspect and Look stay at the left and right edges of row two',
    Math.abs(inspect[0]-projects[0])<=1 && Math.abs(look[2]-barRight)<=1 && Math.abs(mid(inspect)-mid(look))<=1,geometry)
  if (ask) check(id+' content-sized Ask sits 12 px left of Look',
    Math.abs(look[0]-ask[2]-12)<=1 && Math.abs(ask[3]-look[3])<=1 &&
      Math.abs(ask[2]-ask[0]-askIntrinsic)<=1 && ask[0]>=inspect[2],geometry)
}

async function verifySize(cdp, viewport, rotated = false) {
  const size = viewport + (rotated ? '-rotated' : '')
  const [width,height] = viewport.split('x').map(Number)
  const tablet = tablets.includes(viewport)
  const page = await newPage(cdp,{width:rotated?height:width,height:rotated?width:height,dpr:1,probe:'('+observeRoom+')()'})
  try {
    await page.s('Page.bringToFront')
    await navigate(page,base)
    await waitFor(page,ready,90000)
    if (rotated) {
      // Resize the same settled room. It preserves the visitor's heading,
      // so the screen corners can differ from a cold portrait load.
      const renders = await evaluate(page,"+document.querySelector('#studio canvas').dataset.studioRenderCount")
      await page.s('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false})
      await waitFor(page,"innerWidth === "+width+" && innerHeight === "+height+
        " && +document.querySelector('#studio canvas').dataset.studioRenderCount > "+renders)
    }
    await evaluate(page,'document.fonts.ready.then(()=>true)')
    await delay(1300)
    if (restShots.has(size)) await shot(page,size+'-rest')
    const arrival = await evaluate(page,'window.barArrival')
    const off = await barState(page)
    await page.s('Input.dispatchMouseEvent',{type:'mouseMoved',x:0,y:0})
    const header = await headerEvidence(page,tablet,size)
    if (rotated && (['768x1024','820x1180','834x1194'].includes(viewport) || header.lines.some(l=>l.nearest.gap===0))) await shot(page,size+'-rest')
    // On the old layout the switch can overlap a neighbour, so use its
    // keyboard entry to measure the baseline even when a different control wins.
    await evaluate(page,"document.getElementById('studio-inspect-switch').focus({preventScroll:true})")
    await page.s('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13,text:'\r'})
    await page.s('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
    await waitFor(page,stageReady,30000)
    const on = await barState(page)
    if (inspectShots.has(size)) await shot(page,size+'-inspect')
    const states = {off,on}
    if (unchanged.includes(size)) {
      referenceBoxes[size] = {off:off.boxes,on:on.boxes}
      if (!recording) check(size+' unchanged header and bar boxes in both modes',
        JSON.stringify(referenceBoxes[size])===JSON.stringify(baseline.boxes[size]), 'see verification.json')
    }
    for (const [mode,state] of Object.entries(states)) {
      if (!recording) {
        check(size+' '+mode+' visible controls do not overlap',!state.overlaps.length,state.overlaps)
        check(size+' '+mode+' controls receive trusted centre clicks',!state.misses.length,state.misses)
        if (width>=768 && width<=1100 && width>=height && height>544) check(size+' '+mode+' switch fits between project and look controls',
          state.reserved.left>=-1 && state.reserved.right>=-1,state.reserved)
        if (tablet) {
          const expectedAsk = state.inView ? (mode==='off' ? 'robot' : '') : 'bar'
          check(size+' '+mode+' Ask follows robot visibility',state.ask.join()===expectedAsk,state.ask)
          verifyTabletRows(size+' '+mode,state.geometry)
        }
      }
      delete state.boxes
    }
    if (!recording) {
      if (!rotated && width>=768 && width<=1100 && height>544) check(size+' arrival hint fits its grid column',
        arrival.hintSamples>0 && arrival.minHintSpare>=-1,arrival)
      check(size+' has a reachable Ask entry at rest',off.ask.length===1,off.ask)
      if (tablet) {
        if (!rotated) check(size+' fallback Ask stays hidden during arrival',arrival.samples>0 && arrival.shown===0,arrival)
        const fields = new Set(header.lines.map(line=>line.field))
        check(size+' shows the name, role, tagline and all three labelled facts',
          ['name','role','tagline','Now label','Now','Before label','Before','Study label','Study'].every(f=>fields.has(f)),[...fields])
        const facts = ['Now','Before','Study']
        check(size+' each fact fits on one line',facts.every(f=>header.lines.filter(line=>line.field===f).length===1),header.lines)
        const editorial = header.lines.filter(l=>!off.navControls.some(control=>control.id===l.field))
        const closeToScreen = editorial.filter(l=>l.nearest.gap<8)
        check(size+' copy clears every projected face by 8 px',!closeToScreen.length,closeToScreen)
        const study = header.lines.find(l=>l.field==='Study')
        check(size+' the last fact clears the raised screen frame',study?.outerFrame.gap>0,study?.outerFrame)
        const contacts = []
        for (const line of editorial) for (const control of [...off.navControls,...off.controls]) {
          const [l,t,r,b] = line.box, [cl,ct,cr,cb] = control.box
          if (Math.min(r,cr)>Math.max(l,cl) && Math.min(b,cb)>Math.max(t,ct)) contacts.push([line.text,control.id])
        }
        check(size+' header copy clears navigation and room controls',!contacts.length,contacts)
        check(size+' every copy line clears 4.5:1', header.lines.every(l=>l.ratio>=4.5),header.lines.filter(l=>l.ratio<4.5))
        check(size+' header shadow leaves projected faces clear', header.screenPixels.changed===0,header.screenPixels)
      }
    }
    results[size] = {off,on,header,arrival}
    if (size==='820x1180') {
      await click(page,switchBox(on))
      await waitFor(page,"document.getElementById('studio-inspect-switch').getAttribute('aria-pressed')==='false'")
      const robotBox = boxExpression('#studio > button[aria-haspopup="dialog"]')
      const barBox = boxExpression('#studio [data-projects-open] button[aria-haspopup="dialog"]')
      let trigger = await evaluate(page,robotBox)
      for (let i=0;i<12 && !trigger;i++) {
        await evaluate(page,"document.querySelector('#studio button[aria-label=\"Look right\"]').click()")
        await delay(420)
        trigger = await evaluate(page,robotBox)
      }
      if (!recording) {
        const besideRobot = await evaluate(page,'('+measureLayout+')()')
        check(size+' looking at the robot replaces the bar invitation with its own clickable tag',
          trigger && besideRobot.inView && besideRobot.ask.join()==='robot',besideRobot.ask)
        verifyTabletRows(size+' robot in shot',besideRobot.geometry)
        await click(page,switchBox(besideRobot))
        await waitFor(page,stageReady)
        const robotInspect = await barState(page)
        verifyTabletRows(size+' Leave after looking at the robot',robotInspect.geometry)
        // Inspect uses its own home framing, then restores the visitor's heading on exit.
        check(size+' Leave and Ask follow the current Inspect view',
          robotInspect.ask.join()===(robotInspect.inView ? '' : 'bar') && !robotInspect.misses.length && !robotInspect.overlaps.length,
          {inView:robotInspect.inView,ask:robotInspect.ask,misses:robotInspect.misses,overlaps:robotInspect.overlaps})
        results[size].inspectBesideRobot = {inView:robotInspect.inView,controls:robotInspect.controls}
        await click(page,switchBox(robotInspect))
        await waitFor(page,robotBox)
        const returned = await evaluate(page,'('+measureLayout+')()')
        check(size+' leaving restores the robot invitation and hides bar Ask',returned.inView && returned.ask.join()==='robot',returned.ask)
        await evaluate(page,"document.querySelector('#studio button[aria-label=\"Reset view\"]').click()")
        await waitFor(page,barBox)
        trigger = await evaluate(page,barBox)
      }
      if (trigger) {
        await click(page,trigger)
        await waitFor(page,"!!document.querySelector('[data-holo-placed=\"true\"] textarea') && +document.querySelector('#studio canvas').dataset.studioAssistantView===1",20000)
        await shot(page,size+'-ask')
        results[size].openedFrom = recording ? 'robot after turning' : 'bar'
      }
      if (!recording) check(size+' bar Ask opens the studio panel', !!trigger)
    }
    console.log(size+'  Ask '+(off.ask.join('+')||'none')+'  overlapping pairs '+off.overlaps.length+'/'+on.overlaps.length+
      '  lowest contrast '+Math.min(...header.lines.map(l=>l.ratio)).toFixed(2))
  } finally { await page.close() }
}

await mkdir(output,{recursive:true})
const port = Number(process.env.STUDIO_INSPECT_DEBUG_PORT ?? 9372)
const endpoint = 'http://127.0.0.1:'+port+'/json/version'
assert.ok(!await fetch(endpoint).then(()=>true,()=>false),'Chrome port '+port+' is busy')
const executable = process.env.STUDIO_CHROME_BIN || [
  join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe'),
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome',
].find(existsSync)
assert.ok(executable, 'Set STUDIO_CHROME_BIN to Chrome')
const profile = await mkdtemp(join(tmpdir(),'portfolio-bar-chrome-'))
const chrome = spawn(executable,['--headless=new','--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,
  '--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-extensions',
  '--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows','--window-size=1600,1000','about:blank'],{windowsHide:true,stdio:'ignore'})
const exited = new Promise(done=>{chrome.once('exit',done);chrome.once('error',done)})
let cdp
try {
  let version
  for (let i=0;i<150 && !version;i++) {
    try { version=await (await fetch(endpoint)).json() } catch { await delay(100) }
  }
  assert.ok(version?.webSocketDebuggerUrl,'Private browser did not start')
  cdp=await connect(version.webSocketDebuggerUrl)
  const visits = [...(rotationsOnly ? [] : sizes.map(size=>[size,false])), ...tablets.map(size=>[size,true])]
  for (const [size,rotated] of visits) {
    await verifySize(cdp,size,rotated)
    await writeFile(join(output,'verification.json'),JSON.stringify({buildId,version:version.Browser,checks,results})+'\n')
  }
  if (recording && !rotationsOnly) await writeFile(join(output,'baseline.json'),JSON.stringify({buildId,version:version.Browser,boxes:referenceBoxes})+'\n')
} finally {
  if (cdp) {
    await cdp.send('Browser.close').catch(()=>{})
    cdp.close()
  }
  if (chrome.exitCode===null && chrome.signalCode===null) chrome.kill()
  await exited
  assert.equal(dirname(resolve(profile)),resolve(tmpdir()))
  assert.ok(basename(profile).startsWith('portfolio-bar-chrome-'))
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200})
}
if (recording) console.log(Object.keys(results).length+' baseline viewports recorded')
else console.log(checks.filter(c=>c.pass).length+' passed, '+checks.filter(c=>!c.pass).length+' failed')
if (checks.some(c=>!c.pass)) process.exitCode=1
