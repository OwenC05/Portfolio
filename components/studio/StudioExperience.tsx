'use client'

import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import {
  Component,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactEventHandler,
  type ReactNode,
} from 'react'
import StudioShell from '@/app/studio/StudioShell'
import { useAssistantRun } from '@/components/assistant/useAssistantRun'
import { createPanelNavigation } from '@/app/studio/panel-navigation'
import { lockPanelScroll } from '@/app/studio/panel-scroll'
import { createAnchorChannel } from '@/lib/studio-anchors'
import { studioProjects } from '@/lib/studio-content'
import {
  RESEARCH_DESTINATION,
  projectAnchor,
  projectIdFromHash,
  type InspectProjection,
  type ProjectFraming,
  type ProjectId,
  type SceneStatus,
  type StudioSceneProps,
  type StudioViewAction,
  type StudioViewCommand,
} from '@/lib/studio-contract'
import ProjectEvidence from './ProjectEvidence'
import InspectSwitch from './inspect/InspectSwitch'
import AssistantEntry from './assistant/AssistantEntry'
import RobotTag from './RobotTag'
import ProjectSheet from './ProjectSheet'
import StudioAssistantPanel from './assistant/StudioAssistantPanel'

type PanelTarget =
  | { kind: 'none' }
  | { kind: 'project'; id: ProjectId }
  | { kind: 'assistant' }
type PanelState = PanelTarget & { epoch: number }
const ASK_HEADING_ID = 'studio-ask-heading'
const VISIT_KEY = 'studio-arrival-seen'
// A renderer that never acknowledges settlement must still release the room controls.
// At 15 fps the phone needs 64 capped steps, a clock-start frame and up to 800 ms for the robot.
const ARRIVAL_TIMEOUT_MS = 6500

function firstStudioVisit() {
  try {
    if (window.sessionStorage.getItem(VISIT_KEY) !== null) return false
    window.sessionStorage.setItem(VISIT_KEY, '1')
    return true
  } catch {
    return true
  }
}

const InspectNotes = dynamic(() => import('./inspect/InspectNotes'), { ssr: false })
const StudioScene = dynamic<StudioSceneProps>(() => import('./StudioScene'), {
  ssr: false,
  loading: () => null,
})
const useCommitEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect
const LOOK_KEYS: Readonly<Record<string, StudioViewAction>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  Home: 'reset',
}

class SceneErrorBoundary extends Component<
  { children: ReactNode; onUnavailable: () => void },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onUnavailable()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

