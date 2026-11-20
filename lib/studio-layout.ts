/**
 * One definition of the compact (phone) layout, shared by the scene and the hologram overlay.
 *
 * The scene picks its camera framing and the overlay picks its chat placement from this rule,
 * so the two always agree. The phone media query in
 * `components/studio/assistant/assistant.module.css` mirrors `COMPACT_QUERY` exactly, and a test
 * fails if the two drift apart.
 *
 * A viewport is compact when it is at most 640 px wide, or when it is portrait or near-square:
 * width / height at most 9 / 10. The aspect test is inclusive because the CSS uses
 * `max-aspect-ratio`, which is inclusive; range syntax would allow a strict test but is not
 * supported by every browser the site targets, and nothing in the CSS build transpiles it.
 *
 * Pointer type is deliberately not part of the rule: a touch laptop or a landscape tablet keeps
 * the layout its shape calls for.
 */
export const COMPACT_MAX_WIDTH = 640

/** The aspect ratio, as width / height, at or below which a viewport is compact. */
export const COMPACT_MAX_ASPECT = { width: 9, height: 10 } as const

/** The media query form of `isCompactLayout`, for `matchMedia` and the stylesheet. */
export const COMPACT_QUERY = `(max-width: ${COMPACT_MAX_WIDTH}px), (max-aspect-ratio: ${COMPACT_MAX_ASPECT.width}/${COMPACT_MAX_ASPECT.height})`

/** True for a compact viewport. Sizes are CSS pixels; a non-positive height skips the aspect test. */
export function isCompactLayout(width: number, height: number): boolean {
  if (width <= COMPACT_MAX_WIDTH) return true
  return height > 0 && width * COMPACT_MAX_ASPECT.height <= height * COMPACT_MAX_ASPECT.width
}
