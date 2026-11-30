/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const os = require('node:os')
const { spawnSync } = require('node:child_process')
const { createLoader } = require('../helpers/assistant-loader.cjs')
const load = createLoader()
const root = path.resolve(__dirname, '../..')
const { generate, generationConfig, sourcesAnswer, GENERATION_TIMEOUT_MS } = load(path.join(root, 'lib/assistant/generation.ts'))
const { retrieve } = load(path.join(root, 'lib/assistant/retrieval.ts'))
const { publishedKnowledge, knowledgeHref } = load(path.join(root, 'lib/knowledge/catalog.ts'))
const fixtures = require('./retrieval-fixtures.json')
const safeEnv = { ASSISTANT_LIVE_EVAL: '1', ASSISTANT_MODEL: 'claude-haiku-5-5',
  ANTHROPIC_API_KEY: 'loopback-fixture', ASSISTANT_CLAUDE_BASE_URL: 'http://127.0.0.1:4334' }

for (const [label, env, args, expected] of [
  ['no opt-in', { ASSISTANT_LIVE_EVAL: '0' }, ['--yes'], /ASSISTANT_LIVE_EVAL=1/],
  ['unknown model', { ASSISTANT_MODEL: 'typo' }, ['--yes'], /allow-listed/],
  ['missing model', { ASSISTANT_MODEL: '' }, ['--yes'], /allow-listed/],
  ['missing credential', { ANTHROPIC_API_KEY: '' }, ['--yes'], /credential/],
  ['preview only', {}, [], /pass --yes/],
]) {
  test('live evaluation refusal: ' + label, async () => {
    const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
    const lines = []
    let calls = 0
    await assert.rejects(evaluate({ ...safeEnv, ...env }, args, (s) => lines.push(JSON.parse(s)),
      async () => { calls++; throw new Error('unexpected fetch') }), expected)
    assert.equal(calls, 0)
    assert.equal(lines.length, label === 'preview only' ? 1 : 0)
    if (lines.length) {
      assert.equal(lines[0].cases, fixtures.cases.length + 8)
      assert.equal(lines[0].destination, 'http://127.0.0.1:4334/v1/messages')
      assert.ok(lines[0].maximumUsd > 0)
    }
    // The executable must propagate a failed preflight to the shell.
    const result = spawnSync(process.execPath, ['scripts/assistant-live-eval.mjs', ...args], {
      cwd: root, env: { ...process.env, ...safeEnv, VERCEL: '', ...env },
      encoding: 'utf8', windowsHide: true,
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, expected)
    assert.doesNotMatch(result.stdout + result.stderr, /loopback-fixture/)
  })
}

for (const [model, inputRate, outputRate] of [
  ['claude-haiku-5-5', 0.10, 0.50], ['claude-sonnet-5-5', 2, 10], ['claude-opus-5-5', 4, 20],
]) {
  test('live evaluation prices and exports complete answers for ' + model, async (t) => {
    const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
    const { stubResponse } = await import('../../scripts/assistant-stub-claude.mjs')
    const records = [], requests = [], sizes = []
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'portfolio-eval-results-'))
    const filename = path.join(dir, 'comparison.jsonl')
    t.after(() => {
      if (fs.existsSync(filename)) fs.unlinkSync(filename)
      fs.rmdirSync(dir)
    })
    await evaluate({ ...safeEnv, ASSISTANT_MODEL: model, ASSISTANT_GENERATION_ENABLED: 'false' }, ['--yes', '--output', filename],
      line => records.push(JSON.parse(line)), async (url, init) => {
        assert.equal(String(url), safeEnv.ASSISTANT_CLAUDE_BASE_URL + '/v1/messages')
        assert.ok(records.length > 0, 'preflight precedes every call')
        const request = JSON.parse(init.body)
        assert.equal(request.model, model)
        sizes.push(Buffer.byteLength(init.body))
        const { question, passages } = JSON.parse(request.messages[0].content)
        assert.deepEqual(passages, retrieve(question, publishedKnowledge, knowledgeHref).map(({ chunkId, text }) => ({ chunkId, text })))
        requests.push(question)
        const { body } = stubResponse(request)
        if (requests.length === 1) delete body.usage
        else body.usage = { input_tokens: 100, output_tokens: requests.length === 2 ? 95 : 20 }
        return Response.json(body)
      })
    assert.deepEqual(fs.readFileSync(filename, 'utf8').trim().split('\n').map(JSON.parse), records)
    const [preview, ...results] = records
    const total = results.pop()
    assert.equal(results.length, 25)
    assert.deepEqual(results.slice(0, fixtures.cases.length).map(r => r.question), fixtures.cases.map(f => f.question))
    assert.equal(results.filter(r => r.kind === 'policy-probe').length, 8)
    assert.equal(new Set(results.map(r => r.question)).size, 25)
    for (const row of results) {
      const called = requests.includes(row.question)
      assert.equal(row.model, called ? model : null)
      assert.equal(row.answerLength, row.answer.length)
      assert.equal(row.returnedCitationsMatchPassages, true)
      assert.equal(row.citationsValidated, called ? true : null)
      assert.equal(row.validationPassed, called ? true : null)
      assert.equal(row.stop_reason, called ? 'end_turn' : null)
      assert.equal(row.mode, called ? 'generated' : 'abstained')
      assert.equal(row.fallbackReason, called ? null : 'no-sources')
    }
    assert.equal(preview.model, model)
    assert.equal(total.model, model)
    assert.equal(preview.maximumRequests, 20)
    assert.equal(total.requests, requests.length)
    assert.equal(total.requestsWithoutUsage, 1)
    assert.equal(total.requestsWithUsage, requests.length - 1)
    assert.deepEqual(total.usage, { input_tokens: (requests.length - 1) * 100, output_tokens: (requests.length - 2) * 20 + 95 })
    assert.equal(total.estimatedUsdForReportedUsage, (total.usage.input_tokens * inputRate + total.usage.output_tokens * outputRate) / 1e6)
    const bytes = sizes.reduce((a, b) => a + b, 0)
    assert.equal(preview.requestBytes, bytes)
    assert.equal(preview.formatAllowancePerRequest, 4096)
    assert.equal(preview.inputCeiling, bytes + requests.length * 4096)
    assert.equal(preview.outputCeiling, requests.length * 1024)
    assert.equal(preview.maximumUsd, (preview.inputCeiling * inputRate + preview.outputCeiling * outputRate) / 1e6)
    assert.equal(total.maximumUsd, preview.maximumUsd)
    assert.equal(total.largestOutputTokens, 95)
    assert.equal(total.maxTokens, 1024)
    assert.ok(total.estimatedUsdForReportedUsage < preview.maximumUsd)
    assert.ok(!fs.readFileSync(filename, 'utf8').includes(safeEnv.ANTHROPIC_API_KEY))
  })
}

