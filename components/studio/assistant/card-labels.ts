/**
 * The visible lines of each source card. Presentation only: retrieval, ranking and the
 * eval are untouched.
 *
 * Several hits often come from one project, so their titles repeat. Cards whose title repeats
 * within the set lead with their section label instead and keep the project title as the
 * smaller line, so every card's lead line differs from the others' on every layout (the phone
 * and short-window cards may show the lead line alone). A lead that still repeats (two
 * passages from one section, or a repeated title with no section) is numbered.
 */
export interface CardLabel {
  /** The prominent line. Distinct within the set. */
  readonly lead: string
  /** The smaller line: the section, or the project title when the lead is the section. */
  readonly sub: string
}

export interface LabelledHit {
  readonly title: string
  readonly heading?: string | null
}

/** The section label worth showing: present and not just the title again. */
export function sectionOf(hit: LabelledHit): string {
  const heading = hit.heading?.trim() ?? ''
  return heading && heading !== hit.title ? heading : ''
}

/** The accessible name's text: the full title plus the section, whatever the card shows. */
export function cardName(hit: LabelledHit): string {
  const section = sectionOf(hit)
  return section ? `${hit.title}, ${section}` : hit.title
}

export function cardLabels(hits: readonly LabelledHit[]): CardLabel[] {
  const titles = new Map<string, number>()
  for (const hit of hits) titles.set(hit.title, (titles.get(hit.title) ?? 0) + 1)
  const labels = hits.map((hit): CardLabel => {
    const section = sectionOf(hit)
    return (titles.get(hit.title) ?? 0) > 1 && section
      ? { lead: section, sub: hit.title }
      : { lead: hit.title, sub: section }
  })
  const leads = new Map<string, number>()
  for (const label of labels) leads.set(label.lead, (leads.get(label.lead) ?? 0) + 1)
  const seen = new Map<string, number>()
  return labels.map((label) => {
    if ((leads.get(label.lead) ?? 0) < 2) return label
    const n = (seen.get(label.lead) ?? 0) + 1
    seen.set(label.lead, n)
    return { ...label, lead: `${label.lead} (${n})` }
  })
}
