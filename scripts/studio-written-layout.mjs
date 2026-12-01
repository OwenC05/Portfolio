import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

export async function checkWrittenLayout({ layout, width, height, read, click, send, until }) {
  const length = layout.mode === 'layout-long' ? 527 : 303
  const ranks = length === 527 ? ['01', '03', '04'] : ['01']
  const record = (name, passed, detail) => {
    const sample = { width, height, length, name, passed, detail }
    layout.samples.push(sample)
    console.log('LAYOUT ' + JSON.stringify(sample))
  }
  async function key(value, code) {
    for (const type of ['keyDown', 'keyUp']) {
      await send('Input.dispatchKeyEvent', { type, key: value, code: value, windowsVirtualKeyCode: code,
        ...(type === 'keyDown' && value === 'Enter' && { text: '\r', unmodifiedText: '\r' }) })
    }
  }
  await click("document.querySelector('[data-holo-chat] textarea')")
  await send('Input.insertText', { text: 'What has Owen worked on at LexisNexis?' })
  await key('Enter', 13)
  await until(() => read("!!document.querySelector('[data-written-answer][data-holo-placed=true] [data-holo-chat] button[aria-controls]') && !!window.__studioView?.()?.head"), 'placed written answer')
  await read('document.fonts.ready.then(() => true)')
  const box = await read(`(() => {
    const chat = document.querySelector('[data-holo-chat]')
    const status = chat.querySelector('[role=status]')
    const answer = chat.querySelector('[aria-live=polite]:not([role=status]) p')
    const from = chat.querySelector('button[aria-controls]').parentElement
    const rect = el => {
      const {left, top, right, bottom} = el.getBoundingClientRect()
      return {left, top, right, bottom}
    }
    return { body: rect(status.parentElement), answer: rect(answer), from: rect(from), note: rect(from.nextElementSibling),
      textLength: answer.textContent.length, focus: document.activeElement === chat.querySelector('textarea'),
      status: status.textContent, ranks: [...from.querySelectorAll('button')].map(el => el.textContent),
      type: [getComputedStyle(answer).fontSize, getComputedStyle(answer).lineHeight] }
  })()`)
  assert.equal(box.textLength, length)
  assert.equal(box.status, `Written answer from ${ranks.length} of 4 passages.`)
  assert.deepEqual(box.ranks, ranks)
  assert.deepEqual(box.type, width === 390 ? ['15px', '23.25px'] : ['16px', '25px'])
  assert.ok(box.focus)
  const inside = r => r.top >= box.body.top && r.bottom <= box.body.bottom + 1
  record('answer', width !== 390 || (Math.abs(box.answer.top - box.body.top - 10) <= 1 &&
    inside(box.answer) && (length === 527 || (inside(box.from) && inside(box.note)))), box)

  const dir = process.env.ASSISTANT_LAYOUT_STILLS_DIR
  if (dir && (width === 390 || width === 1440)) {
    const shot = await send('Page.captureScreenshot', { format: 'webp', quality: 78, fromSurface: true })
    const bytes = Buffer.from(shot.data, 'base64')
    assert.ok(bytes.length < 300_000, 'review still size')
    await mkdir(dir, { recursive: true })
    await writeFile(join(dir, `r2-join-${length}-${width}x${height}.webp`), bytes)
  }
  if (length !== 527 || width === 390) return
  for (let index = 0; index < 4; index++) {
    const face = `document.querySelectorAll('[data-holo-card] button[data-hit-key]')[${index}]`
    await read(face + '.focus({preventScroll:true})')
    await key('Enter', 13)
    await until(() => read(face + ".getAttribute('aria-expanded') === 'true'"), 'opened card ' + (index + 1))
    await sleep(300)
    const { card, head } = await read(`(() => {
      const {left, top, right, bottom} = document.querySelector('[data-holo-card][data-expanded=true]').getBoundingClientRect()
      return {card:{left, top, right, bottom}, head:window.__studioView('copilot', true).headBounds}
    })()`)
    record('card ' + (index + 1), card.right <= head.left || card.left >= head.right ||
      card.bottom <= head.top || card.top >= head.bottom, { card, head })
    await key('Escape', 27)
    await until(() => read(face + ".getAttribute('aria-expanded') === 'false'"), 'closed passage')
  }
}
