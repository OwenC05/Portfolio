// From the repository root, set ORCA_BIN=./scripts/studio-browser-chrome.mjs and STUDIO_BASE to a local production server.
// node scripts/verify-studio-screens.mjs [evidence-directory] [--baseline]
import assert from 'node:assert/strict'
import { RESEARCH_DESTINATION } from '../lib/studio-contract.ts'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { setTimeout as delay } from 'node:timers/promises'

const transport = resolve(process.env.ORCA_BIN || './scripts/studio-browser-chrome.mjs')
assert.equal(transport, resolve('scripts/studio-browser-chrome.mjs'), 'Use the private Studio Chrome transport')
const { launchChrome } = await import(pathToFileURL(transport).href)
const base = process.env.STUDIO_BASE || 'http://127.0.0.1:4352'
const baseline = process.argv.includes('--baseline')
const output = resolve(process.argv.slice(2).find(arg => arg !== '--baseline') || 'design/assistant/direction-round3/r3-screens')
mkdirSync(output, { recursive: true })
const save = (name, data) => writeFileSync(join(output, name), JSON.stringify(data, null, 2) + '\n')

async function attach(browser, targetId) {
  const { sessionId } = await browser.send('Target.attachToTarget', { targetId, flatten: true })
  const send = (method, params) => browser.send(method, params, sessionId)
  await send('Page.enable')
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }
  const until = async (expression, timeout = 60000) => {
    const end = Date.now() + timeout
    let value
    do {
      try { value = await evaluate(expression); if (value) return value } catch { /* navigation */ }
      await delay(80)
    } while (Date.now() < end)
    throw Error('Timed out waiting for ' + expression + ' at ' + await evaluate('location.href'))
  }
  return { send, evaluate, until, sessionId }
}

