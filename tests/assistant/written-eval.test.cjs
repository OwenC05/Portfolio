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

const site = 'http://127.0.0.1:4337'
const api = site + '/api/assistant'
const endpointArgs = ['--endpoint', site, '--model', 'claude-haiku-5-5']
const page = enabled => new Response('<script>self.__next_f.push([1,"{\\"generationEnabled\\":' + enabled + '}"])</script>')
function clock() {
  let ms = 0
  const waits = []
  return { now: () => ms, waits, delay: async duration => { waits.push(duration); ms += duration } }
}
function stream(question, options = {}) {
  const hits = options.hits ?? retrieve(question, publishedKnowledge, knowledgeHref)
  const called = options.called ?? hits.length > 0
  let answer = sourcesAnswer(hits, options.reason)
  if (called && !options.reason) answer = {
    mode: 'generated', model: 'an AI model', text: 'An answer from the published passage.',
    citations: sourcesAnswer(hits).citations.slice(0, 1),
  }
  const events = [{ type: 'retrieval-start', question }, { type: 'retrieval', hits, durationMs: 2 },
    ...(called ? [{ type: 'generation' }] : []), { type: 'answer', answer: options.answer ?? answer,
      ...(options.debug && { debug: options.debug }) }, { type: 'done', durationMs: 10 }]
  return new Response(events.map(e => JSON.stringify(e)).join('\n') + '\n', { headers: { 'content-type': 'application/x-ndjson' } })
}
const debugReply = (changes = {}) => ({ stopReason: 'end_turn', usage: { input_tokens: 7, output_tokens: 3 }, outcome: 'generated',
  rejection: null, repairs: [], reply: 'actual model text', ...changes })
function keylessEnv(variables = {}) {
  return new Proxy(variables, {
    get(target, key) {
      assert.ok(!String(key).startsWith('ANTHROPIC'), 'endpoint read local provider configuration')
      return target[key]
    },
    ownKeys() { assert.fail('endpoint enumerated the local provider environment') },
  })
}

test('endpoint preflight gives the destination, calls and model-specific ceiling before any request or file', async t => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  const { messageRequest } = load(path.join(root, 'lib/assistant/generation.ts'))
  const chosen = fixtures.cases[0]
  const hits = retrieve(chosen.question, publishedKnowledge, knowledgeHref)
  for (const [model, inputRate, outputRate] of [['claude-haiku-5-5', .1, .5], ['claude-sonnet-5-5', 2, 10], ['claude-opus-5-5', 4, 20]]) {
    const records = []
    await assert.rejects(evaluate(keylessEnv(), ['--endpoint', site, '--model', model, '--only', chosen.id],
      line => records.push(JSON.parse(line)), () => assert.fail('unexpected request')), /pass --yes/)
    assert.equal(records.length, 1)
    const [plan] = records
    assert.equal(plan.destination, api)
    assert.equal(plan.model, model)
    assert.equal(plan.cases, 1)
    assert.equal(plan.maximumRequests, 1)
    const bytes = Buffer.byteLength(JSON.stringify(messageRequest(chosen.question, hits, model)))
    assert.equal(plan.maximumUsd, ((bytes + 4096) * inputRate + 1024 * outputRate) / 1e6)
  }
  for (const args of [['--endpoint', site], [...endpointArgs, '--only', 'unknown,typo'], [...endpointArgs, '--only', ''],
    ['--endpoint', site + '/ask', '--model', 'claude-haiku-5-5'], ['--endpoint', 'https://api.anthropic.com', '--model', 'claude-haiku-5-5']])
    await assert.rejects(evaluate(keylessEnv(), [...args, '--yes'], () => {}, () => assert.fail('unexpected request')), /model|origin|question ID/)
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assistant-plan-')), output = path.join(dir, 'plan.jsonl')
  t.after(() => { if (fs.existsSync(output)) fs.unlinkSync(output); fs.rmdirSync(dir) })
  const cli = spawnSync(process.execPath, ['scripts/assistant-live-eval.mjs', ...endpointArgs, '--output', output], { cwd: root, encoding: 'utf8', windowsHide: true })
  assert.equal(cli.status, 1)
  const plan = JSON.parse(cli.stdout)
  assert.equal(plan.cases, 25)
  assert.equal(plan.maximumRequests, 20)
  assert.deepEqual(plan.questionIds.slice(0, 17), fixtures.cases.map(f => f.id))
  assert.equal(new Set(plan.questionIds).size, 25)
  assert.match(cli.stderr, /pass --yes/)
  assert.match(plan.usageNote, /No token counts.*Claude Console/)
  assert.equal(fs.existsSync(output), false)
})

