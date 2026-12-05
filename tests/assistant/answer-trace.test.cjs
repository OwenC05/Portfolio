/* eslint-disable @typescript-eslint/no-require-imports -- Node tests load the repository's TypeScript and React. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { createLoader } = require('../helpers/assistant-loader.cjs')

const load = createLoader()
const { INITIAL_RUN, reduceAssistantRun } = load('lib/assistant/run-state.ts')
const { publishedKnowledge } = load('lib/knowledge/catalog.ts')
const { askRecord } = load('lib/assistant/ask-record.ts')
const filename = path.resolve('components/studio/assistant/AnswerTrace.tsx')
const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020 },
  fileName: filename,
}).outputText

function view(record = askRecord, catalog = publishedKnowledge) {
  const exports = {}
  const requireTrace = id => {
    if (id.endsWith('.css')) return { default: new Proxy({}, { get: (_, name) => name }) }
    if (id === '@/lib/assistant/ask-record') return { askRecord: record }
    if (id === '@/lib/knowledge/catalog') return { publishedKnowledge: catalog }
    if (id.startsWith('@/')) return load(id.slice(2))
    return require(id)
  }
  new Function('exports', 'require', compiled)(exports, requireTrace)
  function Harness({ run, enabled, open }) {
    const trace = exports.useAnswerTrace(run, enabled)
    return trace && React.createElement(exports.default, { ...trace, ...(open && { open }) })
  }
  return (run, enabled = true, open = true) => renderToStaticMarkup(React.createElement(Harness, { run, enabled, open }))
}

function timeline({ retrievalMs = 9, totalMs = 1245, count = 3, quoted = [2, 0] } = {}) {
  const hits = Array.from({ length: count }, (_, i) => ({
    sourceId: 'source-' + i, chunkId: 'chunk', title: 'Same source title',
    heading: 'Heading ' + (i + 1), text: 'A sentence for passage ' + i + '.', href: '/work/source-' + i,
    score: 8.356 - i,
  }))
  const citations = quoted.map(i => {
    const { sourceId, chunkId, title, text, href } = hits[i]
    return { sourceId, chunkId, title, href, quote: text }
  })
  const runId = 'sample'
  const event = (run, event) => reduceAssistantRun(run, { type: 'event', event, runId }, true)
  const eof = run => reduceAssistantRun(run, { type: 'eof', runId }, true)
  const requesting = reduceAssistantRun(INITIAL_RUN, { type: 'submit', runId, question: 'Question?' }, true)
  const retrieving = event(requesting, { type: 'retrieval-start', question: requesting.question })
  const retrieved = event(retrieving, { type: 'retrieval', hits, durationMs: retrievalMs })
  const generating = event(retrieved, { type: 'generation' })
  const answered = event(generating, { type: 'answer', answer: { mode: 'generated', text: 'Answer.',
    model: 'private-test-writer', citations } })
  const done = event(answered, { type: 'done', durationMs: totalMs })
  return { requesting, retrieving, retrieved, generating, answered, done, sealed: eof(done), missingDone: eof(answered) }
}

const render = view()

test('only a sealed, complete generated run offers the disclosure, initially closed', () => {
  const { sealed, ...unfinished } = timeline()
  for (const run of [INITIAL_RUN, ...Object.values(unfinished),
    { ...sealed, phase: 'error' }, { ...sealed, phase: 'cancelled' },
    { ...sealed, answer: { ...sealed.answer, mode: 'sources' } },
    { ...sealed, answer: { ...sealed.answer, mode: 'abstained' } },
    { ...sealed, retrievalMs: undefined }, { ...sealed, totalMs: undefined }]) assert.equal(render(run), '')
  assert.equal(render(sealed, false), '')
  const closed = render(sealed, true, false)
  assert.match(closed, /<button[^>]+aria-expanded="false"[^>]+aria-controls="([^"]+)"[\s\S]+id="\1"[^>]+hidden/)
  assert.doesNotMatch(closed, /ranked by|Ask’s record/)
  assert.equal((closed.match(/How this answer was made/g) ?? []).length, 1)
})

test('the trace uses published records, retrieval ranks, full hit identity and exact citation count', () => {
  const catalog = [{ publication: 'published' }, { publication: 'draft' }, { publication: 'published' }]
  const html = view(askRecord, catalog)(timeline().sealed)
  assert.match(html, /Searched the 2 published sources\./)
  assert.match(html, /Found 3 passages in 9 ms/)
  assert.match(html, /<ol[^>]*>[\s\S]+<\/ol>/)
  assert.match(html, /Passage 01: Heading 1, relevance 8\.36, cited/)
  assert.match(html, /Passage 02: Heading 2, relevance 7\.36, uncited/)
  assert.match(html, /Passage 03: Heading 3, relevance 6\.36, cited/)
  assert.match(html, /An AI model wrote the answer from them in 1\.24 s\./)
  assert.match(html, /All 2 quotes are word for word from the passage they cite\./)
  assert.doesNotMatch(html, /private-test-writer/)
})

test('one passage, one quote and sub-threshold timings use the displayed units', () => {
  const html = render(timeline({ retrievalMs: 0.4, totalMs: 10, count: 1, quoted: [0] }).sealed)
  assert.match(html, /Found 1 passage in under 1 ms/)
  assert.match(html, /in under 0\.01 s\./)
  assert.match(html, /The quote is word for word from the passage it cites\./)
  assert.doesNotMatch(html, /All 1 quotes/)
  assert.match(render(timeline({ retrievalMs: 1, totalMs: 11 }).sealed), /in 0\.01 s\./)
  assert.match(render(timeline({ retrievalMs: 1.7 }).sealed), /in 2 ms, ranked/)
})

test('the dated live record reports failed checks and partial quote counts when its figures change', () => {
  const run = timeline().sealed
  assert.match(render(run), /25 test questions on 1 December: 20 answered, 5 declined before any model call, none failed the checks\. All 36 quotes exact\./)
  const changed = view({ date: '2027-02-03', questions: 30, answered: 22, declinedBeforeModel: 6,
    failedChecks: 2, quotes: 41, quotesExact: 39 })(run)
  assert.match(changed, /30 test questions on 3 February: 22 answered, 6 declined before any model call, 2 failed the checks\. 39 of 41 quotes exact\./)
})