// Page-side instrumentation is installed before the production renderer is constructed.
// A sample includes exactly one rAF callback that incremented the real room render count.
function instrument() {
  const devtools = window.__THREE_DEVTOOLS__ = new EventTarget()
  const frames = [], queries = [], targets = new Map()
  let renderer, camera, gl, timer, measuring = false, clock = null
  let currentStamp = null, firstPaint = null, lastStamp = null, canvasCounts = null, uploading = null
  let firstFrameTime = null, previousFrame = 0, gaps = [], displayGaps = [], screenClock = null
  const originalBlit = CanvasRenderingContext2D.prototype.drawImage
  CanvasRenderingContext2D.prototype.drawImage = function (...args) {
    if (currentStamp !== null && ((this.canvas.width === 768 && this.canvas.height === 432) ||
        (this.canvas.width === 400 && this.canvas.height === 640))) {
      firstPaint ??= currentStamp
      if (canvasCounts?.has(this.canvas) && args[0].width === this.canvas.width && args[0].height === this.canvas.height) {
        canvasCounts.set(this.canvas, canvasCounts.get(this.canvas) + 1)
      }
    }
    return originalBlit.apply(this, args)
  }
  devtools.addEventListener('observe', ({ detail }) => {
    if (!detail.isWebGLRenderer) return
    renderer = detail
    gl = renderer.getContext()
    timer = gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const draw = renderer.renderBufferDirect
    renderer.renderBufferDirect = function (cam, world, geometry, material, mesh, group) {
      if (cam.isPerspectiveCamera && mesh.parent?.name?.endsWith(' monitor') && material.map?.isCanvasTexture) {
        camera = cam
        if (targets.size < 4) for (const id of ['studio','dissertation','copilot','typeforge']) {
          const face = world.getObjectByName(id + ' monitor')?.children.find(child => child.material?.map?.isCanvasTexture)
          if (face) targets.set(id, face)
        }
      }
      return draw.call(this, cam, world, geometry, material, mesh, group)
    }
  })
  const canvas = () => document.querySelector('#studio canvas')
  const realRAF = window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame = cb => realRAF(stamp => {
    const el = canvas()
    const before = el?.dataset.studioRenderCount
    if (!measuring || !el || !renderer) {
      currentStamp = clock === null || screenClock !== cb ? stamp : clock
      const result = cb(currentStamp)
      if (screenClock === cb) lastStamp = currentStamp
      currentStamp = null
      if (el && before !== el.dataset.studioRenderCount) {
        screenClock = cb
        firstFrameTime ??= stamp
      }
      return result
    }
    const query = timer && cb === screenClock ? gl.createQuery() : null
    if (query) gl.beginQuery(timer.TIME_ELAPSED_EXT, query)
    const start = performance.now()
    try { return cb(stamp) } finally {
      const cpu = performance.now() - start
      if (query) gl.endQuery(timer.TIME_ELAPSED_EXT)
      if (before !== el.dataset.studioRenderCount) {
        if (previousFrame) gaps.push(stamp - previousFrame)
        previousFrame = stamp
        const frame = { cpu, gpu: null, at: stamp, draws: +el.dataset.studioDrawCalls }
        frames.push(frame)
        if (query) queries.push({ query, frame })
      } else if (query) gl.deleteQuery(query)
    }
  })
  const harvest = () => {
    if (!timer) return
    const invalid = gl.getParameter(timer.GPU_DISJOINT_EXT)
    for (let i = queries.length - 1; i >= 0; i--) {
      const { query, frame } = queries[i]
      if (!invalid && !gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) continue
      if (!invalid) frame.gpu = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6
      gl.deleteQuery(query); queries.splice(i, 1)
    }
  }
  window.screenEvidence = {
    start() {
      frames.length = 0; gaps = []; displayGaps = []; previousFrame = 0; measuring = true
      let previous
      const sample = now => { if (!measuring) return; if (previous) displayGaps.push(now-previous); previous = now; realRAF(sample) }
      realRAF(sample)
    },
    stop() { measuring = false; harvest() },
    result() {
      harvest()
      const debug = gl.getExtension('WEBGL_debug_renderer_info')
      return { frames, gaps, displayGaps, inView: canvas().dataset.studioRobotInView, loop: canvas().dataset.studioLoopMode, pending: queries.length, gpuTimer: !!timer, isolated: crossOriginIsolated,
        renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL), path: canvas().dataset.studioRenderPath,
        dpr: devicePixelRatio, renderDpr: Number(canvas().dataset.studioDpr), targets: [...targets.keys()] }
    },
    get count() { return frames.length }, get ready() { return !!screenClock && targets.size === 4 },
    // Assigned only by the screenshot runner, after measured time has finished.
    seek(elapsed) { clock = (firstPaint ?? firstFrameTime) + elapsed * 1000; return clock },
    get reached() { return lastStamp === clock },
    watch() {
      canvasCounts = new Map()
      uploading = new Map()
      for (const [id,mesh] of targets) {
        const texture = mesh.material.map, previous = texture.onUpdate
        canvasCounts.set(texture.image, 0); uploading.set(id, 0)
        texture.onUpdate = function (...args) { uploading.set(id, uploading.get(id) + 1); previous?.apply(this,args) }
      }
    },
    screens() {
      const rect = canvas().getBoundingClientRect()
      return [...targets.entries()].map(([id, mesh]) => {
        const project = (x, y, object = mesh) => {
          const p = mesh.position.clone().set(x, y, 0).applyMatrix4(object.matrixWorld).project(camera)
          return { x: rect.x + (1 + p.x) * rect.width / 2, y: rect.y + (1 - p.y) * rect.height / 2 }
        }
        const border = mesh.parent.children.find(c => c.userData.interactive && c !== mesh && !c.material?.map)
        return { id, centre: project(0, 0), corners: [project(-.5,.5),project(.5,.5),project(.5,-.5),project(-.5,-.5)],
          outer: border && [project(-.5,.5,border),project(.5,.5,border),project(.5,-.5,border),project(-.5,-.5,border)],
          border: border?.material.color.getHexString(), version: mesh.material.map.version,
          paints: canvasCounts?.get(mesh.material.map.image), uploads: uploading?.get(id), layer: mesh.layers.mask }
      })
    },
    fullPaint() {
      // Independent pixel oracle for the dirty rectangles. It affects only this test document.
      for (const mesh of targets.values()) mesh.material.map.image.getContext('2d').clip = () => {}
    },
    texture(id) { return targets.get(id).material.map.image.toDataURL('image/png') },
  }
}

