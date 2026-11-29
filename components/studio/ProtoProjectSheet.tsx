// SCRATCH PROTOTYPE (direction round 3): three directions for the project sheet, all drawn
// from the same content. Not production code: no tests, URL-driven.
//   ?sheet=rail|screen|page|current   which direction opens (default rail)
//   ?switcher=0                        hides the prototype's own switcher, for stills
// rail    Beside the screen: a reading rail; the room stays lit and the camera holds the monitor.
// screen  On the screen: the monitor comes forward as a wide two-pane panel.
// page    Case study page: a full page in the site's paper, with a contents list.
import { useEffect, useRef, type CSSProperties } from 'react'
import {
  projectAnchor,
  type ProjectId,
  type StudioProject,
} from '@/lib/studio-contract'
import c from '@/app/studio/proto-sheet.module.css'

export type SheetVariant = 'rail' | 'screen' | 'page' | 'current'

export const SHEET_VARIANTS: ReadonlyArray<{ id: SheetVariant; label: string }> = [
  { id: 'rail', label: 'Beside the screen' },
  { id: 'screen', label: 'On the screen' },
  { id: 'page', label: 'Case study page' },
  { id: 'current', label: 'Today’s sheet' },
]

export function isSheetVariant(value: string | null): value is SheetVariant {
  return SHEET_VARIANTS.some((variant) => variant.id === value)
}

/**
 * One flow per project, restating what the project's own text already says. A step's `at` is its
 * slot, so the plain path lines up with the retrieval path and visibly skips two of its steps.
 */
interface Flow {
  title: string
  slots: number
  lanes: ReadonlyArray<{
    name?: string
    steps: ReadonlyArray<{ at: number; label: string; note?: string; key?: boolean }>
  }>
  /** A last step that every lane runs into. */
  join?: { label: string; note: string }
  /** Something true of every stage, drawn under the lane. */
  base?: string
  caption: string
}

const FLOWS: Record<ProjectId, Flow> = {
  dissertation: {
    title: 'How the two conditions run',
    slots: 5,
    lanes: [
      {
        name: 'Plain',
        steps: [
          { at: 1, label: 'Question' },
          { at: 4, label: 'Qwen' },
          { at: 5, label: 'Saved answer' },
        ],
      },
      {
        name: 'With retrieval',
        steps: [
          { at: 1, label: 'Question' },
          { at: 2, label: 'TF-IDF paragraph retrieval', key: true },
          { at: 3, label: 'Question plus selected context', key: true },
          { at: 4, label: 'The same Qwen model' },
          { at: 5, label: 'Saved answer and trace' },
        ],
      },
    ],
    join: {
      label: 'One scoring process',
      note: 'Facts, claim support, citations and abstention',
    },
    caption:
      'Both conditions get the same questions and matching generation settings.',
  },
  copilot: {
    title: 'The stages of a draft',
    slots: 3,
    lanes: [
      {
        steps: [
          { at: 1, label: 'Evidence retrieval' },
          { at: 2, label: 'Drafting' },
          { at: 3, label: 'Human review', key: true },
        ],
      },
    ],
    base: 'Recorded stages, durable jobs, explicit job state',
    caption:
      'In development. Synthetic tests exercise the workflow; they do not establish live-model quality.',
  },
  typeforge: {
    title: 'From evaluation to the browser',
    slots: 3,
    lanes: [
      {
        steps: [
          { at: 1, label: 'Python benchmark', note: 'Baseline against candidate' },
          { at: 2, label: 'Versioned artifact', key: true },
          { at: 3, label: 'Browser inference' },
        ],
      },
    ],
    caption:
      'The benchmark evaluates a model. It does not measure changes in typing speed or learning.',
  },
}

function ProjectFlow({ id }: { id: ProjectId }) {
  const flow = FLOWS[id]
  const named = flow.lanes.some((lane) => lane.name)
  return (
    <figure className={c.flow}>
      <div
        className={c.flowBoard}
        data-named={named}
        data-join={Boolean(flow.join)}
        style={
          {
            '--lanes': flow.lanes.length,
            '--slots': flow.slots,
            // Grid lines the stylesheet needs as plain integers: every row (or column) a lane
            // spans, and where its steps start once a lane name takes the first one.
            '--rows': flow.slots + (named ? 1 : 0),
            '--first': named ? 2 : 1,
          } as CSSProperties
        }
      >
        {flow.lanes.map((lane, laneIndex) => (
          <div
            key={lane.name ?? laneIndex}
            className={c.lane}
            style={{ '--lane': laneIndex + 1 } as CSSProperties}
          >
            {lane.name ? <p className={c.laneName}>{lane.name}</p> : null}
            <ol className={c.steps} aria-label={lane.name ?? flow.title}>
              {lane.steps.map((step) => (
                <li
                  key={step.label}
                  className={c.step}
                  data-key={step.key ? 'true' : undefined}
                  style={{ '--at': step.at } as CSSProperties}
                >
                  <span>{step.label}</span>
                  {step.note ? <small>{step.note}</small> : null}
                </li>
              ))}
            </ol>
          </div>
        ))}
        {flow.join ? (
          <p className={c.join}>
            <span>{flow.join.label}</span>
            <small>{flow.join.note}</small>
          </p>
        ) : null}
        {flow.base ? <p className={c.base}>{flow.base}</p> : null}
      </div>
      <figcaption className={c.flowCaption}>
        <strong>{flow.title}.</strong> {flow.caption}
      </figcaption>
    </figure>
  )
}

