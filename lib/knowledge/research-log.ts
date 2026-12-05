export interface ResearchLine {
  readonly date: `${number}-${number}-${number}`
  readonly text: string
}

// Owner-supplied entries, newest first. Keep the owner's order within a day.
export const researchLog: readonly ResearchLine[] = [
  {
    date: '2026-12-01',
    text: 'Research question accepted. First a HotpotQA baseline, then the paraphrases.',
  },
  {
    date: '2026-11-12',
    text: 'Qwen running on a university GPU, answering 20 test questions with and without retrieval.',
  },
  {
    date: '2026-11-05',
    text: 'Chose my topic: what paraphrases of one source do to a RAG system’s evidence and answers.',
  },
]
