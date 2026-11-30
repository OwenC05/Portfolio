/* eslint-disable @typescript-eslint/no-require-imports -- load the static page entries in Node */
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const ts = require('typescript')
const { createLoader } = require('../helpers/assistant-loader.cjs')
const gate = createLoader()(path.resolve('lib/assistant/generation-enabled.ts'))

function loadPage(name) {
  const filename = path.resolve('app', name, 'page.tsx')
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX }, fileName: filename,
  })
  const load = id => {
    if (id === 'react/jsx-runtime') return require(id)
    if (id === '@/lib/assistant/generation-enabled') return gate
    if (id === '@/lib/studio-content') return { studioProjects: [], studioProfile: { links: [] } }
    return { default: id }
  }
  const exports = {}
  new Function('require', 'exports', compiled.outputText)(load, exports)
  return exports.default
}

function pageSwitch(node) {
  if (!node?.props) return undefined
  if (Object.hasOwn(node.props, 'generationEnabled')) return node.props.generationEnabled
  return [node.props.children].flat().map(pageSwitch).find(value => value !== undefined)
}

// The studio is the home page, so its entry is in the (studio) route group.
for (const [page, folder] of [['studio', '(studio)'], ['ask', 'ask']]) {
  test(page + ' static entry passes only the shared three-setting decision', (t) => {
    const render = loadPage(folder)
    const names = ['ASSISTANT_GENERATION_ENABLED', 'ASSISTANT_MODEL', 'ANTHROPIC_API_KEY']
    const prior = names.map(name => process.env[name])
    const set = (values) => names.forEach((name, i) => {
      if (values[i] === undefined) delete process.env[name]
      else process.env[name] = values[i]
    })
    t.after(() => set(prior))
    const key = 'distinctive-local-page-key'
    for (const [flag, model, credential, expected] of [
      ['true', 'claude-haiku-5-5', key, true], ['true', 'claude-haiku-5-5', undefined, false],
      ['true', 'unlisted', key, false], ['false', 'claude-haiku-5-5', key, false],
    ]) {
      set([flag, model, credential])
      const tree = render()
      assert.equal(pageSwitch(tree), expected)
      assert.ok(!JSON.stringify(tree).includes(key))
    }
  })
}
