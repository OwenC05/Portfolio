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
