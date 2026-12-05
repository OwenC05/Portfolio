'use client'

import {
  type KeyboardEventHandler,
  type MouseEventHandler,
  type PointerEventHandler,
  type ReactEventHandler,
  type ReactNode,
  type RefObject,
} from 'react'
import { studioProfile, studioProjects } from '@/lib/studio-content'
import {
  projectAnchor,
  type ProjectFraming,
  type ProjectId,
  type SceneStatus,
  type StudioViewAction,
} from '@/lib/studio-contract'
import InspectSwitch from '@/components/studio/inspect/InspectSwitch'
import styles from './studio.module.css'
import room from './studio-room.module.css'
import sheet from './project-sheet.module.css'

export interface StudioShellProps {
  enhanced: boolean
  selectedProjectId: ProjectId | null
  sceneStatus: SceneStatus
  scene: ReactNode
  evidence: ReactNode
  children: ReactNode
  projectContent: ReactNode
  dialogRef: RefObject<HTMLDialogElement | null>
  dialogTitleId: string | undefined
  onNavigate: MouseEventHandler<HTMLDivElement>
  onViewCommand: (action: StudioViewAction) => void
  onRequestClose: () => void
  onDialogCancel: ReactEventHandler<HTMLDialogElement>
  onDialogClose: ReactEventHandler<HTMLDialogElement>
  projectsOpen: boolean
  projectsToggleRef: RefObject<HTMLButtonElement | null>
  panelScrollRef: RefObject<HTMLDivElement | null>
  onToggleProjects: () => void
  onFocusProjects: () => void
  onProjectsKeyDown: KeyboardEventHandler<HTMLElement>
  onScenePointerDown: PointerEventHandler<HTMLDivElement>
  onLookKeyDown: KeyboardEventHandler<HTMLDivElement>
  /**
   * Which content the one native dialog shows. Root still owns opening,
   * closing, history, scroll and focus. Defaults to the project sheet.
   */
  dialogVariant?: StudioDialogVariant
  /**
   * Rendered in the dialog when `dialogVariant` is 'assistant'. Ask brings its
   * own glass windows and Close button, so the dialog adds no bar or sheet.
   */
  assistantContent?: ReactNode
  /** True while Ask is open: the room's own controls fade back. */
  assistantOpen?: boolean
  /** The scene viewport; Ask measures the robot's screen anchors against it. */
  sceneViewportRef?: RefObject<HTMLDivElement | null>
  /**
   * The Ask entry for the dock, normally `<AssistantEntry />`. Leave it
   * undefined until its open action exists; no entry is rendered without it.
   */
  assistantEntry?: ReactNode
  robotTag?: ReactNode
  projectFraming: ProjectFraming
  arrivalStage: 'loading' | 'arriving' | 'settled'
  inspecting: boolean
  onInspectChange: (active: boolean) => void
  introDone: boolean
  checkingEnhancement: boolean
}

export type StudioDialogVariant = 'project' | 'assistant'

const PROJECT_LABEL = 'Selected work'

type RoomState = 'still' | SceneStatus

const LOOK_DIRECTIONS: ReadonlyArray<{
  action: Exclude<StudioViewAction, 'reset'>
  label: string
  turn: number
}> = [
  { action: 'left', label: 'Look left', turn: 180 },
  { action: 'up', label: 'Look up', turn: 270 },
  { action: 'down', label: 'Look down', turn: 90 },
  { action: 'right', label: 'Look right', turn: 0 },
]

function roomMessage(state: Exclude<RoomState, 'ready'>): string {
  switch (state) {
    case 'loading':
      return 'Setting up the studio. Projects are ready to open.'
    case 'unavailable':
      return 'The 3D studio could not start here. Reload the page to try again. Every project still opens in full from the project list.'
    default:
      return 'A still view of the studio. Every project is written out below.'
  }
}

function ArrowIcon({ turn }: { turn: number }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      style={{ transform: `rotate(${turn}deg)` }}
    >
      <path d="M5 12h13M12.5 6l6 6-6 6" />
    </svg>
  )
}

