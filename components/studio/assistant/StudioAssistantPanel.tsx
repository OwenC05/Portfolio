'use client'

import {
  Component,
  useId,
  useLayoutEffect,
  useRef,
  type FormEvent,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react'
import type {
  AssistantActions,
  HitKey,
  HitView,
  Phase,
  PresentationSnapshot,
  RunState,
} from '@/lib/assistant/run-state'
import type { AnchorChannel } from '@/lib/studio-anchors'
import { studioProfile } from '@/lib/studio-content'
import { COMPACT_QUERY } from '@/lib/studio-layout'
import AnswerTrace, { useAnswerTrace } from './AnswerTrace'
import { cardLabels, cardName } from './card-labels'
import { createHoloStage, type HoloStage, type StageState } from './holo/stage'
import styles from './assistant.module.css'

export interface StudioAssistantPanelProps {
  /** The one current snapshot root also hands to the scene. */
  snapshot: PresentationSnapshot
  generationEnabled?: boolean
  /** The four actions of root's single mounted run. */
  actions: AssistantActions
  /** Root owns the draft so it survives closing and reopening Ask. */
  draft: string
  setDraft: (value: string) => void
  /** Id for the heading; root passes the same id to StudioShell's dialogTitleId. */
  headingId: string
  /** Root focuses this field when Ask opens. */
  inputRef?: RefObject<HTMLTextAreaElement | null>
  /** Root's close action, for the window's Close button. */
  onClose?: () => void
  /** The channel the scene publishes the robot's screen anchors to. */
  anchors?: AnchorChannel | null
  /** The scene host those anchors are measured in. */
  sceneHostRef?: RefObject<HTMLElement | null>
  reducedMotion?: boolean
  /** False while the room is loading or unavailable: windows use the fixed layout. */
  sceneReady?: boolean
}

export const ASSISTANT_DRAFT_LIMIT = 600

const BUSY: readonly Phase[] = [
  'requesting',
  'retrieving',
  'retrieved',
  'generating',
  'answered',
]
const EXAMPLES = [
  'What has Owen worked on at LexisNexis?',
  'How was TypeForge evaluated?',
  'What does Owen do outside work?',
] as const
const MODE_LABEL = {
  generated: 'generated',
  sources: 'sources only',
  abstained: 'not supported',
} as const
const SEARCH_COPY = {
  title: 'Ask · source search',
  intro: 'This searches Owen’s published portfolio sources and shows the matching passages beside the robot. It does not write an answer.',
  hint: 'Source search only · no generated answers',
  send: 'Search sources',
}
const WRITTEN_COPY = {
  title: 'Ask · sourced answers',
  intro: 'This searches Owen’s published portfolio sources. An AI model then writes a short answer from the matching passages, which appear beside the robot. Your question is sent to that model.',
  hint: 'Written by an AI model · from sources only',
  send: 'Ask',
  generating: 'Writing an answer…',
  from: 'From',
  quoted: ', quoted in the answer',
  note: 'Check each claim against the numbered passages.',
  unavailable: 'A written answer is not available right now.',
  declined: 'No answer in these sources',
  declinedNote: 'These passages do not establish an answer, so the assistant will not guess.',
}
const SOURCES_NOTE =
  'These are matching published passages. They do not confirm a premise in your question; check what each source establishes.'
const NO_MATCH_NOTE =
  'Owen’s portfolio sources don’t support an answer to this, so the assistant won’t guess.'

const MAILTO = 'mailto:'
const contactLink = studioProfile.links.find(
  (link) => link.href.slice(0, MAILTO.length) === MAILTO
)

const fmtMs = (n?: number) =>
  n === undefined
    ? ''
    : n < 1000
      ? `${Math.round(n)} ms`
      : `${(n / 1000).toFixed(1)} s`
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
const pad = (n: number) => String(n).padStart(2, '0')

/**
 * The status region announces the phase. Answer text has its own live region.
 * Idle has nothing to announce, and errors use the alert instead.
 */
export function statusLines(run: RunState, generationEnabled = false): { main: string; meta: string } {
  const count = run.hits.length
  if (generationEnabled && run.answer?.mode === 'generated') {
    return { main: `Written answer from ${run.answer.citations.length} of ${count} passages.`, meta: '' }
  }
  switch (run.phase) {
    case 'idle':
      // The intro already says what Ask does; nothing to announce yet.
      return { main: '', meta: '' }
    case 'requesting':
      return { main: 'Searching…', meta: 'Sending your question.' }
    case 'retrieving':
      return {
        main: 'Searching…',
        meta: 'Looking through Owen’s published portfolio sources.',
      }
    case 'retrieved':
    case 'generating':
    case 'answered': {
      const timing =
        run.retrievalMs === undefined ? '' : ` in ${fmtMs(run.retrievalMs)}`
      const detail = generationEnabled && run.phase === 'generating'
        ? WRITTEN_COPY.generating
        : 'Waiting for the response to finish.'
      return {
        main: count ? `Found ${plural(count, 'matching source')}` : 'Searching…',
        meta: `Retrieved ${plural(count, 'passage')}${timing}. ${detail}`,
      }
    }
    case 'done': {
      const head =
        run.totalMs === undefined
          ? 'Response received'
          : `Finished in ${fmtMs(run.totalMs)}`
      const declined = generationEnabled && count > 0 && run.answer?.mode === 'abstained'
      const label = declined ? 'no answer' : run.answer && MODE_LABEL[run.answer.mode]
      const mode = label ? ` · ${label}` : ''
      return {
        main: declined
          ? WRITTEN_COPY.declined
          : run.answer?.mode === 'abstained' || !count
            ? 'No matching sources'
            : `Found ${plural(count, 'matching source')}`,
        meta: `${head}${mode}.${run.notice ? ` ${run.notice}` : ''}`,
      }
    }
    case 'cancelled':
      return { main: 'Cancelled.', meta: 'Your question is still in the box.' }
    case 'error':
      return { main: '', meta: '' }
  }
}

/** If the hologram layer fails, sources stay reachable as plain links. */
class HoloBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children
  }
}

