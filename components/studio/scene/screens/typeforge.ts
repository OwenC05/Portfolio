import { box, clamp, cssEase, face, font, text, type Context, type Fonts, type ScreenFace } from './paint';

export const typingTiming = { period: 9.5, reset: 9.1, still: 99 } as const;
export const practice = ['a small practice.', 'a steady rhythm.', 'a space to focus.'] as const;

function keystrokes() {
  const keys: { time: number; line: number; col: number; char: string; interval: number; predicted: number }[] = [];
  let time = .5;
  practice.forEach((value, line) => {
    value.split('').forEach((char, col) => {
      const i = keys.length;
      const gap = .1 + .045 * Math.sin(i * 1.93) + .03 * Math.sin(i * .71 + 1.2)
        + (char === ' ' ? .05 : 0) + (value[col - 1] === ' ' ? .03 : 0);
      time += gap;
      const interval = clamp((gap - .04) / .16) * 84 + 6;
      const predicted = Math.max(4, Math.min(94, interval * (1 + .2 * Math.sin(i * 2.31 + .6))));
      keys.push({ time, char, line, col, interval, predicted });
    });
    time += .32;
  });
  return keys;
}
const keys = keystrokes();

export function createTypeforge(ctx: Context, fonts: Fonts): ScreenFace {
  const paint = face(ctx, fonts, { label: 'SELECTED WORK', heading: ['TypeForge'], sub: 'LOCAL-FIRST / TYPING', subY: 134, footer: '03 / TYPEFORGE' }, base => {
    font(base, fonts.mono, 26);
    practice.forEach((line, i) => text(base,line,30,232+i*65,65,'#6f8279'));
    box(base,30,529,340,1,'#56706b');
    font(base, fonts.mono, 12, 400, .05);
    box(base,30,544,9,12,'#5f7d78',2); text(base,'INTERVAL',46,544,12,'#93a59c');
    const x = 46 + base.measureText('INTERVAL').width + 18;
    box(base,x,549,16,2,'#e0b982'); text(base,'PREDICTED',x+23,544,12,'#93a59c');
  });
  const last = keys[keys.length - 1];
  return { still: typingTiming.still, draw(time, still) {
    const {period, reset} = typingTiming, t = time % period;
    const next = keys.findIndex(key => key.time > t);
    const count = t > reset ? 0 : next === -1 ? keys.length : next;
    const idle = count === 0 || count === keys.length;
    const blinkStart = t >= last.time ? last.time : time >= period ? last.time - period : 0;
    const caret = !idle || still || (t - blinkStart) % 1 < .5;
    const fade = !still && t > reset ? 1 - cssEase((t-reset)/.12) : 0;
    const colors = keys.map((key,i) => i < count ? still ? 1 : cssEase((t-key.time)/.12) : fade);
    return paint([count, Number(caret), ...colors], () => {
      font(ctx, fonts.mono, 26);
      // Draw each settled prefix as a run. Only the last few letters are in transition.
      let offset = 0;
      practice.forEach((line, i) => {
        let end = 0;
        while (end < line.length && colors[offset+end] === 1) end++;
        if (end) text(ctx,line.slice(0,end),30,232+i*65,65,'#e0b982');
        for (let k = end; k < line.length && colors[offset+k] > 0; k++) {
          ctx.globalAlpha = colors[offset+k];
          text(ctx,line[k],30+k*15.6,232+i*65,65,'#e0b982');
        }
        ctx.globalAlpha = 1; offset += line.length;
      });
      const typed = keys[count-1];
      if (caret) box(ctx,30+(typed ? typed.col+1 : 0)*15.6,249+(typed?.line ?? 0)*65,3,30,'#e0b982');
      const from = Math.max(0,count-26);
      ctx.beginPath();
      for (let i = from; i < count; i++) {
        const x = 34.5+(i-from)*13, y = 530-keys[i].predicted;
        if (i === from) ctx.moveTo(x,y); else ctx.lineTo(x,y);
      }
      ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.strokeStyle = '#e0b982'; ctx.stroke();
      for (let i = from; i < count; i++) {
        const h = keys[i].interval;
        ctx.fillStyle = '#5f7d78'; ctx.beginPath(); ctx.roundRect(30+(i-from)*13,529-h,9,h,[2,2,0,0]); ctx.fill();
      }
    });
  } };
}
