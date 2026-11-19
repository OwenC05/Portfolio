// Stand-in for the Orca browser commands the verify scripts use, backed by one
// persistent headless Chrome CDP session (emulation lives per session).
import http from 'node:http'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { launch, sleep } from './cdp.mjs'

const SHIM_PORT = Number(process.env.SHIM_PORT ?? 9440)
const b = await launch({ port: Number(process.env.CDP_PORT ?? 9337) })
await b.send('DOM.enable')
await b.send('Accessibility.enable')
if (process.env.BLOCK) await b.send('Network.setBlockedURLs', { urls: process.env.BLOCK.split(',') })
await b.viewport(1440, 900)
await b.goto(process.env.START_URL ?? 'http://127.0.0.1:4213/studio')
const shots = join(process.env.SCRATCH, 'shim-shots')
mkdirSync(shots, { recursive: true })
let mouse = { x: 0, y: 0 }
let shotCount = 0

const flags = (args) => {
  const out = { _: [] }
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const name = args[i].slice(2)
      const next = args[i + 1]
      if (next === undefined || next.startsWith('--')) out[name] = true
      else (out[name] = next), i++
    } else out._.push(args[i])
  }
  return out
}
const KEYS = {
  Enter: ['Enter', 13, '\r'],
  Escape: ['Escape', 27],
  Tab: ['Tab', 9],
  ArrowLeft: ['ArrowLeft', 37],
  ArrowRight: ['ArrowRight', 39],
  ArrowUp: ['ArrowUp', 38],
  ArrowDown: ['ArrowDown', 40],
  ' ': ['Space', 32, ' '],
}
async function keypress(spec) {
  const parts = spec === ' ' ? [' '] : spec.split('+')
  const key = parts.pop()
  let modifiers = 0
  for (const m of parts) modifiers |= { Alt: 1, Control: 2, Meta: 4, Shift: 8 }[m] ?? 0
  const [code, keyCode, text] = KEYS[key] ?? [`Key${key.toUpperCase()}`, key.toUpperCase().charCodeAt(0), key]
  const base = { key, code, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode, modifiers }
  if (text && !(modifiers & 6)) await b.send('Input.dispatchKeyEvent', { type: 'keyDown', text, unmodifiedText: text, ...base })
  else await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...base })
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base })
}
async function nodeOf(ref) {
  const backendNodeId = Number(String(ref).replace(/^@e/, ''))
  const { object } = await b.send('DOM.resolveNode', { backendNodeId })
  return { backendNodeId, objectId: object.objectId }
}
async function evaluate(expression) {
  const r = await b.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text)
  return r.result.value
}
const visible = (sel) => `(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden'})()`

async function run(cmd, args) {
  const f = flags(args)
  switch (cmd) {
    case 'eval':
      return { result: await evaluate(f.expression) }
    case 'snapshot': {
      const { nodes } = await b.send('Accessibility.getFullAXTree')
      const roles = new Set(['button', 'textbox', 'link', 'checkbox', 'combobox', 'searchbox', 'tab', 'menuitem'])
      const refs = {}
      for (const n of nodes)
        if (!n.ignored && n.backendDOMNodeId && roles.has(n.role?.value))
          refs[`e${n.backendDOMNodeId}`] = { role: n.role.value, name: n.name?.value ?? '' }
      return { refs }
    }
    case 'fill': {
      const { objectId } = await nodeOf(f.element)
      await b.send('Runtime.callFunctionOn', {
        objectId,
        arguments: [{ value: f.value }],
        functionDeclaration: `function(v){this.focus();const p=this instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(this,v);this.dispatchEvent(new Event('input',{bubbles:true}))}`,
      })
      return {}
    }
    case 'focus':
      await b.send('DOM.focus', { backendNodeId: (await nodeOf(f.element)).backendNodeId })
      return {}
    case 'keypress':
      await keypress(f.key)
      await sleep(60)
      return {}
    case 'wait': {
      const test = f.text
        ? `document.body.innerText.includes(${JSON.stringify(f.text)})`
        : f.selector
          ? visible(f.selector)
          : `location.href.includes(${JSON.stringify(f.url)})`
      for (let i = 0; i < 220; i++) {
        try {
          if (await evaluate(test)) return {}
        } catch {}
        await sleep(100)
      }
      throw new Error(`wait timed out: ${JSON.stringify(f)}`)
    }
    case 'viewport': {
      const mobile = !!f.mobile
      await b.viewport(Number(f.width), Number(f.height), { mobile, scale: Number(f.scale ?? 1), touch: mobile })
      await sleep(250)
      return {}
    }
    case 'screenshot': {
      const path = join(shots, `shot-${++shotCount}.png`)
      await b.shot(path)
      return { path }
    }
    case 'mouse': {
      const [action] = f._
      if (action === 'move') {
        mouse = { x: Number(f.x), y: Number(f.y) }
        await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...mouse })
      } else
        await b.send('Input.dispatchMouseEvent', {
          type: action === 'down' ? 'mousePressed' : 'mouseReleased',
          ...mouse,
          button: f.button ?? 'left',
          clickCount: 1,
        })
      await sleep(40)
      return {}
    }
    case 'goto':
      await b.goto(f.url)
      return {}
    default:
      throw new Error(`unsupported command ${cmd}`)
  }
}

http
  .createServer(async (req, res) => {
    let body = ''
    for await (const chunk of req) body += chunk
    const { cmd, args } = JSON.parse(body)
    let reply
    try {
      reply = { ok: true, result: await run(cmd, args) }
    } catch (error) {
      reply = { ok: false, error: String(error?.message ?? error) }
    }
    if (process.env.SHIM_LOG) console.log(cmd, JSON.stringify(args).slice(0, 160), reply.ok ? 'ok' : reply.error)
    res.end(JSON.stringify(reply))
  })
  .listen(SHIM_PORT, '127.0.0.1', () => console.log(`orca stand-in ready on ${SHIM_PORT}`))