export default function StudioExperience({
  generationEnabled = false,
  evidence,
  children,
}: {
  generationEnabled: boolean
  evidence: ReactNode
  children: ReactNode
}) {
  const router = useRouter()
  const [enhancement, setEnhanced] = useState<boolean | null>(null)
  const enhanced = enhancement === true
  const [panel, setPanel] = useState<PanelState>({ kind: 'none', epoch: 0 })
  // Updated by event intent before React commits, so project activation wins
  // even when an Ask action is queued in the same batch.
  const panelIntent = useRef(panel)
  const selectedProjectId = panel.kind === 'project' ? panel.id : null
  const askOpen = panel.kind === 'assistant'
  const { snapshot, actions } = useAssistantRun({ generationEnabled })
  const [draft, setDraft] = useState('')
  const [askFocused, setAskFocused] = useState(false)
  const [robotHovered, setRobotHovered] = useState(false)
  const [tagActive, setTagActive] = useState(false)
  const [sceneStatus, setSceneStatus] = useState<SceneStatus>('loading')
  const [reducedMotion, setReducedMotion] = useState(true)
  const [viewCommand, setViewCommand] = useState<StudioViewCommand | null>(null)
  const [projectsOpen, setProjectsOpen] = useState(false)
  const [sheet, setSheet] = useState<ProjectFraming>('rail')
  const [inspecting, setInspecting] = useState(false)
  const [inspectRoom, setInspectRoom] = useState<InspectProjection | null>(null)
  const [introDone, setIntroDone] = useState(false)
  const [arrivalTagReady, setArrivalTagReady] = useState(false)
  const [arrivalRequested, setArrivalRequested] = useState(false)
  const visitChecked = useRef(false)
  const arrival =
    enhanced && arrivalRequested && !reducedMotion &&
    panel.kind === 'none' && sceneStatus !== 'unavailable'
  const arrivalStage = sceneStatus === 'loading' ? 'loading' : arrival ? 'arriving' : 'settled'
  const settleArrival = useCallback(() => setArrivalRequested(false), [])
  // One channel for the mount: the scene publishes the robot's screen anchors
  // and Ask's glass windows follow them.
  const [anchorChannel] = useState(createAnchorChannel)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const askEntryRef = useRef<HTMLButtonElement>(null)
  const robotTagRef = useRef<HTMLButtonElement>(null)
  const askInvoker = useRef<HTMLButtonElement | null>(null)
  const askInputRef = useRef<HTMLTextAreaElement>(null)
  const sceneViewportRef = useRef<HTMLDivElement>(null)
  const projectsToggleRef = useRef<HTMLButtonElement>(null)
  const panelScrollRef = useRef<HTMLDivElement>(null)
  const navigation = useRef<ReturnType<typeof createPanelNavigation> | null>(
    null
  )
  const returnTarget = useRef<HTMLElement | null>(null)
  const returnProject = useRef<ProjectId | null>(null)
  const focusedPanel = useRef<PanelState | null>(null)
  const focusedHeading = useRef<HTMLElement | null>(null)
  const returnFocusOnClose = useRef(true)
  const expectedCloseEvents = useRef<number[]>([])
  const fallbackProject = useRef<ProjectId | null>(null)
  const enhancementFailed = useRef(false)
  const releaseScroll = useRef<(() => void) | null>(null)
  const stopNavigation = useRef<(() => void) | null>(null)
  const sequence = useRef(0)

  const changePanel = useCallback(
    (target: PanelTarget, restoreFocus = true) => {
      const current = panelIntent.current
      if (
        current.kind === target.kind &&
        (current.kind !== 'project' ||
          (target.kind === 'project' && current.id === target.id))
      )
        return
      // Invalidate the request and its source markers before replacing content.
      if (current.kind === 'assistant') actions.close()
      if (target.kind !== 'none') {
        setInspecting(false)
        setIntroDone(true)
        setArrivalRequested(false)
      }
      const next: PanelState = { ...target, epoch: current.epoch + 1 }
      panelIntent.current = next
      returnFocusOnClose.current = restoreFocus
      setPanel(next)
    },
    [actions]
  )

  const closeNativeDialog = useCallback(() => {
    const dialog = dialogRef.current
    if (!dialog?.open) return
    // Native close events arrive later. Consume our own close event even if
    // another panel has opened by then; it must not close that new session.
    expectedCloseEvents.current.push(focusedPanel.current?.epoch ?? -1)
    dialog.close()
  }, [])

  useEffect(() => {
    const entry = askEntryRef.current
    if (!entry) return
    const focus = () => setAskFocused(true)
    const blur = () => setAskFocused(false)
    entry.addEventListener('focus', focus)
    entry.addEventListener('blur', blur)
    return () => {
      entry.removeEventListener('focus', focus)
      entry.removeEventListener('blur', blur)
    }
  }, [enhanced])

  useCommitEffect(() => {
    const query = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!visitChecked.current) {
      visitChecked.current = true
      setArrivalRequested(
        firstStudioVisit() && query?.matches === false &&
        !projectIdFromHash(window.location.hash) && panelIntent.current.kind === 'none'
      )
    }
    if (!query) return
    const update = () => {
      setReducedMotion(query.matches)
      if (query.matches) settleArrival()
    }
    update()
    if (typeof query.addEventListener === 'function') {
      query.addEventListener('change', update)
      return () => query.removeEventListener('change', update)
    }
    query.addListener(update)
    return () => query.removeListener(update)
  }, [settleArrival])

  useEffect(() => {
    if (arrivalStage !== 'arriving') return
    const timeout = setTimeout(settleArrival, ARRIVAL_TIMEOUT_MS)
    return () => clearTimeout(timeout)
  }, [arrivalStage, settleArrival])

  useCommitEffect(() => {
    const dialog = dialogRef.current
    if (
      !dialog ||
      typeof dialog.showModal !== 'function' ||
      typeof dialog.close !== 'function'
    ) {
      setEnhanced(false)
      return
    }
    // This object intentionally lasts only for this mount, including StrictMode
    // effect replays. A fresh page never trusts history's serialized ownership.
    navigation.current ??= createPanelNavigation(
      window.history,
      window.location
    )
    const synchronize = () => {
      if (enhancementFailed.current) return
      const id = navigation.current!.read()
      if (id) {
        if (panelIntent.current.kind !== 'project') {
          returnProject.current = id
          returnTarget.current = document.getElementById(`studio-shortcut-${id}`)
        }
      } else {
        // Unlock during the history event, before native restoration. React's
        // later commit must not overwrite a different section's saved position
        // when a traversal skips the panel's original base entry.
        releaseScroll.current?.()
        releaseScroll.current = null
      }
      // Any history navigation dismisses Ask without an intermediate focus
      // return. A project destination replaces the same native dialog.
      changePanel(
        id ? { kind: 'project', id } : { kind: 'none' },
        panelIntent.current.kind !== 'assistant'
      )
    }
    // Navigation scopes manual restoration to project entries; ordinary
    // About/Contact entries keep the browser's saved positions.
    // Before hydration a fresh fragment may have scrolled to the SSR article.
    // Once that article becomes a modal, retain the room as its background.
    if (projectIdFromHash(window.location.hash)) {
      const studio = document.getElementById('studio')
      if (studio) {
        window.scrollTo({
          left: window.scrollX,
          top: studio.getBoundingClientRect().top + window.scrollY,
          behavior: 'instant',
        })
      }
    }
    setEnhanced(true)
    synchronize()
    window.addEventListener('popstate', synchronize)
    window.addEventListener('hashchange', synchronize)
    let stopped = false
    const stop = () => {
      if (stopped) return
      stopped = true
      window.removeEventListener('popstate', synchronize)
      window.removeEventListener('hashchange', synchronize)
      navigation.current?.dispose()
    }
    stopNavigation.current = stop
    return stop
  }, [changePanel])

  const restoreFocus = useCallback(() => {
    const target = returnTarget.current?.isConnected
      ? returnTarget.current
      : (document.getElementById(`studio-shortcut-${returnProject.current}`) ??
        document.getElementById('studio-projects'))
    setProjectsOpen(true)
    target?.focus({ preventScroll: true })
  }, [])

  // Native modality and substantive heading focus happen in the same React
  // commit as the selected article, regardless of scene or reduced-motion state.
  useCommitEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (enhanced && panel.kind !== 'none') {
      releaseScroll.current ??= lockPanelScroll(document, window)
      if (panel.kind === 'project') {
        // Frame the room even when the visitor opened a fragment from further down
        // the document. The lock still restores their original scroll on release.
        const roomTop = document.getElementById('studio')?.getBoundingClientRect().top
        if (roomTop) {
          const body = document.body.style
          body.setProperty('top', `${parseFloat(body.getPropertyValue('top')) - roomTop}px`)
        }
      }
      try {
        if (!dialog.open) {
          // Root owns Ask's return-focus policy. Letting showModal remember an
          // invoker would make native close restore it even during navigation.
          // Blur before opening; the question field receives focus in this
          // same commit.
          if (
            panel.kind === 'assistant' &&
            document.activeElement instanceof HTMLElement
          ) {
            document.activeElement.blur()
          }
          dialog.showModal()
        }
      } catch {
        // Keep the URL and reveal its complete server article if native modality
        // is unavailable or fails. Never strand content behind hidden fallback.
        fallbackProject.current = panel.kind === 'project' ? panel.id : null
        enhancementFailed.current = true
        stopNavigation.current?.()
        setEnhanced(false)
        changePanel({ kind: 'none' }, false)
        releaseScroll.current?.()
        releaseScroll.current = null
        if (panel.kind === 'assistant') window.location.assign('/ask')
        return
      }
      const target = panel.kind === 'assistant'
        ? askInputRef.current
        : document.getElementById(`panel-project-${panel.id}-heading`)
      if (focusedPanel.current?.epoch !== panel.epoch || target !== focusedHeading.current) {
        if (panelScrollRef.current) panelScrollRef.current.scrollTop = 0
        target?.focus({ preventScroll: true })
        focusedPanel.current = panel
        focusedHeading.current = target
      }
      return
    }
    const previous = focusedPanel.current
    closeNativeDialog()
    releaseScroll.current?.()
    releaseScroll.current = null
    focusedPanel.current = null
    focusedHeading.current = null
    if (fallbackProject.current) {
      const heading = document.getElementById(
        `project-${fallbackProject.current}-heading`
      )
      fallbackProject.current = null
      heading?.focus({ preventScroll: true })
      heading?.scrollIntoView({ block: 'start', behavior: 'instant' })
    } else if (previous && returnFocusOnClose.current) {
      if (previous.kind === 'assistant') {
        const opener = askInvoker.current
        const target = [opener, robotTagRef.current, askEntryRef.current]
          .find((el) => el?.isConnected && !el.hidden && el.offsetParent !== null)
        const entry = target ?? document.getElementById('studio')
        entry?.focus({ preventScroll: true })
        if (opener && opener === askEntryRef.current && target === robotTagRef.current && target !== opener) {
          // Ask framed the robot. The phone opener returns when the tag leaves the shot.
          const room = document.getElementById('studio')
          if (!room) return
          const observer = new MutationObserver(() => {
            if (opener.offsetParent === null) return
            observer.disconnect()
            if (panelIntent.current.kind === 'none' &&
              (document.activeElement === entry || document.activeElement === document.body)) {
              opener.focus({ preventScroll: true })
            }
          })
          observer.observe(room, { attributes: true, attributeFilter: ['data-robot-in-view'] })
          return () => observer.disconnect()
        }
      } else {
        restoreFocus()
      }
    }
  }, [enhanced, panel, sceneStatus, restoreFocus, changePanel, closeNativeDialog])

  useCommitEffect(() => {
    return () => {
      closeNativeDialog()
      releaseScroll.current?.()
      releaseScroll.current = null
      focusedPanel.current = null
    }
  }, [closeNativeDialog])

  const selectProject = useCallback(
    (id: ProjectId, invoker?: HTMLElement) => {
      if (!enhanced) {
        window.location.hash = projectAnchor(id)
        document
          .getElementById(`project-${id}-heading`)
          ?.focus({ preventScroll: true })
        return
      }
      // Paging replaces the article inside the same dialog. Keep its outside opener.
      if (panelIntent.current.kind !== 'project') {
        returnTarget.current = invoker && !dialogRef.current?.contains(invoker)
          ? invoker
          : document.getElementById(`studio-shortcut-${id}`)
        returnProject.current = id
      }
      navigation.current!.open(id)
      changePanel({ kind: 'project', id })
    },
    [enhanced, changePanel]
  )

  const closeProject = useCallback(() => {
    if (!enhanced || panelIntent.current.kind !== 'project') return
    navigation.current!.close()
    changePanel({ kind: 'none' })
  }, [enhanced, changePanel])

  const openAssistant = useCallback((invoker = robotTagRef.current) => {
    if (!enhanced) {
      window.location.assign('/ask')
      return
    }
    // Do not rewrite a project URL or compete with a pending history traversal.
    if (
      panelIntent.current.kind !== 'none' ||
      projectIdFromHash(window.location.hash)
    )
      return
    askInvoker.current = invoker
    setProjectsOpen(false)
    changePanel({ kind: 'assistant' })
  }, [enhanced, changePanel])

  const closePanel = useCallback(() => {
    if (panelIntent.current.kind === 'assistant') {
      changePanel({ kind: 'none' })
    } else {
      closeProject()
    }
  }, [changePanel, closeProject])

  const onNavigate = (event: MouseEvent<HTMLDivElement>) => {
    if (
      !enhanced ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return
    const anchor =
      event.target instanceof Element ? event.target.closest('a[href]') : null
    if (
      !(anchor instanceof HTMLAnchorElement) ||
      !event.currentTarget.contains(anchor) ||
      anchor.hasAttribute('download') ||
      (anchor.target && anchor.target.toLowerCase() !== '_self')
    )
      return
    const destination = new URL(anchor.href)
    const sameDocument =
      destination.origin === window.location.origin &&
      destination.pathname === window.location.pathname &&
      destination.search === window.location.search
    const id = sameDocument ? projectIdFromHash(destination.hash) : null
    if (panelIntent.current.kind === 'assistant' && !id) {
      changePanel({ kind: 'none' }, false)
      // Unlock before native anchor/route scrolling reads the page position.
      releaseScroll.current?.()
      releaseScroll.current = null
    }
    if (!sameDocument) return
    if (id) {
      event.preventDefault()
      selectProject(id, anchor)
    } else if (destination.hash === '#studio' && selectedProjectId) {
      event.preventDefault()
      closeProject()
    } else if (destination.hash === '#work') {
      event.preventDefault()
      setProjectsOpen(true)
      document.getElementById('studio-projects')?.focus({ preventScroll: true })
    }
  }

  const onDialogCancel: ReactEventHandler<HTMLDialogElement> = (event) => {
    event.preventDefault()
    closePanel()
  }
  const onDialogClose: ReactEventHandler<HTMLDialogElement> = () => {
    // close events are queued natively: a stale event must not close a new panel.
    if (expectedCloseEvents.current.length) {
      expectedCloseEvents.current.shift()
      return
    }
    if (
      !dialogRef.current?.open &&
      focusedPanel.current?.epoch === panelIntent.current.epoch
    )
      closePanel()
  }
  const onViewCommand = (action: StudioViewAction) => {
    if (enhanced && panelIntent.current.kind === 'none') {
      setIntroDone(true)
      setViewCommand({ action, sequence: ++sequence.current })
    }
  }
  const onLookKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (
      !enhanced ||
      panelIntent.current.kind !== 'none' ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey
    )
      return
    const action = LOOK_KEYS[event.key]
    if (!action) return
    event.preventDefault()
    onViewCommand(action)
  }
  const collapseProjects = () => {
    const projects = document.getElementById('studio-projects')
    if (projects?.contains(document.activeElement)) {
      const toggle = projectsToggleRef.current
      const target =
        toggle && toggle.offsetParent !== null
          ? toggle
          : document.getElementById('studio')
      target?.focus({ preventScroll: true })
      // Failed focus must not advertise a collapse while :focus-within still
      // reveals the navigation. Work/Tab/panel-return can expand it as before.
      if (projects.contains(document.activeElement)) return
    }
    setProjectsOpen(false)
  }
  const onProjectsKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const toggle = projectsToggleRef.current
    if (event.key !== 'Escape' || !toggle || toggle.offsetParent === null)
      return
    event.stopPropagation()
    collapseProjects()
  }
  const updateSceneStatus = useCallback((status: SceneStatus) => {
    setSceneStatus(status)
    if (status === 'unavailable') {
      setInspecting(false)
      settleArrival()
    }
  }, [settleArrival])
  const changeInspect = useCallback((active: boolean) => {
    if (active && panelIntent.current.kind !== 'none') return
    setInspecting(active)
    if (active) {
      setInspectRoom(null)
      setProjectsOpen(false)
      setIntroDone(true)
    }
  }, [])
  const markUnavailable = useCallback(() => updateSceneStatus('unavailable'), [updateSceneStatus])
  const projectIndex = studioProjects.findIndex(
    (project) => project.id === selectedProjectId
  )
  const project = studioProjects[projectIndex]
  // Retain the outgoing style until the commit effect closes the native dialog.
  const assistantVariant =
    askOpen ||
    (panel.kind === 'none' && focusedPanel.current?.kind === 'assistant')

  return (
    <StudioShell
      enhanced={enhanced}
      selectedProjectId={selectedProjectId}
      sceneStatus={sceneStatus}
      scene={
        <SceneErrorBoundary onUnavailable={markUnavailable}>
          <StudioScene
            selectedProjectId={selectedProjectId}
            projectFraming={selectedProjectId && sceneStatus !== 'unavailable' ? sheet : null}
            arrival={arrival}
            inspecting={inspecting}
            onInspectProjection={setInspectRoom}
            onArrivalTagReady={() => setArrivalTagReady(true)}
            onArrivalSettled={settleArrival}
            reducedMotion={reducedMotion}
            onSelectProject={selectProject}
            onOpenResearch={() => router.push(RESEARCH_DESTINATION)}
            onStatusChange={updateSceneStatus}
            viewCommand={viewCommand}
            interactionEnabled={panel.kind === 'none'}
            assistant={
              enhanced
                ? {
                    snapshot,
                    panelOpen: askOpen,
                    presentationEpoch: panel.epoch,
                    attentionRequested:
                      panel.kind !== 'project' && (askFocused || robotHovered || tagActive),
                  }
                : undefined
            }
            onActivateAssistant={openAssistant}
            onAssistantHoverChange={setRobotHovered}
            assistantAnchors={anchorChannel}
          />
        </SceneErrorBoundary>
      }
      evidence={evidence}
      dialogVariant={assistantVariant ? 'assistant' : 'project'}
      assistantOpen={askOpen}
      sceneViewportRef={sceneViewportRef}
      projectFraming={sheet}
      arrivalStage={arrivalStage}
      inspecting={inspecting}
      inspectSwitch={<InspectSwitch active={inspecting} onChange={changeInspect} />}
      inspectOverlay={inspecting && inspectRoom ? <InspectNotes room={inspectRoom} robot={anchorChannel} /> : undefined}
      checkingEnhancement={enhancement === null}
      introDone={introDone}
      assistantEntry={
        enhanced ? (
          <AssistantEntry onOpen={() => openAssistant(askEntryRef.current)} buttonRef={askEntryRef} />
        ) : undefined
      }
      robotTag={
        enhanced && sceneStatus !== 'unavailable' ? (
          <RobotTag
            buttonRef={robotTagRef}
            interactive={(arrivalStage === 'settled' || (arrivalStage === 'arriving' && arrivalTagReady)) && panel.kind === 'none'}
            anchors={anchorChannel}
            robotHovered={robotHovered}
            onOpen={() => openAssistant()}
            onHoverChange={setTagActive}
          />
        ) : undefined
      }
      assistantContent={
        assistantVariant ? (
          <StudioAssistantPanel
            generationEnabled={generationEnabled}
            snapshot={snapshot}
            actions={actions}
            draft={draft}
            setDraft={setDraft}
            headingId={ASK_HEADING_ID}
            inputRef={askInputRef}
            onClose={closePanel}
            anchors={anchorChannel}
            sceneHostRef={sceneViewportRef}
            reducedMotion={reducedMotion}
            sceneReady={sceneStatus === 'ready'}
          />
        ) : null
      }
      projectContent={
        enhanced && project && sceneStatus !== 'unavailable' ? (
          <ProjectSheet
            key={project.id}
            variant={sheet}
            onChangeView={setSheet}
            reducedMotion={reducedMotion}
            project={project}
            index={projectIndex}
            projects={studioProjects}
            onClose={closePanel}
          />
        ) : enhanced && project ? (
          <ProjectEvidence
            project={project}
            index={projectIndex}
            idPrefix="panel-"
          />
        ) : null
      }
      dialogRef={dialogRef}
      dialogTitleId={
        assistantVariant
          ? ASK_HEADING_ID
          : enhanced && project
            ? `panel-project-${project.id}-heading`
            : undefined
      }
      onNavigate={onNavigate}
      onViewCommand={onViewCommand}
      onRequestClose={closePanel}
      onDialogCancel={onDialogCancel}
      onDialogClose={onDialogClose}
      projectsOpen={projectsOpen}
      projectsToggleRef={projectsToggleRef}
      panelScrollRef={panelScrollRef}
      onToggleProjects={() => {
        if (projectsOpen) collapseProjects()
        else setProjectsOpen(true)
      }}
      onFocusProjects={() => setProjectsOpen(true)}
      onProjectsKeyDown={onProjectsKeyDown}
      onScenePointerDown={() => {
        setIntroDone(true)
        collapseProjects()
      }}
      onLookKeyDown={onLookKeyDown}
    >
      {children}
    </StudioShell>
  )
}
