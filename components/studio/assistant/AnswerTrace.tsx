import { useId, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { askRecord } from '@/lib/assistant/ask-record'
import { hitKey, type RunState } from '@/lib/assistant/run-state'
import { publishedKnowledge } from '@/lib/knowledge/catalog'
import styles from './answer-trace.module.css'

const sourceCount = publishedKnowledge.filter(record => record.publication === 'published').length
const recordDate = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'long', timeZone: 'UTC',
}).format(new Date(askRecord.date))
const quoteRecord = askRecord.quotesExact === askRecord.quotes
  ? `All ${askRecord.quotes} quotes exact.`
  : `${askRecord.quotesExact} of ${askRecord.quotes} quotes exact.`

export function useAnswerTrace(run: RunState, enabled: boolean) {
  const [openFor, setOpenFor] = useState<string | null>(null)
  if (
    !enabled || run.answer?.mode !== 'generated' || !run.runId ||
    run.phase !== 'done' || run.completion !== 'complete' || run.cursor !== 'sealed' ||
    run.retrievalMs === undefined || run.totalMs === undefined
  ) return null
  const open = openFor === run.runId
  return {
    hits: run.hits,
    citations: run.answer.citations,
    retrievalMs: run.retrievalMs,
    writingMs: run.totalMs - run.retrievalMs,
    open,
    onToggle: () => setOpenFor(open ? null : run.runId),
  }
}

type TraceProps = NonNullable<ReturnType<typeof useAnswerTrace>> & {
  scrollArea: RefObject<HTMLDivElement | null>
}

export default function AnswerTrace({ hits, citations, retrievalMs, writingMs, open, onToggle, scrollArea }: TraceProps) {
  const id = useId()
  const button = useRef<HTMLButtonElement>(null)
  const disclosure = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const link = button.current
    const block = disclosure.current
    const area = scrollArea.current
    if (!open || !link || !block || !area) return
    // A short trace still needs enough room below the link to scroll it into place.
    const inset = Math.ceil(link.getBoundingClientRect().top - block.getBoundingClientRect().top)
    const fit = () => {
      block.style.minHeight = `${Math.max(0, area.clientHeight + inset - 12)}px`
    }
    fit()
    area.scrollTop += link.getBoundingClientRect().top - area.getBoundingClientRect().top - 12
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(fit) : null
    observer?.observe(area)
    return () => {
      observer?.disconnect()
      block.style.removeProperty('min-height')
    }
  }, [open, scrollArea])

  const cited = new Set(citations.map(hitKey))
  const searchTime = retrievalMs < 1 ? 'under 1 ms' : `${Math.round(retrievalMs)} ms`
  const writingTime = writingMs < 10 ? 'under 0.01 s' : `${(writingMs / 1000).toFixed(2)} s`
  return (
    <div ref={disclosure}>
      <button type="button" ref={button} className={styles.toggle} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        <span>How this answer was made</span>
        <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M5.5 3.5 10 8l-4.5 4.5" /></svg>
      </button>
      <div id={id} className={styles.trace} hidden={!open}>
        {open && <>
          <ol className={styles.steps} role="list">
            <li>
              <div>
                <p><strong>Searched the {sourceCount} published sources.</strong>{' '}
                  Found {hits.length} {hits.length === 1 ? 'passage' : 'passages'} in {searchTime}, ranked by how closely they match the question:</p>
                <ul className={styles.rows} role="list" aria-label="Ranked passages">
                  {hits.map(({ key, rank, hit }) => {
                    const number = String(rank).padStart(2, '0')
                    const score = hit.score.toFixed(2)
                    const isCited = cited.has(key)
                    return (
                      <li key={key} data-cited={isCited}
                        aria-label={`Passage ${number}: ${hit.heading}, relevance ${score}, ${isCited ? 'cited' : 'uncited'}`}>
                        <span className={styles.number}>{number}</span>
                        <span className={styles.heading} title={hit.heading}>{hit.heading}</span>
                        <span className={styles.score}>{score}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </li>
            <li><p><strong>Given only those passages.</strong> An AI model wrote the answer from them in {writingTime}.</p></li>
            <li><p><strong>Checked every quote.</strong>{' '}
              {citations.length === 1 ? 'The quote is word for word from the passage it cites.' :
                `All ${citations.length} quotes are word for word from the passage they cite.`}{' '}
              Open a numbered passage to see its quote marked.</p></li>
          </ol>
          <p className={styles.record}>
            <strong>Ask’s record.</strong>{' '}
            {`${askRecord.questions} test questions on ${recordDate}: ${askRecord.answered} answered, ` +
              `${askRecord.declinedBeforeModel} declined before any model call, ${askRecord.failedChecks || 'none'} failed the checks. ` +
              quoteRecord}
          </p>
        </>}
      </div>
    </div>
  )
}
