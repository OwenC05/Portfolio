/* eslint-disable @typescript-eslint/no-require-imports -- Studio tests load production TS on Node. */
const test = require('node:test')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const { readFileSync, existsSync } = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const root = path.resolve(__dirname, '../..')
const cache = new Map()
function load(name) {
  let file = path.resolve(root, name)
  if (!path.extname(file)) file += existsSync(file + '.ts') ? '.ts' : '.tsx'
  if (cache.has(file)) return cache.get(file)
  const js = ts.transpileModule(readFileSync(file, 'utf8'), {
    fileName: file, compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  }).outputText
  const result = {}
  const local = id => id.endsWith('.css') ? { default: new Proxy({}, {get: (_, k) => String(k)}) }
    : id.startsWith('@/') ? load(id.slice(2))
    : id.startsWith('.') ? load(path.resolve(path.dirname(file), id)) : require(id)
  new Function('exports','require','process',js)(result,local,{env:{STUDIO_BUILD_REVISION:'123456789abcdef',STUDIO_BUILD_DATE:'2026-12-04'}})
  cache.set(file,result)
  return result
}

test('the Next config inlines exactly the public revision and UTC build date, with git and no-git fallbacks', () => {
  const url = pathToFileURL(path.join(root,'next.config.mjs')).href
  const source = `import config from ${JSON.stringify(url)}; console.log(JSON.stringify(config.env))`
  function read(env) {
    return JSON.parse(execFileSync(process.execPath,['--input-type=module','-e',source],{cwd:root,env,encoding:'utf8',windowsHide:true}))
  }
  const day = new Date().toISOString().slice(0,10)
  const env = {...process.env}
  delete env.VERCEL_GIT_COMMIT_SHA
  const sha = execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8',windowsHide:true}).trim()
  assert.deepEqual(read(env), {STUDIO_BUILD_REVISION:sha, STUDIO_BUILD_DATE:day})
  assert.deepEqual(read({...env,VERCEL_GIT_COMMIT_SHA:'a'.repeat(40)}), {STUDIO_BUILD_REVISION:'a'.repeat(40),STUDIO_BUILD_DATE:day})
  for (const key of Object.keys(env)) if (key.toLowerCase()==='path') delete env[key]
  assert.deepEqual(read({...env,PATH:path.join(root,'missing-git-directory')}), {STUDIO_BUILD_REVISION:'LOCAL BUILD',STUDIO_BUILD_DATE:day})
})

test('both recorded rows in the rendered notes carry their own measured revision and date', () => {
  const { inspectRecord } = load('components/studio/inspect/verified-record')
  const { default: Notes } = load('components/studio/inspect/InspectNotes')
  const html = renderToStaticMarkup(React.createElement(Notes,{room:{width:1440,height:900,beatSeconds:3.5},robot:{}}))
  const source = inspectRecord.revision.slice(0,7) + ' · ' + new Intl.DateTimeFormat('en-GB',{
    day:'numeric',month:'short',year:'numeric',timeZone:'UTC',
  }).format(new Date(inspectRecord.date+'T00:00:00Z')).toUpperCase()
  const row = key => new RegExp('<dt>'+key+'</dt><dd>(.*?)</dd>').exec(html)?.[1]
  assert.ok(row('SCRIPT').includes(source) && row('SCRIPT').includes(Math.round(inspectRecord.brotliBytes/1000)+' KB BROTLI'))
  assert.ok(row('PASSING').includes(source) && row('PASSING').includes(inspectRecord.scene+' SCENE, '+inspectRecord.assistant+' ASSISTANT, '+inspectRecord.retrieval+' RETRIEVAL'))
  assert.match(row('BUILD'),/1234567.*4 DEC 2026/)
  assert.match(html,/LAST TEST, 1 DEC: 25 QUESTIONS, 20 ANSWERED, 5 DECLINED, NONE FAILED THE CHECKS/)
  assert.doesNotMatch(html,/0 REFUSED|Anthropic|Claude|OpenAI/i)
})

test('research rows choose the newest owner line or the catalog date and omit the private row', () => {
  const { researchRows, blueprintRows } = load('components/studio/scene/screens/blueprint-data')
  assert.deepEqual(researchRows([],'2025-01-18'),[['STATUS','Research in progress'],['SOURCE','Owner-reported, updated 18 Jan 2025']])
  assert.deepEqual(researchRows([{date:'2027-03-02'},{date:'2027-03-05'}],'2025-01-18')[1],['SOURCE','Owner-reported, updated 5 Mar 2027'])
  assert.deepEqual(Object.keys(blueprintRows).sort(),['copilot','dissertation','studio','typeforge'])
  assert.deepEqual(blueprintRows.studio.map(row=>row[0]),['STATUS','SOURCE'])
})