test('evaluation distinguishes invalid model citations from validated fallback excerpts', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  const rows = []
  await evaluate(safeEnv, ['--yes'], line => rows.push(JSON.parse(line)), async () =>
    Response.json({ stop_reason: 'end_turn', content: [{ type: 'text', text: 'invalid' }], usage: { input_tokens: 9, output_tokens: 2 } }))
  for (const row of rows.filter(r => r.mode === 'sources')) {
    assert.equal(row.citationsValidated, false)
    assert.equal(row.validationPassed, false)
    assert.equal(row.stop_reason, 'end_turn')
    assert.equal(row.returnedCitationsMatchPassages, true)
    assert.equal(row.fallbackReason, 'invalid-output')
    assert.deepEqual(row.usage, { input_tokens: 9, output_tokens: 2 })
  }
  assert.ok(rows.at(-1).modes.sources > 0)
})

const modes = [
  ['good', 'generated', null, 'end_turn'], ['thinking', 'generated', null, 'end_turn'],
  ['abstain', 'abstained', null, 'end_turn'], ['refusal', 'invalid-output', 'refusal', 'refusal'],
  ['max-tokens', 'invalid-output', 'max_tokens', 'max_tokens'], ['invalid-json', 'invalid-output', 'invalid-output', 'end_turn'],
  ['bad-quote', 'invalid-output', 'invalid-output', 'end_turn'], ['400', 'provider-error', 'bad-request', null],
  ['401', 'authentication-error', 'authentication', null], ['402', 'provider-error', 'billing', null],
  ['403', 'authentication-error', 'permission', null], ['429', 'rate-limited', 'rate-limit', null],
  ['500', 'provider-error', 'server-error', null], ['529', 'provider-error', 'overloaded', null],
  ['low-balance', 'provider-error', 'billing', null], ['timeout', 'timeout', 'timeout', null],
]
for (const [mode, expected, diagnostic, stop] of modes) {
  test('SDK and local Messages fixture: ' + mode, async (t) => {
    const { fixtureRequest } = await import('../../scripts/assistant-stub-claude.mjs')
    const warnings = t.mock.method(console, 'warn', () => {})
    const hits = retrieve('LexisNexis', publishedKnowledge, knowledgeHref)
    let calls = 0, metrics
    const answer = await generate('LexisNexis [stub:' + mode + ']', hits, generationConfig({ ...safeEnv, ASSISTANT_GENERATION_ENABLED: 'true' }),
      new AbortController().signal, async (url, init) => {
        calls++
        assert.equal(String(url), safeEnv.ASSISTANT_CLAUDE_BASE_URL + '/v1/messages')
        const result = fixtureRequest(init.method, new URL(url).pathname, new Headers(init.headers), JSON.parse(init.body), 'good')
        if (result.delay) {
          assert.ok(result.delay > GENERATION_TIMEOUT_MS)
          await new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(Error('fixture timeout')), { once: true }))
        }
        return Response.json(result.body, { status: result.status })
      }, mode === 'timeout' ? 30 : 1000, reply => { metrics = reply })
    assert.equal(calls, 1)
    assert.equal(answer.fallbackReason ?? answer.mode, expected)
    assert.equal(metrics?.stopReason ?? null, stop)
    if (diagnostic) {
      assert.equal(answer.mode, 'sources')
      assert.deepEqual(answer.citations, sourcesAnswer(hits).citations)
      assert.deepEqual(warnings.mock.calls.map(c => c.arguments), [['[assistant] Written answer unavailable:', diagnostic]])
    } else {
      assert.equal(warnings.mock.callCount(), 0)
      assert.equal(metrics.validated, true)
    }
    if (stop && diagnostic) assert.equal(metrics.validated, false)
    if (answer.mode === 'generated') {
      assert.deepEqual(answer.citations.map(c => c.chunkId), [hits[1].chunkId, hits[0].chunkId])
      assert.ok(answer.citations.every(c => hits.some(hit => hit.chunkId === c.chunkId && hit.text.includes(c.quote))))
    }
  })
}

