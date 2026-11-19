/**
 * Seeded, deterministic timing for blinks and idle saccades. The same seed and
 * the same clock always give the same schedule, so tests are reproducible.
 * Nothing here allocates after creation.
 */

/** mulberry32: small, fast, well-distributed 32-bit generator in [0, 1). */
export function createRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const BLINK = { minInterval: 2.5, maxInterval: 6, duration: 0.14, closeShare: 0.4 } as const;

function smooth(t: number) {
  const x = Math.min(Math.max(t, 0), 1);
  return x * x * (3 - 2 * x);
}

/** Blink closure for 0..1 of the blink: fast close, slightly slower open. */
export function blinkCurve(t: number): number {
  if (!(t > 0) || t >= 1) return 0;
  return t < BLINK.closeShare ? smooth(t / BLINK.closeShare) : 1 - smooth((t - BLINK.closeShare) / (1 - BLINK.closeShare));
}

export interface BlinkClock {
  /** Start time (seconds) of the current or next blink. */
  readonly next: number;
  /** Lid closure 0..1 at the given motion-clock time. Time must not run backwards. */
  sample(time: number): number;
}

/** Blink starts are 2.5-6 s apart (start to start); each blink lasts 140 ms. */
export function createBlinkClock(seed: number, start = 0): BlinkClock {
  const random = createRandom(seed);
  const interval = () => BLINK.minInterval + (BLINK.maxInterval - BLINK.minInterval) * random();
  let current = start + interval();
  return {
    get next() { return current; },
    sample(time) {
      if (!Number.isFinite(time)) return 0;
      while (time >= current + BLINK.duration) current += interval();
      return time >= current ? blinkCurve((time - current) / BLINK.duration) : 0;
    },
  };
}

export const SACCADE = { minHold: 0.9, maxHold: 2.8, radius: 0.6, centreChance: 0.35, verticalScale: 0.7 } as const;

export interface SaccadeClock {
  /** Normalised idle gaze target, -1..1 on each axis. */
  readonly x: number;
  readonly y: number;
  /** Time (seconds) of the next jump. */
  readonly next: number;
  sample(time: number): void;
}

/** Slow idle saccades: hold a look for 0.9-2.8 s, then jump; often back to the visitor. */
export function createSaccadeClock(seed: number, start = 0): SaccadeClock {
  const random = createRandom(seed);
  let x = 0, y = 0, until = start + SACCADE.minHold;
  return {
    get x() { return x; },
    get y() { return y; },
    get next() { return until; },
    sample(time) {
      if (!Number.isFinite(time)) return;
      while (time >= until) {
        if (random() < SACCADE.centreChance) { x = 0; y = 0; }
        else {
          const angle = random() * Math.PI * 2, radius = SACCADE.radius * Math.sqrt(0.25 + 0.75 * random());
          x = Math.cos(angle) * radius; y = Math.sin(angle) * radius * SACCADE.verticalScale;
        }
        until += SACCADE.minHold + (SACCADE.maxHold - SACCADE.minHold) * random();
      }
    },
  };
}