async function room(page, w, h, dpr) {
  await page.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: w < 640 })
  await page.send('Emulation.setEmulatedMedia', { features: [{name:'prefers-reduced-motion',value:'no-preference'}] })

  await page.send('Page.navigate', { url: base + '/' })
  await page.until("document.querySelector('[data-arrival=settled]') && window.screenEvidence?.ready && document.querySelector('#studio canvas[data-assistant-run-id]')")
  await delay(1500)
}

function stats(list) {
  const sorted = [...list].sort((a,b)=>a-b)
  if (!sorted.length) return null
  return { n:sorted.length, mean:sorted.reduce((a,b)=>a+b,0)/sorted.length, p50:sorted[Math.floor((sorted.length-1)*.5)], p95:sorted[Math.floor((sorted.length-1)*.95)] }
}

async function measure(page) {
  const c = "document.querySelector('#studio canvas')"
  const before = await page.evaluate(c+'.dataset.studioRoomRenders')
  await page.evaluate('screenEvidence.start()')
  await delay(6000)
  await page.evaluate('screenEvidence.stop()')
  await page.until('screenEvidence.result().pending === 0', 8000)
  const r = await page.evaluate('screenEvidence.result()')
  const missed = r.displayGaps.reduce((n,dt)=>n+Math.max(0,Math.round(dt/(1000/60))-1),0)
  return { ...r, cpuMs:stats(r.frames.map(f=>f.cpu)), gpuMs:stats(r.frames.map(f=>f.gpu).filter(x=>x!==null)),
    drawCalls:stats(r.frames.map(f=>f.draws)), intervalMs:stats(r.gaps),
    missed60Hz:missed, intervals:r.displayGaps.length, dropRate:missed/(missed+r.displayGaps.length),
    roomRedraws:+(await page.evaluate(c+'.dataset.studioRoomRenders'))-before }
}

// A separate sample avoids charging trace collection to the CPU/GPU frame timings.
async function compositorSample(browser, page) {
  const events = []
  const names = new Set(['studio-comp-start', 'studio-comp-end', 'BeginFrame', 'DrawFrame', 'DroppedFrame'])
  let finish
  const finished = new Promise(resolve => { finish = resolve })
  browser.listen(packet => {
    if (packet.method === 'Tracing.dataCollected') {
      for (const event of packet.params.value) if (names.has(event.name)) events.push(event)
    }
    if (packet.method === 'Tracing.tracingComplete') finish()
  })
  await browser.send('Tracing.start', {
    categories: 'blink.user_timing,benchmark,cc,disabled-by-default-devtools.timeline.frame', transferMode: 'ReportEvents',
  })
  try {
    await page.evaluate("performance.mark('studio-comp-start');true")
    await delay(6000)
    await page.evaluate("performance.mark('studio-comp-end');true")
  } finally {
    await browser.send('Tracing.end')
    await finished
    browser.listen(() => {})
  }
  const start = events.find(event => event.name === 'studio-comp-start')
  const end = events.find(event => event.name === 'studio-comp-end')
  assert.ok(start && end && start.pid === end.pid, 'Both time marks came from the measured page')
  const frames = events.filter(e => e.pid === start.pid && e.ph === 'I' && e.ts >= start.ts && e.ts < end.ts)
  const count = name => {
    const sequence = frames.filter(e => e.name === name)
    for (const event of sequence) assert.ok(event.args.frameSeqId != null && event.args.layerTreeId != null)
    return new Set(sequence.map(e => e.args.layerTreeId + '/' + e.args.frameSeqId)).size
  }
  return { elapsedMs: (end.ts - start.ts) / 1000, begin: count('BeginFrame'), drawn: count('DrawFrame'), dropped: count('DroppedFrame') }
}

async function isolatedDocument(browser,page) {
  // Chromium exposes the hardware timer only in cross-origin-isolated contexts.
  // Supply isolation headers to the measured local document through the private pipe.
  await page.send('Fetch.enable',{patterns:[{urlPattern:base+'/*',resourceType:'Document',requestStage:'Response'}]})
  browser.listen(async packet=>{
    if(packet.sessionId!==page.sessionId || packet.method!=='Fetch.requestPaused')return
    const p=packet.params
    await page.send('Fetch.continueResponse',{requestId:p.requestId,responseCode:p.responseStatusCode,
      responseHeaders:[...p.responseHeaders,{name:'Cross-Origin-Opener-Policy',value:'same-origin'},{name:'Cross-Origin-Embedder-Policy',value:'require-corp'}]})
  })
}