function RoomHeader({
  documentView = false,
  headingId = 'studio-title',
}: {
  documentView?: boolean
  headingId?: string
}) {
  return (
    <header className={documentView ? styles.topbar : room.top}>
      <div className={documentView ? styles.identity : room.title}>
        <h1 id={headingId} className={documentView ? styles.name : room.name}>
          {studioProfile.name}
        </h1>
        <p className={documentView ? styles.role : room.role}>
          {studioProfile.role}
        </p>
        {!documentView && (
          <>
            <p className={room.lede}>{studioProfile.studioLede}</p>
            <dl className={room.facts}>
              {studioProfile.studioFacts.map((fact) => (
                <div key={fact.label}>
                  <dt>{fact.label}</dt>
                  <dd>
                    {'compactText' in fact ? (
                      <>
                        <span className={room.fullFact}>{fact.text}</span>
                        <span className={room.compactFact}>{fact.compactText}</span>
                      </>
                    ) : fact.text}
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </div>
      <nav className={documentView ? styles.sectionNav : room.nav} aria-label="Studio sections">
        <a href="#work">Work</a>
        <a href="#about">About</a>
        <a href="#contact">Contact</a>
      </nav>
    </header>
  )
}

export default function StudioShell({
  enhanced,
  selectedProjectId,
  sceneStatus,
  scene,
  evidence,
  children,
  projectContent,
  dialogRef,
  dialogTitleId,
  onNavigate,
  onViewCommand,
  onRequestClose,
  onDialogCancel,
  onDialogClose,
  projectsOpen,
  projectsToggleRef,
  panelScrollRef,
  onToggleProjects,
  onFocusProjects,
  onProjectsKeyDown,
  onScenePointerDown,
  onLookKeyDown,
  dialogVariant = 'project',
  assistantContent,
  assistantEntry,
  assistantOpen = false,
  sceneViewportRef,
  robotTag,
  projectFraming,
  arrivalStage,
  introDone,
  inspecting,
  onInspectChange,
  checkingEnhancement,
}: StudioShellProps) {
  const roomState: RoomState = enhanced ? sceneStatus : 'still'
  const documentView = !enhanced || sceneStatus === 'unavailable'
  const chrome = documentView ? styles : room
  const readingSheet = !documentView && dialogVariant === 'project'
  const lookDisabled = !enhanced || selectedProjectId !== null || inspecting
  const status = (
    <p
      className={documentView ? styles.status : room.hint}
      role="status"
      aria-live="polite"
      data-kind={roomState}
    >
      {roomState === 'ready' ? (
        <>
          <svg className={styles.icon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M4 12h16" />
          </svg>
          <span className={room.pointerText}>Drag to look around</span>
          <span className={room.touchText}>Swipe to look around</span>
        </>
      ) : (
        roomMessage(roomState)
      )}
    </p>
  )

  return (
    <div
      className={documentView ? styles.studioPage : `${styles.studioPage} ${room.root}`}
      data-document={documentView || undefined}
      data-arrival={documentView ? undefined : arrivalStage}
      data-intro={introDone ? 'done' : 'open'}
      data-inspecting={inspecting || undefined}
      data-enhanced={enhanced}
      data-selected-project={selectedProjectId ?? undefined}
      data-assistant-open={assistantOpen ? 'true' : undefined}
      data-sheet={documentView ? undefined : projectFraming}
      onClick={onNavigate}
    >
      <a className={styles.skipLink} href="#work">
        Skip to selected work
      </a>

      <main className={styles.main}>
        <section
          id="studio"
          className={styles.room}
          tabIndex={-1}
          aria-labelledby="studio-title"
          data-room-state={roomState}
        >
          {checkingEnhancement && (
            <div className={`${styles.firstPaint} ${room.root}`}>
              <RoomHeader headingId="studio-arrival-title" />
            </div>
          )}
          <RoomHeader documentView={documentView} />

          <div
            ref={sceneViewportRef}
            className={styles.sceneViewport}
            data-scene-status={sceneStatus}
            onPointerDown={onScenePointerDown}
          >
            <div className={`${styles.sceneLayer} ${room.sceneFade}`}>
              {checkingEnhancement ? null : scene}
            </div>
          </div>

          {!documentView && robotTag}

          <div
            className={documentView ? styles.dock : room.bottom}
            data-projects-open={projectsOpen}
          >
            {documentView && status}
            <button
              ref={projectsToggleRef}
              type="button"
              className={chrome.projectsToggle}
              aria-expanded={projectsOpen}
              aria-controls="studio-projects"
              onClick={onToggleProjects}
            >
              Projects
              <svg
                className={styles.icon}
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
              >
                <path d="M6 14.5l6-6 6 6" />
              </svg>
            </button>

            <nav
              id="studio-projects"
              className={chrome.projects}
              tabIndex={-1}
              aria-label="Selected projects"
              onFocus={onFocusProjects}
              onKeyDown={onProjectsKeyDown}
            >
              <p className={chrome.projectsLabel} aria-hidden="true">
                {documentView ? PROJECT_LABEL : 'Projects'}
              </p>
              <ol className={chrome.projectList}>
                {studioProjects.map((project, index) => (
                  <li key={project.id}>
                    <a
                      id={`studio-shortcut-${project.id}`}
                      className={chrome.projectLink}
                      href={projectAnchor(project.id)}
                      aria-current={
                        selectedProjectId === project.id ? 'true' : undefined
                      }
                    >
                      {documentView ? (
                        <>
                          <span className={styles.projectNumber} aria-hidden="true">
                            {String(index + 1).padStart(2, '0')}
                          </span>
                          <span className={styles.projectLinkLabel}>{project.title}</span>
                        </>
                      ) : project.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            {!documentView && (arrivalStage === 'settled' && roomState === 'ready' ? (
              <InspectSwitch active={inspecting} onChange={onInspectChange} />
            ) : status)}

            {assistantEntry ? (
              <div className={chrome.ask}>{assistantEntry}</div>
            ) : null}

            <div
              className={chrome.look}
              role="group"
              aria-label="Look around the studio"
              onKeyDown={onLookKeyDown}
            >
              {LOOK_DIRECTIONS.map((direction) => (
                <button
                  key={direction.action}
                  type="button"
                  className={chrome.lookButton}
                  aria-label={direction.label}
                  title={direction.label}
                  disabled={lookDisabled}
                  onClick={() => onViewCommand(direction.action)}
                >
                  <ArrowIcon turn={direction.turn} />
                </button>
              ))}
              <button
                type="button"
                className={`${chrome.lookButton} ${chrome.lookReset}`}
                aria-label="Reset view"
                title="Reset view"
                disabled={lookDisabled}
                onClick={() => onViewCommand('reset')}
              >
                <svg
                  className={styles.icon}
                  viewBox="0 0 24 24"
                  aria-hidden="true"
                  focusable="false"
                >
                  <path d="M5.5 12a6.5 6.5 0 1 0 2.2-4.9M5 4.5v3.2h3.2" />
                </svg>
                {documentView && (
                  <span className={styles.lookResetText} aria-hidden="true">Reset</span>
                )}
              </button>
            </div>
          </div>
        </section>

        <div className={styles.evidenceSlot} hidden={enhanced}>
          {evidence}
        </div>
      </main>

      {children}

      <dialog
        ref={dialogRef}
        className={readingSheet ? `${styles.panel} ${sheet.dialog}` : styles.panel}
        data-sheet={readingSheet ? projectFraming : undefined}
        data-panel-variant={dialogVariant}
        aria-labelledby={dialogTitleId}
        onCancel={onDialogCancel}
        onClose={onDialogClose}
      >
        {dialogVariant === 'assistant' ? (
          assistantContent
        ) : (
          <>
            {documentView && (
              <div className={styles.panelBar}>
                <p className={styles.panelLabel} aria-hidden="true">
                  {PROJECT_LABEL}
                </p>
                <button
                  type="button"
                  className={styles.panelClose}
                  onClick={onRequestClose}
                >
                  Close
                  <svg
                    className={styles.icon}
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
                  </svg>
                </button>
              </div>
            )}
            <div
              ref={panelScrollRef}
              className={readingSheet ? sheet.host : styles.panelScroll}
            >
              {projectContent}
            </div>
          </>
        )}
      </dialog>
    </div>
  )
}