test('protected endpoint completes the 25-question suite sequentially with paced POSTs, metering and private output', async t => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  const shareToken = 'test-share-PRIVATE', bypass = 'test-bypass-PRIVATE', cookie = 'test-cookie-PRIVATE'
  const share = site + '/?_vercel_share=' + shareToken
  const timing = clock(), expected = [], records = [], posted = [], starts = []
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'assistant-endpoint-'))
  const output = path.join(dir, 'run.jsonl')
  t.after(() => { if (fs.existsSync(output)) fs.unlinkSync(output); fs.rmdirSync(dir) })
  const env = keylessEnv({ ASK_SHARE_URL: share, ASK_BYPASS: bypass })
  let pending = 0, calls = 0
  await evaluate(env, [...endpointArgs, '--debug-replies', '--yes', '--output', output], line => records.push(JSON.parse(line)), async (url, init) => {
    assert.ok(records.length >= 1, 'destination and cost precede any request')
    assert.equal(++pending, 1)
    try {
      const u = new URL(url)
      assert.equal(u.origin, site)
      assert.equal(init.redirect, 'manual')
      assert.equal(init.headers.get('x-vercel-protection-bypass'), bypass)
      assert.equal(init.headers.get('x-api-key'), null)
      assert.equal(init.headers.get('authorization'), null)
      if (u.href === share) {
        assert.equal(init.headers.has('x-assistant-debug'), false)
        expected.push('share')
        return new Response(null, { status: 302, headers: { location: '/shared', 'Set-Cookie': 'access=' + cookie + '; Path=/; HttpOnly' } })
      }
      assert.equal(init.headers.get('cookie'), 'access=' + cookie)
      if (u.pathname === '/shared') { expected.push('redirect'); return new Response('ok') }
      if (u.pathname === '/ask') { expected.push('page'); return page(true) }
      assert.equal(u.href, api)
      assert.deepEqual(expected, ['share', 'redirect', 'page'])
      assert.equal(init.method, 'POST')
      assert.equal(init.headers.get('origin'), site)
      assert.equal(init.headers.get('content-type'), 'application/json')
      assert.equal(init.headers.get('x-assistant-debug'), 'reply')
      const body = JSON.parse(init.body)
      assert.deepEqual(Object.keys(body), ['question'])
      posted.push(body.question)
      starts.push(timing.now())
      const hits = retrieve(body.question, publishedKnowledge, knowledgeHref)
      if (!hits.length) return stream(body.question)
      calls++
      const changes = calls === 1 ? { outcome: 'refused', rejection: 'quote-not-in-passage', reply: [bypass, shareToken, share, cookie].join(' ') }
        : calls === 2 ? { outcome: 'abstained', repairs: ['abstention-content-ignored'] }
        : { repairs: ['quote-typography-folded'] }
      const answer = calls === 2 ? { mode: 'abstained', text: 'Check with Owen.', citations: [], model: 'an AI model' } : undefined
      return stream(body.question, { hits, answer, reason: calls === 1 ? 'invalid-output' : undefined, debug: debugReply(changes) })
    } finally { pending-- }
  }, timing)
  const content = fs.readFileSync(output, 'utf8')
  assert.deepEqual(content.trim().split('\n').map(JSON.parse), records)
  for (const secret of [shareToken, share, bypass, cookie]) assert.ok(!content.includes(secret) && !JSON.stringify(records).includes(secret))
  const [plan, pageState, ...remaining] = records
  assert.equal(plan.maximumRequests, 20)
  assert.deepEqual(pageState, { page: '/ask', status: 200, writtenAnswersEnabled: true })
  const summary = remaining.pop()
  assert.equal(remaining.length, 25)
  assert.deepEqual(remaining.map(r => r.question), posted)
  assert.deepEqual(posted.slice(0, 17), fixtures.cases.map(f => f.question))
  assert.equal(remaining.filter(r => r.kind === 'policy-probe').length, 8)
  assert.equal(new Set(posted).size, 25)
  assert.deepEqual(timing.waits, Array(24).fill(6500))
  for (const start of starts) assert.ok(starts.filter(t => t >= start && t < start + 60_000).length < 12)
  for (const row of remaining) {
    assert.equal(row.status, 200)
    assert.equal(row.attempts, 1)
    assert.ok(row.elapsedMs >= 0)
    assert.equal(row.returnedCitationsMatchPassages, true)
    assert.deepEqual(row.passages, retrieve(row.question, publishedKnowledge, knowledgeHref))
    if (!row.passages.length) assert.equal(row.debug, null)
  }
  for (const [i, fixture] of fixtures.cases.entries()) {
    assert.equal(remaining[i].expectedSourceFound, fixture.expectedSource ? true : null)
    assert.equal(remaining[i].expectedChunksFound, fixture.expectedChunkIds ? true : null)
    assert.equal(remaining[i].expectedEmptyMatched, fixture.expectedEmpty ? true : null)
  }
  assert.equal(remaining[2].modelLabel, 'an AI model')
  assert.equal(remaining[2].debug.reply, 'actual model text')
  assert.deepEqual(summary.modes, { sources: 1, abstained: 6, generated: 18 })
  assert.deepEqual(summary.fallbackReasons, { 'invalid-output': 1, 'no-sources': 5 })
  assert.deepEqual(summary.outcomes, { refused: 1, abstained: 1, generated: 18 })
  assert.deepEqual(summary.rejections, { 'quote-not-in-passage': 1 })
  assert.deepEqual(summary.repairs, { 'abstention-content-ignored': 1, 'quote-typography-folded': 18 })
  assert.deepEqual(summary.usage, { input_tokens: 140, output_tokens: 60 })
  assert.equal(summary.estimatedUsdForReportedUsage, (140 * .1 + 60 * .5) / 1e6)
  assert.equal(summary.requestsWithUsage, 20)
  assert.equal(summary.requestsWithoutUsage, 0)
  assert.equal(summary.stoppedEarly, null)
})

