'use client'

import { useEffect, useRef, useState } from 'react'
import room from '@/app/studio/studio-room.module.css'

const seenKey = 'studio-inspect-invitation-seen'
let shownOnPage = false

export default function InspectSwitch({
  active,
  onChange,
}: {
  active: boolean
  onChange: (active: boolean) => void
}) {
  const button = useRef<HTMLButtonElement>(null)
  const used = useRef(false)
  const [glow, setGlow] = useState(false)

  useEffect(() => {
    if (shownOnPage) return
    shownOnPage = true
    try {
      if (window.sessionStorage.getItem(seenKey)) return
      window.sessionStorage.setItem(seenKey, '1')
    } catch { /* The current document still remembers its invitation. */ }
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) setGlow(true)
  }, [])

  useEffect(() => {
    if (!active) return
    const leave = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      onChange(false)
      button.current?.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', leave)
    return () => window.removeEventListener('keydown', leave)
  }, [active, onChange])

  return (
    <div className={room.inspectWay}>
      <span className={room.inspectQuestion} aria-hidden={active}>What’s on the screens?</span>
      <button
        id="studio-inspect-switch"
        ref={button}
        type="button"
        aria-pressed={active}
        data-glow={glow || undefined}
        onAnimationEnd={() => setGlow(false)}
        onClick={(event) => {
          used.current = true
          setGlow(false)
          event.currentTarget.focus({ preventScroll: true })
          onChange(!active)
        }}
      >
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
          <path d="M1.75 5.25v-3.5h3.5M10.75 1.75h3.5v3.5M14.25 10.75v3.5h-3.5M5.25 14.25h-3.5v-3.5" />
          <circle cx="8" cy="8" r="1.75" />
        </svg>
        {active ? 'Leave inspect mode' : 'Inspect the studio'}
      </button>
      <span className={room.inspectAnnouncement} role="status" aria-live="polite" aria-atomic="true">
        {used.current && (active ? 'Inspect mode on.' : 'Inspect mode off.')}
      </span>
    </div>
  )
}
