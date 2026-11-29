'use client'

// SCRATCH PROTOTYPE (direction round 2). The robot's invitation as real HTML,
// pinned to the robot by the scene's anchor channel. Not production code.
import { useEffect, useRef } from 'react'
import type { AnchorChannel } from '@/lib/studio-anchors'
import p from '@/app/studio/proto.module.css'

export interface ProtoRobotTagProps {
  anchors: AnchorChannel
  onOpen: () => void
  onHoverChange: (hovered: boolean) => void
}

export default function ProtoRobotTag({
  anchors,
  onOpen,
  onHoverChange,
}: ProtoRobotTagProps) {
  const ref = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const room = document.getElementById('studio')
    const query = new URLSearchParams(window.location.search)
    if (query.get('hot') === '1') el.dataset.hot = 'true'
    const ringless = query.get('ring') !== '1'
    // ?tag=0 keeps the tag out of robot-only stills.
    if (query.get('tag') === '0') return
    return anchors.subscribe((a) => {
      const visible = Boolean(a?.visible)
      el.hidden = !visible
      room?.toggleAttribute('data-robot-in-view', visible)
      if (!a || !visible) return
      const reach = Math.max(40, Math.abs(a.tray.y - a.head.y))
      const width = el.offsetWidth || 230
      const height = el.offsetHeight || 44
      // Beside the head while there is room; under the tray when there is not.
      let side = 'right'
      let x = a.head.x + reach * 0.62
      let y = a.head.y - height / 2 - reach * 0.04
      if (x + width > a.hostWidth - 12) {
        side = 'below'
        x = Math.min(
          Math.max(10, a.tray.x - width * 0.36),
          a.hostWidth - width - 10
        )
        // With the ring gone the robot ends at the tip of its body, 0.83 of the way down.
        y = a.tray.y + reach * (ringless ? -0.03 : 0.24)
      }
      el.dataset.side = side
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
    })
  }, [anchors])

  return (
    <button
      ref={ref}
      type="button"
      hidden
      className={p.tag}
      aria-haspopup="dialog"
      onClick={onOpen}
      onPointerEnter={() => onHoverChange(true)}
      onPointerLeave={() => onHoverChange(false)}
      onFocus={() => onHoverChange(true)}
      onBlur={() => onHoverChange(false)}
    >
      <span className={p.tagDot} aria-hidden="true" />
      Ask me about Owen’s work
    </button>
  )
}
