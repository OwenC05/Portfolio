import type { PresentationSnapshot } from './assistant/run-state';
import type { AnchorChannel } from './studio-anchors';

export const PROJECT_IDS = ['dissertation', 'copilot', 'typeforge'] as const;

export const RESEARCH_DESTINATION = '/research';

export type ProjectId = typeof PROJECT_IDS[number];
export type SceneStatus = 'loading' | 'ready' | 'unavailable';

export type StudioViewAction = 'reset' | 'left' | 'right' | 'up' | 'down';
export interface StudioViewCommand { action: StudioViewAction; sequence: number; }

/** Root supplies the exact immutable snapshot also passed to the HTML panel. */
export interface StudioAssistantInput {
  readonly snapshot: PresentationSnapshot;
  readonly panelOpen: boolean;
  readonly presentationEpoch: number;
  readonly attentionRequested?: boolean;
}

/** How the scene frames a selected project's monitor while its sheet is open. */
export type ProjectFraming = 'rail' | 'screen';

export type InspectTag = 'coffee' | 'keyboards' | 'music';
export type InspectObject = 'research' | 'projects' | InspectTag;
export interface InspectRect { x: number; y: number; w: number; h: number }
export interface InspectProjection {
  width: number;
  height: number;
  beatSeconds: number;
  pins: Record<InspectObject, { x: number; y: number }>;
  screens: InspectRect[];
  objects: Partial<Record<InspectTag, InspectRect>>;
}

export interface StudioSceneProps {
  selectedProjectId: ProjectId | null;
  reducedMotion: boolean;
  onSelectProject: (id: ProjectId) => void;
  onOpenResearch?: () => void;
  onStatusChange: (status: SceneStatus) => void;
  viewCommand?: StudioViewCommand | null;
  interactionEnabled?: boolean;
  /** Absent means no robot import, request, allocation or behavior. */
  assistant?: StudioAssistantInput;
  onActivateAssistant?: () => void;
  onAssistantHoverChange?: (hovered: boolean) => void;
  onRobotStatusChange?: (status: SceneStatus) => void;
  /** Stable channel the scene publishes robot screen anchors to, for the hologram layer. */
  assistantAnchors?: AnchorChannel;
  /**
   * Frames the selected project's monitor for its open sheet: beside the reading rail ('rail')
   * or behind the forward panel ('screen'). Absent or null leaves the view with the visitor.
   */
  projectFraming?: ProjectFraming | null;
  /**
   * Plays the arrival move once, when the room first becomes visible. Ignored under reduced
   * motion and while a project or the assistant is open.
   */
  arrival?: boolean;
  /** Shows the room drawing and holds the resting camera for its annotations. */
  inspecting?: boolean;
  onInspectProjection?: (projection: InspectProjection) => void;
  /** The phone has finished fading in. Its anchored invitation can now take input. */
  onArrivalTagReady?: () => void;
  /** Called once when the arrival move has settled, or at once when it does not play. */
  onArrivalSettled?: () => void;
}

export interface StudioProject {
  id: ProjectId;
  title: string;
  eyebrow: string;
  summary: string;
  /** One lane per path. Steps sharing a slot align across paths. */
  diagram?: {
    title: string;
    slots: number;
    lanes: ReadonlyArray<{
      name?: string;
      steps: ReadonlyArray<{ at: number; label: string; note?: string; key?: boolean }>;
    }>;
    join?: { label: string; note: string };
    base?: string;
    caption: string;
  };
  sections: ReadonlyArray<{ heading: string; paragraphs: ReadonlyArray<string> }>;
  facts: ReadonlyArray<{ label: string; value: string }>;
  links: ReadonlyArray<{ label: string; href: string }>;
}

export function projectAnchor(id: ProjectId): string {
  return `#project-${id}`;
}

export function projectIdFromHash(hash: string): ProjectId | null {
  return PROJECT_IDS.find((id) => projectAnchor(id) === hash) ?? null;
}
