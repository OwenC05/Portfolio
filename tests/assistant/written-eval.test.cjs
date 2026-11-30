/* eslint-disable @typescript-eslint/no-require-imports -- Node test loader */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { spawnSync } = require('node:child_process')
const { createLoader } = require('../helpers/assistant-loader.cjs')
const load = createLoader()
const root = path.resolve(__dirname, '../..')
const { generate, GENERATION_TIMEOUT_MS } = load(path.join(root, 'lib/assistant/generation.ts'))
const { retrieve } = load(path.join(root, 'lib/assistant/retrieval.ts'))
const { publishedKnowledge, knowledgeHref } = load(path.join(root, 'lib/knowledge/catalog.ts'))
const fixtures = require('./retrieval-fixtures.json')
const safeEnv = { ASSISTANT_LIVE_EVAL: '1', ASSISTANT_MODEL: 'amazon/nova-micro',
  AI_GATEWAY_API_KEY: 'loopback-fixture', ASSISTANT_GATEWAY_URL: 'http://127.0.0.1:4334/v1/chat/completions' }

for (const [label, env, args, expected] of [
  ['no opt-in', { ASSISTANT_LIVE_EVAL: '0' }, ['--yes'], /ASSISTANT_LIVE_EVAL=1/],
  ['unknown model', { ASSISTANT_MODEL: 'typo' }, ['--yes'], /allow-listed/],
  ['missing model', { ASSISTANT_MODEL: '' }, ['--yes'], /allow-listed/],
  ['missing credential', { AI_GATEWAY_API_KEY: '' }, ['--yes'], /credential/],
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
      assert.equal(lines[0].destination, 'http://127.0.0.1:4334')
      assert.ok(lines[0].maximumUsd > 0)
    }
    // The executable must propagate a failed preflight to the shell.
    const result = spawnSync(process.execPath, ['scripts/assistant-live-eval.mjs', ...args], {
      cwd: root, env: { ...process.env, ...safeEnv, VERCEL: '', VERCEL_OIDC_TOKEN: '', ...env },
      encoding: 'utf8', windowsHide: true,
    })
    assert.equal(result.status, 1)
    assert.match(result.stderr, expected)
    assert.doesNotMatch(result.stdout + result.stderr, /loopback-fixture/)
  })
}

test('live evaluation sends the catalogue hits, reports missing usage and prices only returned counts', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  const { stubResponse } = await import('../../scripts/assistant-stub-gateway.mjs')
  const records = []
  const requests = []
  await evaluate(safeEnv, ['--yes'], (line) => records.push(JSON.parse(line)), async (url, init) => {
    assert.equal(url, safeEnv.ASSISTANT_GATEWAY_URL)
    const { messages } = JSON.parse(init.body)
    const { question, passages } = JSON.parse(messages[1].content)
    assert.deepEqual(passages, retrieve(question, publishedKnowledge, knowledgeHref).map(({ chunkId, text }) => ({ chunkId, text })))
    requests.push(question)
    const { body } = stubResponse(messages)
    if (requests.length === 1) delete body.usage
    else body.usage = { prompt_tokens: 100, completion_tokens: 20 }
    return Response.json(body)
  })
  const [preview, ...results] = records
  const total = results.pop()
  assert.equal(results.length, 25)
  assert.deepEqual(results.slice(0, fixtures.cases.length).map((r) => r.question), fixtures.cases.map((f) => f.question))
  assert.equal(results.filter((r) => r.kind === 'policy-probe').length, 8)
  assert.equal(new Set(results.map((r) => r.question)).size, 25)
  for (const row of results) {
    assert.equal(row.answerLength, row.answer.length)
    assert.equal(row.returnedCitationsMatchPassages, true)
    assert.equal(row.citationsValidated, row.mode === 'generated' ? true : null)
    assert.equal(row.mode, requests.includes(row.question) ? 'generated' : 'abstained')
    assert.equal(row.fallbackReason, row.mode === 'abstained' ? 'no-sources' : null)
  }
  assert.equal(preview.maximumRequests, requests.length)
  assert.equal(total.requests, requests.length)
  assert.equal(total.requestsWithoutUsage, 1)
  assert.deepEqual(total.usage, { input: (requests.length - 1) * 100, output: (requests.length - 1) * 20 })
  assert.equal(total.estimatedUsdForReportedUsage, (total.usage.input * 0.035 + total.usage.output * 0.14) / 1e6)
  assert.equal(total.maximumUsd, requests.length * ((128000 * 0.046 + 700 * 0.184) / 1e6))
  assert.ok(total.estimatedUsdForReportedUsage < preview.maximumUsd)
})