/** Keeps the imperative stage controller in step with each React commit. */
function useHoloStage(
  stageRef: RefObject<HTMLDivElement | null>,
  anchors: AnchorChannel | null,
  sceneHostRef: RefObject<HTMLElement | null> | undefined,
  state: StageState
) {
  const controller = useRef<HoloStage | null>(null)
  useLayoutEffect(() => {
    const stage = stageRef.current
    if (
      !stage ||
      typeof window === 'undefined' ||
      typeof window.requestAnimationFrame !== 'function'
    )
      return
    let created: HoloStage
    try {
      created = createHoloStage({
        stage,
        channel: anchors,
        host: () => sceneHostRef?.current ?? null,
      })
    } catch (error) {
      // The windows keep their static CSS layout.
      queueMicrotask(() => {
        throw error
      })
      return
    }
    controller.current = created
    return () => {
      controller.current = null
      created.dispose()
    }
  }, [stageRef, anchors, sceneHostRef])
  // Every commit, so new cards are placed before they are painted.
  useLayoutEffect(() => {
    controller.current?.update(state)
  })
}

/**
 * Controlled view of root's one assistant run, shown as glass windows over the
 * room: a chat window, up to four source cards and the selected passage. It
 * owns no request, timer or store: every result on screen is read from
 * `snapshot`, and every change goes through `actions`.
 */