const checks = [], references = {}, measurements = {}, captures = []
const ids = ['studio','dissertation','copilot','typeforge']
const roomCanvas = "document.querySelector('#studio canvas')"
const samples = {studio:[1,7.35,15,21.7], dissertation:[1.3,3.75,7.6,11.5], copilot:[1.8,4.8,6.8,8.6], typeforge:[.3,2.3,4,7.9]}

function check(name, ok, detail) {
  checks.push({ name, passed: !!ok, detail })
  console.log((ok ? 'PASS ' : 'FAIL ') + name)
  assert.ok(ok, name + ': ' + JSON.stringify(detail))
}
async function snap(page, name) {
  const shot = await page.send('Page.captureScreenshot',{format:'webp',quality:85})
  writeFileSync(join(output,name+'.webp'),Buffer.from(shot.data,'base64'))
}
async function look(page, label) {
  await page.evaluate(`document.querySelector('[aria-label="${label}"]').click()`)
  await delay(150)
}
async function frameMonitor(page, id, phone) {
  await look(page,'Reset view')
  if (!phone) return
  for (let i=0;i<5;i++) {
    const {x}=await page.evaluate(`screenEvidence.screens().find(s=>s.id===${JSON.stringify(id)}).centre`)
    if (x >= 85 && x <= 305) break
    await look(page,x<85 ? 'Look left' : 'Look right')
  }
  if (id === 'studio') await look(page,'Look up')
}
async function nativeClick(page, point, touch=false) {
  if (touch) {
    await page.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1})
    await page.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
    await page.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  } else {
    await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...point})
    await page.send('Input.dispatchMouseEvent',{type:'mousePressed',...point,button:'left',clickCount:1})
    await page.send('Input.dispatchMouseEvent',{type:'mouseReleased',...point,button:'left',clickCount:1})
  }
}
async function hitPoint(page,id) {
  return page.evaluate(`(() => {
    const {centre,corners}=screenEvidence.screens().find(s=>s.id===${JSON.stringify(id)})
    for (const towards of [0,.4,.7]) for (const corner of corners) {
      const x=centre.x+(corner.x-centre.x)*towards, y=centre.y+(corner.y-centre.y)*towards
      if (document.elementFromPoint(x,y)===document.querySelector('#studio canvas')) return {x,y}
    }
    throw Error('No exposed canvas point on this monitor')
  })()`)
}