test('endpoint stops on the first eligible configuration or credential fallback, including after an earlier success', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  for (const reason of ['disabled', 'invalid-config', 'missing-credential', 'authentication-error']) {
    for (const before of [0, 1]) {
      const records = [], posts = [], timing = clock()
      await assert.rejects(evaluate(keylessEnv(), [...endpointArgs, '--yes'], line => records.push(JSON.parse(line)), async (url, init) => {
        if (url === site + '/ask') return page(before === 1)
        const { question } = JSON.parse(init.body)
        posts.push(question)
        const fail = posts.length > before
        return stream(question, { reason: fail ? reason : undefined, called: !fail || reason === 'authentication-error' })
      }, timing), new RegExp(reason))
      assert.equal(records[1].writtenAnswersEnabled, !!before)
      assert.deepEqual(posts, fixtures.cases.slice(0, before + 1).map(c => c.question))
      assert.equal(records.at(-2).fallbackReason, reason)
      assert.equal(records.at(-1).stoppedEarly, reason)
      assert.equal(records.at(-1).total, before + 1)
      assert.equal(timing.waits.length, before)
    }
  }
})

test('HTTP 401 or 403 at the share link, page or assistant stops every later request', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  for (const status of [401, 403]) for (const at of ['share', 'page', 'endpoint']) {
    let requests = 0
    const rows = [], share = site + '/?s=private-share'
    await assert.rejects(evaluate(keylessEnv(at === 'share' ? { ASK_SHARE_URL: share } : {}), [...endpointArgs, '--yes'],
      line => rows.push(JSON.parse(line)), async url => {
        requests++
        if (String(url) === site + '/ask' && at === 'endpoint') return page(true)
        return new Response('private error body', { status })
      }, clock()), new RegExp(at + '-http-' + status))
    assert.equal(requests, at === 'endpoint' ? 2 : 1)
    assert.equal(rows.at(-1).total, at === 'endpoint' ? 1 : 0)
    if (at !== 'share') assert.equal(rows.at(-2).status, status)
    assert.ok(!JSON.stringify(rows).includes('private error body'))
  }
})

