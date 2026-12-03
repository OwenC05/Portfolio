import { findPublishedKnowledge } from '@/lib/knowledge/catalog';
import { researchLog, type ResearchLine } from '@/lib/knowledge/research-log';
import { box, cssEase, face, font, layer, text, type Context, type Fonts, type ScreenFace } from './paint';

export const researchTiming = { card: 7, fade: .6, still: 0 } as const;
const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function dateLabel(iso: string, year = false) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${months[m - 1]}${year ? ' ' + y : ''}`;
}

const account = [
  { title: 'Research in progress', paragraphs: ['Preparatory benchmark completed: plain Qwen against the same model given paragraph-level TF-IDF retrieval.'],
    stats: [['20', 'QUESTIONS'], ['40', 'PRIMARY OUTPUTS'], ['4', 'SCORING CHECKS']] },
  { title: 'How the comparison works', bullets: ['Same questions and generation settings for both conditions.',
    'Reference answers kept out of generation; warm-up calls left out of results.',
    'Scoring separates required facts, unsupported claims, citation support and abstention.'] },
  { title: 'What it exposed', paragraphs: ['Answers that contradicted themselves, missed a condition or cited an unrelated paragraph.'],
    key: 'Finding evidence and supporting an answer are separate problems.' },
] as const;

type Card = {
  title: string; paragraphs?: readonly string[]; bullets?: readonly string[]; key?: string;
  stats?: readonly (readonly [string, string])[]; lines?: readonly ResearchLine[];
};

export function researchScreen(lines: readonly ResearchLine[], publishedDate: string) {
  const newest = [...lines].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const cards: readonly Card[] = newest.length ? [{ title: 'Latest', lines: newest }, ...account] : account;
  return { cards, updated: 'UPDATED ' + dateLabel(newest[0]?.date ?? publishedDate, true) };
}

// Returns the bottom of the CSS line boxes, including wrapping for owner-supplied log entries.
function paragraph(ctx: Context, value: string, x: number, top: number, width: number, lineHeight: number, color: string) {
  let line = '';
  for (const word of value.trim().split(/\s+/)) {
    const next = line ? line + ' ' + word : word;
    if (line && ctx.measureText(next).width > width) {
      text(ctx, line, x, top, lineHeight, color); top += lineHeight; line = '';
    }
    if (ctx.measureText(word).width <= width) line += (line ? ' ' : '') + word;
    else for (const char of word) {
      if (line && ctx.measureText(line + char).width > width) {
        text(ctx, line, x, top, lineHeight, color); top += lineHeight; line = '';
      }
      line += char;
    }
  }
  text(ctx, line, x, top, lineHeight, color);
  return top + lineHeight;
}

export function createResearch(ctx: Context, fonts: Fonts): ScreenFace {
  const record = findPublishedKnowledge('dissertation')!;
  const { cards, updated } = researchScreen(researchLog, record.updatedAt);
  const paint = face(ctx, fonts, { label: 'DISSERTATION AND RESEARCH', footer: 'UNIVERSITY OF BATH / FINAL YEAR' }, base => {
    font(base, fonts.mono, 15, 400, .02);
    text(base, updated, 738 - base.measureText(updated).width, 24, 15, '#acb6ac');
  });
  const images = cards.map(card => {
    const c = layer(ctx.canvas.ownerDocument, 708, 290);
    font(c, fonts.ui, 36, 500); text(c, card.title, 0, 0, 39.6, '#ede1cb');
    let y = 53.6;
    font(c, fonts.ui, 21);
    for (const p of card.paragraphs ?? []) y = paragraph(c, p, 0, y, 680, 28.98, '#cdd1c4') + 10;
    if (card.key) {
      font(c, fonts.ui, 21, 500); paragraph(c, card.key, 0, y, 680, 28.98, '#e0b982');
    }
    for (const bullet of card.bullets ?? []) {
      box(c, 2, y + 11, 8, 2, '#e0b982'); font(c, fonts.ui, 20);
      y = paragraph(c, bullet, 22, y, 686, 26.4, '#cdd1c4') + 9;
    }
    for (const line of card.lines ?? []) {
      font(c, fonts.mono, 15, 500, .03);
      text(c, dateLabel(line.date), 22, y + 6, 15, '#e0b982');
      font(c, fonts.ui, 21);
      y = paragraph(c, line.text, 128, y, 580, 27.72, '#ede1cb') + 14;
    }
    let x = 0;
    for (const [value, label] of card.stats ?? []) {
      font(c, fonts.mono, 34, 500);
      text(c, value, x, 237, 34, '#e0b982');
      const valueWidth = c.measureText(value).width;
      font(c, fonts.mono, 13, 400, .04); text(c, label, x, 277, 13, '#acb6ac');
      x += 46 + Math.max(valueWidth, c.measureText(label).width);
    }
    return c.canvas;
  });
  return { still: researchTiming.still, draw(t, still) {
    const index = Math.floor(t / researchTiming.card) % cards.length;
    const blend = still ? 1 : cssEase((t % researchTiming.card) / researchTiming.fade);
    return paint([index, blend], () => {
      if (blend < 1 && t >= researchTiming.card) {
        ctx.globalAlpha = 1 - blend;
        ctx.drawImage(images[(index + cards.length - 1) % cards.length], 30, 80);
      }
      ctx.globalAlpha = blend; ctx.drawImage(images[index], 30, 80); ctx.globalAlpha = 1;
      for (let i = 0; i < cards.length; i++) {
        ctx.beginPath(); ctx.arc(733.5 - (cards.length - 1 - i) * 17, 403.5, 3.9, 0, Math.PI * 2);
        ctx.strokeStyle = i === index ? '#e0b982' : '#8e9a90'; ctx.lineWidth = 1.2; ctx.stroke();
        if (i === index) { ctx.fillStyle = '#e0b982'; ctx.fill(); }
      }
    });
  } };
}