async function idleCost(browser, page, name) {
  const normal=await measure(page)
  normal.compositor=await compositorSample(browser,page)
  const keep = (label,record) => {
    const {frames,gaps,displayGaps,...summary} = record
    measurements[label]=summary
    save('frames-'+label+'.json',record)
    console.log(label,{cpu:summary.cpuMs?.mean,gpu:summary.gpuMs?.mean,dropped:summary.missed60Hz,intervals:summary.intervals})
  }
  keep(name,normal)
  check(name+' idle sample stays on the cached post path', normal.path==='post' && normal.roomRedraws===0, normal.roomRedraws)
  if (name === 'phone') {
    let turns=0
    while (turns<5 && !await page.evaluate(roomCanvas+".dataset.studioRobotInView==='true'")) {
      await look(page,'Look right'); turns++
    }
    await page.until(roomCanvas+".dataset.studioRobotInView==='true'")
    await delay(1000)
    const turned=await measure(page)
    turned.compositor=await compositorSample(browser,page)
    keep('phone-right',{...turned,turns})
    check('phone idle robot is visible in the additional sample',turned.inView==='true' && turned.roomRedraws===0,turns)
  }
}
const versions = list => list.map(({version,paints,uploads})=>[version,paints,uploads])
const same = (a,b) => JSON.stringify(a)===JSON.stringify(b)
const listScreens = page=>page.evaluate('screenEvidence.screens()')
async function lifecycle(browser,page,name,targetId) {
  await page.evaluate('screenEvidence.watch()')
  const before=await listScreens(page), start=await page.evaluate('performance.now()')
  await delay(2400)
  const after=await listScreens(page), elapsed=await page.evaluate('performance.now()')-start
  check(name+' changes upload once and stay within 30 Hz', after.every((s,i)=>{
    const paints=s.paints-before[i].paints, uploads=s.uploads-before[i].uploads
    // A culled plane can coalesce canvas pictures into its next visible GPU upload.
    return s.version-before[i].version===paints && uploads<=paints && paints<=Math.ceil(elapsed*.03)
  }) && after.some((s,i)=>s.uploads>before[i].uploads),{elapsed,from:versions(before),to:versions(after)})
  await page.evaluate("window.visibilityEvents=[];document.addEventListener('visibilitychange',e=>visibilityEvents.push([document.hidden,e.isTrusted]))")
  const second=await browser.send('Target.createTarget',{url:'about:blank',background:false})
  try {
    const other=await attach(browser,second.targetId)
    await other.send('Page.bringToFront')
    await page.until("document.hidden && "+roomCanvas+".dataset.studioLoopMode==='suspended'")
    const hidden=versions(await listScreens(page))
    await delay(1200)
    check(name+' a genuinely hidden tab stops all paints and uploads',same(hidden,versions(await listScreens(page))),hidden)
  } finally {
    await browser.send('Target.activateTarget',{targetId})
    await browser.send('Target.closeTarget',{targetId:second.targetId})
  }
  await page.until("!document.hidden && "+roomCanvas+".dataset.studioLoopMode!=='suspended'")
  const events=await page.evaluate('visibilityEvents')
  check(name+' Chrome delivered trusted hide and show events',same(events,[[true,true],[false,true]]),events)
  const hiddenEnd=versions(await listScreens(page))
  await delay(1100)
  check(name+' animation resumes on return',!same(hiddenEnd,versions(await listScreens(page))))
  // At this phone size the native page ends with 23 CSS pixels of room still visible.
  // Supply just enough temporary scroll distance to cross the real observer boundary.
  const space = await page.evaluate(`(() => {
    const root = document.documentElement
    const missing = Math.max(0, Math.ceil(document.querySelector('#studio canvas').getBoundingClientRect().bottom
      + scrollY + innerHeight - root.scrollHeight + 2))
    if (missing) { const end = document.createElement('div'); end.id = 'scroll-distance-probe'; end.style.height = missing+'px'; document.body.append(end) }
    window.scrollTo({top:root.scrollHeight,behavior:'instant'}); return missing
  })()`)
  await page.until(roomCanvas+".dataset.studioLoopMode==='suspended'")
  const offscreen=versions(await listScreens(page))
  await delay(750)
  check(name+' leaving the room stops screen redraws',same(offscreen,versions(await listScreens(page))),{extraScrollPixels:space})
  await page.evaluate("document.getElementById('scroll-distance-probe')?.remove(); document.querySelector('#studio').scrollIntoView({behavior:'instant'})")
  await page.until(roomCanvas+".dataset.studioLoopMode!=='suspended'")
  await page.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  await page.until("screenEvidence.screens().every(s=>s.layer===1) && "+roomCanvas+".dataset.studioLoopMode==='on-demand'")
  const reduced=versions(await listScreens(page))
  const renderCount=await page.evaluate(roomCanvas+'.dataset.studioRenderCount')
  const textures={}
  for (const id of ids) textures[id]=await page.evaluate(`screenEvidence.texture('${id}')`)
  await delay(1700)
  const samePixels=await Promise.all(ids.map(async id=>textures[id]===await page.evaluate(`screenEvidence.texture('${id}')`)))
  check(name+' reduced motion keeps four stills, zero paints, zero uploads and zero room frames',
    samePixels.every(Boolean) && same(reduced,versions(await listScreens(page))) && renderCount===await page.evaluate(roomCanvas+'.dataset.studioRenderCount'),reduced)
  await snap(page,name+'-reduced')
  for (const id of ids) {
    const digest=createHash('sha256').update(Buffer.from(textures[id].split(',')[1],'base64')).digest('hex')
    if (references[id]) check(name+' '+id+' matches the desktop still',references[id].digest===digest)
    else references[id]={data:textures[id],digest}
  }
  await page.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'no-preference'}]})
  await page.until('screenEvidence.screens().every(s=>s.layer===2)')
}

