// Loopback Messages fixture. A question's [stub:MODE] overrides --mode=MODE.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

export const STUB_BASE_URL = 'http://127.0.0.1:4334'
const errors = { 400: 'invalid_request_error', 401: 'authentication_error', 402: 'billing_error',
  403: 'permission_error', 404: 'not_found_error', 429: 'rate_limit_error', 500: 'api_error', 529: 'overloaded_error' }
// Coordinator-written layout specimens, keyed to their published LexisNexis passages.
const layouts = {
  'layout-long': { text: 'Owen worked at LexisNexis Risk Solutions as a Data Scientist on industrial placement from July 2025 to August 2026, and has continued there as an AI engineering contractor since. By his own account he worked on two fraud-model optimisations, analysed financial data with Python, SQL and Snowflake, and built a demonstration of an AI workflow that was taken forward as a funded internal pilot. He also reports responsibility for ML tooling, including making LightGBM rule mining faster and easier for the team’s data scientists.', sections: ['role', 'pilot', 'tooling'] },
  'layout-short': { text: 'Owen worked at LexisNexis Risk Solutions as a Data Scientist on industrial placement from July 2025 to August 2026, and has continued there as an AI engineering contractor since. By his own account he worked on two fraud-model optimisations and on financial-data analysis with Python, SQL and Snowflake.', sections: ['role'] },
}
const modes = ['good', 'thinking', 'abstain', 'refusal', 'max-tokens', 'invalid-json', 'bad-quote', ...Object.keys(layouts),
  'low-balance', 'timeout', ...Object.keys(errors)]
modes.push('empty-abstention', 'cited-abstention', 'repeated-passage', 'straight-apostrophe', 'changed-quote')
const fixtureError = (status, type, message) => ({ status, body: { type: 'error', error: { type, message } } })

function excerpt(text) {
  const first = text.match(/^.*?[.!?](?=\s|$)/s)?.[0]
  const sentence = first && first.trim().length >= 12 ? first : text
  const end = sentence.slice(0, 240)
  return (end.length < sentence.length ? end.slice(0, end.lastIndexOf(' ') > 12 ? end.lastIndexOf(' ') : end.length) : end).trim()
}

