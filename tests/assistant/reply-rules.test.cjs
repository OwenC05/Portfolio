const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { createLoader } = require('../helpers/assistant-loader.cjs')
const load = createLoader()
const root = path.resolve(__dirname, '../..')
const { validateReply, generate, generationConfig } = load(path.join(root, 'lib/assistant/generation.ts'))

const model = 'claude-haiku-5-5'
const settings = { ASSISTANT_GENERATION_ENABLED: 'true', ASSISTANT_MODEL: model, ANTHROPIC_API_KEY: 'reply-test-sentinel' }
const text = 'Owen’s typing project records daily practice. Each session has its own entry.'
const hit = (chunkId, passage = text) => ({
  sourceId: 'typing', chunkId, title: 'Typing project', heading: 'Practice',
  href: '/work/typing#practice', text: passage, score: 1,
})
const first = hit('p1')
const quote = 'typing project records daily practice'
const citation = (chunkId = first.chunkId, value = quote) => ({ chunkId, quote: value })
const normal = { answer: 'Owen records daily practice.', abstain: false, citations: [citation()] }
const raw = (props = {}) => JSON.stringify({ ...normal, ...props })
const five = Array.from({ length: 5 }, (_, i) => hit('p' + (i + 1)))

function accepted(input, hits = [first], outcome = 'generated') {
  const result = validateReply(input, hits, model)
  assert.equal(result.outcome, outcome)
  const ids = new Set()
  for (const c of result.answer.citations) {
    assert.ok(!ids.has(c.chunkId))
    ids.add(c.chunkId)
    assert.ok(c.quote.length >= 12)
    assert.ok(hits.find(h => h.chunkId === c.chunkId)?.text.includes(c.quote))
  }
  return result
}

const rejected = [
  ['too-large', ' '.repeat(12000) + raw()],
  ['not-json', '{'],
  ['wrong-shape', raw({ extra: true })],
  ['empty-answer', raw({ answer: ' \n ' })],
  ['answer-too-long', raw({ answer: 'a'.repeat(2001) })],
  ['markup-or-link', raw({ answer: 'See https://portfolio.test' })],
  ['no-citations', raw({ citations: [] })],
  ['unknown-passage', raw({ citations: [citation('missing')] })],
  ['quote-too-short', raw({ citations: [citation('p1', '12345678901')] }), [hit('p1', '12345678901')]],
  ['quote-too-long', raw({ citations: [citation('p1', 'x'.repeat(1201))] }), [hit('p1', 'x'.repeat(1201))]],
  ['quote-not-in-passage', raw({ citations: [citation('p1', 'A claim that Owen never published.')] })],
  ['too-many-citations', raw({ citations: five.map(h => citation(h.chunkId)) }), five],
  ['names-model', raw({ answer: 'Claude helped Owen.' })],
]
for (const [code, input, hits = [first]] of rejected) {
  test('reply refuses ' + code, () => {
    const result = validateReply(input, hits, model)
    assert.equal(result.outcome, 'refused')
    assert.equal(result.rejection, code)
  })
}

test('all citation shapes are checked before content, then refusals follow rule priority across passages', () => {
  for (const citations of [[null], [{}], [citation(), { ...citation(), extra: 1 }],
    [{ chunkId: 1, quote }], [{ chunkId: 'p1', quote: null }], Array(13).fill(citation())]) {
    assert.equal(validateReply(raw({ citations, answer: '' }), [first], model).rejection, 'wrong-shape')
  }
  for (const [changes, code] of [
    [{ answer: ' ', citations: [] }, 'empty-answer'],
    [{ answer: '<i>' + 'a'.repeat(2000), citations: [] }, 'answer-too-long'],
    [{ answer: '<i>Claude</i>', citations: [] }, 'markup-or-link'],
    [{ answer: 'CLAUDE', citations: [] }, 'no-citations'],
    [{ citations: [citation('p1', 'short'), citation('missing')] }, 'unknown-passage'],
    [{ citations: [citation('p1', 'x'.repeat(1201)), citation('p1', 'short')] }, 'quote-too-short'],
    [{ citations: [citation('p1', 'invented quotation'), citation('p1', 'x'.repeat(1201))] }, 'quote-too-long'],
  ]) assert.equal(validateReply(raw(changes), [first], model).rejection, code)
  const input = raw()
  accepted(input.padEnd(12000, ' '))
  accepted(raw({ answer: 'a'.repeat(2000) }))
  for (const length of [12, 1200]) {
    const exact = 'a'.repeat(length)
    accepted(raw({ citations: [citation('p1', exact)] }), [hit('p1', exact)])
  }
})

test('each model or provider word must occur in a cited passage, with word boundaries on both sides', () => {
  for (const [name, other] of [['Claude', 'Anthropic'], ['Anthropic', 'Claude']]) {
    const ask = raw({ answer: name.toUpperCase() + ' helped Owen.' })
    const supporting = hit('p1', text + ' Built using ' + name + '.')
    accepted(ask, [supporting])
    for (const hits of [[first, hit('unused', name)], [hit('p1', text + ' ' + other)], [hit('p1', text + ' ' + name + 's')]]) {
      assert.equal(validateReply(ask, hits, model).rejection, 'names-model')
    }
    assert.equal(validateReply(raw({ answer: name + ' and ' + other }), [supporting], model).rejection, 'names-model')
  }
  accepted(raw({ answer: 'Claudette tracked practice.' }))
})

test('non-end stops and missing text have distinct codes and the same public fallback', async () => {
  for (const [stop_reason, content, rejection] of [
    ['refusal', [{ type: 'text', text: raw() }], 'refusal'],
    ['max_tokens', [{ type: 'text', text: raw() }], 'max_tokens'],
    ['stop_sequence', [{ type: 'text', text: raw() }], 'unexpected-stop'],
    ['end_turn', [{ type: 'thinking', thinking: 'internal' }], 'no-text'],
    ['end_turn', [{ type: 'text', text: '' }], 'not-json'],
  ]) {
    let metrics
    const answer = await generate('Typing', [first], generationConfig(settings), new AbortController().signal,
      async () => Response.json({ stop_reason, content }), 1000, m => { metrics = m })
    assert.equal(answer.fallbackReason, 'invalid-output')
    assert.equal(metrics.rejection, rejection)
    assert.equal(metrics.validated, false)
  }
})