async function artwork(page,name) {
  let cycle=1
  for (const id of ids) {
    await frameMonitor(page,id,name==='phone')
    for (const [index,seconds] of samples[id].entries()) {
      // 87,780 seconds is a common multiple of the four periods, including the
      // 20-question counter. Seek the private rAF observer forward, keeping the
      // production content, camera, shader, geometry and raycaster on their usual path.
      await page.evaluate(`screenEvidence.seek(${87780*cycle+seconds})`)
      await page.until('screenEvidence.reached')
      const file=`${name}-${id}-${index+1}`
      await snap(page,file)
      const target=(await listScreens(page)).find(s=>s.id===id)
      const texture = await page.evaluate(`screenEvidence.texture('${id}')`)
      const digest = createHash('sha256').update(Buffer.from(texture.split(',')[1],'base64')).digest('hex')
      captures.push({name:file,seconds,id,centre:target.centre,version:target.version,digest})
    }
    cycle++
  }
  check(name+' four room captures per loop',ids.every(id=>{
    const shots=captures.filter(c=>c.name.startsWith(name+'-') && c.id===id)
    return shots.length===4 && new Set(shots.map(s=>s.digest)).size>=3
  }))
}

async function verifyClips(page,name) {
  await page.evaluate('screenEvidence.fullPaint()')
  for (const [i,id] of ids.entries()) {
    const expected=captures.filter(c=>c.name.startsWith(name+'-') && c.id===id)
    const matches=[]
    for (const frame of expected) {
      await page.evaluate(`screenEvidence.seek(${87780*(i+5)+frame.seconds})`)
      await page.until('screenEvidence.reached')
      const data=await page.evaluate(`screenEvidence.texture('${id}')`)
      const full=createHash('sha256').update(Buffer.from(data.split(',')[1],'base64')).digest('hex')
      matches.push(full===frame.digest)
    }
    check(name+' '+id+' clipped paints match full-canvas pixels at four phases',matches.every(Boolean),matches)
  }
}

async function borderSamples(page, id) {
  const screen = (await listScreens(page)).find(s => s.id === id)
  const shots = []
  for (let i = 0; i < 3; i++) {
    shots.push((await page.send('Page.captureScreenshot', { format: 'png' })).data)
    if (i < 2) await delay(150)
  }
  return page.evaluate(`(async(images,inner,outer)=>{
    const frames=[]
    for(const image of images) {
      const img=new Image(); img.src='data:image/png;base64,'+image; await img.decode()
      const c=document.createElement('canvas'); c.width=img.width; c.height=img.height
      const g=c.getContext('2d'); g.drawImage(img,0,0); frames.push(g.getImageData(0,0,c.width,c.height))
    }
    const channel=(f,x,y,k)=>f.data[(Math.round(y*devicePixelRatio)*f.width+Math.round(x*devicePixelRatio))*4+k]
    const stats=[]
    for(let edge=0;edge<4;edge++) {
      let stable=0, peak=0, visible=0
      const next=(edge+1)%4
      for(let j=1;j<=24;j++) {
        const t=j/25
        const mix=(points,axis)=>points[edge][axis]*(1-t)+points[next][axis]*t
        const x=(mix(inner,'x')+mix(outer,'x'))/2,y=(mix(inner,'y')+mix(outer,'y'))/2
        if(x<0||y<0||x>=innerWidth||y>=innerHeight)continue
        let delta=0
        for(const f of frames.slice(1)) for(let k=0;k<3;k++) delta=Math.max(delta,Math.abs(channel(frames[0],x,y,k)-channel(f,x,y,k)))
        visible++; if(delta<=3)stable++; peak=Math.max(delta,peak)
      }
      stats.push({edge,visible,stable,peak})
    }
    return stats
  })(${JSON.stringify(shots)},${JSON.stringify(screen.corners)},${JSON.stringify(screen.outer)})`)
}