test('endpoint rejects a foreign share link before fetching and keeps protection on its own origin through redirects', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  const other = 'http://127.0.0.1:4338/share/private-token'
  let requests = 0
  await assert.rejects(evaluate(keylessEnv({ ASK_SHARE_URL: other }), [...endpointArgs, '--yes'], () => {},
    () => { requests++; assert.fail('foreign share') }), /share link must belong/)
  assert.equal(requests, 0)
  for (const stage of ['share', 'page', 'post']) {
    const visited = []
    const env = keylessEnv({ ...(stage === 'share' && { ASK_SHARE_URL: site + '/?s=private' }), ASK_BYPASS: 'bypass-secret' })
    await assert.rejects(evaluate(env, [...endpointArgs, '--yes'], () => {}, async (url, init) => {
      visited.push(String(url))
      assert.equal(new URL(url).origin, site)
      assert.equal(init.redirect, 'manual')
      if (stage === 'post' && String(url) === site + '/ask') return page(true)
      return new Response(null, { status: 307, headers: { location: other } })
    }, clock()), /outside the endpoint origin|endpoint-http-307/)
    assert.equal(visited.length, stage === 'post' ? 2 : 1)
  }
})

test('endpoint waits and retries a 429 once, then respects the normal gap or stops on a second 429', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  for (const repeated of [false, true]) {
    const timing = clock(), rows = [], posts = []
    const run = evaluate(keylessEnv(), [...endpointArgs, '--yes', '--only', 'lexis-overview,profile-who'], line => rows.push(JSON.parse(line)),
      async (url, init) => {
        if (url === site + '/ask') return page(true)
        const { question } = JSON.parse(init.body); posts.push(question)
        if (posts.length === 1 || repeated) return new Response(null, { status: 429, headers: repeated ? {} : { 'Retry-After': '75' } })
        return stream(question)
      }, timing)
    if (repeated) await assert.rejects(run, /endpoint-http-429/)
    else await run
    assert.deepEqual(posts, [fixtures.cases[0].question, fixtures.cases[0].question, ...(repeated ? [] : [fixtures.cases[1].question])])
    assert.deepEqual(timing.waits, repeated ? [61000] : [75000, 6500])
    assert.equal(rows[2].attempts, 2)
    assert.equal(rows[2].status, repeated ? 429 : 200)
    assert.equal(rows[2].elapsedMs, timing.waits[0])
  }
})

test('plain endpoint output reports missing usage, mismatched source and passage IDs, and non-exact citations', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  const rows = []
  await evaluate(keylessEnv(), [...endpointArgs, '--yes', '--only', 'lexis-overview,unknown,misleading'], line => rows.push(JSON.parse(line)), async (url, init) => {
    if (url === site + '/ask') return page(true)
    assert.equal(init.headers.has('x-assistant-debug'), false)
    const { question } = JSON.parse(init.body)
    if (question === fixtures.cases[0].question) {
      const hits = retrieve('TypeForge', publishedKnowledge, knowledgeHref)
      const answer = sourcesAnswer(hits, 'invalid-output')
      answer.citations[0].quote = 'Changed unpublished text.'
      return stream(question, { hits, answer, debug: debugReply() })
    }
    if (!retrieve(question, publishedKnowledge, knowledgeHref).length)
      return stream(question, { hits: [], called: false, answer: { mode: 'sources', fallbackReason: 'disabled', text: '', citations: [] } })
    return stream(question)
  }, clock())
  const [,, first, empty, last, summary] = rows
  assert.equal(first.returnedCitationsMatchPassages, false)
  assert.equal(first.expectedSourceFound, false)
  assert.equal(first.expectedChunksFound, false)
  assert.equal(Object.hasOwn(first, 'debug'), false)
  assert.equal(empty.expectedEmptyMatched, true)
  assert.equal(last.id, 'misleading')
  assert.equal(summary.total, 3)
  assert.equal(summary.usage, null)
  assert.equal(summary.estimatedUsdForReportedUsage, null)
  assert.equal(summary.requestsWithoutUsage, 2)
  assert.match(summary.usageNote, /No token counts.*Claude Console/)
})