export default function StudioAssistantPanel({
  snapshot,
  generationEnabled = false,
  actions,
  draft,
  setDraft,
  headingId,
  inputRef,
  onClose,
  anchors = null,
  sceneHostRef,
  reducedMotion = true,
  sceneReady = false,
}: StudioAssistantPanelProps) {
  const uid = useId()
  const stageRef = useRef<HTMLDivElement>(null)
  const ownField = useRef<HTMLTextAreaElement>(null)
  const field = inputRef ?? ownField
  // True while Cancel has focus, so focus can move to the field when Cancel
  // disappears at the end of a search.
  const cancelFocused = useRef(false)
  const { run, result } = snapshot
  const copy = generationEnabled ? WRITTEN_COPY : SEARCH_COPY
  const written = generationEnabled && run.answer?.mode === 'generated' ? run.answer : undefined
  const trace = useAnswerTrace(run, generationEnabled)
  const chatBody = useRef<HTMLDivElement>(null)
  const declined = generationEnabled && run.answer?.mode === 'abstained' && run.hits.length > 0
  const citations = written?.citations.flatMap((citation) => {
    const view = run.hits.find(({ hit }) => hit.chunkId === citation.chunkId && hit.sourceId === citation.sourceId)
    return view ? [{ view, quote: citation.quote }] : []
  }).sort((a, b) => a.view.rank - b.view.rank)
  const answerRef = useRef<HTMLDivElement>(null)
  const passageRef = useRef<HTMLParagraphElement>(null)
  const selected = run.selectedKey
  const busy = BUSY.indexOf(run.phase) !== -1
  const canSubmit = draft.trim().length > 0
  const failed = run.phase === 'error'
  const searching = busy && run.hits.length === 0
  const total = run.hits.length
  const cardId = (rank: number) => `${uid}-card-${rank}`
  const passageId = (rank: number) => `${uid}-passage-${rank}`
  const fieldId = `${uid}-question`
  const hintId = `${uid}-hint`

  useHoloStage(stageRef, anchors, sceneHostRef, {
    runId: run.runId,
    items: run.hits.map((view) => ({ key: view.key, rank: view.rank })),
    selectedKey: selected,
    generationEnabled,
    writtenAnswer: !!written,
    traceOpen: trace?.open,
    reducedMotion,
    sceneReady,
  })

  useLayoutEffect(() => {
    if (busy || !cancelFocused.current) return
    cancelFocused.current = false
    field.current?.focus({ preventScroll: true })
  }, [busy, field])

  useLayoutEffect(() => {
    const region = answerRef.current
    const body = region?.parentElement
    if (!written || !region || !body) return
    const line = region.querySelector('p')
    if (line && typeof window !== 'undefined' && window.matchMedia?.(COMPACT_QUERY).matches) {
      // A short answer also needs enough space below it to scroll the question away.
      region.style.setProperty('--answer-body-height', `${body.clientHeight}px`)
      body.scrollTop += line.getBoundingClientRect().top - body.getBoundingClientRect().top - 10
      return () => { region.style.removeProperty('--answer-body-height') }
    }
    if (body.scrollHeight <= body.clientHeight) return
    const top = region.getBoundingClientRect().top
    const bounds = body.getBoundingClientRect()
    const lineHeight = line ? parseFloat(getComputedStyle(line).lineHeight) : 0
    if (top < bounds.top) body.scrollTop += top - bounds.top
    else if (top + lineHeight > bounds.bottom)
      body.scrollTop += Math.ceil(top + lineHeight - bounds.bottom)
  }, [written])

  useLayoutEffect(() => {
    const text = passageRef.current
    const hit = run.hits.find(view => view.key === selected)?.hit
    if (!generationEnabled || !text || !hit) return
    let scrollable = false
    const update = () => {
      const overflow = text.scrollHeight > text.clientHeight
      if (overflow === scrollable) return
      scrollable = overflow
      if (!overflow) {
        text.removeAttribute('tabindex')
        text.removeAttribute('aria-label')
        text.removeAttribute('role')
        return
      }
      text.tabIndex = 0
      text.setAttribute('role', 'group')
      text.setAttribute('aria-label', hit.title)
      const line = text.querySelector('mark')?.getClientRects()[0]
      const bounds = text.getBoundingClientRect()
      if (line && line.bottom > bounds.bottom)
        text.scrollTop += line.top - bounds.top - parseFloat(getComputedStyle(text).lineHeight)
    }
    update()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(update)
    observer.observe(text)
    return () => observer.disconnect()
  }, [generationEnabled, selected, written, run.hits])

  const focusField = () => field.current?.focus({ preventScroll: true })
  const submit = (question: string) => {
    if (!question.trim()) return
    actions.submit(question)
    // The question moves into the conversation; the box is ready for the next.
    setDraft('')
  }
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    submit(draft)
  }
  const onFieldKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent?.isComposing) return
    // Shift+Enter keeps a new line; Enter and Ctrl/Cmd+Enter search.
    if (event.shiftKey && !(event.ctrlKey || event.metaKey)) return
    event.preventDefault()
    submit(draft)
  }
  const onCancel = () => {
    if (!busy) return
    actions.cancel()
    // "Your question is still in the box": put it back unless replaced.
    if (!draft.trim()) setDraft(run.question)
    cancelFocused.current = false
    focusField()
  }
  const onRetry = () => {
    if (!run.question.trim()) return
    actions.submit(run.question)
    focusField()
  }
  const onExample = (example: string) => {
    actions.submit(example)
    // The examples leave the page; keep focus on a control that stays.
    focusField()
  }
  const toggle = (key: HitKey) => {
    if (!run.runId) return
    actions.select(run.runId, selected === key ? null : key)
  }
  // Closes the open passage and returns focus to its card, which stays.
  const collapse = () => {
    if (!run.runId || selected === null) return
    let rank: number | null = null
    for (const view of run.hits) if (view.key === selected) rank = view.rank
    const card = rank === null ? null : document.getElementById(cardId(rank))
    if (
      card &&
      card.dataset.runId === run.runId &&
      card.dataset.hitKey === selected
    )
      card.focus({ preventScroll: true })
    actions.select(run.runId, null)
  }
  const onStageKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Escape closes an open passage first; the next Escape closes Ask.
    if (event.key !== 'Escape' || selected === null || event.defaultPrevented)
      return
    event.preventDefault()
    event.stopPropagation()
    collapse()
  }
  // Left and right arrows move focus along the current cards, wrapping at the
  // ends. They never select, expand or submit. Focus moves inside the key
  // event itself, so nothing is left pending for a later run to receive; the
  // target must still be this run's card for that hit.
  const onCardKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    key: HitKey
  ) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const count = run.hits.length
    let index = -1
    for (let i = 0; i < count; i++) if (run.hits[i].key === key) index = i
    if (!run.runId || index === -1) return
    event.preventDefault()
    const step = event.key === 'ArrowRight' ? 1 : -1
    const target = run.hits[(index + step + count) % count]
    if (target.key === key) return
    const card = document.getElementById(cardId(target.rank))
    if (
      !card ||
      card.dataset.runId !== run.runId ||
      card.dataset.hitKey !== target.key
    )
      return
    card.focus()
  }

  const showExamples = !busy && run.hits.length === 0 && !run.answer
  const status = statusLines(run, generationEnabled)
  const asked = run.question && run.phase !== 'idle' ? run.question : ''

  // Distinct lead lines within the set: repeated titles lead with their section.
  const labels = cardLabels(run.hits.map((view) => view.hit))

  const renderCard = (view: HitView, index: number) => {
    const open = view.key === selected
    const { hit } = view
    const { lead, sub } = labels[index]
    const quote = citations?.find((citation) => citation.view.key === view.key)?.quote
    const start = open && quote ? hit.text.indexOf(quote) : -1
    return (
      <li
        key={view.key}
        className={styles.card}
        data-holo-card=""
        data-rank={view.rank}
        data-run-id={run.runId ?? undefined}
        data-hit-key={view.key}
        data-expanded={open}
        data-cited={written ? !!quote : undefined}
        data-dimmed={selected !== null && !open}
      >
        <button
          id={cardId(view.rank)}
          type="button"
          className={styles.cardFace}
          data-run-id={run.runId ?? undefined}
          data-hit-key={view.key}
          aria-expanded={open}
          aria-controls={passageId(view.rank)}
          aria-label={`Source ${view.rank} of ${total}: ${cardName(hit)}${quote ? WRITTEN_COPY.quoted : ''}`}
          onClick={() => toggle(view.key)}
          onKeyDown={(event) => onCardKeyDown(event, view.key)}
        >
          <span className={styles.numeral} aria-hidden="true">
            {pad(view.rank)}
          </span>
          <span className={styles.cardTitle}>{lead}</span>
          {sub && <span className={styles.cardHeading}>{sub}</span>}
          {/* The whole passage stays in the document; a collapsed card clamps
              it to a short excerpt. */}
          <span className={styles.excerpt}>{hit.text}</span>
        </button>
        {written && !open && <div id={passageId(view.rank)} hidden />}
        {open && (
          <div
            id={passageId(view.rank)}
            className={styles.passage}
            role="region"
            aria-label={`Passage from source ${view.rank}: ${hit.title}`}
          >
            <p ref={passageRef} className={styles.passageText}>{quote && start >= 0 ? (
              <>{hit.text.slice(0, start)}<mark>{quote}</mark>{hit.text.slice(start + quote.length)}</>
            ) : hit.text}</p>
            <div className={styles.passageActions}>
              {/* An explicit name: the hidden suffix alone gets a stray
                  space before its colon in Chrome's computed name. */}
              <a
                className={styles.openSource}
                href={hit.href}
                aria-label={`Open source: ${hit.title}`}
              >
                Open source
                <span className={styles.srOnly}>: {hit.title}</span>
                <svg
                  className={styles.icon}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M7 17L17 7M9 7h8v8" />
                </svg>
              </a>
              <button type="button" className={styles.back} onClick={collapse}>
                <svg
                  className={styles.icon}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M15 6l-6 6 6 6" />
                </svg>
                Back to sources
              </button>
            </div>
          </div>
        )}
      </li>
    )
  }

  const plainSources = (
    <ul className={styles.plainSources} aria-label="Sources">
      {run.hits.map((view) => (
        <li key={view.key}>
          <a href={view.hit.href}>
            {pad(view.rank)} {view.hit.title}
          </a>
        </li>
      ))}
    </ul>
  )

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-assistant-result={result}
      data-passage-open={selected !== null}
      data-written-answer={written ? true : undefined}
      data-trace-open={trace?.open}
      onKeyDown={onStageKeyDown}
      onFocus={(event) => {
        const target = event.target as HTMLElement | null
        cancelFocused.current = !!target?.hasAttribute?.('data-holo-cancel')
      }}
    >
      <HoloBoundary fallback={null}>
        <svg className={styles.threads} aria-hidden="true" focusable="false">
          {[0, 1, 2, 3].map((i) => (
            <g key={i} data-holo-thread={i} data-state="off">
              <path
                data-part="glow"
                className={styles.threadGlow}
                pathLength={1}
              />
              <path
                data-part="core"
                className={styles.threadCore}
                pathLength={1}
              />
              <path
                data-part="flow"
                className={styles.threadFlow}
                pathLength={1}
              />
              <circle data-part="spark" className={styles.spark} r={2.6} />
            </g>
          ))}
        </svg>
      </HoloBoundary>

      <section className={styles.chat} data-holo-chat="">
        <header className={styles.chatBar}>
          <h2 id={headingId} className={styles.chatTitle} tabIndex={-1}>
            <span aria-hidden="true">{copy.title}</span>
            <span className={styles.srOnly}>Ask about Owen’s work</span>
          </h2>
          <button type="button" className={styles.close} onClick={onClose}>
            <svg
              className={styles.icon}
              viewBox="0 0 24 24"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
            </svg>
            <span className={styles.srOnly}>Close</span>
          </button>
        </header>

        <div className={styles.chatBody} ref={chatBody}>
          {!asked && (
            <p className={styles.intro}>
              {copy.intro}
            </p>
          )}

          {asked && (
            <p className={styles.bubble}>
              <span className={styles.srOnly}>You asked: </span>
              {asked}
            </p>
          )}

          <p
            className={written ? styles.srOnly : styles.status}
            role="status"
            aria-live="polite"
            data-searching={searching}
          >
            {status.main && (
              <span className={styles.statusMain}>{status.main}</span>
            )}
            {status.meta && ' '}
            {status.meta && (
              <span className={styles.statusMeta}>{status.meta}</span>
            )}
          </p>
          {generationEnabled && (
            <div className={styles.answerRegion} aria-live="polite" ref={answerRef}>
              {written && (
                <div className={styles.answerBlock}>
                  <div className={styles.answerText}>
                    {written.text.split(/\r?\n(?:[^\S\r\n]*\r?\n)+/).map((paragraph, index) => (
                      <p key={index}>{paragraph}</p>
                    ))}
                  </div>
                  <div className={styles.citeRow}>
                    <span className={styles.label}>{WRITTEN_COPY.from} {citations?.length} of {run.hits.length} passages</span>
                    {citations?.map(({ view }) => (
                      <button
                        key={view.key}
                        className={styles.cite}
                        type="button"
                        aria-expanded={selected === view.key}
                        aria-controls={passageId(view.rank)}
                        aria-label={`Source ${view.rank}: ${cardName(view.hit)}`}
                        onClick={() => toggle(view.key)}
                      >
                        <span>{pad(view.rank)}</span>
                      </button>
                    ))}
                  </div>
                  <p className={styles.note}>{WRITTEN_COPY.note}</p>
                  {trace && <AnswerTrace {...trace} scrollArea={chatBody} />}
                </div>
              )}
            </div>
          )}
          {busy && !written && (
            <span className={styles.progress} aria-hidden="true">
              <span className={styles.progressBeam} />
            </span>
          )}

          {failed && (
            <div className={styles.error} role="alert">
              <p className={styles.errorText}>
                {run.notice ?? 'Something went wrong. Please try again.'}
              </p>
              <p className={styles.errorNote}>
                Nothing is shown from the earlier search.
              </p>
              <button
                type="button"
                className={styles.retry}
                aria-disabled={!run.question.trim()}
                onClick={onRetry}
              >
                Try again
              </button>
            </div>
          )}

          {result === 'no-match' && (
            <p className={styles.note}>{declined ? WRITTEN_COPY.declinedNote : NO_MATCH_NOTE}</p>
          )}
          {result === 'sources' && !written && (
            <p className={styles.note}>{generationEnabled && `${WRITTEN_COPY.unavailable} `}{SOURCES_NOTE}</p>
          )}

          {!written && (result === 'sources' || result === 'no-match') && contactLink && (
            <p className={styles.contact}>
              For anything not covered here,{' '}
              <a href={contactLink.href}>
                email Owen at {contactLink.href.slice(MAILTO.length)}
              </a>
              .
            </p>
          )}

          {showExamples && (
            <div className={styles.examples}>
              <p id={`${uid}-examples`} className={styles.label}>
                Try asking
              </p>
              <ul aria-labelledby={`${uid}-examples`}>
                {EXAMPLES.map((example) => (
                  <li key={example}>
                    <button
                      type="button"
                      className={styles.example}
                      onClick={() => onExample(example)}
                    >
                      {example}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <form className={styles.composer} onSubmit={onSubmit} noValidate>
          <label className={styles.srOnly} htmlFor={fieldId}>
            Your question
          </label>
          <div className={styles.inputRow}>
            <textarea
              ref={field}
              id={fieldId}
              className={styles.question}
              value={draft}
              onChange={(event) =>
                setDraft(event.target.value.slice(0, ASSISTANT_DRAFT_LIMIT))
              }
              onKeyDown={onFieldKeyDown}
              rows={1}
              maxLength={ASSISTANT_DRAFT_LIMIT}
              enterKeyHint="search"
              placeholder={
                asked
                  ? 'Ask another question…'
                  : 'Ask a question…'
              }
              aria-describedby={hintId}
            />
            {busy && (
              <button
                type="button"
                className={styles.cancel}
                data-holo-cancel=""
                onClick={onCancel}
              >
                Cancel
              </button>
            )}
            {/* Never disabled or removed, so focus cannot fall out of Ask;
                aria-disabled is enforced in the handlers. */}
            <button
              type="submit"
              className={styles.send}
              aria-disabled={!canSubmit}
            >
              <svg
                className={styles.icon}
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M5 12h13M12.5 6l6 6-6 6" />
              </svg>
              <span className={styles.srOnly}>{copy.send}</span>
            </button>
          </div>
          <p id={hintId} className={styles.hint}>
            {copy.hint} · {draft.length}/
            {ASSISTANT_DRAFT_LIMIT}
          </p>
        </form>
      </section>

      {run.hits.length > 0 && (
        <HoloBoundary key={run.runId ?? 'none'} fallback={plainSources}>
          <ul className={styles.cards} aria-label="Sources">
            {run.hits.map(renderCard)}
          </ul>
        </HoloBoundary>
      )}
    </div>
  )
}
