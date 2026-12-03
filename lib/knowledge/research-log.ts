export interface ResearchLine {
  readonly date: `${number}-${number}-${number}`
  readonly text: string
}

// Owner-supplied entries, newest first. Keep the owner's order within a day.
export const researchLog: readonly ResearchLine[] = []
