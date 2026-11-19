/**
 * Every tunable value of the Studio's image, in one place. The final tuning pass edits
 * only this object; nothing else in the renderer hard-codes a look decision.
 *
 * Colour values are linear HDR (before tone mapping) unless a comment says otherwise.
 * Documented with measured context in design/studio-refinement/build-v01/render/README.md.
 */
export const LOOK = {
  /** Filmic curve for the final image: 'aces' (punchier, warmer highlights) or 'agx' (softer roll-off). */
  toneMapping: 'aces' as 'aces' | 'agx',
  /** Exposure fed to the filmic curve, for both the post chain and the direct fallback. */
  exposure: 1.15,
  bloom: {
    /** Linear HDR luminance where glow starts: only emissives and practical highlights pass. */
    threshold: 1.0,
    /** Soft knee width above the threshold, so glow fades in rather than switching on. */
    knee: 0.35,
    /** Added glow, as a fraction of the normalised bloom image. */
    strength: 0.4,
    /** 0 keeps glow tight around the source; 1 spreads it across the widest mip. */
    radius: 0.5,
    /** Mip levels below half resolution; each level doubles the reach. */
    levels: 5,
  },
  vignette: {
    /** Darkening at the far corners, 0 to 1. */
    strength: 0.3,
    /** Where darkening starts, as a fraction of the centre-to-corner distance (aspect-independent). */
    radius: 0.45,
    /** Width of the fall-off band, in the same units. */
    softness: 0.65,
  },
  /** Static film grain, peak to peak in display space (also dithers dark gradients). Never animates. */
  grain: 0.03,
  /** Brightness of the cached room while the assistant is open; the robot and holograms stay at 1. */
  dim: 0.55,
  transitions: {
    /** Camera framing and room dim, open and close (a partial reversal takes proportionally less). */
    assistantMs: 700,
  },
  /** Soft contact shadow on the surface under the robot, drawn per frame in the live layer. */
  contactShadow: {
    /** Darkening at the centre at the rest hover height. */
    strength: 0.55,
    /** Radius in world units at zero hover height. */
    radius: 0.2,
    /** Extra radius per world unit of hover height. */
    growth: 0.7,
    /** Hover height in world units at which the shadow has faded out. */
    fadeHeight: 0.9,
    /** Vertical tolerance around the surface, so only that surface receives the shadow. */
    band: 0.05,
  },
  /** MSAA samples for the HDR targets (capped by the device). Below 2, the post chain is not used. */
  samples: 4,
  loop: {
    /**
     * Frame rate for frames whose only motion is the robot's idle loop. 0 renders them at the
     * display rate. Camera, dim and beat transitions always run at the display rate.
     */
    idleFps: 0,
    /** A presentation change or pointer movement keeps the display rate for this long. */
    beatHoldMs: 1500,
  },
};
