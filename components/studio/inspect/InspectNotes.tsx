'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { publishedKnowledge } from '@/lib/knowledge/catalog'
import type { AnchorChannel } from '@/lib/studio-anchors'
import type { InspectProjection } from '@/lib/studio-contract'
import { askData, buildRows } from './figures'
import { leader, notes, placeNotes, placeReader, robotBox, robotPins, type Foldable, type Note, type Point, type Rect, type Size, type Sizes } from './placement'
import styles from './inspect.module.css'

const sourceCount = publishedKnowledge.filter(record => record.publication === 'published').length
const tags = { coffee: 'SPECIALTY COFFEE', keyboards: 'CUSTOM MECHANICAL KEYBOARDS', music: 'LISTENING TO AND MAKING MUSIC' }

export default function InspectNotes({ room, robot }: { room: InspectProjection; robot: AnchorChannel }) {
  const host = useRef<HTMLElement>(null)
  const expanded = useRef<Foldable | undefined>(undefined)
  const readingOpen = useRef(false)
  const readerRef = useRef<HTMLDetailsElement>(null)
  const portrait = room.width < 768 && room.width < room.height
  const small = portrait && room.height <= 710

  useLayoutEffect(() => {
    const root = host.current
    const toggle = document.getElementById('studio-inspect-switch')
    const reader = readerRef.current
    if (!root || !toggle || !reader) return
    const cards = new Map<Note, HTMLElement>()
    const lines = new Map<Note, { path: SVGPathElement; ring: SVGCircleElement; dot: SVGCircleElement }>()
    for (const el of Array.from(root.querySelectorAll<HTMLElement>('[data-note]'))) {
      const id = el.dataset.note as Note
      cards.set(id, el)
      const g = root.querySelector<SVGGElement>(`[data-leader="${id}"]`)
      if (g) lines.set(id, { path: g.children[0] as SVGPathElement, ring: g.children[1] as SVGCircleElement, dot: g.children[2] as SVGCircleElement })
    }
    let positions: Partial<Record<Note, Rect>> = {}
    let current = robot.current()
    function draw(id: Note, point: Point) {
      const card = positions[id], line = lines.get(id)
      if (!line || !card) return
      const pin = {x: Math.round(point.x * 4) / 4, y: Math.round(point.y * 4) / 4}
      if (line.dot.getAttribute('cx') === String(pin.x) && line.dot.getAttribute('cy') === String(pin.y) && !placing) return
      line.path.setAttribute('d', leader(pin, card))
      for (const circle of [line.ring, line.dot]) {
        circle.setAttribute('cx', String(pin.x)); circle.setAttribute('cy', String(pin.y))
      }
    }
    function drawRobot() {
      const pins = robotPins(current)
      if (pins) { draw('ask', pins.ask); draw('beat', pins.beat) }
    }
    let placing = false
    const bar = [toggle, ...Array.from(document.querySelectorAll<HTMLElement>('#studio [data-projects-open] :is(button,a[href])')).filter(el => el !== toggle)]
    const details = Array.from(root.querySelectorAll<HTMLDetailsElement>('details[data-note]'))
    const sizeOf = (el: HTMLElement) => {
      const r = el.getBoundingClientRect()
      return {w:r.width,h:r.height}
    }
    function place() {
      const area = root!.getBoundingClientRect()
      const controls = bar.flatMap(el => {
        if (!el.getClientRects().length || getComputedStyle(el).visibility !== 'visible') return []
        const r = el.getBoundingClientRect()
        return [{x:r.x-area.x,y:r.y-area.y,w:r.width,h:r.height}]
      })
      if (!controls.length) return
      root!.toggleAttribute('data-robot', !!current?.visible)
      const focus = document.activeElement
      const readingList = reader!.lastElementChild as HTMLElement
      const scrollTop = readingList.scrollTop
      readingList.tabIndex = -1
      root!.removeAttribute('data-reading-view')
      reader!.open = true
      reader!.style.width = reader!.style.height = ''
      // Read both intrinsic sizes in the visitor's actual fonts. These changes
      // and the winning layout happen in one layout pass, before paint.
      const sizes: Sizes = {}
      const closed = {} as Record<Foldable, Size>
      for (const detail of details) {
        detail.removeAttribute('data-folded')
        detail.open = true
      }
      cards.forEach(el => el.removeAttribute('data-omitted'))
      cards.forEach((el, id) => {
        const size = sizeOf(el)
        if (size.w > 1) sizes[id] = size
      })
      for (const detail of details) { detail.setAttribute('data-folded',''); detail.open = false }
      for (const detail of details) closed[detail.dataset.note as Foldable] = sizeOf(detail)
      const selected = details.find(el => el.dataset.note === expanded.current)
      if (selected) selected.open = true
      const manual = selected && expanded.current ? {id:expanded.current,size:sizeOf(selected)} : undefined
      const visor = robotBox(current)
      const layout = placeNotes(room,sizes,closed,controls,visor,manual)
      if (!layout) {
        positions = {}
        expanded.current = undefined
        root!.setAttribute('data-reading-view','')
        for (const detail of details) { detail.removeAttribute('data-folded'); detail.open = true }
        for (const id of ['music','keyboards','coffee'] as const) cards.get(id)?.setAttribute('data-omitted','')
        reader!.open = false
        const box = placeReader(room,sizeOf(reader!),controls,visor,readingOpen.current)
        if (!box) { root!.removeAttribute('data-placed'); return }
        reader!.open = readingOpen.current
        Object.assign(reader!.style,{left:box.x+'px',top:box.y+'px',width:box.w+'px',height:box.h+'px'})
        root!.dataset.placed = 'true'
        readingList.tabIndex = readingOpen.current ? 0 : -1
        readingList.scrollTop = readingOpen.current ? scrollTop : 0
        if (focus instanceof HTMLElement && reader!.contains(focus) && focus !== document.activeElement && focus.getClientRects().length)
          focus.focus({preventScroll:true})
        return
      }
      readingOpen.current = false
      positions = layout.boxes
      for (const detail of details) {
        const id = detail.dataset.note as Foldable
        const folded = layout.folded.includes(id)
        if (id === expanded.current && !folded) expanded.current = undefined
        detail.toggleAttribute('data-folded',folded)
        detail.open = !folded || expanded.current === id
      }
      placing = true
      cards.forEach((el, id) => {
        const box = positions[id]
        el.toggleAttribute('data-omitted',!box)
        if (!box) { lines.get(id)?.path.removeAttribute('d'); return }
        el.style.left = box.x + 'px'; el.style.top = box.y + 'px'
        if (id in room.pins) draw(id, room.pins[id as keyof typeof room.pins])
      })
      drawRobot()
      placing = false
      root!.dataset.placed = 'true'
      if (focus instanceof HTMLElement && root!.contains(focus) && focus !== document.activeElement && focus.getClientRects().length)
        focus.focus({preventScroll:true})
    }
    function disclose(event: MouseEvent) {
      const summary = event.target instanceof Element ? event.target.closest('summary') : null
      const detail = summary?.parentElement
      if (detail === reader && root!.hasAttribute('data-reading-view')) {
        event.preventDefault()
        readingOpen.current = !readingOpen.current
        place()
        return
      }
      if (!detail?.hasAttribute('data-folded')) return
      event.preventDefault()
      const id = detail.dataset.note as Foldable
      expanded.current = expanded.current === id ? undefined : id
      place()
    }
    root.addEventListener('click',disclose)
    const observer = new ResizeObserver(place)
    observer.observe(root)
    bar.forEach(el => observer.observe(el))
    cards.forEach(el => observer.observe(el))
    place()
    const unsubscribe = robot.subscribe(next => {
      const needsLayout = !!current?.visible !== !!next?.visible
      current = next
      if (needsLayout) place()
      else drawRobot()
    })
    return () => { unsubscribe(); observer.disconnect(); root.removeEventListener('click',disclose) }
  }, [room, robot])

  function card(id: Note, title: string, content: ReactNode, disclosure = false) {
    const css = id === 'build' ? styles.build : styles.note
    if (disclosure) return (
      <details data-note={id} className={css} open>
        <summary>{title}</summary><h3>{title}</h3>{content}
      </details>
    )
    return <section data-note={id} className={css}><h3>{title}</h3>{content}</section>
  }

  return (
    <aside ref={host} className={styles.overlay} aria-label="Studio inspection notes" data-portrait={portrait || undefined} data-small={small || undefined}>
      <svg className={styles.leaders} aria-hidden="true" width="100%" height="100%">
        {notes.filter(id => id !== 'build').map(id =>
          <g key={id} data-leader={id}><path /><circle r="5" /><circle r="1.8" /></g>)}
      </svg>
      <details ref={readerRef} className={styles.reader} data-inspect-reader open>
        <summary>Notes</summary>
        <div className={styles.readingList} tabIndex={-1}>
          {card('build', 'How this studio is built', <>
            <p>The room is a three.js scene, drawn once and kept. The robot and four screen faces share the live layer. The words are HTML and read before the room loads.</p>
            <dl>{buildRows.map(row => <div key={row.label}><dt>{row.label}</dt><dd>{row.value}{row.scope && <span className={styles.scope}>{row.scope}</span>} <small>{row.source}</small></dd></div>)}</dl>
          </>, true)}
          {card('research', 'Dissertation and research', <p>Reads the research log kept with the site’s sources, so it changes when Owen adds a line.</p>)}
          {card('projects', 'Projects', <p>{portrait
            ? 'Each screen opens its project. In this mode it shows the project’s parts, status and what is public.'
            : 'Each screen opens its project beside the screen. In this mode each one shows the project’s parts, its status and what is public.'}</p>, true)}
          {card('ask', 'Ask', <><p>Finds passages in the {sourceCount} published sources, gives them to an AI model and checks each quote against its source.</p><p className={styles.data}>{askData}</p></>)}
          {card('beat', 'One beat', <p>Head, body, hands and ribbon move on one {room.beatSeconds}-second beat, each a little after the one before.</p>)}
        </div>
      </details>
      {Object.entries(tags).map(([id,text]) => <span key={id} data-note={id} className={styles.tag}>{text}</span>)}
    </aside>
  )
}
