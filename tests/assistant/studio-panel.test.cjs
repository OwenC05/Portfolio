/* eslint-disable @typescript-eslint/no-require-imports -- Existing Node/TypeScript test-loader convention. */
// Provenance: the fake-host foundation and the G3 arrow regressions come from
// Claude's panel-check.cjs (review/controlled-ui-g3). The cases were adapted to
// the hologram overlay: source chips and rows became source cards whose face
// button reveals the passage, keeping every run-identity and focus guarantee.
// Independent cases use the real transport where needed and restore the DOM
// stub. No CSS layout, real React DOM, or StrictMode claims.
// Controlled-panel checks with a fake React host (same approach as
// tests/assistant/run-transport.test.cjs). Real panel, real reducer; no DOM.
// Usage: node --test tests/assistant/studio-panel.test.cjs
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const root = path.resolve(__dirname, '../..')
const ts = require(path.join(root, 'node_modules/typescript'))

function host() {
  const slots = []
  const effects = []
  const updates = []
  const cache = new Map()
  let cursor = 0
  let dirty = false
  const same = (a, b) =>
    a && b && a.length === b.length && a.every((x, i) => Object.is(x, b[i]))
  const react = {
    // Only for the panel's hologram error boundary, which is not expanded.
    Component: class {
      constructor(props) {
        this.props = props
      }
    },
    useState(initial) {
      const i = cursor++
      if (!(i in slots)) slots[i] = initial
      return [
        slots[i],
        (value) => {
          updates.push(() => {
            slots[i] = typeof value === 'function' ? value(slots[i]) : value
          })
          dirty = true
        },
      ]
    },
    useRef(initial) {
      const i = cursor++
      return (slots[i] ??= { current: initial })
    },
    useId() {
      const i = cursor++
      return (slots[i] ??= 'uid')
    },
    useLayoutEffect(fn, deps) {
      const i = cursor++
      if (!same(slots[i]?.deps, deps))
        effects.push(() => {
          slots[i] = { deps }
          return fn()
        })
    },
  }
  const jsx = (type, props) => ({ type, props })
  function read(filename) {
    if (!path.extname(filename))
      filename += fs.existsSync(`${filename}.ts`) ? '.ts' : '.tsx'
    if (cache.has(filename)) return cache.get(filename).exports
    const mod = { exports: {} }
    cache.set(filename, mod)
    const out = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx: ts.JsxEmit.ReactJSX,
      },
      fileName: filename,
    }).outputText
    const req = (id) => {
      if (id === 'react') return react
      if (id === 'react/jsx-runtime')
        return { jsx, jsxs: jsx, Fragment: 'frag' }
      if (id.endsWith('.css'))
        return { default: new Proxy({}, { get: (_, k) => String(k) }) }
      if (id.startsWith('@/')) return read(path.join(root, id.slice(2)))
      if (id.startsWith('.'))
        return read(path.resolve(path.dirname(filename), id))
      return require(id)
    }
    new Function('require', 'module', 'exports', out)(req, mod, mod.exports)
    return mod.exports
  }
  return {
    react,
    read,
    effects,
    updates,
    reset: () => (cursor = 0),
    isDirty: () => dirty,
    clean: () => (dirty = false),
  }
}

function mount(options = {}) {
  const h = host()
  const state = h.read(path.join(root, 'lib/assistant/run-state.ts'))
  const Panel = h.read(
    path.join(root, 'components/studio/assistant/StudioAssistantPanel.tsx')
  ).default
  const ui = {
    run: state.INITIAL_RUN,
    draft: '',
    focused: null,
    scrolled: 0,
    calls: [],
    closed: 0,
    nodes: [],
    byId: new Map(),
  }
  let runSeq = 0
  const dispatch = (action) => {
    ui.run = state.reduceAssistantRun(ui.run, action, options.generationEnabled)
  }
  const owner = options.fetcher
    ? h
        .read(path.join(root, 'lib/assistant/run-transport.ts'))
        .createAssistantRunOwner({
          fetcher: options.fetcher,
          generationEnabled: options.generationEnabled,
          onChange(snapshot) {
            ui.run = snapshot.run
          },
        })
    : null
  const actions = {
    submit(question) {
      ui.calls.push(['submit', question])
      if (owner) owner.actions.submit(question)
      else
        dispatch({
          type: 'submit',
          runId: `run-${++runSeq}`,
          question: question.trim(),
        })
    },
    cancel() {
      ui.calls.push(['cancel'])
      if (owner) owner.actions.cancel()
      else if (ui.run.runId) dispatch({ type: 'cancel', runId: ui.run.runId })
    },
    close() {
      ui.calls.push(['close'])
      if (owner) owner.actions.close()
      else dispatch({ type: 'close' })
    },
    select(runId, key) {
      ui.calls.push(['select', runId, key])
      if (owner) owner.actions.select(runId, key)
      else dispatch({ type: 'select', runId, key })
    },
  }
  global.document = {
    getElementById: (id) => ui.byId.get(id) ?? null,
  }
  function flatten(node, out) {
    if (node === null || node === undefined || typeof node === 'boolean') return
    if (Array.isArray(node)) return node.forEach((n) => flatten(n, out))
    if (typeof node !== 'object') return out.push({ text: String(node) })
    out.push(node)
    flatten(node.props?.children, out)
  }
  function render() {
    do {
      h.clean()
      h.updates.splice(0).forEach((u) => u())
      h.reset()
      const tree = Panel({
        snapshot: state.presentAssistantRun(ui.run),
        actions,
        draft: ui.draft,
        setDraft: (v) => (ui.draft = v),
        headingId: 'ask-heading',
        generationEnabled: options.generationEnabled,
        onClose: () => ui.closed++,
      })
      ui.nodes = []
      flatten(tree, ui.nodes)
      ui.byId = new Map()
      for (const n of ui.nodes) {
        if (!n.props) continue
        const el = {
          id: n.props.id,
          dataset: {
            runId: n.props['data-run-id'],
            hitKey: n.props['data-hit-key'],
          },
          focus: () => (ui.focused = n.props.id ?? n),
          scrollIntoView() {
            ui.scrolled++
          },
        }
        if (n.props.id) ui.byId.set(n.props.id, el)
        if (n.props.ref && typeof n.props.ref === 'object') {
          n.props.ref.current = {
            ...el,
            focus: () => (ui.focused = n.props.id ?? n.type),
          }
        }
      }
      options.beforeEffects?.(ui)
      h.effects.splice(0).forEach((e) => e())
    } while (h.isDirty())
  }
  const text = (n) => {
    const out = []
    flatten(n.props?.children, out)
    return out
      .filter((x) => 'text' in x)
      .map((x) => x.text)
      .join('')
  }
  const find = (pred) => ui.nodes.filter((n) => n.props && pred(n))
  const button = (label) =>
    find((n) => n.type === 'button' && text(n).trim() === label)[0]
  const allText = () =>
    ui.nodes
      .filter((n) => 'text' in n)
      .map((n) => n.text)
      .join(' ')
  const hits = (n) =>
    Array.from({ length: n }, (_, i) => ({
      sourceId: `s${i}`,
      chunkId: `c${i}`,
      title: `Title ${i + 1}`,
      heading: `Heading ${i + 1}`,
      text: `Passage text ${i + 1}`,
      href: `/work#${i}`,
      score: 1 - i / 10,
    }))
  const ev = (event) => dispatch({ type: 'event', runId: ui.run.runId, event })
  function complete(n) {
    const h2 = hits(n)
    ev({ type: 'retrieval-start', question: ui.run.question })
    ev({ type: 'retrieval', hits: h2, durationMs: 3 })
    ev({
      type: 'answer',
      answer: n
        ? {
            mode: 'sources',
            text: '',
            citations: h2.map((x) => ({
              sourceId: x.sourceId,
              chunkId: x.chunkId,
              title: x.title,
              href: x.href,
              quote: x.text,
            })),
          }
        : { mode: 'abstained', text: '', citations: [] },
    })
    ev({ type: 'done', durationMs: 7 })
    dispatch({ type: 'eof', runId: ui.run.runId })
  }
  render()
  return {
    ui,
    render,
    find,
    button,
    text,
    allText,
    ev,
    hits,
    complete,
    dispatch,
    actions,
    state,
    owner,
    pendingWork: () => ({ updates: h.updates.length, effects: h.effects.length }),
  }
}

const previousDocument = globalThis.document
test.afterEach(() => {
  globalThis.document = previousDocument
})

const stage = (m) => m.find((n) => n.props.className === 'stage')[0]
const status = (m) => m.text(m.find((n) => n.props.role === 'status')[0])
// Card faces are the source buttons; card items are their list entries.
const cards = (m) =>
  m.find((n) => n.type === 'button' && 'data-hit-key' in n.props)
const items = (m) =>
  m.find((n) => n.type === 'li' && 'data-hit-key' in n.props)
