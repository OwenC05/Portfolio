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

test('canonical and annotated abstentions both return only the site message', () => {
  const canonical = accepted(raw({ abstain: true, answer: '', citations: [] }), [first], 'abstained')
  assert.deepEqual(canonical.repairs, [])
  assert.deepEqual(canonical.answer.citations, [])
  for (const props of [
    { answer: '', citations: [citation()] },
    { answer: ' ', citations: [] },
    { answer: 'https://example.test ' + 'x'.repeat(2100), citations: [citation('not-sent', 'x')] },
  ]) {
    const repaired = accepted(raw({ abstain: true, ...props }), [first], 'abstained')
    assert.deepEqual(repaired.answer, canonical.answer)
    assert.deepEqual(repaired.repairs, ['abstention-content-ignored'])
  }
  assert.equal(validateReply(raw({ abstain: true, answer: '', citations: [{ quote }] }), [first], model).rejection, 'wrong-shape')
})

test('each repeated passage keeps its first quote after validating every supplied quote', () => {
  const next = citation('p1', 'Each session has its own entry.')
  const repaired = accepted(raw({ citations: [citation(), next, citation('p2'), ...Array(9).fill(next)] }), five)
  assert.deepEqual(repaired.answer.citations.map(({ chunkId, quote }) => ({ chunkId, quote })), [citation(), citation('p2')])
  assert.deepEqual(repaired.repairs, ['repeated-passage-dropped'])
  assert.equal(validateReply(raw({ citations: [citation(), next, citation('p1', 'Each session has a different entry.')] }),
    five, model).rejection, 'quote-not-in-passage')
  accepted(raw({ citations: five.slice(0, 4).map(h => citation(h.chunkId)).concat(next) }), five)
})

test('typographic repairs recover the exact span and preserve case, words, punctuation and ellipsis boundaries', () => {
  const dash = '\u2010\u2011\u2012\u2013\u2014\u2015\u2212'
  const examples = [
    ['Owen’s typing project', "Owen's typing project"],
    ['‘Quoted’ and “quoted”', "'Quoted' and \"quoted\""],
    ['Owen says “try”', '  "Owen says "try""  '],
    ['Owen writes daily', '‘Owen writes daily’'],
    ['a\u00a0long\u2009practice\n\tentry', 'a long practice entry'],
    ['Three… more days', 'Three... more days'],
    ['Three... more days', 'Three… more days'],
    ...Array.from(dash, char => ['practice' + char + 'session', 'practice-session']),
    ['😀 practice\u2014again', '😀 practice-again'],
    ['trim this phrase', '  trim this phrase  '],
  ]
  for (const [source, supplied] of examples) {
    const repaired = accepted(raw({ citations: [citation('p1', supplied)] }), [hit('p1', 'Before: ' + source + ' After.')])
    assert.equal(repaired.answer.citations[0].quote, source)
    assert.deepEqual(repaired.repairs, ['quote-typography-folded'])
  }
  const exact = '“Owen’s daily practice”'
  const unchanged = accepted(raw({ citations: [citation('p1', exact)] }), [hit('p1', exact)])
  assert.equal(unchanged.answer.citations[0].quote, exact)
  assert.deepEqual(unchanged.repairs, [])
  for (const [source, supplied] of [
    ['Owen’s daily practice', "owen's daily practice"],
    ['Owen’s daily practice', "Owen's weekly practice"],
    ['Owen’s daily practice.', "Owen's daily practice!"],
    ['practice notes…', 'practice notes..'],
    ['…practice notes', '..practice notes'],
    ['practice wraps', '“‘practice wraps’”'],
  ]) assert.equal(validateReply(raw({ citations: [citation('p1', supplied)] }), [hit('p1', source)], model).rejection, 'quote-not-in-passage')
  assert.equal(validateReply(raw({ citations: [citation('p1', '"12345678901"')] }), [hit('p1', '12345678901')], model).rejection, 'quote-too-short')
  assert.equal(validateReply(raw({ citations: [citation('p1', 'start and finish')] }), [hit('p1', 'start' + ' '.repeat(1200) + 'and finish')], model).rejection, 'quote-too-long')
})

const { createAssistantHandler } = load(path.join(root, 'lib/assistant/handler.ts'))
const record = { id: 'typing', slug: 'typing', title: 'Typing project', publication: 'published', tags: ['typing'],
  sections: [{ id: 'practice', heading: 'Practice', text }] }
const publicQuestion = 'What is the typing project?'
const envelope = (reply, overrides = {}) => ({ stop_reason: 'end_turn', usage: { input_tokens: 812, output_tokens: 233 },
  content: [{ type: 'text', text: reply }], ...overrides })

async function exchange(makeMessage, { env = settings, headers = {}, question = publicQuestion } = {}) {
  let calls = 0
  const handler = createAssistantHandler({ records: [record], href: () => '/work/typing', env, fetcher: async (_url, init) => {
    calls++
    const { passages } = JSON.parse(JSON.parse(init.body).messages[0].content)
    const message = makeMessage(passages)
    return message instanceof Response ? message : Response.json(message)
  } })
  const response = await handler(new Request('https://portfolio.test/api/assistant', { method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://portfolio.test', ...headers },
    body: JSON.stringify({ question }) }))
  const wire = await response.text()
  const events = wire.trimEnd().split('\n').map(JSON.parse)
  return { calls, wire, events, answerEvent: events.find(e => e.type === 'answer'), response }
}

for (const [name, makeReply, mode, quotes] of [
  ['empty abstention', () => ({ abstain: true, answer: '', citations: [] }), 'abstained', []],
  ['cited abstention', id => ({ abstain: true, answer: 'Private decline.', citations: [citation(id)] }), 'abstained', []],
  ['two quotes', id => ({ ...normal, citations: [citation(id), citation(id, 'Each session has its own entry.')] }), 'generated', [quote]],
  ['straight apostrophe', id => ({ ...normal, citations: [citation(id, "Owen's typing project")] }), 'generated', ['Owen’s typing project']],
]) {
  test('public handler events for ' + name, async () => {
    const { calls, events, answerEvent } = await exchange(([p]) => envelope(JSON.stringify(makeReply(p.chunkId))))
    assert.equal(calls, 1)
    assert.deepEqual(events.map(e => e.type), ['retrieval-start', 'retrieval', 'generation', 'answer', 'done'])
    assert.deepEqual(Object.keys(answerEvent), ['type', 'answer'])
    const { answer } = answerEvent
    assert.equal(answer.mode, mode)
    assert.equal(answer.model, 'an AI model')
    assert.equal(answer.text, mode === 'abstained'
      ? 'The published sources do not establish an answer to this question. Please contact Owen for more information.' : normal.answer)
    assert.deepEqual(answer.citations.map(c => c.quote), quotes)
    assert.equal(new Set(answer.citations.map(c => c.chunkId)).size, answer.citations.length)
    assert.ok(answer.citations.every(c => c.quote.length >= 12 && events[1].hits.some(h => h.chunkId === c.chunkId && h.text.includes(c.quote))))
  })
}
