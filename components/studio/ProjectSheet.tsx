import { useLayoutEffect, useRef, type CSSProperties, type MouseEvent } from 'react'
import {
  projectAnchor,
  type ProjectFraming,
  type StudioProject,
} from '@/lib/studio-contract'
import c from '@/app/studio/project-sheet.module.css'

function ProjectFlow({ flow }: { flow: NonNullable<StudioProject['diagram']> }) {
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
const EXPAND = 'M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6'
const CONTRACT = 'M19 5l-6 6m0-5v5h5M5 19l6-6m0 5v-5H6'
const VIEW_NAME = { rail: 'Room view', screen: 'Reading view' }
const FADE_OUT_MS = 120
const FADE_IN_MS = 180

function nearestHeading(scroller: HTMLElement | null) {
  if (!scroller || scroller.scrollTop === 0) return null
  const top = scroller.getBoundingClientRect().top
  let nearest: HTMLElement | null = null
  let distance = Infinity
  for (const heading of Array.from(scroller.querySelectorAll<HTMLElement>('h2, h3'))) {
    const offset = Math.abs(heading.getBoundingClientRect().top - top)
    if (offset < distance) {
      nearest = heading
      distance = offset
    }
  }
  return nearest
}

function restoreHeading(main: HTMLElement, heading: HTMLElement | null) {
  // The rail scrolls as one column. A wide screen has a scroller in each pane.
  for (const area of [main, ...Array.from(main.children)]) area.scrollTop = 0
  if (!heading) return
  let area = heading.parentElement
  while (area && area !== main && getComputedStyle(area).overflowY !== 'auto') {
    area = area.parentElement
  }
  if (area) area.scrollTop += heading.getBoundingClientRect().top - area.getBoundingClientRect().top
}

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

export default function ProjectSheet({
  variant,
  onChangeView,
  reducedMotion,
  project,
  index,
  projects,
  onClose,
}: {
  variant: ProjectFraming
  onChangeView: (view: ProjectFraming) => void
  reducedMotion: boolean
  project: StudioProject
  index: number
  projects: ReadonlyArray<StudioProject>
  onClose: () => void
}) {
  const mainRef = useRef<HTMLDivElement>(null)
  const lastScroll = useRef<HTMLElement | null>(null)
  const statusRef = useRef<HTMLSpanElement>(null)
  const pending = useRef<{ view: ProjectFraming; heading: HTMLElement | null } | null>(null)
  const fade = useRef<Animation | null>(null)
  const nextView = variant === 'rail' ? 'screen' : 'rail'

  useLayoutEffect(() => () => {
    fade.current?.cancel()
    fade.current = null
  }, [])

  useLayoutEffect(() => {
    const change = pending.current
    if (!change || change.view !== variant) return
    pending.current = null
    fade.current?.cancel()
    const main = mainRef.current
    if (main) {
      restoreHeading(main, change.heading)
      if (!reducedMotion) fade.current = main.animate([{ opacity: 0 }, { opacity: 1 }], FADE_IN_MS)
    }
    if (statusRef.current) statusRef.current.textContent = VIEW_NAME[variant]
  }, [variant, reducedMotion])

  function changeView(event: MouseEvent<HTMLButtonElement>) {
    event.currentTarget.focus({ preventScroll: true })
    if (pending.current) return
    const main = mainRef.current
    pending.current = { view: nextView, heading: nearestHeading(lastScroll.current || main) }
    if (!main || reducedMotion) {
      onChangeView(nextView)
      return
    }
    const opacity = getComputedStyle(main).opacity
    fade.current?.cancel()
    const outgoing = main.animate([{ opacity }, { opacity: 0 }], { duration: FADE_OUT_MS, fill: 'forwards' })
    fade.current = outgoing
    outgoing.onfinish = () => {
      if (fade.current === outgoing) onChangeView(nextView)
    }
  }

  const total = projects.length
  const previous = projects[(index + total - 1) % total]
  const next = projects[(index + 1) % total]
  const sectionId = (n: number) => `panel-project-${project.id}-section-${n}`

  return (
    <article className={c.sheet} data-sheet={variant} data-project={project.id}>
      <div className={c.bar}>
        <p className={c.where}>
          <span className={c.whereName}>Selected work</span>
          <span className={c.count}>
            <span className={c.countPrefix}>Project </span>{index + 1} of {total}
          </span>
        </p>
        <button type="button" className={`${c.pagerLink} ${c.viewButton}`} aria-label={VIEW_NAME[nextView]} onClick={changeView}>
          <Icon d={variant === 'rail' ? EXPAND : CONTRACT} />
          <span className={c.viewLabel}>{VIEW_NAME[nextView]}</span>
        </button>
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
        <button type="button" className={c.close} aria-label="Close" onClick={onClose}>
          <span className={c.closeLabel}>Close</span>
          <Icon d={CROSS} />
        </button>
      </div>

      <span className={c.visuallyHidden} role="status" aria-live="polite" ref={statusRef} />
      <div className={c.main} ref={mainRef} onScrollCapture={(event) => {
        if (event.target instanceof HTMLElement) lastScroll.current = event.target
      }}>
        <div className={c.lead}>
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
          {project.diagram ? <ProjectFlow flow={project.diagram} /> : null}
        </div>

        <div className={c.body}>
          <Facts project={project} className={c.factsBody} />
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