const form = (m) => m.find((n) => n.type === 'form')[0]
const area = (m) => m.find((n) => n.type === 'textarea')[0]
const passage = (m) => m.find((n) => n.props.role === 'region')
const tick = () => new Promise((resolve) => setImmediate(resolve))
async function until(check) {
  for (let n = 0; n < 80; n++) {
    if (check()) return
    await tick()
  }
  assert.fail('Expected asynchronous completion did not arrive')
}
function retrieved(m, list = m.hits(4)) {
  m.actions.submit('q')
  m.ev({ type: 'retrieval-start', question: 'q' })
  m.ev({ type: 'retrieval', hits: list, durationMs: 731 })
  m.render()
}
function answer(m) {
  m.ev({
    type: 'answer',
    answer: {
      mode: 'sources',
      text: 'Source-only reply',
      citations: m.ui.run.hits.map(({ hit }) => ({
        sourceId: hit.sourceId,
        chunkId: hit.chunkId,
        title: hit.title,
        href: hit.href,
        quote: hit.text,
      })),
    },
  })
}
function key(node, key, extra = {}) {
  let prevented = 0
  let stopped = 0
  node.props.onKeyDown({
    key,
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    defaultPrevented: false,
    ...extra,
    preventDefault() {
      prevented++
    },
    stopPropagation() {
      stopped++
    },
  })
  return { prevented, stopped }
}

test('idle: chat window, heading, examples and an aria-disabled submit that stays mounted', () => {
  const m = mount()
  const heading = m.find((n) => n.type === 'h2')[0]
  assert.equal(heading.props.id, 'ask-heading')
  assert.equal(heading.props.tabIndex, -1)
  assert.match(m.text(heading), /Ask · source search/)
  assert.match(m.text(heading), /Ask about Owen’s work/)
  assert.equal(m.button('Search sources').props['aria-disabled'], true)
  assert.equal(m.button('Search sources').props.disabled, undefined)
  // Cancel exists only while a search runs.
  assert.equal(m.button('Cancel'), undefined)
  assert.equal(m.find((n) => n.props.className === 'example').length, 3)
  assert.equal(status(m), '')
  assert.match(m.allText(), /does not write an answer/)
  assert.equal(area(m).props.placeholder, 'Ask a question…')
  assert.equal(m.find((n) => n.props.className === 'progress').length, 0)
  // aria-disabled is enforced: the handler does nothing.
  form(m).props.onSubmit({ preventDefault() {} })
  assert.deepEqual(m.ui.calls, [])
  assert.equal(m.ui.focused, null)
  // The window's own Close is root's close action.
  m.button('Close').props.onClick()
  assert.deepEqual(m.ui.closed, 1)
})

test('one polite status region; nothing else is live', () => {
  const m = mount()
  const live = m.find((n) => n.props['aria-live'] || n.props.role === 'status')
  assert.equal(live.length, 1)
  assert.equal(live[0].props.role, 'status')
  assert.equal(live[0].props['aria-live'], 'polite')
  retrieved(m)
  assert.equal(
    m.find((n) => n.props['aria-live'] || n.props.role === 'status').length,
    1
  )
})

test('enter searches, shift+enter keeps a new line, and ctrl/cmd+enter also searches', () => {
  const m = mount()
  m.ui.draft = '  How was TypeForge evaluated?  '
  m.render()
  assert.equal(area(m).props.maxLength, 600)
  assert.equal(area(m).props.enterKeyHint, 'search')
  assert.equal(key(area(m), 'Enter', { shiftKey: true }).prevented, 0)
  assert.equal(
    key(area(m), 'Enter', { nativeEvent: { isComposing: true } }).prevented,
    0
  )
  assert.deepEqual(m.ui.calls, [])
  assert.equal(key(area(m), 'Enter').prevented, 1)
  assert.deepEqual(m.ui.calls, [['submit', '  How was TypeForge evaluated?  ']])
  // The question moves into the conversation; the box is ready for the next.
  assert.equal(m.ui.draft, '')
  m.ui.draft = 'second'
  m.render()
  assert.equal(key(area(m), 'Enter', { metaKey: true, shiftKey: true }).prevented, 1)
  assert.deepEqual(m.ui.calls.at(-1), ['submit', 'second'])
  area(m).props.onChange({ target: { value: 'x'.repeat(700) } })
  assert.equal(m.ui.draft.length, 600)
})

test('searching shows the question bubble, progress and Cancel', () => {
  const m = mount()
  m.ui.draft = 'How was TypeForge evaluated?'
  m.render()
  form(m).props.onSubmit({ preventDefault() {} })
  m.render()
  assert.equal(status(m), 'Searching… Sending your question.')
  assert.equal(m.find((n) => n.props.className === 'progress').length, 1)
  assert.equal(
    m.text(m.find((n) => n.props.className === 'bubble')[0]),
    'You asked: How was TypeForge evaluated?'
  )
  assert.equal(area(m).props.placeholder, 'Ask another question…')
  assert.equal(m.button('Cancel').props.type, 'button')
  m.ev({ type: 'retrieval-start', question: 'How was TypeForge evaluated?' })
  m.render()
  assert.equal(
    status(m),
    'Searching… Looking through Owen’s published portfolio sources.'
  )
})

test('zero retrieved stays pending, then valid abstention shows no-match and the contact offer', () => {
  const m = mount()
  m.actions.submit('q')
  m.ev({ type: 'retrieval-start', question: 'q' })
  m.ev({ type: 'retrieval', hits: [], durationMs: 2 })
  m.render()
  assert.equal(
    status(m),
    'Searching… Retrieved 0 passages in 2 ms. Waiting for the response to finish.'
  )
  assert.doesNotMatch(m.allText(), /don’t support/)
  assert.ok(m.button('Cancel'))
  assert.equal(cards(m).length, 0)
  m.ev({
    type: 'answer',
    answer: { mode: 'abstained', text: '', citations: [] },
  })
  m.ev({ type: 'done', durationMs: 5 })
  m.dispatch({ type: 'eof', runId: m.ui.run.runId })
  m.render()
  assert.equal(status(m), 'No matching sources Finished in 5 ms · not supported.')
  assert.equal(stage(m).props['data-assistant-result'], 'no-match')
  assert.match(m.allText(), /don’t support an answer/)
  assert.match(m.allText(), /email Owen at/)
  assert.equal(m.button('Cancel'), undefined)
  assert.equal(m.find((n) => n.props.className === 'progress').length, 0)
})

for (const n of [1, 2, 3, 4])
  test(`${n} hit(s): exact order, labelled cards, numerals and full passages`, () => {
    const m = mount()
    m.actions.submit('q')
    m.complete(n)
    m.render()
    const faces = cards(m)
    const list = m.find((x) => x.type === 'ul' && x.props['aria-label'] === 'Sources')
    assert.equal(list.length, 1)
    assert.equal(faces.length, n)
    assert.deepEqual(
      items(m).map((item) => item.props['data-hit-key']),
      m.ui.run.hits.map((view) => view.key)
    )
    assert.deepEqual(
      m.find((x) => x.props.className === 'numeral').map(m.text),
      m.ui.run.hits.map((view) => String(view.rank).padStart(2, '0'))
    )
    // The whole passage stays in the document; CSS clamps collapsed excerpts.
    assert.deepEqual(
      m.find((x) => x.props.className === 'excerpt').map(m.text),
      m.hits(n).map((hit) => hit.text)
    )
    assert.equal(
      status(m),
      `Found ${n} matching source${n === 1 ? '' : 's'} Finished in 7 ms · sources only.`
    )
    assert.match(m.allText(), /They do not confirm a premise/)
    for (const [i, face] of faces.entries()) {
      assert.equal(face.props.type, 'button')
      assert.equal(face.props['aria-label'], `Source ${i + 1} of ${n}: Title ${i + 1}, Heading ${i + 1}`)
      assert.equal(face.props['aria-expanded'], false)
      assert.equal(face.props['aria-controls'], `uid-passage-${i + 1}`)
      assert.equal(face.props.tabIndex, undefined)
    }
    assert.equal(passage(m).length, 0)
  })

test('a card selects by current runId/key and reveals its passage; pressing again collapses', () => {
  const m = mount()
  m.actions.submit('q')
  m.complete(4)
  m.render()
  const selected = m.ui.run.hits[1].key
  cards(m)[1].props.onClick()
  m.render()
  assert.deepEqual(m.ui.calls.at(-1), ['select', m.ui.run.runId, selected])
  // The pressed card keeps focus: nothing moves or scrolls it.
  assert.equal(m.ui.focused, null)
  assert.equal(m.ui.scrolled, 0)
  assert.equal(cards(m)[1].props['aria-expanded'], true)
  assert.deepEqual(
    items(m).map((item) => [item.props['data-expanded'], item.props['data-dimmed']]),
    [
      [false, true],
      [true, false],
      [false, true],
      [false, true],
    ]
  )
  const region = passage(m)
  assert.equal(region.length, 1)
  assert.equal(region[0].props.id, cards(m)[1].props['aria-controls'])
  assert.equal(region[0].props['aria-label'], 'Passage from source 2: Title 2')
  assert.match(m.text(region[0]), /Passage text 2/)
  const link = m.find((x) => x.type === 'a' && x.props.className === 'openSource')
  assert.equal(link.length, 1)
  assert.equal(link[0].props.href, '/work#1')
  assert.equal(m.text(link[0]), 'Open source: Title 2')
  assert.equal(link[0].props['aria-label'], 'Open source: Title 2')
  assert.equal(stage(m).props['data-passage-open'], true)
  cards(m)[1].props.onClick()
  m.render()
  assert.deepEqual(m.ui.calls.at(-1), ['select', m.ui.run.runId, null])
  assert.equal(passage(m).length, 0)
  assert.equal(stage(m).props['data-passage-open'], false)
  assert.equal(m.ui.focused, null)
})