async function interaction(page,name,w,h,dpr) {
  // Reset the verifier-only screenshot clock and exercise normal trusted input.
  await room(page,w,h,dpr)
  await frameMonitor(page,'dissertation',name==='phone')
  const project=await hitPoint(page,'dissertation')
  await nativeClick(page,project,name==='phone')
  await page.until("document.querySelector('dialog:modal') && screenEvidence.screens().find(s=>s.id==='dissertation').border==='ffc779'")
  await delay(750)
  await snap(page,name+'-selected')
  const selectedEdges=await borderSamples(page,'dissertation')
  check(name+' selected project has the amber border and its project sheet',await page.evaluate("location.hash==='#project-dissertation'"),selectedEdges)
  await page.evaluate("document.querySelector('dialog:modal button[aria-label=Close]').click()")
  await page.until("!document.querySelector('dialog:modal')")
  if (name === 'phone') {
    // Closing a project restores the phone dock. Collapse it for the raised-screen capture.
    await page.evaluate("document.querySelector('button[aria-controls=studio-projects][aria-expanded=true]')?.click()")
    await page.until("document.querySelector('button[aria-controls=studio-projects]')?.getAttribute('aria-expanded')==='false'")
  }
  await delay(750)
  await frameMonitor(page,'studio',name==='phone')
  const target=await hitPoint(page,'studio')
  await page.send('Input.dispatchMouseEvent',{type:'mouseMoved',...target})
  await page.until("screenEvidence.screens().find(s=>s.id==='studio').border==='fff3d4' && "+roomCanvas+".style.cursor==='pointer'")
  await snap(page,name+'-hover')
  const hoverEdges=await borderSamples(page,'studio')
  check(name+' raised monitor has a white hover border and pointer cursor',true,{target,hoverEdges})
  const pose=await page.evaluate(`[...['studioYaw','studioPitch','studioFov'].map(key=>${roomCanvas}.dataset[key])]`)
  await page.evaluate(`window.researchBeforeLeave=null; document.addEventListener('click',()=>{ window.researchBeforeLeave={
    dialog:!!document.querySelector('dialog:modal'),hash:location.hash,pose:['studioYaw','studioPitch','studioFov'].map(key=>${roomCanvas}.dataset[key])
  }},{once:true})`)
  await nativeClick(page,target,name==='phone')
  await page.until('location.pathname === ' + JSON.stringify(RESEARCH_DESTINATION))
  const leaving=await page.evaluate('researchBeforeLeave')
  check(name+' raised activation uses same-document Next navigation with no sheet or camera move',leaving && !leaving.dialog && !leaving.hash && same(leaving.pose,pose),leaving)
  await page.send('Page.navigate',{url:base+'/'})
  await page.until("document.querySelector('#contact a[href=\"/writing\"]')")
  await page.evaluate("document.querySelector('#contact a[href=\"/writing\"]').focus()")
  await page.send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
  await page.send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13})
  await page.until("location.pathname==='/writing'")
  check(name+' footer Writing link works with Enter',true)
}

