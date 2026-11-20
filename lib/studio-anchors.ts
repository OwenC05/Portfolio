/**
 * Screen-space anchors that the 3D scene publishes for the HTML hologram layer.
 *
 * The controller publishes once per rendered frame while the robot is present
 * (and `null` when it is absent). The hologram layer subscribes and moves its DOM
 * imperatively, so per-frame updates never re-render React.
 */
export interface ScreenPoint {
  /** CSS pixels from the scene host's left edge. */
  readonly x: number
  /** CSS pixels from the scene host's top edge. */
  readonly y: number
}

export interface AssistantAnchors {
  /** True when the robot is loaded and both anchors lie inside the scene host. */
  readonly visible: boolean
  /** Centre of the robot's head (visor). */
  readonly head: ScreenPoint
  /** Centre of the robot's tray: card launch origin and light-thread origin. */
  readonly tray: ScreenPoint
  /** CSS pixels per world unit at the robot's depth, for sizing orbits and offsets. */
  readonly pxPerUnit: number
  /** Scene host size in CSS pixels. */
  readonly hostWidth: number
  readonly hostHeight: number
  /**
   * True while the camera eases between the visitor and assistant framings, so the anchors
   * are still moving towards where the robot will rest. The overlay waits for it to clear
   * (within a time limit) before its first placement, so the chat never slides across the
   * robot. Optional: a publisher that omits it means the framing has settled.
   */
  readonly settling?: boolean
}

export type AnchorListener = (anchors: AssistantAnchors | null) => void

export interface AnchorChannel {
  publish(anchors: AssistantAnchors | null): void
  subscribe(listener: AnchorListener): () => void
  current(): AssistantAnchors | null
}

/**
 * A failing overlay must never break the scene's render loop: the error is
 * rethrown on a microtask so it still reaches the console and error reporting.
 */
function deliver(listener: AnchorListener, anchors: AssistantAnchors | null) {
  try {
    listener(anchors)
  } catch (error) {
    queueMicrotask(() => {
      throw error
    })
  }
}

export function createAnchorChannel(): AnchorChannel {
  let latest: AssistantAnchors | null = null
  const listeners = new Set<AnchorListener>()
  return {
    publish(anchors) {
      latest = anchors
      listeners.forEach((listener) => deliver(listener, anchors))
    },
    subscribe(listener) {
      listeners.add(listener)
      deliver(listener, latest)
      return () => {
        listeners.delete(listener)
      }
    },
    current() {
      return latest
    },
  }
}