test('Back and Escape collapse the passage and return focus to its card; Escape without one is left for the dialog', () => {
  for (const how of ['back', 'escape']) {
    const m = mount()
    retrieved(m)
    cards(m)[2].props.onClick()
    m.render()
    const calls = m.ui.calls.length
    if (how === 'back') m.button('Back to sources').props.onClick()
    else {
      const result = key(stage(m), 'Escape')
      assert.deepEqual(result, { prevented: 1, stopped: 1 })
    }
    assert.equal(m.ui.focused, 'uid-card-3', how)
    assert.deepEqual(m.ui.calls.slice(calls), [['select', m.ui.run.runId, null]])
    m.render()
    assert.equal(passage(m).length, 0)
    // With nothing open, Escape is the dialog's: Ask closes as before.
    assert.deepEqual(key(stage(m), 'Escape'), { prevented: 0, stopped: 0 })
    assert.equal(m.ui.calls.length, calls + 1)
  }
})

test('collapse focus is suppressed on DOM identity mismatches but still collapses', () => {
  for (const mismatch of ['runId', 'hitKey', 'missing']) {
    const m = mount()
    retrieved(m)
    cards(m)[1].props.onClick()
    m.render()
    const card = m.ui.byId.get('uid-card-2')
    if (mismatch === 'missing') m.ui.byId.delete('uid-card-2')
    else card.dataset[mismatch] = 'obsolete'
    m.button('Back to sources').props.onClick()
    assert.equal(m.ui.focused, null, mismatch)
    assert.deepEqual(m.ui.calls.at(-1), ['select', m.ui.run.runId, null])
  }
})

test('a card press superseded before commit never reveals or focuses the new run', () => {
  const m = mount()
  retrieved(m)
  cards(m)[2].props.onClick()
  m.actions.submit('q') // A new run replaces the old one before the commit.
  m.complete(4)
  m.render()
  assert.equal(m.ui.focused, null)
  assert.equal(m.ui.run.selectedKey, null)
  assert.equal(passage(m).length, 0)
})

test('user cancel clears results, restores the question to the box and focuses it; completion does not move focus', () => {
  const m = mount()
  m.ui.draft = 'q'
  m.render()
  form(m).props.onSubmit({ preventDefault() {} })
  assert.equal(m.ui.draft, '')
  m.ev({ type: 'retrieval-start', question: 'q' })
  m.ev({ type: 'retrieval', hits: m.hits(2), durationMs: 2 })
  m.render()
  assert.equal(cards(m).length, 2)
  m.button('Cancel').props.onClick()
  m.render()
  assert.deepEqual(m.ui.calls.at(-1), ['cancel'])
  assert.equal(m.ui.focused, 'uid-question')
  assert.equal(m.ui.draft, 'q')
  assert.equal(cards(m).length, 0)
  assert.equal(status(m), 'Cancelled. Your question is still in the box.')
  assert.equal(m.button('Cancel'), undefined)
  m.ui.focused = null
  m.actions.submit('q')
  m.complete(1)
  m.render()
  assert.equal(m.ui.focused, null)
})

test('cancel keeps an edited draft in the box', () => {
  const m = mount()
  retrieved(m)
  m.ui.draft = 'A newer draft'
  m.render()
  m.button('Cancel').props.onClick()
  m.render()
  assert.deepEqual(m.ui.calls.at(-1), ['cancel'])
  assert.equal(m.ui.draft, 'A newer draft')
  assert.equal(m.ui.focused, 'uid-question')
})

test('focus leaves Cancel for the question field when Cancel disappears under it', () => {
  const m = mount()
  retrieved(m)
  const marked = (name) => name === 'data-holo-cancel'
  assert.equal(m.button('Cancel').props['data-holo-cancel'], '')
  stage(m).props.onFocus({ target: { hasAttribute: marked } })
  answer(m)
  m.ev({ type: 'done', durationMs: 7 })
  m.dispatch({ type: 'eof', runId: m.ui.run.runId })
  m.render()
  assert.equal(m.button('Cancel'), undefined)
  assert.equal(m.ui.focused, 'uid-question')
  // Focus anywhere else clears the mark: the next completion moves nothing.
  m.ui.focused = null
  retrieved(m)
  stage(m).props.onFocus({ target: { hasAttribute: marked } })
  stage(m).props.onFocus({ target: { hasAttribute: () => false } })
  m.complete(2)
  m.render()
  assert.equal(m.ui.focused, null)
})

test('error: one alert, empty status, results cleared, Try again repeats the failed question', () => {
  const m = mount()
  m.actions.submit('first')
  m.ev({ type: 'retrieval-start', question: 'first' })
  m.ev({ type: 'retrieval', hits: m.hits(3), durationMs: 2 })
  m.dispatch({
    type: 'fail',
    runId: m.ui.run.runId,
    failure: 'http',
    notice: 'HTTP 500',
  })
  m.ui.draft = 'edited draft'
  m.render()
  assert.equal(status(m), '')
  const alerts = m.find((x) => x.props.role === 'alert')
  assert.equal(alerts.length, 1)
  assert.match(m.text(alerts[0]), /HTTP 500/)
  assert.equal(cards(m).length, 0)
  assert.equal(m.button('Try again').props['aria-disabled'], false)
  m.button('Try again').props.onClick()
  assert.deepEqual(m.ui.calls.at(-1), ['submit', 'first'])
  assert.equal(m.ui.focused, 'uid-question')
  assert.equal(m.ui.draft, 'edited draft')
  // The ordinary search still sends the edited draft.
  m.render()
  form(m).props.onSubmit({ preventDefault() {} })
  assert.deepEqual(m.ui.calls.at(-1), ['submit', 'edited draft'])
})

test('example submits itself and keeps focus on a persistent control', () => {
  const m = mount()
  m.find((n) => n.props.className === 'example')[1].props.onClick()
  m.render()
  assert.deepEqual(m.ui.calls.at(-1), ['submit', 'How was TypeForge evaluated?'])
  assert.equal(m.ui.draft, '')
  assert.equal(m.ui.focused, 'uid-question')
  assert.equal(m.find((n) => n.props.className === 'example').length, 0)
  assert.equal(
    m.text(m.find((n) => n.props.className === 'bubble')[0]),
    'You asked: How was TypeForge evaluated?'
  )
})

test('root close returns the chat to idle without moving focus', () => {
  const m = mount()
  m.actions.submit('q')
  m.complete(2)
  m.render()
  cards(m)[0].props.onClick()
  m.actions.close()
  m.render()
  assert.equal(m.ui.focused, null)
  assert.equal(status(m), '')
  assert.equal(cards(m).length, 0)
  assert.equal(m.find((n) => n.props.className === 'bubble').length, 0)
  assert.match(m.allText(), /does not write an answer/)
})

test('hologram hooks: stage, chat, four thread slots and cards carry the attributes the stage controller reads', () => {
  const m = mount()
  const root = stage(m)
  assert.equal(root, m.ui.nodes[0])
  assert.equal(root.props['data-assistant-result'], 'none')
  assert.equal(root.props['data-passage-open'], false)
  assert.equal(m.find((n) => 'data-holo-chat' in n.props).length, 1)
  const svg = m.find((n) => n.type === 'svg' && n.props.className === 'threads')
  assert.equal(svg.length, 1)
  assert.equal(svg[0].props['aria-hidden'], 'true')
  const threads = m.find((n) => 'data-holo-thread' in n.props)
  assert.deepEqual(
    threads.map((g) => [g.props['data-holo-thread'], g.props['data-state']]),
    [
      [0, 'off'],
      [1, 'off'],
      [2, 'off'],
      [3, 'off'],
    ]
  )
  for (const g of threads)
    assert.deepEqual(
      m
        .find((n) => n.props['data-part'] && g.props.children.includes(n))
        .map((n) => n.props['data-part']),
      ['glow', 'core', 'flow', 'spark']
    )
  retrieved(m)
  assert.deepEqual(
    m.find((n) => 'data-holo-card' in n.props).map((n) => [
      n.props['data-rank'],
      n.props['data-run-id'],
    ]),
    m.ui.run.hits.map((view) => [view.rank, m.ui.run.runId])
  )
})

