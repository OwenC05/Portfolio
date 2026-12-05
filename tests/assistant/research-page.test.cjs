/* eslint-disable @typescript-eslint/no-require-imports -- Exercise the server components with the project's TypeScript and React. */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { createHash } = require('node:crypto')
const { readFileSync } = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { createLoader } = require('../helpers/assistant-loader.cjs')
const papers = require('../../lib/research/papers.json')
const load = createLoader()
const parser = load(path.resolve('lib/research/parse-note.ts'))
const { publishedKnowledge, findPublishedKnowledge, knowledgeHref } = load(path.resolve('lib/knowledge/catalog.ts'))

function renderNote(note) {
  const fileName = path.resolve('app/research/ReadingNote.tsx')
  const { outputText } = ts.transpileModule(readFileSync(fileName, 'utf8'), {
    fileName, compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX },
  })
  const local = id => id === '@/lib/research/parse-note' ? parser
    : id.endsWith('.css') ? { default: {} } : require(id)
  const exports = {}
  new Function('require', 'exports', outputText)(local, exports)
  return renderToStaticMarkup(React.createElement(exports.default, { note }))
}

test('the opening question drops front matter, level-one headings and its trailing colon', () => {
  const result = parser.parseNote('---\r\nPrivate title\r\n---\r\n# Title\r\n### My question:\r\nFirst\r\nline.\r\n\r\n## Another heading:')
  assert.deepEqual(result, {
    question: 'My question',
    blocks: [{ kind: 'paragraph', text: 'First line.' }, { kind: 'heading', text: 'Another heading:' }],
  })
})

test('notes render lists, strong and emphasis, and escape literal markup', () => {
  const html = renderNote('## Why:\n- **one**\n- *two*\n1. three\n2. four\n### Evidence\n<script>example</script>')
  assert.match(html, /<summary>.*My notes.*Why.*<\/summary>/)
  assert.match(html, /<ul><li><strong>one<\/strong><\/li><li><em>two<\/em><\/li><\/ul>/)
  assert.match(html, /<ol><li>three<\/li><li>four<\/li><\/ol>/)
  assert.match(html, /<h4>Evidence<\/h4><p>&lt;script&gt;example&lt;\/script&gt;<\/p>/)
  assert.doesNotMatch(html, /<script>/)
})

// Hash each note as supplied in the approved papers.json, including its original whitespace.
const approvedNotes = {
  lewisRetrievalAugmentedGenerationKnowledgeIntensive2020: '22751b830dcd78e1286c876c4789d996bba3d98544f340b914107846cec77d7e',
  carbonellUseMMRDiversityBased1998: '55e30f41156bfe483ac4a8771d46fbaa636fbcb77890e977379d13a106475e6f',
  brouilletteFindingRightBalance2026: '9e12d39acda168439c246c8b505b25b742925c0593d47255b872b5fd33ded1e2',
  khanDFRAGQueryAwareDiversity2026: '6560d715f5575e454c6637c29ffd52fff98bc0eee9ece9b3228693e7dafebc8f',
  leeShiftingRankingSet2025: '9f7c11179152fbd2c51332ade41eb01ca217a80a19a7e9ad297023eb5c50a5d6',
  pickettDartboardBetterRAG2025: '1745cce1e86b82f959889a3fa482512f24eec6b7d75d56e3cbc4909b3fd3ed42',
  rossHowRetrieverRedundancy2026: '996e036fe567da94defcd0fb2ca566f38a04d0a5b70a897e5c583c86a5923f3d',
  choRARERedundancyAwareRetrieval2026: '92e9f9fde8c60992f53f22b71e061d79fb80177444e5edcc10d4f669f00c964c',
  liInvestigatingContextFaithfulness2025: '84eff9ada9663fa1e3dbcc3edddad6f60100cb4d2b89f6e90ef24d9e1d36e647',
  naphadeRationalSynthesizersHeuristic2026: 'd56f3581632a752adcc5fe64b44282e8b211a4d2dd8050f0aae1548eaa1b666b',
  liuLostMiddleHow2024: '50e85a061a99242af4475d88ed5da9c5d46371e739e7b491e8edee111014f161',
  dongIntegratingConflictingData2009: '561c2b33420ac6ddb86ddced3c7f2f5e85f3b4ce21e95bf68f6888b0ffaad218',
  gaoCopiesSourcesMeasuring2026: 'd21a3bfbd0fdc52c652aeb613e083a33859d513ac6996bf18bf4e5accb199f70',
  baraEpistemicSybilResistance2026: 'b20e1b2f694321b4cb36c4acceeef5ddeb7c7aa4cebb79ba3f7dce378d2608b1',
  samuelCoverageBenchEvaluatingInformation2026: 'f3ad3058c19c602fa9e3f43f48ca79dc4a8733b017d64e8140c3f29ddce5350d',
  xieRAGSystemsCover2025: '8d026998f60f26a6710250663de5b3147e96ad8a87a0cef4bd70219847f52e9c',
}

test('23 distinct papers own the 16 byte-exact notes from the approved handoff', () => {
  assert.equal(papers.length, 23)
  assert.equal(new Set(papers.map(p => p.key)).size, 23)
  const noted = papers.filter(p => p.note)
  assert.equal(noted.length, 16)
  assert.deepEqual(Object.fromEntries(noted.map(p =>
    [p.key, createHash('sha256').update(p.note, 'utf8').digest('hex')]
  )), approvedNotes)
})

test('Ask links its seven published dissertation passages to the research page', () => {
  const record = findPublishedKnowledge('dissertation')
  assert.equal(knowledgeHref(record), '/research')
  assert.deepEqual(record.sections.map(s => s.id), [
    'dissertation-question', 'dissertation-plan', 'dissertation-practice',
    'dissertation-scope', 'dissertation-method', 'dissertation-observations', 'dissertation-limits',
  ])
  const sources = JSON.stringify(publishedKnowledge)
  for (const paper of papers.filter(p => p.note)) {
    assert.ok(!sources.includes(parser.parseNote(paper.note).question))
  }
})

test('the research and dissertation inspect faces carry the approved date, status, scale and evidence', () => {
  const { blueprintRows } = load(path.resolve('components/studio/scene/screens/blueprint-data.ts'))
  assert.deepEqual(blueprintRows.studio, [
    ['STATUS', 'Research in progress'], ['SOURCE', 'Owner-reported, updated 1 Dec 2026'],
  ])
  assert.deepEqual(blueprintRows.dissertation, [
    ['STATUS', 'Practice run completed'],
    ['SCALE', '20 questions, 40 primary outputs, a university GPU'],
    ['EVIDENCE', 'Owner-reported; materials not published'],
  ])
})

test('the old dissertation route redirects permanently to the research page', async () => {
  const { default: config } = await import('../../next.config.mjs')
  assert.deepEqual((await config.redirects()).find(r => r.source === '/work/dissertation'), {
    source: '/work/dissertation', destination: '/research', permanent: true,
  })
})
