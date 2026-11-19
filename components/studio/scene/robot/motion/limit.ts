/**
 * Smooth saturation for the motion envelope. A value passes unchanged up to a
 * knee, then eases toward its limit along tanh: value, slope and curvature all
 * match at the knee, so motion never flat-tops, and the result never passes the
 * limit. Non-finite input returns an in-range value.
 */

/** Share of each limit (or of each margin beyond the authored poses) that passes unchanged. */
export const KNEE = 0.8;

/** Soft cap for a non-negative magnitude: identity up to `knee`, then eases toward `limit`. */
export function softCap(value: number, limit: number, knee = limit * KNEE): number {
  if (!(limit > 0)) return 0;
  if (Number.isNaN(value)) return 0;
  if (value <= knee) return value;
  const span = limit - knee;
  // min(): rounding in knee + span must not step past the limit.
  return span > 0 ? Math.min(knee + span * Math.tanh((value - knee) / span), limit) : limit;
}

/** Soft interval: identity on [kneeLo, kneeHi]; eases into [lo, kneeLo] and [kneeHi, hi]. */
export function softRange(value: number, lo: number, kneeLo: number, kneeHi: number, hi: number): number {
  if (Number.isNaN(value)) return kneeLo;
  if (value > kneeHi) {
    const span = hi - kneeHi;
    return span > 0 ? Math.min(kneeHi + span * Math.tanh((value - kneeHi) / span), hi) : hi;
  }
  if (value < kneeLo) {
    const span = kneeLo - lo;
    return span > 0 ? Math.max(kneeLo - span * Math.tanh((kneeLo - value) / span), lo) : lo;
  }
  return value;
}