test('if the hologram layer fails, every source stays reachable as a plain link', () => {
  const m = mount()
  retrieved(m)
  const boundary = m.find(
    (n) => typeof n.type === 'function' && n.props.fallback !== undefined && n.props.fallback !== null
  )
  assert.equal(boundary.length, 1)
  const fallback = []
  const walk = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(walk)
    fallback.push(node)
    walk(node.props?.children)
  }
  walk(boundary[0].props.fallback)
  assert.deepEqual(
    fallback.filter((n) => n.type === 'a').map((n) => n.props.href),
    m.hits(4).map((hit) => hit.href)
  )
  const Boundary = boundary[0].type
  assert.deepEqual(Boundary.getDerivedStateFromError(new Error('x')), {
    failed: true,
  })
  const instance = new Boundary({ children: 'live', fallback: 'plain' })
  assert.equal(instance.render(), 'live')
  instance.state = { failed: true }
  assert.equal(instance.render(), 'plain')
})

test('independent: same-source chunks retain exact order, full Unicode excerpts, links and controls', () => {
  const m = mount()
  const list = m
    .hits(4)
    .map((hit, i) => ({
      ...hit,
      sourceId: 'same-source',
      chunkId: `chunk-${[3, 1, 4, 2][i]}`,
      score: [1, 9, 2, 7][i],
      text: `${'A café passage — '.repeat(70)}END-${i}`,
      title: 'Shared title',
    }))
  retrieved(m, list)
  const before = m.ui.run
  assert.deepEqual(
    items(m).map((item) => item.props['data-hit-key']),
    before.hits.map((view) => view.key)
  )
  assert.deepEqual(
    m.find((n) => n.props.className === 'excerpt').map(m.text),
    list.map((hit) => hit.text)
  )
  for (const [i, face] of cards(m).entries()) {
    // The name stays complete; the visible lead is the section, since the title repeats.
    assert.equal(
      face.props['aria-label'],
      `Source ${i + 1} of 4: Shared title, Heading ${i + 1}`
    )
    assert.equal(face.props.tabIndex, undefined)
  }
  assert.deepEqual(
    m.find((n) => n.props.className === 'cardTitle').map(m.text),
    ['Heading 1', 'Heading 2', 'Heading 3', 'Heading 4']
  )
  assert.deepEqual(
    m.find((n) => n.props.className === 'cardHeading').map(m.text),
    ['Shared title', 'Shared title', 'Shared title', 'Shared title']
  )
  cards(m)[2].props.onClick()
  m.render()
  assert.equal(m.ui.run.selectedKey, before.hits[2].key)
  assert.equal(before.selectedKey, null)
  assert.equal(m.text(m.find((n) => n.props.className === 'passageText')[0]), list[2].text)
  assert.equal(
    m.find((n) => n.props.className === 'openSource')[0].props.href,
    list[2].href
  )
  assert.ok(m.ui.byId.has(cards(m)[2].props['aria-controls']))
  cards(m)[2].props.onClick()
  m.render()
  assert.equal(m.ui.run.selectedKey, null)
  assert.equal(m.ui.focused, null)
})

test('independent: every clearing transition removes source content, selection and old timing together', () => {
  for (const transition of ['cancel', 'close', 'fail', 'submit']) {
    const m = mount()
    m.ui.draft = 'Retained edited draft'
    retrieved(m)
    answer(m)
    cards(m)[1].props.onClick()
    m.render()
    m.ui.focused = null
    if (transition === 'fail')
      m.dispatch({
        type: 'fail',
        runId: m.ui.run.runId,
        failure: 'network',
        notice: 'Network stopped',
      })
    else if (transition === 'submit') m.actions.submit('new question')
    else m.actions[transition]()
    m.render()
    assert.equal(cards(m).length, 0, transition)
    assert.equal(items(m).length, 0, transition)
    assert.equal(passage(m).length, 0, transition)
    assert.equal(m.ui.run.selectedKey, null, transition)
    assert.equal(m.ui.draft, 'Retained edited draft', transition)
    assert.doesNotMatch(m.allText(), /Passage text|731 ms|No matching sources/)
    assert.equal(m.ui.focused, null, transition)
    if (transition === 'fail') {
      assert.equal(status(m), '')
      const alerts = m.find((n) => n.props.role === 'alert')
      assert.equal(alerts.length, 1)
      assert.match(m.text(alerts[0]), /Network stopped/)
    }
  }
})

test('independent: real transport normalizes repeated keyboard submission, Retry and blank drafts', async (t) => {
  const requests = []
  const m = mount({
    fetcher: async (_url, init) => {
      requests.push({ body: JSON.parse(init.body), signal: init.signal })
      return Response.json({ error: 'Try later (HTTP 503)' }, { status: 503 })
    },
  })
  t.after(() => m.owner.dispose())
  m.ui.draft = ' \t\n '
  m.render()
  form(m).props.onSubmit({ preventDefault() {} })
  key(area(m), 'Enter')
  key(area(m), 'Enter', { ctrlKey: true })
  assert.equal(requests.length, 0)
  const raw = '  ' + 'x '.repeat(400)
  const ids = []
  let prevented = 0
  for (const modifier of [null, 'ctrlKey', 'metaKey']) {
    m.ui.draft = raw // Root-provided programmatic draft, beyond textarea's normal cap.
    m.render()
    assert.equal(key(area(m), 'Enter', { shiftKey: true }).prevented, 0)
    prevented += key(area(m), 'Enter', modifier ? { [modifier]: true } : {})
      .prevented
    ids.push(m.ui.run.runId)
    assert.equal(m.ui.draft, '')
    m.render()
  }
  assert.equal(requests.length, 3)
  assert.equal(prevented, 3)
  assert.equal(new Set(ids).size, 3)
  assert.equal(requests[0].signal.aborted, true)
  assert.equal(requests[1].signal.aborted, true)
  assert.deepEqual(
    requests.map((r) => r.body.question),
    Array(3).fill(raw.trim().slice(0, 600))
  )
  await until(() => {
    m.render()
    return m.ui.run.phase === 'error'
  })
  const errorId = m.ui.run.runId
  for (const blank of ['', ' \t\n ']) {
    m.ui.draft = blank
    m.render()
    assert.equal(m.button('Search sources').props['aria-disabled'], true)
    form(m).props.onSubmit({ preventDefault() {} })
    assert.equal(requests.length, 3)
    assert.equal(m.ui.run.runId, errorId)
  }
  assert.equal(m.button('Try again').props['aria-disabled'], false)
  assert.equal(m.button('Try again').props.disabled, undefined)
  // Try again repeats the failed run's stored (normalized) question.
  const failed = m.ui.run.question
  assert.equal(failed, raw.trim().slice(0, 600).trim())
  m.button('Try again').props.onClick()
  assert.equal(requests[3].body.question, failed)
  assert.notEqual(m.ui.run.runId, errorId)
  m.render()
  m.button('Cancel').props.onClick()
  m.render()
  const cancelledId = m.ui.run.runId
  assert.equal(m.ui.run.phase, 'cancelled')
  assert.equal(m.ui.focused, 'uid-question')
  // "Your question is still in the box."
  assert.equal(m.ui.draft, m.ui.run.question)
  m.ui.draft = ' '
  m.render()
  form(m).props.onSubmit({ preventDefault() {} })
  assert.equal(requests.length, 4)
  assert.equal(m.ui.run.runId, cancelledId)
  m.ui.draft = 'After cancellation'
  m.render()
  form(m).props.onSubmit({ preventDefault() {} })
  assert.equal(requests[4].body.question, 'After cancellation')
  assert.notEqual(m.ui.run.runId, cancelledId)
  await tick()
})

test('independent: measured zero timing and clean missing-done warning are retained without invented totals', () => {
  const m = mount()
  m.actions.submit('q')
  m.ev({ type: 'retrieval-start', question: 'q' })
  m.ev({ type: 'retrieval', hits: m.hits(1), durationMs: 0 })
  m.render()
  assert.equal(
    status(m),
    'Found 1 matching source Retrieved 1 passage in 0 ms. Waiting for the response to finish.'
  )
  answer(m)
  m.dispatch({ type: 'eof', runId: m.ui.run.runId })
  m.render()
  assert.match(status(m), /Response received.*closed before the final event/)
  assert.doesNotMatch(status(m), /Finished in/)
  assert.equal(items(m).length, 1)
  assert.equal(m.ui.focused, null)
})

