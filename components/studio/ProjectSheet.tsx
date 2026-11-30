import type { CSSProperties } from 'react'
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
  project,
  index,
  projects,
  onClose,
}: {
  variant: ProjectFraming
  project: StudioProject
  index: number
  projects: ReadonlyArray<StudioProject>
  onClose: () => void
}) {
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
          Close
          <Icon d={CROSS} />
        </button>
      </div>

      <div className={c.main}>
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