test('each stub marker exercises the real generation validator and failure path', async () => {
  const { stubResponse } = await import('../../scripts/assistant-stub-gateway.mjs')
  const hits = retrieve('LexisNexis', publishedKnowledge, knowledgeHref)
  const config = { model: safeEnv.ASSISTANT_MODEL, token: 'fixture' }
  for (const [mode, expected] of Object.entries({ good: 'generated', fenced: 'generated', abstain: 'abstained',
    'invalid-json': 'invalid-output', 'bad-quote': 'invalid-output', 402: 'provider-error', 403: 'authentication-error',
    429: 'rate-limited', 500: 'provider-error', oversize: 'response-too-large', timeout: 'timeout' })) {
    const answer = await generate(`LexisNexis [stub:${mode}]`, hits, config, new AbortController().signal,
      async (_url, init) => {
        const result = stubResponse(JSON.parse(init.body).messages)
        if (result.delay) {
          assert.ok(result.delay > GENERATION_TIMEOUT_MS)
          await new Promise((_resolve, reject) => init.signal.addEventListener('abort', () => reject(new Error('timeout')), { once: true }))
        }
        return Response.json(result.body, { status: result.status })
      }, mode === 'timeout' ? 10 : 1000)
    assert.equal(answer.fallbackReason ?? answer.mode, expected, mode)
    if (answer.mode === 'generated') {
      assert.deepEqual(answer.citations.map((c) => c.chunkId), [hits[1].chunkId, hits[0].chunkId])
      assert.ok(answer.citations.every((c) => hits.some((hit) => hit.chunkId === c.chunkId && hit.text.includes(c.quote))))
    }
  }
})

test('stub flags select a fence or refusal and a question marker takes precedence', async () => {
  const { stubResponse } = await import('../../scripts/assistant-stub-gateway.mjs')
  const passages = [{ chunkId: 'one', text: 'The first supplied passage.' }, { chunkId: 'two', text: 'The second supplied passage.' }]
  const ask = (question, mode) => stubResponse([{ role: 'user', content: JSON.stringify({ question, passages }) }], mode)
  const fenced = ask('question', 'fenced').body.choices[0].message.content
  assert.ok(fenced.startsWith('\x60\x60\x60json\n') && fenced.endsWith('\n\x60\x60\x60'))
  assert.equal(JSON.parse(ask('question', 'abstain').body.choices[0].message.content).abstain, true)
  assert.equal(ask('[stub:403]', 'good').status, 403)
  assert.equal(ask('[stub:500]', 'abstain').status, 500)
  const short = [{ chunkId: 'tiny', text: 'Tiny.' }, { chunkId: 'more', text: 'Yes. The next sentence has enough evidence.' }]
  const responseFor = (passages) => JSON.parse(stubResponse([{ role: 'user',
    content: JSON.stringify({ question: 'question', passages }) }]).body.choices[0].message.content)
  assert.deepEqual(responseFor(short).citations, [{ chunkId: 'more', quote: short[1].text }])
  assert.equal(responseFor(short.slice(0, 1)).abstain, true)
})

test('evaluation distinguishes invalid model citations from validated fallback excerpts', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  const rows = []
  await evaluate(safeEnv, ['--yes'], (line) => rows.push(JSON.parse(line)), async () =>
    Response.json({ choices: [{ message: { content: 'invalid' } }], usage: { prompt_tokens: 9, completion_tokens: 2 } }))
  for (const row of rows.filter((row) => row.mode === 'sources')) {
    assert.equal(row.citationsValidated, false)
    assert.equal(row.returnedCitationsMatchPassages, true)
    assert.equal(row.fallbackReason, 'invalid-output')
    assert.deepEqual(row.usage, { input: 9, output: 2 })
  }
  assert.ok(rows.at(-1).modes.sources > 0)
})