test('Shell keeps one controlled native dialog for projects, document fallback and Ask', () => {
  const h = host()
  const Shell = h.read(path.join(root, 'app/studio/StudioShell.tsx')).default
  const Entry = h.read(
    path.join(root, 'components/studio/assistant/AssistantEntry.tsx')
  ).default
  const { studioProjects } = h.read(path.join(root, 'lib/studio-content.ts'))
  const { projectAnchor } = h.read(path.join(root, 'lib/studio-contract.ts'))
  const flatten = (node) =>
    !node || typeof node !== 'object'
      ? []
      : Array.isArray(node)
        ? node.flatMap(flatten)
        : [node, ...flatten(node.props?.children)]
  let closeCalls = 0,
    openCalls = 0
  const props = {
    enhanced: true,
    selectedProjectId: null,
    sceneStatus: 'ready',
    scene: null,
    evidence: 'EVIDENCE',
    children: 'CHILDREN',
    projectContent: 'PROJECT',
    dialogRef: { current: null },
    panelScrollRef: { current: null },
    projectsToggleRef: { current: null },
    dialogTitleId: 'project-title',
    projectsOpen: false,
    projectFraming: 'rail',
    arrivalStage: 'settled',
    checkingEnhancement: false,
    introDone: false,
    onNavigate() {},
    onViewCommand() {},
    onRequestClose() {
      closeCalls++
    },
    onDialogCancel() {},
    onDialogClose() {},
    onToggleProjects() {},
    onFocusProjects() {},
    onProjectsKeyDown() {},
    onScenePointerDown() {},
    onLookKeyDown() {},
  }
  for (const enhanced of [false, true]) {
    for (const selectedProjectId of [null, studioProjects[0].id]) {
      const nodes = flatten(Shell({ ...props, enhanced, selectedProjectId }))
      const dialogs = nodes.filter((n) => n.type === 'dialog')
      assert.equal(dialogs.length, 1)
      assert.equal(dialogs[0].props['data-panel-variant'], 'project')
      assert.equal(dialogs[0].props.onCancel, props.onDialogCancel)
      assert.equal(dialogs[0].props.onClose, props.onDialogClose)
      assert.equal(dialogs[0].props['aria-labelledby'], 'project-title')
      assert.equal(dialogs[0].props.open, undefined)
      assert.equal(
        nodes.find((n) => n.props.ref === props.panelScrollRef).props.children,
        'PROJECT'
      )
      assert.equal(nodes.filter((n) => n.props.className === 'panelBar').length, enhanced ? 0 : 1)
      assert.equal(dialogs[0].props['data-sheet'], enhanced ? 'rail' : undefined)
      assert.equal(nodes.find((n) => n.props.ref === props.panelScrollRef).props.className,
        enhanced ? 'host' : 'panelScroll')
      assert.equal(nodes.filter((n) => n.props.className === 'ask').length, 0)
      assert.equal(nodes[0].props['data-assistant-open'], undefined)
      assert.deepEqual(
        nodes
          .filter((n) => n.props.className === 'projectLink')
          .map((n) => n.props.href),
        studioProjects.map((p) => projectAnchor(p.id))
      )
      assert.ok(
        nodes
          .filter((n) => n.props.className?.includes('lookButton'))
          .every(
            (n) =>
              n.props.disabled === (!enhanced || selectedProjectId !== null)
          )
      )
    }
  }
  const fallback = flatten(Shell({ ...props, sceneStatus: 'unavailable' }))
  assert.equal(fallback.find((n) => n.type === 'dialog').props['data-sheet'], undefined)
  fallback.find((n) => n.props.className === 'panelClose').props.onClick()
  const Sheet = h.read(path.join(root, 'components/studio/ProjectSheet.tsx')).default
  for (const variant of ['rail', 'screen']) {
    const view = Sheet({ variant, projects: studioProjects, index: 0, project: studioProjects[0], onClose: props.onRequestClose })
    const nodes = flatten(view)
    assert.equal(view.props['data-sheet'], variant)
    const buttons = nodes.filter((n) => n.type === 'button')
    const name = variant === 'rail' ? 'Reading view' : 'Room view'
    assert.deepEqual(buttons.map((n) => n.props['aria-label']), [name, 'Close'])
    assert.equal(buttons[0].props.children[1].props.children, name)
    assert.equal(buttons[1].props.children[0].props.children, 'Close')
    buttons[1].props.onClick()
    assert.equal(nodes.filter((n) => n.type === 'dialog').length, 0)
  }
  assert.equal(closeCalls, 3)
  const entry = Entry({
    onOpen() {
      openCalls++
    },
    buttonRef: { current: null },
  })
  assert.equal(entry.type, 'button')
  assert.equal(entry.props.type, 'button')
  assert.equal(entry.props['aria-haspopup'], 'dialog')
  entry.props.onClick()
  assert.equal(openCalls, 1)
  const viewportRef = { current: null }
  const nodes = flatten(
    Shell({
      ...props,
      sceneStatus: 'unavailable',
      dialogVariant: 'assistant',
      dialogTitleId: 'ask-title',
      assistantEntry: entry,
      assistantContent: 'ASSISTANT',
      assistantOpen: true,
      sceneViewportRef: viewportRef,
    })
  )
  const dialog = nodes.find((n) => n.type === 'dialog')
  assert.equal(nodes.filter((n) => n.type === 'dialog').length, 1)
  assert.equal(dialog.props['aria-labelledby'], 'ask-title')
  assert.equal(dialog.props['data-panel-variant'], 'assistant')
  // Ask renders straight into the dialog: no project bar, Close or scroller.
  assert.equal(dialog.props.children, 'ASSISTANT')
  assert.equal(nodes.filter((n) => n.props.className === 'panelBar').length, 0)
  assert.equal(nodes.filter((n) => n.props.className === 'panelClose').length, 0)
  assert.equal(nodes.some((n) => n.props.ref === props.panelScrollRef), false)
  assert.equal(nodes.filter((n) => n.props.className === 'ask').length, 1)
  assert.equal(nodes[0].props['data-assistant-open'], 'true')
  assert.equal(
    nodes.find((n) => n.props.ref === viewportRef).props.className,
    'sceneViewport'
  )
  for (const [enhanced, sceneStatus, message] of [
    [false, 'loading', 'A still view of the studio. Every project is written out below.'],
    [true, 'loading', 'Setting up the studio. Projects are ready to open.'],
    [true, 'unavailable', 'The 3D studio could not start here. Reload the page to try again. Every project still opens in full from the project list.'],
  ]) {
    const nodes = flatten(Shell({ ...props, enhanced, sceneStatus }))
    const status = nodes.filter((n) => n.props.role === 'status')
    assert.equal(status.length, 1)
    assert.equal(status[0].props.children, message)
    assert.equal(nodes.find((n) => n.props.children === 'EVIDENCE').props.hidden, enhanced)
  }
})

test('studio content keeps the room introduction and the three project diagrams', () => {
  const h = host()
  const { studioProfile, studioProjects } = h.read(path.join(root, 'lib/studio-content.ts'))
  assert.equal(studioProfile.role, 'Data scientist and AI engineer')
  assert.equal(studioProfile.studioLede, 'I build software around AI: retrieval, evaluation and workflows people can inspect.')
  assert.deepEqual(studioProfile.studioFacts, [
    { label: 'Now', text: 'AI engineer at LexisNexis Risk Solutions' },
    { label: 'Before', text: 'Data scientist there, 2025 to 2026, on fraud models', compactText: 'Data scientist there, 2025 to 2026' },
    { label: 'Study', text: 'Computer Science and AI at Bath, final year' },
  ])
  const [comparison, draft, benchmark] = studioProjects.map((project) => project.diagram)
  assert.deepEqual(comparison.lanes.map((lane) => lane.steps.map((step) => step.at)), [[1, 4, 5], [1, 2, 3, 4, 5]])
  assert.equal(comparison.join.label, 'One scoring process')
  assert.equal(draft.base, 'Recorded stages, durable jobs, explicit job state')
  assert.equal(benchmark.lanes[0].steps[1].label, 'Versioned artifact')
})

test('the room, document header and About use the same role text', () => {
  const h = host()
  const Shell = h.read(path.join(root, 'app/studio/StudioShell.tsx')).default
  const Home = h.read(path.join(root, 'app/(studio)/page.tsx')).default
  const nodes = (node) => !node || typeof node !== 'object' ? [] :
    Array.isArray(node) ? node.flatMap(nodes) : [node, ...nodes(node.props.children)]
  const role = 'Data scientist and AI engineer'
  for (const enhanced of [true, false]) {
    const header = nodes(Shell({ enhanced, sceneStatus: 'ready' })).find((n) => n.type.name === 'RoomHeader')
    const line = nodes(header.type(header.props)).find((n) => n.props.className === 'role')
    assert.equal(line.props.children, role, 'studio header role')
  }
  const about = nodes(Home()).find((n) => n.props.className === 'aboutRole')
  assert.equal(about.props.children, role, 'About role')
})

