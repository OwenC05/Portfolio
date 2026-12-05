import { findPublishedKnowledge } from '@/lib/knowledge/catalog';
import { researchLog, type ResearchLine } from '@/lib/knowledge/research-log';
import type { ScreenId } from '../types';

export type BlueprintRow = readonly [label: string, value: string];

export function researchRows(lines: readonly ResearchLine[], publishedDate: string): BlueprintRow[] {
  const latest = lines.reduce((date, entry) => entry.date > date ? entry.date : date, '');
  const date = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    .format(new Date((latest || publishedDate) + 'T00:00:00Z'));
  return [
    ['STATUS', 'Research in progress'],
    ['SOURCE', 'Owner-reported, updated ' + date],
  ];
}

export const blueprintRows: Record<ScreenId, readonly BlueprintRow[]> = {
  studio: researchRows(researchLog, findPublishedKnowledge('dissertation')!.updatedAt),
  dissertation: [
    ['STATUS', 'Preparatory benchmark completed'],
    ['SCALE', '20 questions, 40 primary outputs, a university GPU'],
    ['EVIDENCE', 'Owner-reported; materials not published'],
  ],
  copilot: [
    ['STATUS', findPublishedKnowledge('copilot')!.status],
    ['EVIDENCE', 'Public repository'], ['TESTS', 'Synthetic workflow tests'], ['OPEN', 'Recovery and quality to qualify'],
  ],
  typeforge: [
    ['STATUS', findPublishedKnowledge('typeforge')!.status],
    ['EVIDENCE', 'Public repo, pinned benchmark'], ['MEASURES', 'Transition-timing prediction'], ['OPEN', 'Effect on speed or learning'],
  ],
};