async function comparePreview(browser,page) {
  await page.send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]})
  await page.send('Emulation.setDeviceMetricsOverride',{width:1552,height:900,deviceScaleFactor:1,mobile:false})
  const url=pathToFileURL(resolve('design/assistant/direction-round3/preview/index.html')).href
  await page.send('Page.navigate',{url})
  await page.until("document.querySelectorAll('.shot .scr').length===4")
  await page.evaluate(`(async()=>{
    for(const b of document.querySelectorAll('.toggle')) if((b.dataset.dir==='2') !== (b.getAttribute('aria-pressed')==='true')) b.click()
    document.querySelector('.shot').scrollIntoView()
    document.documentElement.style.overflow='hidden'
    await document.fonts.ready
  })()`)
  const previewFonts=await page.evaluate("[...document.fonts].filter(f=>f.status==='loaded').map(f=>[f.family,f.weight])")
  check('preview comparison uses its Hanken Grotesk and IBM Plex Mono faces',
    ['Hanken Grotesk','IBM Plex Mono'].every(f=>previewFonts.some(x=>x[0]===f)),previewFonts)
  const diffs={}
  // The raised screen now follows the approved research cards instead of the 3 December preview.
  for (const id of ids.filter(id => id !== 'studio')) {
    const landscape=id==='studio'||id==='dissertation', w=landscape?768:400, h=landscape?432:640
    const replaced=await page.evaluate(`(async(id,data,w,h)=>{
      document.getElementById('paired-review')?.remove()
      const row=document.createElement('div');row.id='paired-review'
      row.style.cssText='position:fixed;left:0;top:0;display:flex;gap:12px;background:#0d0e12;z-index:1000'
      const face=document.querySelector('.shot[data-screen="'+id+'"] .scr').cloneNode(true)
      face.style.cssText='position:relative;transform:none;left:0;top:0;width:'+w+'px;height:'+h+'px;box-shadow:none'
      const img=new Image();img.src=data;await img.decode();img.style.cssText='display:block;max-width:none;width:'+w+'px;height:'+h+'px'
      row.append(face,img);document.body.append(row);window.scrollTo({top:0,behavior:'instant'})
      return {w:face.offsetWidth,h:face.offsetHeight}
    })(${JSON.stringify(id)},${JSON.stringify(references[id].data)},${w},${h})`)
    assert.deepEqual(replaced,{w,h})
    const clip={x:0,y:0,width:w*2+12,height:h,scale:1}
    const shot=await page.send('Page.captureScreenshot',{format:'webp',quality:94,clip})
    writeFileSync(join(output,'compare-'+id+'.webp'),Buffer.from(shot.data,'base64'))
    const png=await page.send('Page.captureScreenshot',{format:'png',clip})
    const diff=await page.evaluate(`(async(data,w,h)=>{
      const i=new Image();i.src='data:image/png;base64,'+data;await i.decode()
      const canvas=document.createElement('canvas');canvas.width=i.width;canvas.height=i.height
      const c=canvas.getContext('2d');c.drawImage(i,0,0)
      const a=c.getImageData(0,0,w,h).data,b=c.getImageData(w+12,0,w,h).data
      let error=0,near=0
      for(let k=0;k<a.length;k+=4){let maximum=0;for(let j=0;j<3;j++){const d=Math.abs(a[k+j]-b[k+j]);error+=d;maximum=Math.max(maximum,d)}if(maximum<=16)near++}
      return {meanAbsoluteChannelError:error/(3*w*h),shareWithin16:near/(w*h)}
    })(${JSON.stringify(png.data)},${w},${h})`)
    diffs[id]=diff
    check(id+' reduced-motion still matches the reference close-up', diff.meanAbsoluteChannelError<7 && diff.shareWithin16>.90,diff)
  }
  return diffs
}
async function main() {
  let comparison
  try {
    for (const [name,w,h,dpr] of [['desktop',1440,900,1],['phone',390,844,2]]) {
      const browser=await launchChrome()
      try {
        const {targetInfos}=await browser.send('Target.getTargets'), targetId=targetInfos.find(t=>t.type==='page').targetId
        const page=await attach(browser,targetId)
        await isolatedDocument(browser,page)
        await page.send('Page.addScriptToEvaluateOnNewDocument',{source:'('+instrument.toString()+')()'})
        await room(page,w,h,dpr)
        await idleCost(browser,page,name)
        if (baseline) continue
        // Only the timing sample needs isolation headers. Exercise the shipped document for every interaction.
        await page.send('Fetch.disable'); browser.listen(()=>{})
        await room(page,w,h,dpr)
        measurements[name].fonts=await page.evaluate("performance.getEntriesByType('resource').filter(r=>r.name.includes('.woff2')).map(r=>({file:r.name.split('/').pop(),bytes:r.encodedBodySize}))")
        await lifecycle(browser,page,name,targetId)
        await artwork(page,name)
        await verifyClips(page,name)
        await interaction(page,name,w,h,dpr)
        if (name==='phone') comparison=await comparePreview(browser,page)
      } finally {await browser.close()}
    }
  } finally {
    const buildId = readFileSync(resolve(process.env.STUDIO_BUILD_DIR || '.next', 'BUILD_ID'), 'utf8').trim()
    save('verification.json',{buildId,baseline,checks,measurements,captures,comparison})
  }
}
await main()
