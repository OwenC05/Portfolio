import { box, ease, face, font, highlight, outline, progress, text, type Context, type Fonts, type Rect, type ScreenFace } from './paint';

export const copilotTiming = { period: 10, still: 8.6, clear: 9.6 } as const;
const rows = ['01  EVIDENCE', '02  DRAFT', '03  HUMAN REVIEW'];
const states = ['QUEUED', 'RETRIEVING', 'DRAFTING', 'IN REVIEW', 'APPROVED'];

export function createCopilot(ctx: Context, fonts: Fonts): ScreenFace {
  function row(c: Context, i: number, lit: boolean) {
    const y = 235 + i * 105;
    box(c, 30, y, 340, 78, lit ? '#33465a' : '#2b3a49');
    if (lit) box(c, 30, y, 3, 78, '#e0b982');
    font(c, fonts.mono, 17); text(c, rows[i], 49, y + 12, 17, '#d9c3a0');
  }
  const pillRegion: Rect = [240, 12, 139, 34], reviewRegion: Rect = [46, 483, 265, 29];
  const regions: Rect[] = [pillRegion, pillRegion, reviewRegion, reviewRegion,
    ...rows.map((_,i): Rect => [29,234+105*i,342,80]),
    ...rows.map((_,i): Rect => [47+i*103,273,112,30]),
    ...rows.map((_,i): Rect => [47,378+i*11,312,9]),
    [359,374,22,21], [313,386,22,21],
  ];
  const paint = face(ctx, fonts, { label: 'SELECTED WORK', heading: ['Application', 'Copilot'], footer: '02 / IN DEVELOPMENT' }, base => {
    rows.forEach((_, i) => row(base, i, false));
    font(base, fonts.mono, 13, 400, .05);
    text(base, 'DURABLE JOBS / EXPLICIT STATE', 30, 540, 13, '#93a59c');
  }, regions);
  return { still: copilotTiming.still, draw(time, still) {
    const {period, clear} = copilotTiming, t = time % period;
    const lit = (a: number, b: number, duration = .3) => highlight(t, a, b, duration, period, still);
    const state = t < .8 ? 0 : t < 3.2 ? 1 : t < 6 ? 2 : t < 8 ? 3 : 4;
    const pill = lit(0, clear);
    const lights = [lit(.8,3.2), lit(3.2,6), lit(6,clear)];
    const chips = [0,1,2].map(i => lit(1+i*.6,clear,.35));
    const lines = [0,1,2].map(i => t < clear ? ease(progress(t,3.4+i*.75,4.1+i*.75)) : 0);
    const marks = [lit(4.3,clear),lit(5.1,clear)];
    const wait = lit(6.1,8,.35), ok = lit(8,clear,.35);
    return paint([state,pill,wait,ok,...lights,...chips,...lines,...marks], () => {
      if (pill) {
        ctx.globalAlpha = pill; font(ctx, fonts.mono, 13, 500, .05);
        const value = states[state], w = ctx.measureText(value).width + 20;
        box(ctx,376-w,15,w,27,'rgba(255,185,104,.08)',13.5);
        outline(ctx,376-w,15,w,27,'#cda970',13.5); text(ctx,value,386-w,22,13,'#ffd9a8');
      }
      lights.forEach((alpha, i) => { if (alpha) { ctx.globalAlpha = alpha; row(ctx,i,true); } });
      chips.forEach((alpha, i) => {
        if (!alpha) return;
        ctx.globalAlpha = alpha;
        const x = 49 + i * 103 + 14 * (1 - alpha);
        outline(ctx,x,275,94,26,'#8fa59d',3);
        box(ctx,x+9,283,60,3,'#c3cabd'); box(ctx,x+9,291,42,3,'#93a097');
      });
      ctx.globalAlpha = 1;
      lines.forEach((scale,i) => {
        if (!scale) return;
        ctx.save(); ctx.translate(49,380+i*11); ctx.scale(scale,1);
        box(ctx,0,0,306*[1,.84,.52][i],5,'#c3cabd',3); ctx.restore();
      });
      font(ctx, fonts.mono, 11, 500);
      marks.forEach((alpha,i) => {
        if (!alpha) return;
        ctx.globalAlpha = alpha;
        const x = i ? 315 : 361, y = i ? 388 : 377, value = String(i+1);
        box(ctx,x,y,ctx.measureText(value).width+8,15,'#e0b982',2); text(ctx,value,x+4,y+2,11,'#2a1a08');
      });
      font(ctx, fonts.ui, 16, 500);
      if (wait) { ctx.globalAlpha = wait; text(ctx,'Waiting for a person',49,487,19.2,'#b9c2b4'); }
      if (ok) { ctx.globalAlpha = ok; text(ctx,'Approved by a person',49,487,19.2,'#ffe0b4'); }
      ctx.globalAlpha = 1;
    });
  } };
}