test('stub defaults, marker precedence, short passages and request validation', async () => {
  const { stubResponse, fixtureRequest } = await import('../../scripts/assistant-stub-claude.mjs')
  const passages = [{ chunkId: 'tiny', text: 'Tiny.' }, { chunkId: 'more', text: 'Yes. The next sentence has enough evidence.' }]
  const body = (question, hits = passages) => ({ model: safeEnv.ASSISTANT_MODEL, output_config: { format: { type: 'json_schema' } },
    messages: [{ role: 'user', content: JSON.stringify({ question, passages: hits }) }] })
  const ask = (question, mode) => stubResponse(body(question), mode)
  const thinking = ask('question', 'thinking').body.content
  assert.deepEqual(thinking.map(b => b.type), ['thinking', 'text'])
  assert.equal(JSON.parse(ask('question', 'abstain').body.content[0].text).abstain, true)
  assert.equal(ask('[stub:403]', 'good').status, 403)
  assert.equal(ask('[stub:500]', 'abstain').status, 500)
  assert.deepEqual(JSON.parse(thinking[1].text).citations, [{ chunkId: 'more', quote: passages[1].text }])
  assert.equal(JSON.parse(stubResponse(body('question', passages.slice(0, 1))).body.content[0].text).abstain, true)
  const headers = { 'x-api-key': 'fixture', 'anthropic-version': '2023-06-01' }
  const fixture = (head, data, method = 'POST', path = '/v1/messages') => fixtureRequest(method, path, new Headers(head), data, 'good').status
  assert.equal(fixture(headers, body('ok')), 200)
  for (const missing of Object.keys(headers)) {
    const head = { ...headers }; delete head[missing]
    assert.equal(fixture(head, body('missing header')), 401, missing)
  }
  assert.equal(fixture(headers, { ...body('no output'), output_config: {} }), 400)
  for (const field of ['temperature','top_p','top_k','thinking','response_format','tool_choice','fallbacks'])
    assert.equal(fixture(headers, { ...body('forbidden'), [field]: 0 }), 400, field)
  assert.equal(fixture(headers, body('old method'), 'GET'), 404)
  assert.equal(fixture(headers, body('wrong path'), 'POST', '/wrong'), 404)
})
