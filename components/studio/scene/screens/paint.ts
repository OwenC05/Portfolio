export type Context = CanvasRenderingContext2D;
export interface Fonts { ui: string; mono: string }
export interface ScreenFace {
  still: number;
  /** True only when this call painted a different picture. */
  draw(time: number, still: boolean): boolean;
}

export function layer(document: Document, width: number, height: number, opaque = false) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { alpha: !opaque, willReadFrequently: true });
  if (!ctx) throw new Error('Studio screen canvas unavailable');
  return ctx;
}

export function font(ctx: Context, family: string, size: number, weight = 400, spacing = 0) {
  ctx.font = `${weight} ${size}px ${family}`;
  ctx.letterSpacing = `${spacing * size}px`;
}

// CSS positions text by its line box. Canvas positions it by its alphabetic baseline.
export function text(ctx: Context, value: string, x: number, top: number, height: number, color: string) {
  const metrics = ctx.measureText(value);
  const offset = (height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
  ctx.fillStyle = color;
  ctx.fillText(value, x, top + Math.floor(offset));
}

export function mixColor(from: number, to: number, amount: number) {
  const mix = (shift: number) => {
    const a = (from >> shift) & 255, b = (to >> shift) & 255;
    return Math.round(a + (b-a)*amount);
  };
  return `rgb(${mix(16)},${mix(8)},${mix(0)})`;
}

export function box(ctx: Context, x: number, y: number, w: number, h: number, color: string, radius = 0) {
  ctx.fillStyle = color;
  if (!radius) { ctx.fillRect(x, y, w, h); return; }
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
}

export function outline(ctx: Context, x: number, y: number, w: number, h: number, color: string, radius = 0, line = 1) {
  ctx.strokeStyle = color;
  ctx.lineWidth = line;
  ctx.beginPath();
  ctx.roundRect(x + line / 2, y + line / 2, w - line, h - line, radius);
  ctx.stroke();
}

export const clamp = (n: number) => Math.max(0, Math.min(1, n));
export const progress = (t: number, start: number, end: number) => clamp((t - start) / (end - start));
export const ease = (x: number) => (1 - Math.cos(Math.PI * clamp(x))) / 2;

// CSS "ease" is cubic-bezier(.25, .1, .25, 1). Invert its x coordinate once per sample.
const curve = (t: number, a: number, b: number) => 3 * (1-t) ** 2 * t * a + 3 * (1-t) * t ** 2 * b + t ** 3;
export function cssEase(x: number) {
  if (x <= 0 || x >= 1) return clamp(x);
  let low = 0, high = 1;
  for (let i = 0; i < 12; i++) {
    const t = (low + high) / 2;
    if (curve(t, .25, .25) < x) low = t; else high = t;
  }
  return curve((low + high) / 2, .1, 1);
}

export function highlight(time: number, start: number, end: number, duration: number, period: number, still: boolean) {
  const age = (time - start + period) % period;
  const span = end - start;
  if (still) return age < span ? 1 : 0;
  return age < span ? cssEase(age / duration) : 1 - cssEase((age - span) / duration);
}

export type Rect = readonly [x: number, y: number, width: number, height: number];

export interface FaceOptions {
  label: string; footer: string; heading?: string[]; sub?: string; subY?: number;
}

export function face(ctx: Context, fonts: Fonts, options: FaceOptions, fixed?: (base: Context) => void, regions?: readonly Rect[]) {
  const { width, height, ownerDocument } = ctx.canvas;
  const base = layer(ownerDocument, width, height, true);
  const bg = base.createLinearGradient(0, 0, 0, height);
  bg.addColorStop(0, '#223142'); bg.addColorStop(1, '#18222e');
  base.fillStyle = bg; base.fillRect(0, 0, width, height);
  font(base, fonts.mono, 18, 500, .02);
  text(base, options.label, 30, 22, 18, '#e0b982');
  box(base, 30, 58, width - 60, 1, '#9caa9e3a');
  font(base, fonts.ui, 32, 500);
  options.heading?.forEach((line, i) => text(base, line, 30, 82 + 43 * i, 43, '#ede1cb'));
  if (options.sub) {
    const size = width === 400 ? 17 : 15;
    font(base, fonts.mono, size, 400, .02);
    text(base, options.sub, 32, options.subY ?? 130, size, width === 400 ? '#90aaa1' : '#acb6ac');
  }
  font(base, fonts.mono, 15, 400, .02);
  text(base, options.footer, 30, height - 37, 15, '#b7b8a6');
  fixed?.(base);

  const diagonal = (width - height) / 4;
  const sheen = ctx.createLinearGradient(diagonal, -diagonal, width - diagonal, height + diagonal);
  sheen.addColorStop(0, '#6f93b826'); sheen.addColorStop(1, '#10283818');
  let previous: readonly number[] = [];
  return function paint(state: readonly number[], draw: () => void) {
    if (previous.length === state.length && state.every((value, i) => value === previous[i])) return false;
    ctx.save();
    // Repaint the old and new footprint of each changing element. The immutable
    // backing and the final sheen use the same clip, so their pixels still match.
    if (previous.length && regions) {
      let left = width, top = height, right = 0, bottom = 0;
      state.forEach((value, i) => {
        if (value === previous[i]) return;
        const [x, y, w, h] = regions[i];
        left = Math.min(left,x); top = Math.min(top,y);
        right = Math.max(right,x+w); bottom = Math.max(bottom,y+h);
      });
      // One rectangular clip keeps Skia's normal antialiasing at every edge.
      ctx.beginPath(); ctx.rect(left,top,right-left,bottom-top); ctx.clip();
    }
    previous = state;
    ctx.drawImage(base.canvas, 0, 0);
    draw();
    ctx.fillStyle = sheen; ctx.fillRect(0, 0, width, height);
    ctx.restore();
    return true;
  };
}
