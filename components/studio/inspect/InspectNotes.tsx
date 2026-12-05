'use client'

import { useLayoutEffect, useRef, type ReactNode } from 'react'
import { publishedKnowledge } from '@/lib/knowledge/catalog'
import type { AnchorChannel } from '@/lib/studio-anchors'
import type { InspectProjection } from '@/lib/studio-contract'
import { askData, buildRows } from './figures'
import { leader, notes, placeNotes, robotBox, robotPins, type Note, type Point, type Rect } from './placement'
import styles from './inspect.module.css'

const sourceCount = publishedKnowledge.filter(record => record.publication === 'published').length
const tags = { coffee: 'SPECIALTY COFFEE', keyboards: 'CUSTOM MECHANICAL KEYBOARDS', music: 'LISTENING TO AND MAKING MUSIC' }

export default function InspectNotes({ room, robot }: { room: InspectProjection; robot: AnchorChannel }) {
  const host = useRef<HTMLElement>(null)
  const portrait = room.width < 768 && room.width < room.height
  const small = portrait && room.height <= 710

  useLayoutEffect(() => {
    const root = host.current
    const toggle = document.getElementById('studio-inspect-switch')
    if (!root || !toggle) return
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
    const ask = document.querySelector<HTMLElement>('#studio [data-projects-open] button[aria-haspopup="dialog"]')
    function place() {
      const area = root!.getBoundingClientRect()
      const controls = [toggle!, ask].flatMap(el => {
        if (!el || !el.getClientRects().length) return []
        const r = el.getBoundingClientRect()
        return [{x:r.x-area.x,y:r.y-area.y,w:r.width,h:r.height}]
      })
      if (!controls.length) return
      root!.toggleAttribute('data-robot', !!current?.visible)
      const sizes: Partial<Record<Note, { w: number; h: number }>> = {}
      cards.forEach((el, id) => {
        if (el.offsetWidth > 1) sizes[id] = {w:el.offsetWidth,h:el.offsetHeight}
      })
      positions = placeNotes(room,sizes,controls,robotBox(current))
      placing = true
      cards.forEach((el, id) => {
        const box = positions[id]
        if (!box) return
        el.style.left = box.x + 'px'; el.style.top = box.y + 'px'
        if (id in room.pins) draw(id, room.pins[id as keyof typeof room.pins])
      })
      drawRobot()
      placing = false
      root!.dataset.placed = 'true'
    }
    const observer = new ResizeObserver(place)
    observer.observe(root)
    observer.observe(toggle)
    cards.forEach(el => observer.observe(el))
    if (ask) observer.observe(ask)
    place()
    const unsubscribe = robot.subscribe(next => {
      const needsLayout = !!current?.visible !== !!next?.visible
      current = next
      if (needsLayout) place()
      else drawRobot()
    })
    return () => { unsubscribe(); observer.disconnect() }
  }, [room, robot])

  function card(id: Note, title: string, content: ReactNode, disclosure = false) {
    const css = id === 'build' ? styles.build : styles.note
    if (small && disclosure) return (
      <details data-note={id} className={css} name="studio-inspect-detail">
        <summary>{title}</summary>{content}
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
      {Object.entries(tags).map(([id,text]) => <span key={id} data-note={id} className={styles.tag}>{text}</span>)}
    </aside>
  )
}
