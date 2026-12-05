// STUDIO_BASE=http://127.0.0.1:4363 node scripts/verify-studio-inspect.mjs [evidence-directory] [--layout-only]
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import sharp from 'sharp'
import { connect, newPage, navigate, evaluate, waitFor } from '../design/studio-refinement/build-v01/render/method/studio-cdp.mjs'

const base = process.env.STUDIO_BASE || 'http://127.0.0.1:4363'
const output = resolve(process.argv.slice(2).find(arg => !arg.startsWith('--')) || 'design/assistant/direction-round3/r3-inspect2')
const record = new Set(['1440x900','1280x720','1024x768','390x844','360x800','320x568','844x390'])
const matrix = [[1440,900],[1280,720],[1024,768],[390,844],[360,800],[320,568],[844,390],[1920,1080],[2560,1440],[1366,768],[414,896],[430,932],[320,844],[375,667],[667,375],[568,320],[320,480],[320,500],[320,400],[320,360],[480,270]]
const uprightTablets = [[768,1024],[820,1180],[834,1194],[912,1368],[1024,1366]]
const readers = new Set(['320x400','320x360','480x270'])
const canvas = "document.querySelector('#studio canvas')"
const button = "document.getElementById('studio-inspect-switch')"
const checks = [], layouts = {}, times = {}, heightSweeps = {}, errors = []
const check = (label, ok, detail) => { checks.push({label,passed:!!ok,...(!ok && {detail})}); console.log((ok?'PASS  ':'FAIL  ')+label,ok?'':detail) }
mkdirSync(output,{recursive:true})

