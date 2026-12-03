/* eslint-disable @typescript-eslint/no-require-imports -- Run the Studio's TSX through the Node test loader. */
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { createElement } = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { parse } = require('next/dist/compiled/node-html-parser')
const { createLoader } = require('../helpers/assistant-loader.cjs')

const fullRows = [
  ['Now', 'AI engineer at LexisNexis Risk Solutions'],
  ['Before', 'Data scientist there, 2025 to 2026, on fraud models'],
  ['Study', 'Computer Science and AI at Bath, final year'],
]
const shorterBefore = 'Data scientist there, 2025 to 2026'
const invitation = 'This is my studio. Open a screen to read a project, or ask the robot about my work.'

const load = createLoader()
const shellPath = path.resolve('app/studio/StudioShell.tsx')
const { outputText } = ts.transpileModule(fs.readFileSync(shellPath, 'utf8'), {
  fileName: shellPath,
  compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS },
})
const shell = {}
new Function('require', 'exports', outputText)(id => {
  if (id.endsWith('.module.css')) return { default: new Proxy({}, { get: (_, key) => key }) }
  if (id.startsWith('@/')) return load(path.resolve(id.slice(2)))
  return require(id)
}, shell)

function header(props) {
  const html = renderToStaticMarkup(createElement(shell.default, {
    enhanced: true, sceneStatus: 'ready', selectedProjectId: null, ...props,
  }))
  return parse(html).querySelector('#studio > header')
}

test('the room presents the three facts in order as labelled descriptions', () => {
  const list = header().querySelector('dl')
  assert.ok(list)
  const pairs = list.childNodes.map(row => {
    assert.deepEqual(row.childNodes.map(child => child.tagName), ['DT', 'DD'])
    const [term, description] = row.childNodes
    return [term.textContent, (description.querySelector('.fullFact') ?? description).textContent]
  })
  assert.deepEqual(pairs, fullRows)
})

test('only Before has a compact alternative, with the approved shorter text', () => {
  const rows = header().querySelectorAll('dl dt + dd')
  assert.deepEqual(rows.map(row => row.querySelector('.compactFact')?.textContent ?? row.textContent), [
    fullRows[0][1], shorterBefore, fullRows[2][1],
  ])
  assert.deepEqual(rows.map(row => row.querySelectorAll('.compactFact').length), [0, 1, 0])
})

test('the invitation is absent before and after the first interaction, and facts stay in the room', () => {
  for (const introDone of [false, true]) {
    const room = header({ introDone })
    assert.ok(!room.textContent.includes(invitation))
    assert.equal(room.querySelectorAll('dl').length, 1)
  }
  for (const view of [{ enhanced: false }, { sceneStatus: 'unavailable' }]) {
    const documentHeader = header(view)
    assert.equal(documentHeader.querySelector('dl'), null)
    assert.equal(documentHeader.querySelector('h1').textContent, 'Owen Cheung')
    assert.equal(documentHeader.querySelector('p').textContent, 'Data scientist and AI engineer')
  }
})
