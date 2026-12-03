import { box, ease, face, font, highlight, layer, mixColor, outline, progress, text, type Context, type Fonts, type Rect, type ScreenFace } from './paint';

export const dissertationTiming = { period: 11, still: 7.6, clear: 9.8, questions: 20 } as const;
const boxes = [
  { x: 30, y: 168, w: 118, h: 150, label: ['QUESTION'], on: [0, .9] },
  { x: 200, y: 256, w: 168, h: 50, label: ['TF-IDF', 'RETRIEVAL'], on: [.85, 2.1] },
  { x: 450, y: 180, w: 110, h: 50, label: ['QWEN'], on: [1.8, 2.7] },
  { x: 450, y: 256, w: 110, h: 50, label: ['QWEN'], on: [2.6, 3.5] },
];
const paragraphs = ['¶ 3', '¶ 9', '¶ 14'];
const scores = ['REQUIRED FACTS', 'UNSUPPORTED CLAIMS', 'CITATION SUPPORT', 'ABSTENTION'];

export function createDissertation(ctx: Context, fonts: Fonts): ScreenFace {
  const halos = boxes.map(({w,h}) => {
    const c = layer(ctx.canvas.ownerDocument, w+72, h+72);
    c.shadowColor = 'rgba(255,185,104,.35)'; c.shadowBlur = 18;
    c.fillRect(36,36,w,h); c.clearRect(36,36,w,h);
    return c.canvas;
  });
  function node(c: Context, i: number, alpha: number) {
    const {x, y, w, h, label} = boxes[i];
    if (alpha) {
      c.globalAlpha = alpha; c.drawImage(halos[i], x-36, y-36);
      box(c, x, y, w, h, 'rgba(255,185,104,.12)'); c.globalAlpha = 1;
    }
    outline(c, x, y, w, h, mixColor(i === 1 ? 0xcda970 : 0x6e8e89, 0xffc88a, alpha));
    font(c, fonts.mono, 14, 500, .03);
    label.forEach((line, n) => text(c, line, x + (w - c.measureText(line).width) / 2,
      y + (h - label.length * 16.1) / 2 + n * 16.1, 16.1, '#ede1cb'));
  }
  const scoreWidths: number[] = [];
  function score(c: Context, i: number, x: number, alpha: number) {
    font(c, fonts.mono, 12.5, 500, .04);
    const w = scoreWidths[i];
    if (alpha) box(c, x, 352, w, 28.5, `rgba(255,185,104,${.1 * alpha})`, 3);
    outline(c, x, 352, w, 28.5, mixColor(0x4c6360,0xe0b982,alpha), 3);
    text(c, scores[i], x + 11, 360, 12.5, mixColor(0x8c9a92,0xffe0b4,alpha));
  }
  // Counter, two particles, citation, node glows, paragraph tags, answer bars and scores.
  const regions: Rect[] = [
    [549, 18, 193, 30], [116, 172, 366, 64], [116, 249, 366, 64], [682, 275, 58, 32],
    ...boxes.map(({x,y,w,h}): Rect => [x-36,y-36,w+72,h+72]),
    ...paragraphs.map((): Rect => [196,312,166,38]),
    ...Array.from({length:6}, (_,i): Rect => [598,(i<3 ? 188 : 264) + i%3*11,134,10]),
    ...scores.map((): Rect => [28,349,708,35]),
  ];
  const paint = face(ctx, fonts, { label: 'SELECTED WORK', heading: ['Retrieval & inference'],
    sub: 'PLAIN / RETRIEVAL-AUGMENTED', footer: '01   DISSERTATION ENGINEERING' }, base => {
    for (const [x,y,w] of [[148,204,302],[148,281,52],[368,281,82],[560,204,30],[560,281,30]]) box(base,x,y,w,1.5,'#6e8e89');
    font(base, fonts.mono, 12, 400, .05);
    text(base, 'PLAIN', 172, 186, 12, '#93a59c'); text(base, 'WITH RETRIEVAL', 202, 238, 12, '#93a59c');
    base.setLineDash([3, 2]);
    for (const y of [180, 256]) outline(base, 590, y, 148, 50, '#56706b');
    base.setLineDash([]);
    font(base, fonts.mono, 12.5, 500, .04);
    scores.forEach(value => scoreWidths.push(base.measureText(value).width + 22));
  }, regions);
  function dot(x: number, y: number) {
    if (!x) return;
    ctx.save(); ctx.shadowColor = 'rgba(255,185,104,.7)'; ctx.shadowBlur = 15;
    ctx.fillStyle = '#ffd9a8'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 2 * Math.PI); ctx.fill(); ctx.restore();
  }
  return { still: dissertationTiming.still, draw(time, still) {
    const { period, clear, questions } = dissertationTiming;
    const t = time % period, n = Math.floor(time / period) % questions + 1;
    const lit = (a: number, b: number, duration = .3) => highlight(t, a, b, duration, period, still);
    const lights = boxes.map(({on}) => lit(on[0], on[1]));
    const para = paragraphs.map((_, i) => lit(1.1 + .3 * i, clear));
    const marks = scores.map((_, i) => lit(4.9 + .7 * i, clear, .35));
    const a = t > .38 && t < 1.82 ? 148 + 302 * ease(progress(t,.4,1.8)) : 0;
    let b = 0;
    if (t > .38 && t < .9) b = 148 + 52 * ease(progress(t,.4,.85));
    if (t >= 2 && t < 2.62) b = 368 + 82 * ease(progress(t,2,2.6));
    const bars = [2.6, 3.4].flatMap(start => [0,1,2].map(i => t < clear ? ease(progress(t,start,start+.9) * 3 - i) : 0));
    const cite = lit(4.3, clear);
    return paint([n, a, b, cite, ...lights, ...para, ...bars, ...marks], () => {
      font(ctx, fonts.mono, 15, 400, .02);
      const count = `QUESTION ${String(n).padStart(2,'0')} OF 20`;
      text(ctx, count, 738 - ctx.measureText(count).width, 24, 15, '#acb6ac');
      lights.forEach((alpha, i) => node(ctx, i, alpha));
      ctx.globalAlpha = 1;
      bars.forEach((scale, i) => {
        if (!scale) return;
        const row = i % 3, w = 126 * [1,.86,.58][row];
        // The preview scales an already-rounded bar from its left edge.
        ctx.save(); ctx.translate(601, (i < 3 ? 190 : 266) + row * 11); ctx.scale(scale,1);
        box(ctx, 0, 0, w, 5, '#b9c2b4', 3); ctx.restore();
      });
      if (cite) {
        ctx.globalAlpha = cite; font(ctx, fonts.mono, 12, 500);
        const w = ctx.measureText('¶ 9').width + 10;
        box(ctx, 731-w, 282, w, 18, '#e0b982', 3);
        text(ctx, '¶ 9', 736-w, 285, 12, '#2a1a08');
      }
      font(ctx, fonts.mono, 13, 500);
      let x = 200;
      paragraphs.forEach((value, i) => {
        const w = ctx.measureText(value).width + 16, y = 316 + (1 - para[i]) * 4;
        if (para[i]) {
          ctx.globalAlpha = para[i]; outline(ctx,x,y,w,25,'#cda970',3); text(ctx,value,x+8,y+6,13,'#e0b982');
        }
        x += w + 8;
      });
      x = 30;
      ctx.globalAlpha = 1;
      marks.forEach((alpha,i) => { score(ctx,i,x,alpha); x += scoreWidths[i]+10; });
      ctx.globalAlpha = 1; dot(a,204); dot(b,281);
    });
  } };
}