// The scene and camera come from Three's actual render pass. Its projected visor vertices are
// independent of the overlay's protective rectangle. The performance probe wraps only submitted frames.
function instrument() {
  const hook = window.__THREE_DEVTOOLS__ = new EventTarget()
  let scene, camera, renderer, gl, timer, renderCallback, recording = false
  let frames = [], pending = [], originalMaps
  const modes = [], arrivals = []
  const names = {'Coffee on coaster':'coffee','Compact frosted pastel keyboard':'keyboards','Listening headphones on desk':'music'}
  const members = new Map()
  let projection
  let pulses = 0
  document.addEventListener('animationstart', e => { if(e.target?.id === 'studio-inspect-switch') pulses++ })
  new MutationObserver(() => {
    const room = document.querySelector('[data-arrival="arriving"]')
    const hint = room?.querySelector('p[data-kind="ready"]')
    if(hint && !arrivals.length) arrivals.push({text:hint.textContent,opacity:getComputedStyle(hint).opacity})
  }).observe(document,{subtree:true,childList:true,attributes:true,attributeFilter:['data-arrival','data-kind']})
  hook.addEventListener('observe',({detail}) => {
    if (detail.isWebGLRenderer) { renderer=detail; gl=renderer.getContext(); timer=gl.getExtension('EXT_disjoint_timer_query_webgl2') }
    if (!detail.isScene) return
    // Keep independent references to the original vertices before the renderer
    // batches the desk objects. The verifier never reads the placement inputs.
    detail.addEventListener('childadded',({child:group}) => {
      if (!names[group.name]) return
      const meshes = []
      members.set(group,meshes)
      group.addEventListener('childadded',({child}) => { if (child.isMesh) meshes.push(child) })
    })
    const previous=detail.onBeforeRender
    detail.onBeforeRender=function(r,world,cam,...rest) {
      if(!scene && cam.isPerspectiveCamera && world.getObjectByName('studio monitor')) {scene=world;camera=cam}
      return previous.call(this,r,world,cam,...rest)
    }
  })
  const studio=() => document.querySelector('#studio canvas')
  function trackMix(el) {
    const value = Number(el.dataset.studioInspectMix || 0)
    if (modes.at(-1) !== value) modes.push(value)
  }
  const raf=window.requestAnimationFrame.bind(window)
  window.requestAnimationFrame=cb=>raf(stamp=>{
    const el=studio(),before=el?.dataset.studioRenderCount, main=cb===renderCallback
    if(!recording || !main) {
      const result=cb(stamp)
      if(el && before!==el.dataset.studioRenderCount) {renderCallback=cb; trackMix(el)}
      return result
    }
    const query=timer && gl.createQuery()
    if(query) gl.beginQuery(timer.TIME_ELAPSED_EXT,query)
    const t=performance.now()
    try {return cb(stamp)} finally {
      const cpu=performance.now()-t
      if(query) gl.endQuery(timer.TIME_ELAPSED_EXT)
      if(el && before!==el.dataset.studioRenderCount) {
        trackMix(el)
        const row={at:stamp,cpu,gpu:null,mix:Number(el.dataset.studioInspectMix||0),draws:+el.dataset.studioDrawCalls}
        frames.push(row)
        if(query) pending.push({query,row})
      } else if(query) gl.deleteQuery(query)
    }
  })
  const surfaces=()=>['studio','dissertation','copilot','typeforge'].map(id=>scene.getObjectByName(id+' monitor').children.find(obj=>obj.material?.map?.isCanvasTexture))
  function geometry() {
    const host=studio().getBoundingClientRect()
    const key=[host.x,host.y,host.width,host.height,...camera.projectionMatrix.elements,...camera.matrixWorld.elements].join(',')
    if(projection?.key===key)return projection
    const p=camera.position.clone()
    const pixel=v=>{v.project(camera);return [host.x+(v.x+1)*host.width/2,host.y+(1-v.y)*host.height/2]}
    const box=points=>{
      const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys)
      return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y}
    }
    const objects={}
    for(const [group,meshes] of members) {
      if(group.parent!==scene||!meshes.length)continue
      const lo=p.clone().set(Infinity,Infinity,Infinity),hi=p.clone().set(-Infinity,-Infinity,-Infinity)
      for(const mesh of meshes){
        const a=mesh.geometry.attributes.position
        for(let i=0;i<a.count;i++){p.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld);lo.min(p);hi.max(p)}
      }
      const points=[]
      for(const x of [lo.x,hi.x])for(const y of [lo.y,hi.y])for(const z of [lo.z,hi.z])points.push(pixel(p.set(x,y,z)))
      objects[names[group.name]]=box(points)
    }
    const screens=surfaces().map(mesh=>{
      const a=mesh.geometry.attributes.position
      return box(Array.from({length:a.count},(_,i)=>pixel(p.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld))))
    })
    projection={key,screens,objects}
    return projection
  }
  function faceBox() {
    const mesh=scene?.getObjectByName('APA_face')
    if(!mesh || !camera) return null
    const a=mesh.geometry.attributes.position, p=camera.position.clone(), host=studio().getBoundingClientRect()
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity
    for(let i=0;i<a.count;i++){
      p.fromBufferAttribute(a,i).applyMatrix4(mesh.matrixWorld).project(camera)
      if(p.z < -1 || p.z > 1) continue
      const x=host.x+(p.x+1)*host.width/2, y=host.y+(1-p.y)*host.height/2
      x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
    }
    return x1<host.left || x0>host.right || y1<host.top || y0>host.bottom ? null : {x:x0,y:y0,w:x1-x0,h:y1-y0}
  }
  function getLayout(){
    const rect=el=>{const r=el.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}
    const reader=document.querySelector('[data-reading-view] [data-inspect-reader]')
    const notes=reader?{reader:rect(reader)}:Object.fromEntries([...document.querySelectorAll('[data-note]')].map(el=>[el.dataset.note,rect(el)]).filter(([,r])=>r.w>1))
    const pins=Object.fromEntries([...document.querySelectorAll('[data-leader]')].filter(g=>g.getClientRects().length&&getComputedStyle(g).display!=='none'&&g.querySelector('path').hasAttribute('d')).map(g=>[g.dataset.leader,[+g.lastElementChild.getAttribute('cx'),+g.lastElementChild.getAttribute('cy')]]))
    const {screens,objects}=geometry()
    const tagInk={}
    for(const id of ['music','keyboards','coffee']){
      if(!notes[id]||!pins[id])continue
      const g=document.querySelector('[data-leader="'+id+'"]'),path=g.querySelector('path')
      const matrix=g.getScreenCTM(), point=(x,y)=>new DOMPoint(x,y).matrixTransform(matrix)
      const commands=path.getAttribute('d').match(/[MHV][^MHV]*/g)
      let [x,y]=commands[0].slice(1).trim().split(/\s+/).map(Number)
      const segments=[]
      for(const command of commands.slice(1)){
        const from=point(x,y)
        if(command[0]==='H')x=Number(command.slice(1));else y=Number(command.slice(1))
        const to=point(x,y),r=parseFloat(getComputedStyle(path).strokeWidth)/2
        segments.push({x:Math.min(from.x,to.x)-r,y:Math.min(from.y,to.y)-r,w:Math.abs(from.x-to.x)+2*r,h:Math.abs(from.y-to.y)+2*r})
      }
      const ring=g.querySelector('circle'),r=rect(ring),s=parseFloat(getComputedStyle(ring).strokeWidth)/2
      tagInk[id]={ring:{x:r.x-s,y:r.y-s,w:r.w+2*s,h:r.h+2*s},segments}
    }
    const folded={}, manual=[]
    for(const el of reader?[reader]:document.querySelectorAll('details[data-folded]')){
      const summary=el.querySelector('summary'),range=document.createRange()
      range.selectNodeContents(summary)
      const rows=Array.from(range.getClientRects())
      const id=el===reader?'reader':el.dataset.note
      folded[id]={lines:rows.length,fits:rows.every(row=>row.right<=summary.getBoundingClientRect().right+.1)}
      if(el.open)manual.push(id)
    }
    const controls=[...document.querySelectorAll('#studio [data-projects-open] :is(button,a[href])')]
      .filter(el=>el.getClientRects().length&&getComputedStyle(el).visibility==='visible').map(rect)
    const b=document.getElementById('studio-inspect-switch')
    const ask=document.querySelector('#studio [data-projects-open] button[aria-haspopup="dialog"]')
    return {notes,pins,screens,objects,tagInk,folded,manual,reader:!!reader,controls,button:rect(b),ask:ask&&ask.getClientRects().length?rect(ask):null,face:faceBox(),viewport:[innerWidth,innerHeight],text:document.querySelector('[data-placed]')?.innerText}
  }
  window.inspectEvidence={
    ready:()=>!!(scene&&renderer&&renderCallback),
    remember(){originalMaps=surfaces().map(s=>s.material.map)},
    faces(){return surfaces().map((s,i)=>({original:s.material.map===originalMaps[i],layer:s.layers.mask,version:s.material.map.version,uuid:s.material.map.uuid}))},
    layout:getLayout,
    async sweep() {
      const minimum={},failures=new Set(),start=performance.now()
      let samples=0
      do {
        await new Promise(requestAnimationFrame)
        const stats=window.inspectClearances(getLayout())
        for(const [name,value] of Object.entries(stats.gaps))if(value!==null)minimum[name]=Math.min(minimum[name]??Infinity,value)
        stats.failures.forEach(f=>failures.add(f))
        samples++
      } while(performance.now()-start<3600)
      return {minimum,failures:[...failures],samples,ms:performance.now()-start}
    },
    start(){recording=true;frames=[];pending=[]},
    stop(){recording=false},
    results(){
      const invalid=timer&&gl.getParameter(timer.GPU_DISJOINT_EXT)
      for(let i=pending.length-1;i>=0;i--){
        const {query,row}=pending[i]
        if(!invalid&&!gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE))continue
        if(!invalid) row.gpu=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6
        gl.deleteQuery(query);pending.splice(i,1)
      }
      const debug=gl.getExtension('WEBGL_debug_renderer_info')
      return {frames,pending:pending.length,timer:!!timer,renderer:debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL)}
    },
    transitions(){return {pulses,arrivals,modes}},
  }
}
const probe='window.inspectClearances='+clearances.toString()+'; ('+instrument.toString()+')(); document.addEventListener("DOMContentLoaded",()=>{const s=document.createElement("style");s.textContent="html{scrollbar-width:none}";document.head.append(s)})'
async function key(page, name) {
  const code=name==='Enter'?13:27
  const event={key:name,code:name,windowsVirtualKeyCode:code,nativeVirtualKeyCode:code}
  await page.s('Input.dispatchKeyEvent',name==='Enter' ? {type:'keyDown',text:'\r',unmodifiedText:'\r',...event} : {type:'rawKeyDown',...event})
  await page.s('Input.dispatchKeyEvent',{type:'keyUp',...event})
}
async function settle(page) {
  await waitFor(page,`${button} && ${canvas}?.dataset.studioArrival==='settled' && ${canvas}.dataset.assistantCardCount!==undefined && window.inspectEvidence.ready() && document.fonts.status==='loaded'`,90000)
}
async function shot(page,name,w,h) {
  const {data}=await page.s('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})
  await sharp(Buffer.from(data,'base64')).resize(w,h,{fit:'fill'}).webp({quality:85}).toFile(join(output,name+'.webp'))
}
function clearances(layout) {
  const separation=(a,b)=>Math.hypot(Math.max(a.x-b.x-b.w,b.x-a.x-a.w,0),Math.max(a.y-b.y-b.h,b.y-a.y-a.h,0))
  const gaps={screen:null,notes:null,face:null,button:null,ask:null,controls:null,object:null,ring:null,leader:null}
  const failures=[]
  const measure=(key,rect,obstacle,label)=>{
    const gap=separation(rect,obstacle)
    gaps[key]=Math.min(gaps[key]??Infinity,gap)
    if(gap===0)failures.push(label)
  }
  const entries=Object.entries(layout.notes)
  for(const [i,[id,rect]] of entries.entries()){
    for(const [other,b] of entries.slice(i+1))measure('notes',rect,b,id+' / '+other)
    if(layout.face)measure('face',rect,layout.face,id+' / visor')
    measure('button',rect,layout.button,id+' / switch')
    if(layout.ask)measure('ask',rect,layout.ask,id+' / Ask')
    layout.controls.forEach((b,j)=>measure('controls',rect,b,id+' / control '+j))
    if(!layout.manual.includes(id))layout.screens.forEach((b,j)=>measure('screen',rect,b,id+' / screen '+j))
  }
  const obstacles=[...entries,...layout.controls.map((b,i)=>['control '+i,b])]
  if(layout.screens.length!==4||Object.keys(layout.objects).length!==3)failures.push('missing projected geometry')
  for(const id of ['music','keyboards','coffee']){
    if(!layout.notes[id])continue
    const ink=layout.tagInk[id],object=layout.objects[id]
    if(!ink||!object){failures.push(id+' missing pin, leader or object');continue}
    const [w,h]=layout.viewport,r=ink.ring
    if(r.x<0||r.y<0||r.x+r.w>w||r.y+r.h>h)failures.push(id+' pin outside viewport')
    for(const [other,b] of obstacles){
      measure('object',b,object,other+' / '+id+' object')
      measure('ring',b,ink.ring,other+' / '+id+' pin')
      if(other!==id)ink.segments.forEach(s=>measure('leader',b,s,other+' / '+id+' leader'))
    }
  }
  for(const [id,heading] of Object.entries(layout.folded))if(heading.lines!==1||!heading.fits)failures.push(id+' heading wraps')
  return {gaps,failures}
}
async function layoutRun(cdp,w,h,reduced=false,direct=false) {
  const id=w+'x'+h+(reduced?'-reduced':'')+(direct?'-direct':'')
  const phone=w<h&&w<768
  const noFloat = `const original=WebGL2RenderingContext.prototype.getExtension;
    WebGL2RenderingContext.prototype.getExtension=function(name) {
      return /^EXT_color_buffer_(half_)?float$/.test(name) ? null : original.call(this,name)
    };`
  const page=await newPage(cdp,{width:w,height:h,dpr:phone?2:1,reducedMotion:reduced,probe:direct?noFloat+probe:probe})
  try {
    await page.s('Page.bringToFront')
    if(phone) await page.s('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:5})
    await navigate(page,base+'/');await settle(page)
    if(direct)check(id+' uses the direct renderer',await evaluate(page,`${canvas}.dataset.studioRenderPath==='direct'`))
    await evaluate(page,'window.inspectEvidence.remember()')
    const question=await evaluate(page,`getComputedStyle(${button}.previousElementSibling).display!=='none'`)
    if(w===1440 || w===390 || w===1280) check(id+' shows the question at the approved widths',question===(w!==1280),question)
    if(record.has(id))await delay(1250)
    await evaluate(page,`window.inspectButton=${button}; window.inspectButton.focus()`);await key(page,'Enter')
    await waitFor(page,`${canvas}?.dataset.studioInspectMix==='1.000' && !!document.querySelector('[data-placed="true"]')`)
    await delay(180)
    const layout=await evaluate(page,'window.inspectEvidence.layout()')
    const initial=clearances(layout), sweep=await evaluate(page,'inspectEvidence.sweep()')
    const gaps={...initial.gaps}
    for(const [name,value] of Object.entries(sweep.minimum))gaps[name]=Math.min(gaps[name]??Infinity,value)
    const failures=[...new Set([...initial.failures,...sweep.failures])]
    check(id+' uses the individual notes or the agreed small-window reader',layout.reader===readers.has(w+'x'+h),layout)
    check(id+' samples the layout and the moving visor for a complete robot beat',sweep.samples>1&&sweep.ms>=3500,sweep)
    check(id+' notes and tags clear all four screen faces',gaps.screen>0,failures)
    check(id+' tags expose their objects, pins and leaders to every label and control',
      !failures.length&&Object.keys(layout.objects).length===3,{failures,gaps})
    check(id+' every folded heading fits on one line',Object.values(layout.folded).every(f=>f.lines===1&&f.fits),layout.folded)
    const {nodes}=await page.s('Accessibility.getFullAXTree')
    check(id+' all three room tags remain available to screen readers',['SPECIALTY COFFEE','CUSTOM MECHANICAL KEYBOARDS','LISTENING TO AND MAKING MUSIC']
      .every(text=>nodes.some(node=>!node.ignored&&node.name?.value===text)))
    layouts[id]={...layout,gaps,sweep}
    const inBounds=Object.values(layout.notes).every(n=>n.x >= -1 && n.y >= -1 && n.x+n.w<=w+1 && n.y+n.h<=h+1)
    check(id+' notes clear one another, the visor and the switch',inBounds&&(layout.reader||gaps.notes>0)&&gaps.button>0&&(gaps.face===null||gaps.face>0),gaps)
    if(w>=768&&w<h)check(id+' notes clear the tablet Ask entry throughout the robot beat',!!layout.ask&&gaps.ask>0,gaps.ask)
    check(id+' pins end on visible notes',layout.reader?Object.keys(layout.pins).length===0:Object.keys(layout.notes).filter(n=>n!=='build').every(n=>layout.pins[n]?.every(Number.isFinite)),Object.keys(layout.pins))
    if(phone) check(id+' way out sits above Ask',!!layout.ask&&layout.button.y+layout.button.h<=layout.ask.y&&layout.ask.y-layout.button.y-layout.button.h<30,{button:layout.button,ask:layout.ask})
    if(phone&&!layout.reader) check(id+' leaves both front-facing project drawings exposed',layout.notes.projects.y>=layout.pins.projects[1] && layout.notes.research.y+layout.notes.research.h<=layout.pins.research[1],{notes:layout.notes,pins:layout.pins})
    check(id+' keeps focus and announces inspection',await evaluate(page,`${button}===document.activeElement && ${button}.getAttribute('aria-pressed')==='true' && ${button}.parentElement.querySelector('[aria-live="polite"]').textContent==='Inspect mode on.' && getComputedStyle(document.querySelector('#studio > header')).visibility==='hidden'`))
    const before=await evaluate(page,`({faces:inspectEvidence.faces(), ink:+${canvas}.dataset.studioInspectDraws,room:+${canvas}.dataset.studioRoomRenders})`)
    await delay(250)
    const after=await evaluate(page,`({faces:inspectEvidence.faces(), ink:+${canvas}.dataset.studioInspectDraws,room:+${canvas}.dataset.studioRoomRenders})`)
    check(id+' draws the four static blueprints outside the cached edge pass',before.faces.every(f=>!f.original&&f.layer===2)&&before.ink>0&&JSON.stringify(before)===JSON.stringify(after),{before,after})
    if(record.has(id))await shot(page,id+'-inspect',w,h)
    if(layout.reader){
      await evaluate(page,"document.querySelector('[data-inspect-reader] > summary').focus()");await key(page,'Enter')
      await waitFor(page,"document.querySelector('[data-inspect-reader]').open")
      const opened=await evaluate(page,'inspectEvidence.layout()')
      const content=await evaluate(page,`(()=>{
        const reader=document.querySelector('[data-inspect-reader]'),list=reader.lastElementChild
        const headings=[...list.querySelectorAll('h3')].filter(el=>el.getClientRects().length&&getComputedStyle(el).display!=='none').map(el=>el.textContent)
        list.focus();list.scrollTop=list.scrollHeight
        const last=list.querySelector('[data-note="beat"] p').getBoundingClientRect(),area=list.getBoundingClientRect()
        return {headings,scrolled:list.scrollTop>0,focused:document.activeElement===list,endVisible:last.bottom<=area.bottom+1&&last.bottom>area.top,
          inkVisible:document.querySelector('[data-reading-view] > svg').getClientRects().length>0}
      })()`)
      check(id+' Notes opens in reading order and scrolls to One beat without leaders',content.scrolled&&content.focused&&content.endVisible&&!content.inkVisible&&
        JSON.stringify(content.headings)===JSON.stringify(['How this studio is built','Dissertation and research','Projects','Ask','One beat']),content)
      check(id+' the open reader clears the visor and controls',opened.manual.includes('reader')&&!clearances(opened).failures.length,clearances(opened))
      layouts[id].readerOpen={box:opened.notes.reader,content}
    }
    for(const n of Object.keys(layout.folded).filter(n=>n!=='reader')){
      await evaluate(page,`document.querySelector('details[data-note="${n}"] summary').focus()`);await key(page,'Enter')
      await waitFor(page,`document.querySelector('details[data-note="${n}"]').open && !!document.querySelector('[data-placed]')`)
      const opened=await evaluate(page,'inspectEvidence.layout()'),expanded=clearances(opened)
      check(id+' expanded '+n+' clears other notes, visor, controls and shown tags',
        opened.manual.length===1&&opened.manual[0]===n&&!expanded.failures.length,expanded)
      if(id==='1024x768'&&n==='build')await shot(page,id+'-build-open',w,h)
      await evaluate(page,`document.querySelector('details[data-note="${n}"] summary').click()`)
      await waitFor(page,`!document.querySelector('details[data-note="${n}"]').open`)
    }
    await key(page,'Escape')
    await waitFor(page,`${button}.getAttribute('aria-pressed')==='false' && ${canvas}.dataset.studioInspectMix==='0.000'`)
    check(id+' restores focus, words and all original loop textures',await evaluate(page,`document.activeElement===window.inspectButton && window.inspectButton===${button} && ${button}.textContent.includes('Inspect the studio') && ${button}.parentElement.querySelector('[aria-live="polite"]').textContent==='Inspect mode off.' && getComputedStyle(document.querySelector('#studio > header')).visibility==='visible' && inspectEvidence.faces().every(f=>f.original)`))
    if(reduced || id==='1440x900'){
      const old=await evaluate(page,'inspectEvidence.transitions()')
      await key(page,'Enter');await waitFor(page,`${canvas}.dataset.studioInspectMix==='1.000'`);await key(page,'Escape')
      const again=await evaluate(page,'inspectEvidence.transitions()')
      check(id+' invitation glows only once per visit and respects reduced motion',again.pulses===(reduced?0:1)&&again.pulses===old.pulses,again)
      if(reduced)check(id+' switches both ways in a single frame',old.modes.includes(0)&&old.modes.includes(1)&&old.modes.every(m=>m===0||m===1),old.modes)
      if(!reduced)check(id+' shows the arrival hint before the switch',old.arrivals.some(a=>a.text.includes('Drag to look around')&&+a.opacity>0),old.arrivals)
    }
    if(id==='1440x900') {
      await waitFor(page,`${canvas}.dataset.studioInspectMix==='0.000'`)
      const yaw=`${canvas}.dataset.studioYaw`
      const home=await evaluate(page,yaw)
      await evaluate(page,`document.querySelector('button[aria-label="Look left"]').click()`)
      await waitFor(page,`${yaw}!==${JSON.stringify(home)}`)
      const previous=await evaluate(page,yaw)
      await evaluate(page,`${button}.click()`);await waitFor(page,`${canvas}.dataset.studioInspectMix==='1.000'`)
      const held=await evaluate(page,yaw)
      await key(page,'Escape');await waitFor(page,`${canvas}.dataset.studioInspectMix==='0.000'`)
      check(id+' holds the home camera while reading and restores the prior direction',held===home&&(await evaluate(page,yaw))===previous,{home,held,previous})
    }
  } finally {await page.close()}
}

async function sweepHeights(cdp,w,first,last) {
  const page=await newPage(cdp,{width:w,height:first,dpr:1,reducedMotion:true,probe})
  try {
    await page.s('Page.bringToFront')
    await navigate(page,base+'/');await settle(page)
    await evaluate(page,`${button}.click()`)
    await waitFor(page,`${canvas}.dataset.studioInspectMix==='1.000' && !!document.querySelector('[data-placed="true"]')`)
    const ranges=[],failures=[]
    for(let height=first;height<=last;height++){
      await page.s('Emulation.setDeviceMetricsOverride',{width:w,height,deviceScaleFactor:1,mobile:false})
      const result=await evaluate(page,`new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>{
        const layout=inspectEvidence.layout(), result=inspectClearances(layout)
        done({mode:layout.reader?'Notes':Object.keys(layout.folded).sort().join(' + ')||'all open',
          placed:!!document.querySelector('[data-placed]'), failures:result.failures})
      }))))`)
      if(!result.placed||result.failures.length)failures.push({height,...result})
      if(ranges.at(-1)?.mode===result.mode)ranges.at(-1).last=height
      else ranges.push({first:height,last:height,mode:result.mode})
    }
    heightSweeps[w]={ranges,failures}
    check(w+'px width keeps its closed layout clear at every CSS pixel from '+first+' to '+last+' high',!failures.length,failures.slice(0,5))
  } finally {await page.close()}
}
function summary(sample) {
  const stat=key=>{const a=sample.frames.map(f=>f[key]).filter(Number.isFinite).sort((a,b)=>a-b);return {n:a.length,mean:a.length?a.reduce((s,n)=>s+n,0)/a.length:null,p95:a.length?a[Math.ceil(a.length*.95)-1]:null}}
  return {submitted:sample.frames.length,cpu:stat('cpu'),gpu:stat('gpu'),timer:sample.timer,renderer:sample.renderer}
}
async function performanceRun(cdp,w,h) {
  const page=await newPage(cdp,{width:w,height:h,dpr:w<640?2:1,probe})
  const id=w+'x'+h
  try {
    await page.s('Page.bringToFront')
    await page.s('Fetch.enable',{patterns:[{urlPattern:base+'/*',resourceType:'Document',requestStage:'Response'}]})
    cdp.on(async e=>{
      if(e.sessionId!==page.sessionId||e.method!=='Fetch.requestPaused')return
      const p=e.params
      await page.s('Fetch.continueResponse',{requestId:p.requestId,responseCode:p.responseStatusCode,responseHeaders:[...p.responseHeaders,
        {name:'Cross-Origin-Opener-Policy',value:'same-origin'},{name:'Cross-Origin-Embedder-Policy',value:'require-corp'}]})
    })
    await navigate(page,base+'/');await settle(page);await delay(750)
    const read=()=>evaluate(page,`({ink:+(${canvas}.dataset.studioInspectDraws||0),room:+${canvas}.dataset.studioRoomRenders})`)
    const measure=async(action)=>{
      const start=await read();await evaluate(page,'inspectEvidence.start()');await action()
      await evaluate(page,'inspectEvidence.stop()');await waitFor(page,'inspectEvidence.results().pending===0',9000)
      const end=await read(), r=await evaluate(page,'inspectEvidence.results()')
      return {...summary(r),ink:end.ink-start.ink,room:end.room-start.room,frames:r.frames}
    }
    const set=async(on)=>{await evaluate(page,`${button}.click()`);await waitFor(page,`${canvas}.dataset.studioInspectMix==='${on?'1.000':'0.000'}'`)}
    const colour=await measure(()=>delay(6000))
    const entry=await measure(()=>set(true))
    const rest=await measure(()=>delay(6000))
    const exit=await measure(()=>set(false))
    const warm=await measure(()=>set(true))
    times[id]={colour,entry,rest,exit,warm}
    check(id+' inspect at rest keeps the room and drawing caches',rest.ink===0&&rest.room===0&&colour.room===0,rest)
    check(id+' both fades submit intermediate frames',entry.frames.some(f=>f.mix>0&&f.mix<1)&&exit.frames.some(f=>f.mix>0&&f.mix<1),{entry:entry.submitted,exit:exit.submitted})
    check(id+' hardware timer covers every submitted sample',[colour,entry,rest,exit,warm].every(s=>s.timer&&s.gpu.n===s.submitted))
  } finally {await page.close()}
}

const port=Number(process.env.STUDIO_INSPECT_DEBUG_PORT ?? 9372), endpoint='http://127.0.0.1:'+port+'/json/version'
const busy=await fetch(endpoint).then(()=>true,()=>false)
assert.ok(!busy,'CDP port '+port+' is in use')
const chrome=process.env.STUDIO_CHROME_BIN || [join(process.env.ProgramFiles||'', 'Google/Chrome/Application/chrome.exe'),'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome'].find(existsSync)
assert.ok(chrome,'Set STUDIO_CHROME_BIN to the Chrome executable')
const profile=await mkdtemp(join(tmpdir(),'portfolio-inspect-chrome-'))
const child=spawn(chrome,['--headless=new','--remote-debugging-port='+port,'--user-data-dir='+profile,'--no-first-run','--no-default-browser-check',
  '--disable-extensions','--disable-background-networking','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--window-size=1600,1000','about:blank'],
{windowsHide:true,shell:false,stdio:'ignore'})
const exited=new Promise(done=>{child.once('exit',done);child.once('error',done)})
let cdp
try {
  let version
  for(let i=0;i<100&&!version;i++){try{version=await(await fetch(endpoint)).json()}catch{await delay(150)}}
  assert.ok(version?.webSocketDebuggerUrl,'Private Chrome did not start')
  cdp=await connect(version.webSocketDebuggerUrl)
  cdp.on(e=>{if(e.method==='Runtime.exceptionThrown')errors.push(e.params.exceptionDetails.exception?.description||e.params.exceptionDetails.text)})
  for(const [w,h] of [...matrix,...uprightTablets]) {try{await layoutRun(cdp,w,h)}catch(e){check(w+'x'+h+' browser run',false,e.message)}}
  await layoutRun(cdp,390,844,true)
  await layoutRun(cdp,1024,768,false,true)
  await sweepHeights(cdp,320,340,932)
  await sweepHeights(cdp,480,250,510)
  if(!process.argv.includes('--layout-only'))for(const [w,h] of [[1440,900],[390,844]])await performanceRun(cdp,w,h)
  check('no uncaught browser errors',errors.length===0,errors)
} finally {
  if(cdp){await cdp.send('Browser.close').catch(()=>{});cdp.close()}else child.kill()
  await Promise.race([exited,delay(3000)])
  if(child.exitCode===null){child.kill();await exited}
  assert.equal(dirname(resolve(profile)),resolve(tmpdir()))
  assert.ok(basename(profile).startsWith('portfolio-inspect-chrome-'))
  await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:200})
  const buildId=readFileSync('.next/BUILD_ID','utf8').trim()
  writeFileSync(join(output,'verification.json'),JSON.stringify({buildId,checks,layouts,heightSweeps,times,errors},null,2)+'\n')
}
console.log(checks.filter(c=>c.passed).length+' passed, '+checks.filter(c=>!c.passed).length+' failed')
if(checks.some(c=>!c.passed))process.exitCode=1