test('all four blueprint drawings include their sourced rows, diagram labels and destinations', () => {
  const { drawBlueprint } = load('components/studio/scene/screens/blueprint')
  const { blueprintRows } = load('components/studio/scene/screens/blueprint-data')
  for (const [id,expected] of Object.entries({
    studio:['RESEARCH LOG','SITE SOURCES','THIS SCREEN','ASK'],
    dissertation:['QUESTION','TF-IDF','PARAGRAPHS','QWEN','ANSWER','REQUIRED FACTS','UNSUPPORTED CLAIMS','CITATION SUPPORT','ABSTENTION'],
    copilot:['RETRIEVAL','DRAFTING','HUMAN REVIEW','IDEMPOTENCY'],
    typeforge:['PYTHON BENCHMARK','VERSIONED MODEL','BROWSER INFERENCE','ON-DEVICE STORAGE'],
  })) {
    const words=[]
    const ctx=new Proxy({canvas:{width:768,height:432},fillText:word=>words.push(word)},{
      get:(target,key)=>key in target ? target[key] : ()=>{},
    })
    drawBlueprint(ctx,id,'monospace')
    for(const word of [...expected,...blueprintRows[id].flat()]) assert.ok(words.includes(word),id+' '+word)
  }
})

test('the measured 1024 × 768 desk folds Build first and only labels an exposed mug', () => {
  const { placeNotes } = load('components/studio/inspect/placement')
  const rect = (x,y,w,h) => ({x,y,w,h})
  // Production home-camera projection, rounded to CSS pixels. The headphones'
  // pin is outside the viewport and the two robot notes compete with the mug.
  const room = {width:1024,height:768,beatSeconds:3.5,
    pins:{research:{x:512.25,y:182.5},projects:{x:112.75,y:501.5},
      music:{x:-3.5,y:598},keyboards:{x:325.75,y:576.5},coffee:{x:886.75,y:570}},
    screens:[rect(289,115,226,134),rect(9,249,184,259),rect(214,290,353,201),rect(596,244,171,279)],
    objects:{music:rect(-105,555,216,78),keyboards:rect(100,511,432,124),coffee:rect(825,532,145,102)}}
  const sizes = Object.fromEntries(Object.entries({research:[266,131],build:[297,264],projects:[307,109],
    ask:[165,252],beat:[165,147],music:[224,22],keyboards:[210,22],coffee:[130,22]}).map(([id,[w,h]])=>[id,{w,h}]))
  const controls = [rect(638,715,179,36)]
  const layout = placeNotes(room,sizes,{build:{w:213.31,h:46.09},projects:{w:96,h:41}},controls,rect(808,212,110,120))
  assert.deepEqual(layout.folded,['build'])
  assert.equal(layout.boxes.build.h,46.09)
  assert.equal(layout.boxes.projects.h,sizes.projects.h)
  assert.ok(layout.boxes.keyboards)
  assert.equal(layout.boxes.music,undefined)
  const clear = (a,b) => a.x+a.w < b.x || b.x+b.w < a.x || a.y+a.h < b.y || b.y+b.h < a.y
  for(const box of Object.values(layout.boxes))for(const screen of room.screens)assert.ok(clear(box,screen))
  for(const tag of ['keyboards','coffee'])if(layout.boxes[tag]){
    for(const box of [...Object.values(layout.boxes),...controls])assert.ok(clear(box,room.objects[tag]),tag)
  }
})

test('a note can move to leave a tag leader a clear route without folding', () => {
  const { placeNotes } = load('components/studio/inspect/placement')
  // The first collision-free arrangement for the notes leaves the headphones
  // visible but cuts off their label. A second arrangement also clears its line.
  const room = {width:423,height:292,beatSeconds:3.5,
    objects:{music:{x:82,y:88,w:46,h:32}},
    pins:{music:{x:105,y:104},projects:{x:110,y:180},research:{x:205,y:80},keyboards:{x:-20,y:0},coffee:{x:-20,y:0}},
    screens:[{x:137,y:75,w:131,h:82},{x:230,y:129,w:66,h:95}]}
  const sizes = {research:{w:118,h:59},build:{w:145,h:101},projects:{w:119,h:61},music:{w:172,h:17}}
  const layout = placeNotes(room,sizes,{build:{w:105,h:26},projects:{w:73,h:26}},[{x:190.35,y:244,w:97,h:35}],null)
  assert.deepEqual(layout.folded,[])
  assert.ok(layout.boxes.music)
})