export function stubResponse(request, defaultMode = 'good') {
  const { question, passages: supplied } = JSON.parse(request.messages.find((message) => message.role === 'user').content)
  const mode = question.match(/\[stub:([\w-]+)\]/)?.[1] ?? defaultMode
  if (!modes.includes(mode)) throw new Error('Unknown stub mode')
  if (Object.hasOwn(errors, mode)) return fixtureError(Number(mode), errors[mode], 'Local fixture status ' + mode)
  if (mode === 'low-balance') return fixtureError(400, 'invalid_request_error', 'Your credit balance is too low for this fixture.')

  // Reversing the first pair makes citation order distinguishable from retrieval rank.
  const passages = supplied.filter(({ text }) => text.trim().length >= 12)
  const citations = passages.slice(0, 2).reverse().map(({ chunkId, text }) => ({ chunkId, quote: excerpt(text) }))
  const reply = mode === 'abstain' || !citations.length
    ? { answer: 'The passages do not establish this.', abstain: true, citations: [] }
    : { answer: citations.map(({ quote }) => quote).join('\n\n'), abstain: false, citations }
  if (Object.hasOwn(layouts, mode)) {
    const layout = layouts[mode]
    reply.answer = layout.text
    reply.abstain = false
    reply.citations = layout.sections.map(section => {
      const passage = passages.find(p => p.chunkId === `lexisnexis:lexisnexis-${section}:0`)
      const quote = passage?.text.match(/^.*?[.!?](?=\s|$)/s)?.[0]
      if (!quote) throw new Error('Layout fixture needs its published opening sentence')
      return { chunkId: passage.chunkId, quote }
    })
  }
  if (mode === 'bad-quote' && citations.length) reply.citations[0].quote = 'This invented fixture quote is absent from the portfolio.'
  if (mode === 'empty-abstention' || mode === 'cited-abstention') {
    reply.abstain = true
    reply.answer = ''
    reply.citations = mode === 'cited-abstention' ? citations.slice(0, 1) : []
  }
  if (mode === 'repeated-passage' && passages.length) {
    const { chunkId, text } = passages[0]
    reply.citations = [{ chunkId, quote: excerpt(text) }, { chunkId, quote: text.slice(-Math.min(90, Math.max(12, text.length - 1))) }]
  }
  if (mode === 'straight-apostrophe') {
    const passage = passages.find(p => p.text.includes('’'))
    if (!passage) throw new Error('The apostrophe fixture needs a passage with a curly apostrophe.')
    const start = Math.max(0, Math.min(passage.text.indexOf('’') - 50, passage.text.length - 120))
    reply.citations = [{ chunkId: passage.chunkId, quote: passage.text.slice(start, start + 120).replaceAll('’', "'") }]
  }
  if (mode === 'changed-quote' && citations.length)
    reply.citations = [{ ...citations[0], quote: citations[0].quote + ' (changed fixture)' }]
  const text = mode === 'invalid-json' ? 'This fixture is not JSON.' : JSON.stringify(reply)
  // Valid-looking text also exercises the stop-reason check on refusals and clipped replies.
  const content = [{ type: 'text', text }]
  if (mode === 'thinking') content.unshift({ type: 'thinking', thinking: 'Local fixture reasoning.', signature: 'fixture' })
  return { status: 200, delay: mode === 'timeout' ? 15_000 : 0, body: {
    id: 'msg_local_fixture', type: 'message', role: 'assistant', model: request.model, content,
    stop_reason: mode === 'refusal' ? 'refusal' : mode === 'max-tokens' ? 'max_tokens' : 'end_turn',
    stop_sequence: null,
    ...(mode === 'refusal' && { stop_details: { type: 'refusal', category: null, explanation: null } }),
    // Deterministic counts for testing the report. These do not come from a tokenizer.
    usage: { input_tokens: Math.ceil(Buffer.byteLength(JSON.stringify(request)) / 4),
      output_tokens: Math.ceil(Buffer.byteLength(JSON.stringify(content)) / 4) },
  } }
}

export function fixtureRequest(method, path, headers, body, mode) {
  if (method !== 'POST' || path !== '/v1/messages')
    return fixtureError(404, 'not_found_error', 'Unknown fixture route')
  if (!headers.get('x-api-key') || !headers.get('anthropic-version'))
    return fixtureError(401, 'authentication_error', 'Missing fixture request headers')
  if (!body || !body.output_config?.format || ['temperature', 'top_p', 'top_k', 'thinking', 'response_format',
    'tool_choice', 'fallbacks'].some((field) => Object.hasOwn(body, field)))
    return fixtureError(400, 'invalid_request_error', 'Invalid fixture request format')
  return stubResponse(body, mode)
}

export function createStubServer(mode = 'good') {
  if (!modes.includes(mode)) throw new Error('Choose --mode=' + modes.join('|'))
  return createServer(async (req, res) => {
    const send = ({ status, body }) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        raw += part
        if (raw.length > 32_000) return send(fixtureError(413, 'request_too_large', 'Request too large'))
      }
      const result = fixtureRequest(req.method, req.url, new Headers(req.headers), raw ? JSON.parse(raw) : null, mode)
      if (result.delay) {
        const timer = setTimeout(() => send(result), result.delay)
        res.once('close', () => clearTimeout(timer))
      } else send(result)
    } catch {
      if (!res.destroyed) send(fixtureError(400, 'invalid_request_error', 'Invalid local fixture request or mode'))
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createStubServer(process.argv[2]?.replace(/^--mode=/, ''))
  server.listen(4334, '127.0.0.1', () => console.log('Stub listening at ' + STUB_BASE_URL))
}