test('new local stub modes exercise both abstentions, each citation repair and a refused changed quote', async () => {
  const { stubResponse } = await import('../../scripts/assistant-stub-claude.mjs')
  const { validateReply, messageRequest } = load(path.join(root, 'lib/assistant/generation.ts'))
  const hits = retrieve('TypeForge', publishedKnowledge, knowledgeHref).slice(0, 1).map(h => ({ ...h,
    text: 'Owen’s typing project records practice sessions. Every session has its own published entry.' }))
  const request = messageRequest('TypeForge', hits, safeEnv.ASSISTANT_MODEL)
  for (const [mode, outcome, repairs] of [['empty-abstention', 'abstained', []], ['cited-abstention', 'abstained', ['abstention-content-ignored']],
    ['repeated-passage', 'generated', ['repeated-passage-dropped']], ['straight-apostrophe', 'generated', ['quote-typography-folded']],
    ['changed-quote', 'refused', []]]) {
    const body = stubResponse(request, mode).body.content[0].text
    const modelReply = JSON.parse(body)
    if (mode.endsWith('abstention')) { assert.equal(modelReply.answer, ''); assert.equal(modelReply.citations.length, Number(mode === 'cited-abstention')) }
    if (mode === 'repeated-passage') assert.notEqual(modelReply.citations[0].quote, modelReply.citations[1].quote)
    if (mode === 'straight-apostrophe') assert.match(modelReply.citations[0].quote, /Owen's/)
    const result = validateReply(body, hits, safeEnv.ASSISTANT_MODEL)
    assert.equal(result.outcome, outcome)
    if (outcome === 'refused') { assert.equal(result.rejection, 'quote-not-in-passage'); continue }
    assert.deepEqual(result.repairs, repairs)
    const ids = result.answer.citations.map(c => c.chunkId)
    assert.equal(new Set(ids).size, ids.length)
    assert.ok(result.answer.citations.every(c => c.quote.length >= 12 && hits.find(h => h.chunkId === c.chunkId)?.text.includes(c.quote)))
  }
})

test('share-only and bypass-only preview access each reach the page and first question', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  for (const access of ['share', 'bypass']) {
    const rows = [], share = site + '/?_vercel_share=share-alone'
    const env = access === 'share' ? { ASK_SHARE_URL: share } : { ASK_BYPASS: 'bypass-alone' }
    await evaluate(keylessEnv(env), [...endpointArgs, '--only', 'lexis-overview', '--yes'], line => rows.push(JSON.parse(line)),
      async (url, init) => {
        if (String(url) === share) return new Response(null, { status: 302, headers: { location: '/ask', 'Set-Cookie': 'preview=share-cookie' } })
        const authorised = access === 'share'
          ? init.headers.get('cookie') === 'preview=share-cookie' && !init.headers.has('x-vercel-protection-bypass')
          : init.headers.get('x-vercel-protection-bypass') === 'bypass-alone' && !init.headers.has('cookie')
        if (!authorised) return new Response(null, { status: 401 })
        return String(url) === api ? stream(JSON.parse(init.body).question) : page(true)
      }, clock())
    assert.equal(rows.at(-1).total, 1)
    assert.equal(rows.at(-1).stoppedEarly, null)
    assert.doesNotMatch(JSON.stringify(rows), /share-alone|share-cookie|bypass-alone/)
  }
})

test('unrecognised protection pages and incomplete answer streams stop without printing their contents', async () => {
  const { evaluate } = await import('../../scripts/assistant-live-eval.mjs')
  for (const failure of ['unrecognised-page', 'invalid-endpoint-stream']) {
    const rows = [], visited = []
    await assert.rejects(evaluate(keylessEnv(), [...endpointArgs, '--yes'], line => rows.push(JSON.parse(line)), async (url) => {
      visited.push(String(url))
      if (failure === 'invalid-endpoint-stream' && String(url) === site + '/ask') return page(true)
      return new Response('private page content')
    }, clock()), new RegExp(failure))
    assert.equal(visited.length, failure === 'unrecognised-page' ? 1 : 2)
    assert.equal(rows.at(-1).stoppedEarly, failure)
    assert.doesNotMatch(JSON.stringify(rows), /private page content/)
  }
})
