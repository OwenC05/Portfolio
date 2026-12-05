import styles from './research.module.css'

const labels = {
  credits: 'Film credits', bio: 'Director’s biography', copy: 'Copy',
  match: 'Other match', other: 'Other', unrelated: 'Unrelated',
}
type Passage = keyof typeof labels
const original: Passage[] = ['credits', 'bio', 'match', 'match']
const predictions: {
  name: string
  result: string
  inside: Passage[]
  outside: Passage[]
}[] = [
  {
    name: 'The original collection', result: 'Both paragraphs reach the model',
    inside: original, outside: ['other', 'other', 'other'],
  },
  {
    name: 'With three reworded copies of the credits', result: 'The biography is pushed out',
    inside: ['credits', 'copy', 'copy', 'copy'], outside: ['bio', 'other', 'other'],
  },
  {
    name: 'With three unrelated paragraphs, the control', result: 'Both still reach the model',
    inside: original, outside: ['unrelated', 'unrelated', 'unrelated'],
  },
]

function passages(items: Passage[], outside = false) {
  return items.map((passage, index) => (
    <span
      key={index}
      className={[styles.block, styles[passage === 'match' ? 'other' : passage], outside && styles.out].filter(Boolean).join(' ')}
    >
      {labels[passage]}
    </span>
  ))
}

export function BudgetFigure() {
  return (
    <figure className={styles.figure} aria-labelledby="budget-title" aria-describedby="budget-prediction budget-caption">
      <p className={styles.label} id="budget-title">What the hypothesis predicts</p>
      <span className="sr-only" id="budget-prediction">
        Both the film credits and the director’s biography fit the budget. Three reworded
        copies of the credits push the biography out. With three unrelated paragraphs added,
        both still reach the model.
      </span>
      <div className={styles.lanes} aria-hidden="true">
        <div className={styles.budgetLabel}>
          <span>Reaches the model, up to the token budget</span><span /><span>Left out</span>
        </div>
        {predictions.map(({ name, result, inside, outside }) => (
          <div className={styles.strip} key={name}>
            <div className={styles.stripHead}>
              <span className={styles.stripName}>{name}</span>
              <span className={outside.includes('bio') ? `${styles.stripResult} ${styles.lost}` : styles.stripResult}>
                {result}
              </span>
            </div>
            <div className={styles.lane}>
              {passages(inside)}
              <span className={styles.edge} /><span className={styles.outLabel}>Left out</span>
              <span className={styles.past}>{passages(outside, true)}</span>
            </div>
          </div>
        ))}
      </div>
      <figcaption className={styles.caption} id="budget-caption">
        An illustration of the prediction, not a result. Passages fill the budget in the order the retriever ranks them; anything past the line never reaches the model.
      </figcaption>
    </figure>
  )
}

function ChartRow({ label, pattern, marks }: { label: string; pattern: string; marks: 'dots' | 'ticks' }) {
  const values = Array.from(pattern)
  return (
    <div className={styles.row}>
      <span className={styles.label}>{label}</span>
      <span className={styles[marks]} aria-hidden="true">
        {values.map((mark, i) => <i key={i} className={mark === '1' ? styles.y : undefined} />)}
      </span>
      <b>{values.filter(mark => mark === '1').length} of {values.length}</b>
    </div>
  )
}

export function PracticeCharts() {
  return (
    <div className={styles.charts}>
      <figure className={styles.chart}>
        <h3>Answers that had every fact they needed</h3>
        <ChartRow label="With retrieval" marks="dots" pattern="1111110011100011" />
        <ChartRow label="Without" marks="dots" pattern="0000000000000010" />
        <figcaption className={styles.caption}>One dot per answerable question, in the same order in both rows. Four more questions had no answer in the documents.</figcaption>
      </figure>
      <figure className={styles.chart}>
        <h3>Citations that supported their claim</h3>
        <ChartRow label="With retrieval" marks="ticks" pattern={'1'.repeat(8) + '0'.repeat(35)} />
        <figcaption className={styles.caption}>All 43 pointed to passages the model had been given. Most did not back the sentence they were attached to: finding evidence and supporting an answer are separate problems.</figcaption>
      </figure>
    </div>
  )
}