function Icon({ d }: { d: string }) {
  return (
    <svg className={c.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={d} />
    </svg>
  )
}

const ARROW_RIGHT = 'M5 12h13M12.5 6l6 6-6 6'
const ARROW_LEFT = 'M19 12H6M11.5 6l-6 6 6 6'
const CROSS = 'M6.5 6.5l11 11M17.5 6.5l-11 11'
const OUT = 'M9 6h9v9M18 6L7 17'

function Facts({ project, className }: { project: StudioProject; className: string }) {
  return (
    <dl className={`${c.facts} ${className}`}>
      {project.facts.map((fact) => (
        <div key={fact.label} className={c.fact}>
          <dt>{fact.label}</dt>
          <dd>{fact.value}</dd>
        </div>
      ))}
    </dl>
  )
}

export default function ProtoProjectSheet({
  variant,
  project,
  index,
  projects,
  onClose,
  reducedMotion,
}: {
  variant: Exclude<SheetVariant, 'current'>
  project: StudioProject
  index: number
  projects: ReadonlyArray<StudioProject>
  onClose: () => void
  reducedMotion: boolean
}) {
  const total = projects.length
  const previous = projects[(index + total - 1) % total]
  const next = projects[(index + 1) % total]
  const mainRef = useRef<HTMLDivElement>(null)
  const leadRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const sectionId = (n: number) => `panel-project-${project.id}-section-${n}`

  // Each project, and each direction, starts at the top of whatever scrolls.
  useEffect(() => {
    for (const ref of [mainRef, leadRef, bodyRef]) {
      if (ref.current) ref.current.scrollTop = 0
    }
  }, [project.id, variant])

  return (
    <article className={c.sheet} data-sheet={variant} data-project={project.id}>
      <div className={c.bar}>
        <p className={c.where}>
          <span className={c.whereName}>Selected work</span>
          <span className={c.count}>
            Project {index + 1} of {total}
          </span>
        </p>
        <nav className={c.pager} aria-label="Other projects">
          <a
            className={c.pagerLink}
            href={projectAnchor(previous.id)}
            aria-label={`Previous project: ${previous.title}`}
            title={previous.title}
          >
            <Icon d={ARROW_LEFT} />
            <span>Previous</span>
          </a>
          <a
            className={c.pagerLink}
            href={projectAnchor(next.id)}
            aria-label={`Next project: ${next.title}`}
            title={next.title}
          >
            <span>Next</span>
            <Icon d={ARROW_RIGHT} />
          </a>
        </nav>
        <button type="button" className={c.close} onClick={onClose}>
          {variant === 'page' ? <Icon d={ARROW_LEFT} /> : null}
          {variant === 'page' ? 'Back to the studio' : 'Close'}
          {variant === 'page' ? null : <Icon d={CROSS} />}
        </button>
      </div>

      <div ref={mainRef} className={c.main}>
        <div ref={leadRef} className={c.lead}>
          <header className={c.head}>
            <h2
              id={`panel-project-${project.id}-heading`}
              className={c.title}
              tabIndex={-1}
            >
              {project.title}
            </h2>
            <p className={c.kind}>{project.eyebrow}</p>
            <p className={c.summary}>{project.summary}</p>
            {project.links.length > 0 ? (
              <p className={c.links}>
                {project.links.map((link) => (
                  <a key={link.href} className={c.out} href={link.href}>
                    {link.label}
                    <Icon d={OUT} />
                  </a>
                ))}
              </p>
            ) : null}
          </header>
          <Facts project={project} className={c.factsLead} />
          <ProjectFlow id={project.id} />
        </div>

        <div ref={bodyRef} className={c.body}>
          <Facts project={project} className={c.factsBody} />
          <nav className={c.toc} aria-label="In this project">
            <p className={c.tocLabel}>In this project</p>
            <ol>
              {project.sections.map((section, n) => (
                <li key={section.heading}>
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById(sectionId(n + 1))?.scrollIntoView({
                        block: 'start',
                        behavior: reducedMotion ? 'auto' : 'smooth',
                      })
                    }
                  >
                    {section.heading}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <div className={c.sections}>
            {project.sections.map((section, n) => (
              <section
                key={section.heading}
                className={c.section}
                aria-labelledby={sectionId(n + 1)}
              >
                <h3 id={sectionId(n + 1)}>{section.heading}</h3>
                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}
              </section>
            ))}
            <a className={c.nextUp} href={projectAnchor(next.id)}>
              <span className={c.nextLabel}>Next project</span>
              <span className={c.nextTitle}>
                {next.title}
                <Icon d={ARROW_RIGHT} />
              </span>
            </a>
          </div>
        </div>
      </div>
    </article>
  )
}

/** The prototype's own control, not part of any direction: flips the open sheet between them. */
export function SheetSwitcher({
  variant,
  onChange,
}: {
  variant: SheetVariant
  onChange: (variant: SheetVariant) => void
}) {
  return (
    <div className={c.switcher} role="group" aria-label="Prototype: sheet direction">
      <span className={c.switcherLabel}>Prototype only</span>
      {SHEET_VARIANTS.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={variant === option.id}
          onClick={() => onChange(option.id)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