test('portfolio pages link directly to the studio home', () => {
  const app = path.join(root, 'app')
  for (const name of fs.readdirSync(app, { recursive: true }).filter((file) => path.basename(file) === 'page.tsx')) {
    const source = fs.readFileSync(path.join(app, name), 'utf8')
    assert.doesNotMatch(source, /href\s*=\s*["']\/studio(?:["'#?])/, name + ' links to the retired address')
  }
  const catalog = fs.readFileSync(path.join(root, 'lib/knowledge/catalog.ts'), 'utf8')
  assert.match(catalog, /label: 'Studio project overview', href: '\/'/, 'published project links to the home page')
})

test('the desktop rail width and the bottom sheet media rule agree with camera layout', () => {
  const { SHEET_STACK_QUERY, SHEET_RAIL_MAX_REM, SHEET_RAIL_SHARE } =
    host().read(path.join(root, 'lib/studio-layout.ts'))
  const css = require('postcss').parse(fs.readFileSync(path.join(root, 'app/studio/project-sheet.module.css'), 'utf8'))
  const widths = []
  css.walkRules(".dialog.dialog[data-sheet='rail']", (rule) => {
    rule.walkDecls('width', (decl) => widths.push([rule.parent.params ?? null, decl.value]))
  })
  assert.deepEqual(widths, [
    [null, `min(${SHEET_RAIL_MAX_REM}rem, ${SHEET_RAIL_SHARE * 100}vw)`],
    [SHEET_STACK_QUERY, 'min(100%, 46rem)'],
  ])
})

test('robot tag follows live anchors, opens Ask and withdraws its phone marker on unmount', () => {
  const h = host()
  const Tag = h.read(path.join(root, 'components/studio/RobotTag.tsx')).default
  const anchors = h.read(path.join(root, 'lib/studio-anchors.ts')).createAnchorChannel()
  const attributes = new Set()
  global.document = { getElementById(id) {
    assert.equal(id, 'studio')
    return {
      toggleAttribute(name, on) { if (on) attributes.add(name); else attributes.delete(name) },
      removeAttribute(name) { attributes.delete(name) },
    }
  } }
  const el = { hidden: true, dataset: {}, style: {}, offsetWidth: 230, offsetHeight: 44 }
  let opened = 0
  const props = { anchors, buttonRef: { current: el }, onOpen: () => opened++, onHoverChange() {} }
  const hidden = Tag({ ...props, interactive: false, robotHovered: true })
  assert.equal(hidden.props['data-robot-hovered'], undefined)
  assert.equal(hidden.props.tabIndex, -1)
  assert.equal(hidden.props.inert, true)
  assert.equal(hidden.props.hidden, true)
  const unsubscribe = h.effects.shift()()
  assert.equal(el.hidden, true)
  const position = { visible: true, head: { x: 100, y: 100 }, tray: { x: 100, y: 200 }, hostWidth: 800 }
  anchors.publish(position)
  assert.equal(el.hidden, false)
  assert.equal(attributes.has('data-robot-in-view'), true)
  assert.deepEqual([el.dataset.side, el.style.transform], ['right', 'translate3d(162.0px, 74.0px, 0)'])
  anchors.publish({ ...position, hostWidth: 320 })
  assert.deepEqual([el.dataset.side, el.style.transform], ['below', 'translate3d(17.2px, 197.0px, 0)'])
  anchors.publish(null)
  assert.equal(el.hidden, true)
  assert.equal(attributes.size, 0)
  h.reset()
  const visible = Tag({ ...props, interactive: true, robotHovered: true })
  assert.equal(visible.props['data-robot-hovered'], true)
  assert.equal(visible.type, 'button')
  assert.equal(visible.props.inert, false)
  assert.equal(visible.props.tabIndex, undefined)
  assert.equal(visible.props['aria-haspopup'], 'dialog')
  assert.ok(visible.props.children.includes('Ask me about Owen’s work'))
  anchors.publish(position)
  visible.props.onClick()
  assert.equal(opened, 1)
  unsubscribe()
  assert.equal(attributes.size, 0)
  anchors.publish({ ...position, hostWidth: 320 })
  assert.deepEqual([attributes.size, el.dataset.side, h.effects.length], [0, 'right', 0])
})

test('a visible interactive tag and its dot share the hover and focus paint when the robot is pointed at', () => {
  const css = require('postcss').parse(fs.readFileSync(path.join(root, 'app/studio/studio-room.module.css'), 'utf8'))
  for (const suffix of ['', ' .tagDot']) {
    const hover = '.tag:hover' + suffix
    const rule = css.nodes.find((node) => node.type === 'rule' && node.selectors.includes(hover))
    assert.ok(rule.selectors.includes('.tag:focus-visible' + suffix))
    assert.ok(rule.selectors.includes('.tag[data-robot-hovered]:not([hidden]):not([inert])' + suffix))
  }
})

// G3 repair regressions on the card faces: invoke actual rendered handlers.
// This host records synchronous decisions and simulated commit work; it does
// not dispatch native keyboard defaults, mount React DOM, or prove browser
// focus/Tab behavior.
function chipKey(chip, name, modifiers = {}) {
  assert.equal(typeof chip.props.onKeyDown, 'function', 'Card key handler exists')
  return key(chip, name, {
    currentTarget: document.getElementById(chip.props.id),
    ...modifiers,
  }).prevented
}

test('G3 arrows: four current ordered cards wrap both ways synchronously without actions or queued focus', () => {
  const m = mount()
  retrieved(m, m.hits(4).reverse())
  const run = m.ui.run
  const calls = [...m.ui.calls]
  const current = cards(m)
  assert.deepEqual(
    current.map((chip) => chip.props['data-hit-key']),
    run.hits.map((view) => view.key)
  )
  for (const [from, name, to] of [
    [0, 'ArrowRight', 1],
    [1, 'ArrowRight', 2],
    [2, 'ArrowRight', 3],
    [3, 'ArrowRight', 0],
    [0, 'ArrowLeft', 3],
    [3, 'ArrowLeft', 2],
    [2, 'ArrowLeft', 1],
    [1, 'ArrowLeft', 0],
  ]) {
    m.ui.focused = current[from].props.id
    assert.equal(chipKey(current[from], name), 1)
    assert.equal(m.ui.focused, current[to].props.id, `${from} ${name}`)
    assert.equal(m.ui.run, run)
    assert.deepEqual(m.ui.calls, calls)
    assert.equal(m.ui.scrolled, 0)
    assert.deepEqual(m.pendingWork(), { updates: 0, effects: 0 })
  }
  m.ui.focused = 'another-control'
  m.render()
  assert.equal(m.ui.focused, 'another-control')
  assert.equal(m.ui.run, run)
  assert.ok(items(m).every((item) => item.props['data-expanded'] === false))
})

test('G3 arrows: one hit consumes either arrow without moving focus, selecting or submitting', () => {
  const m = mount()
  retrieved(m, m.hits(1))
  const chip = cards(m)[0]
  const run = m.ui.run
  const calls = [...m.ui.calls]
  let focusCalls = 0
  m.ui.byId.get(chip.props.id).focus = () => focusCalls++
  m.ui.focused = chip.props.id
  for (const name of ['ArrowLeft', 'ArrowRight']) {
    assert.equal(chipKey(chip, name), 1)
    assert.equal(m.ui.focused, chip.props.id)
    assert.equal(focusCalls, 0)
    assert.equal(m.ui.run, run)
    assert.deepEqual(m.ui.calls, calls)
    assert.deepEqual(m.pendingWork(), { updates: 0, effects: 0 })
  }
})

test('G3 arrows: focus navigation preserves existing selection and passage disclosure', () => {
  const m = mount()
  retrieved(m)
  cards(m)[2].props.onClick()
  m.render()
  const run = m.ui.run
  const calls = [...m.ui.calls]
  const expanded = items(m).map((item) => item.props['data-expanded'])
  assert.deepEqual(expanded, [false, false, true, false])
  for (const name of ['ArrowLeft', 'ArrowRight']) {
    assert.equal(chipKey(cards(m)[2], name), 1)
    assert.equal(m.ui.run, run)
    assert.deepEqual(m.ui.calls, calls)
    assert.deepEqual(m.pendingWork(), { updates: 0, effects: 0 })
    m.render()
    assert.deepEqual(items(m).map((item) => item.props['data-expanded']), expanded)
    assert.equal(cards(m)[2].props['aria-expanded'], true)
    assert.equal(passage(m).length, 1)
    assert.equal(m.ui.scrolled, 0)
  }
})

test('G3 arrows: modified arrows and other keys leave focus, defaults, state and actions untouched', () => {
  const m = mount()
  retrieved(m)
  const chip = cards(m)[1]
  const run = m.ui.run
  const calls = [...m.ui.calls]
  const inputs = ['altKey', 'ctrlKey', 'metaKey', 'shiftKey'].flatMap(
    (modifier) =>
      ['ArrowLeft', 'ArrowRight'].map((name) => [name, { [modifier]: true }])
  )
  inputs.push(
    ...['Tab', 'Enter', ' ', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape'].map(
      (name) => [name, {}]
    ),
    ['Enter', { ctrlKey: true }],
    ['Enter', { metaKey: true }],
    ['Tab', { shiftKey: true }]
  )
  m.ui.focused = chip.props.id
  for (const [name, modifiers] of inputs) {
    assert.equal(chipKey(chip, name, modifiers), 0, `${name} ${JSON.stringify(modifiers)}`)
    assert.equal(m.ui.focused, chip.props.id)
    assert.equal(m.ui.run, run)
    assert.deepEqual(m.ui.calls, calls)
    assert.deepEqual(m.pendingWork(), { updates: 0, effects: 0 })
  }
  assert.equal(m.ui.scrolled, 0)
})

test('G3 arrows: missing target and target DOM run/key mismatches cannot receive focus', () => {
  for (const mismatch of ['missing', 'runId', 'hitKey', 'noIdentity']) {
    const m = mount()
    retrieved(m)
    const current = cards(m)
    const target = m.ui.byId.get(current[1].props.id)
    if (mismatch === 'missing') m.ui.byId.delete(current[1].props.id)
    else if (mismatch === 'noIdentity') target.dataset = {}
    else if (mismatch === 'runId') target.dataset.runId = 'other-run'
    else target.dataset.hitKey = m.ui.run.hits[2].key // Another current hit is not this target.
    const run = m.ui.run
    const calls = [...m.ui.calls]
    m.ui.focused = current[0].props.id
    assert.equal(chipKey(current[0], 'ArrowRight'), 1)
    assert.equal(m.ui.focused, current[0].props.id, mismatch)
    assert.equal(m.ui.run, run)
    assert.deepEqual(m.ui.calls, calls)
    assert.deepEqual(m.pendingWork(), { updates: 0, effects: 0 })
    m.ui.focused = 'another-control'
    m.render() // Restoring matching DOM must not complete rejected arrow work.
    assert.equal(m.ui.focused, 'another-control', mismatch)
    assert.equal(m.ui.scrolled, 0)
  }
})

test('G3 arrows: old handlers cannot focus cleared or replacement cards after supersession, cancel, close or failure', () => {
  for (const transition of ['supersession', 'cancel', 'close', 'failure']) {
    const m = mount()
    retrieved(m)
    const stale = cards(m)
    const oldId = m.ui.run.runId
    if (transition === 'supersession') m.actions.submit('replacement')
    else if (transition === 'failure')
      m.dispatch({ type: 'fail', runId: oldId, failure: 'protocol', notice: 'Bad stream' })
    else m.actions[transition]()
    m.render()
    assert.equal(cards(m).length, 0)
    const invokeOld = () => {
      const run = m.ui.run
      const calls = [...m.ui.calls]
      m.ui.focused = 'persistent-control'
      chipKey(stale[0], 'ArrowRight')
      chipKey(stale[3], 'ArrowLeft')
      assert.equal(m.ui.focused, 'persistent-control', transition)
      assert.equal(m.ui.run, run)
      assert.deepEqual(m.ui.calls, calls)
      assert.deepEqual(m.pendingWork(), { updates: 0, effects: 0 })
      assert.equal(m.ui.scrolled, 0)
    }
    invokeOld()
    if (transition !== 'supersession') m.actions.submit('replacement')
    m.complete(4) // Reuse the exact old ranks and hit keys under a new run ID.
    m.render()
    assert.notEqual(m.ui.run.runId, oldId)
    assert.equal(cards(m)[1].props.id, stale[1].props.id)
    assert.equal(cards(m)[1].props['data-hit-key'], stale[1].props['data-hit-key'])
    invokeOld()
    assert.equal(chipKey(cards(m)[0], 'ArrowRight'), 1) // Positive current-handler control.
    assert.equal(m.ui.focused, cards(m)[1].props.id)
  }
})

test('G3 arrows: synchronous focus remains valid across a same-run selection revision', () => {
  const m = mount()
  retrieved(m)
  const oldChip = cards(m)[0]
  const revision = m.ui.run.revision
  cards(m)[3].props.onClick()
  m.render()
  assert.ok(m.ui.run.revision > revision)
  const run = m.ui.run
  const calls = [...m.ui.calls]
  assert.equal(chipKey(oldChip, 'ArrowRight'), 1)
  assert.equal(m.ui.focused, cards(m)[1].props.id)
  assert.equal(m.ui.run, run)
  assert.deepEqual(m.ui.calls, calls)
  assert.equal(m.ui.scrolled, 0)
  assert.deepEqual(m.pendingWork(), { updates: 0, effects: 0 })
})

test('G3 arrows: ordinary Tab and native button activation (Enter or Space) select and reveal', () => {
  for (const name of ['Enter', ' ']) {
    const m = mount()
    retrieved(m)
    for (const chip of cards(m)) {
      assert.equal(chip.type, 'button')
      assert.equal(chip.props.type, 'button')
      assert.equal(chip.props.tabIndex, undefined)
      assert.equal(chip.props.disabled, undefined)
      assert.equal(chip.props.role, undefined)
      assert.equal(chipKey(chip, 'Tab'), 0)
      assert.equal(chipKey(chip, 'Tab', { shiftKey: true }), 0)
    }
    const chip = cards(m)[3]
    const calls = [...m.ui.calls]
    assert.equal(chipKey(chip, name), 0)
    assert.deepEqual(m.ui.calls, calls)
    // Explicitly simulate the native button's subsequent click, not the browser
    // default-action machinery. Real Enter/Space/Tab behavior is a browser gate.
    chip.props.onClick()
    assert.deepEqual(m.ui.calls.slice(calls.length), [
      ['select', m.ui.run.runId, m.ui.run.hits[3].key],
    ])
    assert.equal(m.ui.focused, null)
    m.render()
    assert.equal(m.ui.focused, null)
    assert.equal(m.ui.scrolled, 0)
    assert.equal(cards(m)[3].props['aria-expanded'], true)
    assert.equal(passage(m)[0].props.id, cards(m)[3].props['aria-controls'])
  }
})

// Exercise the public markup of both modes through the real reducer. Substring
// citations deliberately arrive in a different order from the cards.
for (const enabled of [false, true]) {
  test(`Studio copy and live regions with generation ${enabled ? 'on' : 'off'}`, () => {
    const m = mount({ generationEnabled: enabled })
    const textOf = (name) => m.text(m.find((n) => n.props.className === name)[0])
    assert.equal(textOf('chatTitle'), (enabled ? 'Ask · sourced answers' : 'Ask · source search') + 'Ask about Owen’s work')
    assert.equal(textOf('intro'), enabled
      ? 'This searches Owen’s published portfolio sources. An AI model then writes a short answer from the matching passages, which appear beside the robot. Your question is sent to that model.'
      : 'This searches Owen’s published portfolio sources and shows the matching passages beside the robot. It does not write an answer.')
    m.ui.draft = 'abc'
    m.render()
    assert.equal(textOf('hint'), (enabled ? 'Written by an AI model · from sources only' : 'Source search only · no generated answers') + ' · 3/600')
    assert.ok(m.button(enabled ? 'Ask' : 'Search sources'))
    assert.equal(m.find((n) => n.props['aria-live'] === 'polite').length, enabled ? 2 : 1)
    assert.equal(area(m).props.placeholder, 'Ask a question…')
    assert.equal(m.find((n) => n.props.className === 'example').length, 3)
  })
}

test('off rejects a generated stream and leaves the existing error structure', () => {
  const m = mount({ generationEnabled: false })
  retrieved(m)
  const { hit } = m.ui.run.hits[0]
  m.ev({ type: 'answer', answer: { mode: 'generated', text: 'Never show this', citations: [{ ...hit, quote: hit.text }] } })
  m.render()
  assert.equal(m.ui.run.phase, 'error')
  assert.equal(m.find((n) => n.props.role === 'alert').length, 1)
  assert.equal(m.find((n) => n.props['aria-live']).length, 1)
  assert.equal(items(m).length, 0)
  assert.doesNotMatch(m.allText(), /Never show this|Written by an AI/)
})

test('written answers preserve plain paragraphs, order chips by passage rank and keep exact highlights and focus', () => {
  const m = mount({ generationEnabled: true })
  const hits = m.hits(4).map((hit) => ({ ...hit, text: 'Before ' + hit.text + ' after.' }))
  retrieved(m, hits)
  m.ev({ type: 'generation' })
  m.render()
  assert.equal(status(m), 'Found 4 matching sources Retrieved 4 passages in 731 ms. Writing an answer…')
  const paragraphs = ['Owen used **literal** markers.', 'He compared <two> cases.']
  const citations = [2, 0].map((i) => ({ ...hits[i], quote: 'Passage text ' + (i + 1) }))
  m.ev({ type: 'answer', answer: { mode: 'generated', text: paragraphs.join('\r\n \r\n'), citations } })
  m.ev({ type: 'done', durationMs: 1800 })
  m.render()
  assert.equal(status(m), 'Written answer from 2 of 4 passages.')
  const childClasses = (name) => m.find((n) => n.props.className === name)[0].props.children
    .flat(Infinity).filter((child) => child && typeof child === 'object').map((child) => child.props.className)
  assert.deepEqual(childClasses('chatBody'), ['bubble', 'srOnly', 'answerRegion'])
  assert.deepEqual(childClasses('answerBlock'), ['answerText', 'citeRow', 'note'])
  const live = m.find((n) => n.props['aria-live'] === 'polite')
  assert.equal(live.length, 2)
  assert.equal(m.text(live[0]), status(m))
  assert.ok(m.text(live[1]).includes(paragraphs.join('')))
  assert.deepEqual(m.find((n) => n.type === 'p' && paragraphs.includes(m.text(n))).map(m.text), paragraphs)
  assert.equal(m.find((n) => n.props.dangerouslySetInnerHTML).length, 0)
  assert.equal(m.text(m.find((n) => n.props.className === 'label')[0]), 'From 2 of 4 passages')
  assert.deepEqual(m.find((n) => n.props.className === 'note').map(m.text), ['Check each claim against the numbered passages.'])
  assert.equal(m.find((n) => n.props.className === 'contact').length, 0)
  assert.deepEqual(items(m).map((n) => n.props['data-cited']), [true, false, true, false])
  const chips = () => m.find((n) => n.type === 'button' && n.props.className === 'cite')
  assert.deepEqual(chips().map(m.text), ['01', '03'])
  for (const [position, i] of [0, 2].entries()) {
    const label = `Title ${i + 1}, Heading ${i + 1}`
    assert.equal(cards(m)[i].props['aria-label'], `Source ${i + 1} of 4: ${label}, quoted in the answer`)
    assert.equal(chips()[position].props['aria-label'], `Source ${i + 1}: ${label}`)
    assert.equal(chips()[position].props['aria-controls'], cards(m)[i].props['aria-controls'])
    assert.equal(chips()[position].props['aria-expanded'], false)
    m.ui.focused = 'citation'
    chips()[position].props.onClick()
    m.render()
    assert.equal(chips()[position].props['aria-expanded'], true)
    assert.equal(cards(m)[i].props['aria-expanded'], true)
    assert.equal(passage(m)[0].props.id, chips()[position].props['aria-controls'])
    assert.equal(m.text(m.find((n) => n.type === 'mark')[0]), citations.find(c => c.chunkId === hits[i].chunkId).quote)
    assert.equal(m.text(m.find((n) => n.props.className === 'passageText')[0]), hits[i].text)
    chips()[position].props.onClick()
    m.render()
    assert.equal(m.ui.focused, 'citation')
    assert.equal(passage(m).length, 0)
  }
})

for (const enabled of [true, false]) {
  for (const count of [0, 3]) {
    test(`source and no-match notes with ${count} hits and generation ${enabled}`, () => {
      const m = mount({ generationEnabled: enabled })
      m.actions.submit('q')
      m.complete(count)
      m.render()
      const note = m.text(m.find((n) => n.props.className === 'note')[0])
      assert.equal(note, count ? (enabled ? 'A written answer is not available right now. ' : '') +
        'These are matching published passages. They do not confirm a premise in your question; check what each source establishes.'
        : 'Owen’s portfolio sources don’t support an answer to this, so the assistant won’t guess.')
      assert.equal(m.find((n) => n.props.className === 'contact').length, 1)
      assert.ok(items(m).every((n) => n.props['data-cited'] === undefined))
      assert.equal(m.find((n) => n.props.className === 'cite').length, 0)
    })
  }
}

test('a model abstention with hits keeps every passage and offers contact', () => {
  const m = mount({ generationEnabled: true })
  retrieved(m)
  m.ev({ type: 'generation' })
  m.ev({ type: 'answer', answer: { mode: 'abstained', text: 'Unused model words', citations: [] } })
  m.ev({ type: 'done', durationMs: 9 })
  m.render()
  assert.equal(status(m), 'No answer in these sources Finished in 9 ms · no answer.')
  assert.equal(m.text(m.find((n) => n.props.className === 'note')[0]), 'These passages do not establish an answer, so the assistant will not guess.')
  assert.equal(m.find((n) => n.props.className === 'contact').length, 1)
  assert.equal(items(m).length, 4)
  assert.ok(items(m).every((n) => n.props['data-cited'] === undefined && !n.props['data-dimmed']))
  assert.doesNotMatch(m.allText(), /Unused model words/)
})

test('off preserves the public words and element structure recorded at 8bab24c', () => {
  const { createHash } = require('node:crypto')
  const m = mount({ generationEnabled: false })
  function markup(node) {
    if (node == null || typeof node === 'boolean') return ''
    if (Array.isArray(node)) return node.map(markup).join('')
    if (typeof node !== 'object') return String(node)
    const tag = typeof node.type === 'string' ? node.type : node.type.name
    const attrs = Object.entries(node.props).filter(([k, v]) =>
      k !== 'children' && k !== 'ref' && k !== 'fallback' && v !== undefined && typeof v !== 'function')
      .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    return '<' + tag + JSON.stringify(attrs) + '>' + markup(node.props.children) + '</' + tag + '>'
  }
  const signature = () => {
    m.render()
    return createHash('sha256').update(markup(m.ui.nodes[0])).digest('hex')
  }
  const actual = { idle: signature() }
  m.actions.submit('q')
  actual.requesting = signature()
  retrieved(m)
  actual.retrieved = signature()
  answer(m)
  m.ev({ type: 'done', durationMs: 7 })
  actual.sources = signature()
  cards(m)[1].props.onClick()
  actual.open = signature()
  m.actions.submit('no match')
  m.complete(0)
  actual.empty = signature()
  m.actions.submit('cancel')
  m.actions.cancel()
  actual.cancelled = signature()
  m.actions.submit('error')
  m.dispatch({ type: 'fail', runId: m.ui.run.runId, failure: 'protocol', notice: 'Bad stream' })
  actual.error = signature()
  assert.deepEqual(actual, {
    idle: '01a8bd2d3ff97ee3a844aac7426b5f8db2a9f74bdf93f02c455576ac6a6f3185',
    requesting: '535078c52cf85cb2fe1b95926861396b554100ea7c27bd7a66094f281994bbaa',
    retrieved: '4a947a92f77fea58433efa1a63117cdb9acac7af5b72c4ea266792d73929d9fd',
    sources: '561cd45eb2dbbb7a6e665cefc93b5ed5763abd114d1c873550a641710e8226c7',
    open: 'f51594fbc773a67ff1ce986facce8cdaee763b0db02180919490864731962d75',
    empty: '96660c8736a2e6c7282ecb724f39c7cd10609d4ea6881da77257b92567351417',
    cancelled: 'ac25a7e231d905dc0b062cc80af6cc50b6028b179e6f59d747972efd487aee41',
    error: '563887300709975c559f73b8b3682d8c52acdf7c2c6e583a95b88768c9ab01e0',
  })
})

test('arrival scrolls only enough to expose the first answer line inside the chat', (t) => {
  const oldStyle = globalThis.getComputedStyle
  t.after(() => { globalThis.getComputedStyle = oldStyle })
  globalThis.getComputedStyle = () => ({ lineHeight: '24px' })
  for (const [top, scrollHeight, expected] of [[350, 1000, 161], [50, 1000, 17], [-5, 1000, 2], [350, 220, 17]]) {
    const body = { scrollTop: 17, scrollHeight, clientHeight: 220, getBoundingClientRect: () => ({ top: 10, bottom: 230 }) }
    const m = mount({ generationEnabled: true, beforeEffects(ui) {
      const region = ui.nodes.find((n) => n.props?.className === 'answerRegion')
      if (region) Object.assign(region.props.ref.current, {
        parentElement: body, getBoundingClientRect: () => ({ top }), querySelector: () => ({}),
      })
    } })
    retrieved(m)
    const { hit } = m.ui.run.hits[0]
    m.ev({ type: 'generation' })
    m.ev({ type: 'answer', answer: { mode: 'generated', text: 'First line', citations: [{ ...hit, quote: hit.text }] } })
    m.render()
    assert.equal(body.scrollTop, expected)
    assert.equal(m.ui.focused, null)
    body.scrollTop = 31
    cards(m)[0].props.onClick()
    m.render()
    assert.equal(body.scrollTop, 31, 'a later disclosure preserves the visitor’s reading position')
  }
})

test('an overflowing written passage exposes its scroller and reveals a late quote once', (t) => {
  const oldStyle = globalThis.getComputedStyle
  t.after(() => { globalThis.getComputedStyle = oldStyle })
  globalThis.getComputedStyle = () => ({ lineHeight: '24px' })
  for (const [firstTop, expectedScroll] of [[140, 0], [364, 240]]) {
    let scroller
    const m = mount({ generationEnabled: true, beforeEffects(ui) {
      const paragraph = ui.nodes.find(n => n.props?.className === 'passageText')
      if (!paragraph) return
      scroller = Object.assign(paragraph.props.ref.current, {
        scrollTop: 0, scrollHeight: 460, clientHeight: 130,
        setAttribute(k, v) { this[k] = v },
        getBoundingClientRect: () => ({ top: 100, bottom: 230 }),
        querySelector: () => ({ getClientRects: () => [{ top: firstTop, bottom: firstTop + 24 }] }),
      })
    } })
    retrieved(m)
    const { hit } = m.ui.run.hits[0]
    m.ev({ type: 'generation' })
    m.ev({ type: 'answer', answer: { mode: 'generated', text: 'One answer.', citations: [{ ...hit, quote: hit.text }] } })
    m.render()
    m.find(n => n.props.className === 'cite')[0].props.onClick()
    m.render()
    assert.equal(scroller.tabIndex, 0)
    assert.equal(scroller['aria-label'], hit.title)
    assert.equal(scroller.scrollTop, expectedScroll)
  }
})
