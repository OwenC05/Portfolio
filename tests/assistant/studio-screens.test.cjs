/* eslint-disable @typescript-eslint/no-require-imports -- TypeScript CPU fixture, as in the Studio suites. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')

const root = path.resolve(__dirname, '../..')
const screens = path.join(root, 'components/studio/scene/screens')
const cache = new Map()
function load(file) {
  if (cache.has(file)) return cache.get(file)
  const module = { exports: {} }
  const source = fs.readFileSync(file + '.ts', 'utf8')
  const js = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText
  const local = id => {
    if (id === '../render/pipeline') return {ROOM_LAYER: 0, LIVE_LAYER: 1}
    return load(id.startsWith('@/') ? path.join(root, id.slice(2)) : path.resolve(path.dirname(file), id))
  }
  new Function('require', 'exports', js)(local, module.exports)
  cache.set(file, module.exports)
  return module.exports
}

function drawing(width, height) {
  const words = [], faces = []
  const doc = {createElement() {
    const canvas = { ownerDocument: doc, width, height }
    const ctx = new Proxy({ canvas, globalAlpha: 1, measureText: value => ({ width: value.length * 8, fontBoundingBoxAscent: 11, fontBoundingBoxDescent: 3 }),
      fillText(value) { words.push(value); faces.push(this.font) }, createLinearGradient: () => ({ addColorStop() {} }) },
      {get(obj, key) { return key in obj ? obj[key] : () => {} }})
    canvas.getContext = () => ctx
    return canvas
  }}
  return { ctx: doc.createElement().getContext(), words, faces, doc }
}
const fonts = {ui: '"Hanken test"', mono: '"Plex test"'}
const get = name => load(path.join(screens, name))
const { researchScreen, researchTiming, createResearch } = get('research')
const { createDissertation, dissertationTiming } = get('dissertation')
const { createCopilot, copilotTiming } = get('copilot')
const { createTypeforge, typingTiming, practice } = get('typeforge')
const titles = ['The question', 'The plan', 'The practice run']

test('research cards show the three approved log lines, question, plan and practice figures in order', () => {
  const { researchLog } = load(path.join(root, 'lib/knowledge/research-log'))
  const { findPublishedKnowledge } = load(path.join(root, 'lib/knowledge/catalog'))
  const {cards, updated} = researchScreen(researchLog, findPublishedKnowledge('dissertation').updatedAt)
  assert.equal(updated, 'UPDATED 1 DEC 2026')
  assert.deepEqual(cards.map(c => c.title), ['Latest', ...titles])
  assert.deepEqual(cards[0].lines, [
    { date: '2026-12-01', text: 'Research question accepted. First a HotpotQA baseline, then the paraphrases.' },
    { date: '2026-11-12', text: 'Qwen running on a university GPU, answering 20 test questions with and without retrieval.' },
    { date: '2026-11-05', text: 'Chose my topic: what paraphrases of one source do to a RAG system’s evidence and answers.' },
  ])
  assert.deepEqual(researchLog, cards[0].lines)
  assert.deepEqual(cards[1].paragraphs, ['Under a fixed retrieved-evidence token budget, how does increasing the number of paraphrased documents from a parent source affect the performance of a RAG system?'])
  assert.deepEqual(cards[2].bullets, [
    'Dec to Feb: a HotpotQA baseline, with and without retrieval.',
    'Feb to Mar: two, then five reworded copies, against unrelated paragraphs.',
    'Measured: the answers, and whether both paragraphs reached the model.',
  ])
  assert.deepEqual(cards[3].paragraphs, ['A practice set of 20 made-up questions, with and without retrieval.'])
  assert.deepEqual(cards[3].stats, [['11/16', 'ALL FACTS, WITH RETRIEVAL'], ['1/16', 'ALL FACTS, WITHOUT'], ['8/43', 'CITATIONS BACKED']])
  const fallback = researchScreen([], '2029-01-01')
  assert.equal(fallback.updated, 'UPDATED 1 JAN 2029')
  assert.deepEqual(fallback.cards, cards.slice(1))
})

test('Latest leads with the newest three fixture entries, preserving same-day order and the source list', () => {
  const entries = ['2027-01-02','2027-01-05','2026-12-14','2027-01-05'].map((date,i) => Object.freeze({date,text:'Fixture '+i}))
  Object.freeze(entries)
  const {cards, updated} = researchScreen(entries, '2026-11-15')
  assert.equal(updated, 'UPDATED 5 JAN 2027')
  assert.deepEqual(cards.map(c=>c.title), ['Latest', ...titles])
  assert.deepEqual(cards[0].lines, [entries[1],entries[3],entries[0]])
})

test('all four canvases draw the approved labels and hold their exact still and loop times', () => {
  assert.deepEqual(researchTiming, {card:7,fade:.6,still:0})
  assert.deepEqual(dissertationTiming, {period:11,still:7.6,clear:9.8,questions:20})
  assert.deepEqual(copilotTiming, {period:10,still:8.6,clear:9.6})
  assert.deepEqual(typingTiming, {period:9.5,reset:9.1,still:99})
  assert.deepEqual(practice, ['a small practice.','a steady rhythm.','a space to focus.'])
  const cases = [
    [createResearch,0,768,432,[0,7.7,14.7,21.7],['DISSERTATION AND RESEARCH','UNIVERSITY OF BATH / FINAL YEAR','UPDATED 1 DEC 2026','Latest',...titles]],
    [createDissertation,7.6,768,432,[0,7.6,11,209,220],['SELECTED WORK','Retrieval & inference','PLAIN / RETRIEVAL-AUGMENTED','QUESTION','PLAIN','WITH RETRIEVAL','TF-IDF','RETRIEVAL','QWEN','¶ 3','¶ 9','¶ 14','REQUIRED FACTS','UNSUPPORTED CLAIMS','CITATION SUPPORT','ABSTENTION','01   DISSERTATION ENGINEERING','QUESTION 01 OF 20','QUESTION 02 OF 20','QUESTION 20 OF 20']],
    [createCopilot,8.6,400,640,[.5,2,5,7,9],['SELECTED WORK','Application','Copilot','QUEUED','RETRIEVING','DRAFTING','IN REVIEW','APPROVED','01  EVIDENCE','02  DRAFT','03  HUMAN REVIEW','1','2','Waiting for a person','Approved by a person','DURABLE JOBS / EXPLICIT STATE','02 / IN DEVELOPMENT']],
    [createTypeforge,99,400,640,[2,8.6],['SELECTED WORK','TypeForge','LOCAL-FIRST / TYPING',...practice,'INTERVAL','PREDICTED','03 / TYPEFORGE']],
  ]
  for (const [build, still, w, h, times, expected] of cases) {
    const {ctx, words, faces} = drawing(w,h), face = build(ctx, fonts)
    assert.equal(face.still, still)
    for (const time of times) face.draw(time, false)
    for (const word of expected) assert.ok(words.includes(word), word)
    assert.ok(faces.every(f => f.includes(fonts.ui) || f.includes(fonts.mono)))
    face.draw(still, true)
    assert.equal(face.draw(still, true), false)
  }
})

test('changes, holds, card transitions, counters and resets follow the preview clock', () => {
  function check(build, dimensions, times) {
    const {ctx} = drawing(...dimensions), f = build(ctx, fonts)
    for (const [t, changed] of times) assert.equal(f.draw(t, false), changed, build.name+' at '+t)
  }
  check(createResearch,[768,432],[[1,true],[6.9,false],[7,true],[7.3,true],[7.61,true],[13.9,false],[14,true]])
  check(createDissertation,[768,432],[[7.6,true],[9.79,false],[9.8,true],[10.16,true],[10.9,false],[11,true]])
  check(createCopilot,[400,640],[[8.6,true],[9.59,false],[9.61,true],[9.97,true],[9.99,false],[10,true]])
  check(createTypeforge,[400,640],[[2,true],[2,false],[9.11,true],[9.12,true],[9.24,true],[9.24,false]])
})

test('the research destination, frame sizing and exact thin monitor construction stay pinned', () => {
  const contract = load(path.join(root,'lib/studio-contract'))
  assert.equal(contract.RESEARCH_DESTINATION, '/research')
  assert.deepEqual(contract.PROJECT_IDS, ['dissertation','copilot','typeforge'])
  const source = fs.readFileSync(path.join(screens,'../build-studio.ts'),'utf8').split('  function monitor(')[1].split("  monitor('dissertation'")[0]
  for (const fragment of ['[width + 0.06, height + 0.06, 0.1]', '[width + 0.022, height + 0.022, 1]',
    '[0, -height / 2 - 0.095, -0.07]', '[0.11, -height / 2 - 0.03, -0.09]', '[0, 0, 0.054], [width, height, 1]']) assert.ok(source.includes(fragment),fragment)
  assert.doesNotMatch(source, /width \* 0\.7, 0\.013/)
})

test('loaded CSS font families gate painting; only changes upload and reduced motion stays still', async () => {
  const THREE = await import('three')
  const { createScreenPlayer } = get('player'), {doc} = drawing(768,432)
  const pending = [], loaded = [], events = new EventTarget()
  doc.defaultView = {getComputedStyle: () => ({getPropertyValue: key => key.includes('hanken') ? fonts.ui : fonts.mono})}
  events.load = spec => { loaded.push(spec); return new Promise(resolve => pending.push(resolve)) }
  events.check = () => true
  doc.fonts = events
  const texture = new THREE.CanvasTexture(doc.createElement()), material = new THREE.MeshBasicMaterial({map:texture})
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(),material)
  const player = createScreenPlayer({ownerDocument:doc},[{id:'studio',surface}],()=>{})
  const start = texture.version
  assert.equal(player.status,'loading'); assert.equal(player.draw(0,false),false)
  assert.deepEqual(loaded,[`400 20px ${fonts.ui}`,`500 20px ${fonts.ui}`,`400 20px ${fonts.mono}`,`500 20px ${fonts.mono}`])
  pending.forEach(resolve=>resolve([{}])); await new Promise(resolve=>setImmediate(resolve))
  assert.ok(player.draw(0,false)); assert.equal(surface.layers.mask,2)
  assert.equal(player.draw(10,false),false); assert.equal(texture.version,start+1)
  assert.ok(player.draw(600,false)); assert.equal(player.draw(3000,false),false)
  assert.ok(player.draw(7400,false)); assert.ok(player.draw(7440,true)); assert.equal(surface.layers.mask,1)
  assert.equal(player.draw(20000,true),false)
  const late = new Event('loadingdone'); late.fontfaces=[{family:'Plex test'}]; events.dispatchEvent(late)
  assert.ok(player.draw(21000,true)); assert.equal(player.draw(22000,true),false)
  player.dispose(); assert.equal(player.draw(24000,false),false)
  events.load = () => Promise.reject(Error('Fixture font unavailable'))
  const retry = createScreenPlayer({ownerDocument:doc},[{id:'studio',surface}],()=>{})
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(retry.status,'unavailable'); assert.equal(retry.draw(0,false),false)
  events.dispatchEvent(late); assert.equal(retry.status,'ready'); assert.ok(retry.draw(100,true))
  retry.dispose()
})
