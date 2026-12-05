// From a clean checkout: node scripts/refresh-studio-inspect-record.mjs
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, renameSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const record = join(root, 'components/studio/inspect/verified-record.ts')
function run(file, args) {
  try {
    return execFileSync(file, args, {
      cwd: root, encoding: 'utf8', windowsHide: true, maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    })
  } catch (error) {
    process.stderr.write(String(error.stdout || '') + String(error.stderr || ''))
    throw new Error(file + ' ' + args.join(' ') + ' failed with exit ' + (error.status ?? error.code))
  }
}
const git = (...args) => run('git', args).trim()
const node = (...args) => run(process.execPath, args)
function npm(...args) {
  return process.platform === 'win32'
    ? node(join(dirname(process.execPath), 'node_modules/npm/bin/npm-cli.js'), ...args)
    : run('npm', args)
}
function countTests(output) {
  const count = /(?:#|ℹ)\s+pass\s+(\d+)/.exec(output)
  assert.ok(count && /(?:#|ℹ)\s+fail\s+0\b/.test(output), 'Expected the Node test runner’s passing totals')
  assert.ok(Number(count[1]) > 0, 'The command needs to run tests')
  return Number(count[1])
}
function cleanRevision() {
  assert.equal(git('status', '--porcelain'), '', 'Commit the source before measuring so both rows name the code that was tested')
  return git('rev-parse', '--verify', 'HEAD')
}
const revision = cleanRevision()
const workflow = readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8')
const sceneCommand = /^\s*command: node (--test --test-concurrency=1 [^\r\n]+)$/m.exec(workflow)
assert.ok(sceneCommand, 'Expected the CI studio test command')
console.log('Running the scene and assistant suites and retrieval fixtures on ' + revision)
const scene = countTests(node(...sceneCommand[1].trim().split(/\s+/)))
const assistant = countTests(npm('run', 'test:assistant'))
const retrieval = JSON.parse(npm('--silent', 'run', 'eval:assistant')).retrieval
assert.ok(retrieval.fixtureChecksTotal > 0 && retrieval.fixtureChecksPassed === retrieval.fixtureChecksTotal)
console.log('Building this checkout and measuring all-route static JavaScript')
npm('run', 'build', '--', '--no-lint')
const budget = node('.github/scripts/measure-studio-js-budget.mjs')
const match = /BEGIN_STUDIO_STATIC_JS_BUDGET_JSON\s*([\s\S]*?)\s*END_STUDIO_STATIC_JS_BUDGET_JSON/.exec(budget)
assert.ok(match, 'Expected a budget report')
const { brotliBytes } = JSON.parse(match[1]).totals
assert.ok(Number.isSafeInteger(brotliBytes) && brotliBytes > 0)
assert.equal(cleanRevision(), revision, 'The source changed during verification')
const stamp = new Date().toISOString().slice(0, 10)
const result = { revision, date: stamp, brotliBytes, scene, assistant, retrieval: retrieval.fixtureChecksPassed }
const lines = Object.entries(result).map(([name, value]) =>
  '  ' + name + ': ' + (typeof value === 'string' ? "'" + value + "'" : value) + ',')
const text = ['// Written by scripts/refresh-studio-inspect-record.mjs from a clean production build.',
  'export const inspectRecord = {', ...lines, '} as const', ''].join('\n')
const temp = record + '.' + process.pid + '.tmp'
try {
  writeFileSync(temp, text, { flag: 'wx' })
  renameSync(temp, record)
} finally {
  rmSync(temp, { force: true })
}
console.log(result)
