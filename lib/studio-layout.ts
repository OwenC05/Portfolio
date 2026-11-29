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

/**
 * A short window, such as a landscape phone, is at most 480 px tall and not compact. The camera
 * keeps the desktop framing there, but cards do not orbit: they stack as compact cards beside the
 * robot, and the chat takes the window's height with its own scroll.
 */
export const SHORT_MAX_HEIGHT = 480

/** The height half of the short rule, for `matchMedia`; combine it with `!compact`. */
export const SHORT_QUERY = `(max-height: ${SHORT_MAX_HEIGHT}px)`

/**
 * The stylesheet's short block is `@media NOT_COMPACT_WIDTH_QUERY { @media SHORT_QUERY { ... } }`.
 * Media Queries 3 cannot negate a whole query inside a conjunction, so the block negates only the
 * width half of the compact rule. That is exact: at a height of 480 px or less, the aspect half
 * (width / height <= 9/10) already implies a width of at most 432 px, so a window that is short
 * and wider than 640 px is never compact, and a test checks the two blocks never both apply.
 */
export const NOT_COMPACT_WIDTH_QUERY = `not all and (max-width: ${COMPACT_MAX_WIDTH}px)`

/** True for a short window: at most 480 px tall and not compact. */
export function isShortLayout(width: number, height: number): boolean {
  return height > 0 && height <= SHORT_MAX_HEIGHT && !isCompactLayout(width, height)
}

/**
 * The project sheet stacks under the room as a bottom sheet, instead of docking beside it, when
 * the window is at most 47.99rem wide or its aspect ratio is at most 4/5. The scene frames the
 * selected monitor above the sheet from this rule, and the sheet's stylesheet mirrors
 * `SHEET_STACK_QUERY` exactly. It is wider than the compact rule above on purpose: the reading
 * rail needs more room beside it than the chat does.
 */
export const SHEET_STACK_QUERY = '(max-width: 47.99rem), (max-aspect-ratio: 4/5)'

/**
 * The reading rail of the sheet that docks beside the room is
 * `min(SHEET_RAIL_MAX_REM rem, SHEET_RAIL_SHARE of the window width)` wide. The scene keeps the
 * selected monitor in the room left of the rail from these numbers, and the sheet's stylesheet
 * mirrors them.
 */
export const SHEET_RAIL_MAX_REM = 36

/** The rail's width as a share of the window width, where that is narrower than the maximum. */
export const SHEET_RAIL_SHARE = 0.44
