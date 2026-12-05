import Link from 'next/link'
import { Fragment } from 'react'
import { findPublishedKnowledge } from '@/lib/knowledge/catalog'
import { researchLog } from '@/lib/knowledge/research-log'
import papers from '@/lib/research/papers.json'
import content from '../work/content.module.css'
import ReadingNote from './ReadingNote'
import { BudgetFigure, PracticeCharts } from './ResearchFigures'
import styles from './research.module.css'

const openingSentence = 'A retrieval system can hand a language model only so much text.'
export const metadata = {
  title: 'Research | Owen Cheung',
  description: openingSentence,
}

const phases = [
  ['Dec to Feb', 'Stage 1: build and run the baseline, then write it up.'],
  ['Feb 2027', 'Progress demonstration.'],
  ['Feb to Mar', 'Stage 2: the copies and their control.'],
  ['April', 'Analysis and writing.'],
  ['30 Apr 2027', 'Dissertation hand-in.'],
]

const dates = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
})

function DateLabel({ date }: { date: string }) {
  return <time dateTime={date}>{dates.format(new Date(date + 'T00:00:00Z'))}</time>
}

function Progress() {
  return (
    <ol className={styles.timeline}>
      {[...researchLog].reverse().map(({ date, text }) => (
        <li key={date + text} className={styles.done}>
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.when}><DateLabel date={date} /></span>
          <span className={styles.what}>{text}</span>
        </li>
      ))}
      <li className={styles.nextLabel}><span /><span className={styles.when}>Next</span></li>
      {phases.map(([when, what]) => (
        <li key={when}>
          <span className={styles.dot} aria-hidden="true" />
          <span className={styles.when}>{when}</span><span className={styles.what}>{what}</span>
        </li>
      ))}
    </ol>
  )
}

const scoringSections = new Set([
  'dissertation-scope', 'dissertation-method', 'dissertation-observations', 'dissertation-limits',
])

function PracticeScoring() {
  const record = findPublishedKnowledge('dissertation')!
  return (
    <details className={styles.scoring}>
      <summary>How the practice run was scored</summary>
      <div className={styles.scored}>
        {record.sections.filter(section => scoringSections.has(section.id)).map(section => (
          <Fragment key={section.id}>
            <h3 id={section.id}>{section.heading}</h3>
            <p>{section.text}</p>
          </Fragment>
        ))}
      </div>
    </details>
  )
}

function ReadingList() {
  const themes = Array.from(new Set(papers.map(paper => paper.theme)))
  return (
    <div className={styles.themes}>
      {themes.map(theme => (
        <div className={styles.theme} key={theme}>
          <h3>{theme}</h3>
          <ul className={styles.refs}>
            {papers.filter(paper => paper.theme === theme).map(paper => (
              <li key={paper.key}>
                <strong>{paper.authors}</strong> ({paper.year}) <a href={paper.url}>{paper.title}</a>.{' '}
                <span className={styles.venue}>{paper.venue}</span>.
                {paper.note && <ReadingNote note={paper.note} />}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export default function ResearchPage() {
  const latest = researchLog[0]
  return (
    <main className={`${content.page} ${styles.page}`}>
      <div className={content.inner}>
        <nav className={content.nav} aria-label="Portfolio">
          <Link href="/">Home</Link>
          <Link href="/work">Work &amp; background</Link>
          <Link href="/writing">Writing</Link>
          <Link href="/ask">Ask the portfolio</Link>
        </nav>
        <p className={content.eyebrow}>Owen Cheung / Research</p>
        <h1 className={`${content.title} ${styles.title}`}>Paraphrased documents in retrieval-augmented generation</h1>
        <p className={`${content.intro} ${styles.intro}`}>
          {openingSentence} My dissertation tests what reworded copies of one source do to that space, and to the answers that come out of it.
        </p>
        <p className={`${content.meta} ${styles.meta}`}>
          <span>Final-year dissertation, University of Bath ·</span>{' '}
          <span>In progress{latest && ' ·'}</span>{' '}
          {latest && <span>Updated <DateLabel date={latest.date} /></span>}
        </p>

        <section className={styles.section} id="dissertation-question">
          <h2>The question</h2>
          <blockquote className={styles.question}>
            Under a fixed retrieved-evidence token budget, how does increasing the number of paraphrased documents from a parent source affect the performance of a RAG system?
            <cite>Research question</cite>
          </blockquote>
          <p>Some questions need two paragraphs. To say where a film’s director was born, a system needs the film’s credits and the director’s biography. If the collection also holds reworded copies of the credits, they can rank highly enough to take the space the biography needed.</p>
          <p>The hypothesis is that as copies are added, fewer questions get both paragraphs to the model than when the same number of unrelated paragraphs is added. Whether the answers get worse as well is left open.</p>
          <BudgetFigure />
        </section>

        <section className={styles.section} id="dissertation-plan">
          <h2>How it will be tested</h2>
          <div className={styles.stages}>
            <div className={styles.stage}>
              <p className={styles.label}>Stage 1 · December to February</p>
              <h3>A baseline</h3>
              <p>A random sample of HotpotQA’s 7,405 development questions, each needing two Wikipedia paragraphs. Qwen2.5-1.5B-Instruct answers under a fixed token budget, and again with no retrieval at all. This stage is written up before any copies are added.</p>
            </div>
            <div className={styles.stage}>
              <p className={styles.label}>Stage 2 · February to March</p>
              <h3>Adding copies</h3>
              <p>Rewordings of one of each question’s two paragraphs, each checked to keep the same facts, join the collection: first two copies, then five. A control adds the same number of unrelated paragraphs instead.</p>
            </div>
          </div>
          <p className={`${styles.label} ${styles.measuresLabel}`} id="measures-label">What gets measured</p>
          <ul className={styles.measures} aria-labelledby="measures-label">
            <li>Exact match and F1 on the answers</li>
            <li>Whether both paragraphs reached the model</li>
            <li>Each question compared with itself across versions, with 95% intervals</li>
          </ul>
        </section>

        <section className={styles.section} id="dissertation-progress">
          <h2>Progress</h2>
          <Progress />
        </section>

        <section className={styles.section} id="dissertation-practice">
          <h2>The practice run, November 2026</h2>
          <span className={styles.tag}>Practice set</span>
          <p>To test the setup, I compared one model with and without retrieval: 20 made-up questions about a fictional company, TF-IDF retrieval and Qwen2.5-1.5B on one university GPU. It is a practice set, not a result of the dissertation.</p>
          <PracticeCharts />
          <PracticeScoring />
        </section>

        <section className={styles.section} id="dissertation-reading">
          <h2>The papers it builds on</h2>
          <p className={styles.readingIntro}>I read each paper with the same questions: what is it asking, how did the authors test it, and what does the evidence support? Each note ends with what the paper means for my study, usually as a question I could test. Sixteen of the papers below have my notes, written as I read them.</p>
          <ReadingList />
        </section>
        <footer className={`${content.footer} ${styles.footer}`}>
          <Link href="/ask">Ask the portfolio about this research</Link>
          <Link href="/">Back to the studio</Link>
        </footer>
      </div>
    </main>
  )
}
