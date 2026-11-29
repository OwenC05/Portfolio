'use client'

import {
  useEffect,
  useState,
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
  type ProjectId,
  type SceneStatus,
  type StudioViewAction,
} from '@/lib/studio-contract'
import styles from './studio.module.css'
import p from './proto.module.css'
import ps from './proto-sheet.module.css'
import {
  SheetSwitcher,
  type SheetVariant,
} from '@/components/studio/ProtoProjectSheet'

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
  /** Scratch prototype: the robot's own invitation, pinned to it. */
  robotTag?: ReactNode
  /** Scratch prototype: which project sheet direction the dialog shows. */
  sheetVariant?: SheetVariant
  sheetSwitcher?: boolean
  onSheetVariant?: (variant: SheetVariant) => void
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

function roomMessage(state: RoomState): string {
  switch (state) {
    case 'ready':
      return 'Drag to look · Select a screen'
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
  sheetVariant = 'current',
  sheetSwitcher = false,
  onSheetVariant,
}: StudioShellProps) {
  const protoSheet = dialogVariant === 'project' && sheetVariant !== 'current'
  const roomState: RoomState = enhanced ? sceneStatus : 'still'
  const lookDisabled = !enhanced || selectedProjectId !== null
  // Scratch prototype state: the intro steps back after the visitor's first move.
  const [introDone, setIntroDone] = useState(false)
  const [flags, setFlags] = useState<{ type: string; stage?: string }>({ type: 'besley' })
  useEffect(() => {
    const q = new URLSearchParams(window.location.search)
    setFlags({ type: q.get('type') ?? 'besley', stage: q.get('stage') ?? undefined })
    if (q.get('intro') === 'done') setIntroDone(true)
  }, [])
  useEffect(() => {
    if (selectedProjectId !== null || assistantOpen) setIntroDone(true)
  }, [selectedProjectId, assistantOpen])
  const moved = () => {
    if (!flags.stage) setIntroDone(true)
  }

  return (
    <div
      className={`${styles.studioPage} ${p.root}`}
      data-type={flags.type}
      data-stage={flags.stage}
      data-intro={introDone ? 'done' : 'open'}
      data-enhanced={enhanced}
      data-selected-project={selectedProjectId ?? undefined}
      data-assistant-open={assistantOpen ? 'true' : undefined}
      data-sheet={sheetVariant}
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
          <link
            rel="stylesheet"
            precedence="default"
            href="https://fonts.googleapis.com/css2?family=Besley:ital,wght@0,400..900;1,400..900&family=Hanken+Grotesk:wght@300..800&family=National+Park:wght@200..800&display=block"
          />
          <header className={p.top}>
            <div className={p.title}>
              <h1 id="studio-title" className={p.name}>
                {studioProfile.name}
              </h1>
              <p className={p.role}>Software engineering and applied AI</p>
              <p className={p.lede}>
                I build software around AI: retrieval, evaluation and workflows
                people can inspect.
              </p>
              <p className={p.invite}>
                <span>
                  This is my studio. Open a screen to read a project, or ask the
                  robot about my work.
                </span>
              </p>
            </div>
            <nav className={p.nav} aria-label="Studio sections">
              <a href="#work">Work</a>
              <a href="#about">About</a>
              <a href="#contact">Contact</a>
            </nav>
          </header>

          <div
            ref={sceneViewportRef}
            className={styles.sceneViewport}
            data-scene-status={sceneStatus}
            onPointerDown={(event) => {
              moved()
              onScenePointerDown(event)
            }}
          >
            <div className={`${styles.sceneLayer} ${p.sceneFade}`}>{scene}</div>
          </div>

          {robotTag}

          <div className={p.bottom} data-projects-open={projectsOpen}>
            <button
              ref={projectsToggleRef}
              type="button"
              className={p.projectsToggle}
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
              className={p.projects}
              tabIndex={-1}
              aria-label="Selected projects"
              onFocus={onFocusProjects}
              onKeyDown={onProjectsKeyDown}
            >
              <p className={p.projectsLabel} aria-hidden="true">
                Projects
              </p>
              <ol className={p.projectList}>
                {studioProjects.map((project) => (
                  <li key={project.id}>
                    <a
                      id={`studio-shortcut-${project.id}`}
                      className={p.projectLink}
                      href={projectAnchor(project.id)}
                      aria-current={
                        selectedProjectId === project.id ? 'true' : undefined
                      }
                    >
                      {project.title}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>

            <p
              className={p.hint}
              role="status"
              aria-live="polite"
              data-kind={roomState}
            >
              {roomState === 'ready' ? (
                <>
                  <svg
                    className={styles.icon}
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                    focusable="false"
                  >
                    <path d="M8 8l-4 4 4 4M16 8l4 4-4 4M4 12h16" />
                  </svg>
                  <span className={p.pointerText}>Drag to look around</span>
                  <span className={p.touchText}>Swipe to look around</span>
                </>
              ) : (
                roomMessage(roomState)
              )}
            </p>

            {assistantEntry ? (
              <div className={p.ask}>{assistantEntry}</div>
            ) : null}

            <div
              className={p.look}
              role="group"
              aria-label="Look around the studio"
              onKeyDown={onLookKeyDown}
            >
              {LOOK_DIRECTIONS.map((direction) => (
                <button
                  key={direction.action}
                  type="button"
                  className={p.lookButton}
                  aria-label={direction.label}
                  title={direction.label}
                  disabled={lookDisabled}
                  onClick={() => {
                    moved()
                    onViewCommand(direction.action)
                  }}
                >
                  <ArrowIcon turn={direction.turn} />
                </button>
              ))}
              <button
                type="button"
                className={`${p.lookButton} ${p.lookReset}`}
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
        className={protoSheet ? `${styles.panel} ${ps.dialog}` : styles.panel}
        data-sheet={protoSheet ? sheetVariant : undefined}
        data-panel-variant={dialogVariant}
        aria-labelledby={dialogTitleId}
        onCancel={onDialogCancel}
        onClose={onDialogClose}
      >
        {dialogVariant === 'assistant' ? (
          assistantContent
        ) : (
          <>
            {sheetSwitcher && onSheetVariant ? (
              <SheetSwitcher variant={sheetVariant} onChange={onSheetVariant} />
            ) : null}
            <div className={styles.panelBar} hidden={protoSheet}>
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
            <div
              ref={panelScrollRef}
              className={protoSheet ? ps.host : styles.panelScroll}
            >
              {projectContent}
            </div>
          </>
        )}
      </dialog>
    </div>
  )
}
