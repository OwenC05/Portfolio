// Local chat-completions fixture. Append [stub:MODE] to a question or pass --mode=MODE.
import { createServer } from 'node:http'
import { pathToFileURL } from 'node:url'

export const STUB_URL = 'http://127.0.0.1:4334/v1/chat/completions'
const MODES = ['good', 'abstain', 'fenced', 'invalid-json', 'bad-quote', '429', '402', '403', '500', 'oversize', 'timeout']
const SLOW_MS = 15_000

function excerpt(text) {
  const first = text.match(/^.*?[.!?](?=\s|$)/s)?.[0]
  const sentence = first && first.trim().length >= 12 ? first : text
  const end = sentence.slice(0, 240)
  return (end.length < sentence.length ? end.slice(0, end.lastIndexOf(' ') > 12 ? end.lastIndexOf(' ') : end.length) : end).trim()
}

export function stubResponse(messages, defaultMode = 'good') {
  const { question, passages: supplied } = JSON.parse(messages.find((message) => message.role === 'user').content)
  const mode = question.match(/\[stub:([\w-]+)\]/)?.[1] ?? defaultMode
  if (!MODES.includes(mode)) throw new Error('Unknown stub mode')
  if (['429', '402', '403', '500'].includes(mode))
    return { status: Number(mode), body: { error: { message: 'Local fixture status ' + mode } } }

  // Reverse the first pair so tests can distinguish citation order from retrieval rank.
  const passages = supplied.filter(({ text }) => text.trim().length >= 12)
  const citations = passages.slice(0, 2).reverse().map(({ chunkId, text }) => ({ chunkId, quote: excerpt(text) }))
  const reply = mode === 'abstain' || !citations.length
    ? { answer: 'The passages do not establish this.', abstain: true, citations: [] }
    : { answer: citations.map(({ quote }) => quote).join('\n\n'), abstain: false, citations }
  if (mode === 'bad-quote' && citations.length) reply.citations[0].quote = 'This invented fixture quote is absent from the portfolio.'
  let content = JSON.stringify(reply)
  if (mode === 'fenced') content = '\x60\x60\x60json\n' + content + '\n\x60\x60\x60'
  if (mode === 'invalid-json') content = 'This fixture is not JSON.'
  if (mode === 'oversize') content = 'x'.repeat(33_000)
  return {
    status: 200,
    delay: mode === 'timeout' ? SLOW_MS : 0,
    body: {
      choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }],
      // Deterministic fixture counts, never a provider tokenizer or a bill.
      usage: { prompt_tokens: Math.ceil(JSON.stringify(messages).length / 4), completion_tokens: Math.ceil(content.length / 4) },
    },
  }
}

export function createStubServer(mode = 'good') {
  if (!MODES.includes(mode)) throw new Error('Choose --mode=' + MODES.join('|'))
  return createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(body))
    }
    if (req.method !== 'POST' || req.url !== '/v1/chat/completions') return send(404, { error: 'Unknown fixture route' })
    try {
      let raw = ''
      req.setEncoding('utf8')
      for await (const part of req) {
        raw += part
        if (raw.length > 32_000) return send(413, { error: 'Request too large' })
      }
      const result = stubResponse(JSON.parse(raw).messages, mode)
      if (result.delay) {
        const timer = setTimeout(() => send(result.status, result.body), result.delay)
        res.once('close', () => clearTimeout(timer))
      } else send(result.status, result.body)
    } catch {
      if (!res.destroyed) send(400, { error: 'Invalid local fixture request or mode' })
    }
  })
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const server = createStubServer(process.argv[2]?.replace(/^--mode=/, ''))
  server.listen(4334, '127.0.0.1', () => console.log('Stub listening at ' + STUB_URL))
}
