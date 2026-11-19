import type { StudioAssistantInput } from '@/lib/studio-contract';

/** Phases in which no source marker may show, even when the tray says hits. */
export const HIDDEN_PHASES: readonly string[] = ['idle', 'requesting', 'retrieving', 'cancelled', 'error'];
/** Phases that read as "thinking". Generation is disabled; it is included so a future answer stream still reads right. */
export const THINKING_PHASES: readonly string[] = ['requesting', 'retrieving', 'generating'];

/** What the robot expresses, derived only from the assistant's real state. */
export interface MotionState {
  readonly open: boolean;
  readonly attention: boolean;
  readonly thinking: boolean;
  readonly presenting: boolean;
  readonly noMatch: boolean;
  /** Index of the selected shown hit, or -1. */
  readonly selected: number;
  readonly runId: string | null;
}

export function readMotionState(input: StudioAssistantInput): MotionState {
  const { snapshot, panelOpen } = input;
  const { run } = snapshot;
  const presenting = panelOpen && snapshot.tray === 'hits' && !HIDDEN_PHASES.includes(run.phase);
  return {
    open: panelOpen,
    attention: !panelOpen && Boolean(input.attentionRequested),
    thinking: panelOpen && THINKING_PHASES.includes(run.phase),
    presenting,
    noMatch: panelOpen && snapshot.result === 'no-match',
    selected: presenting && run.selectedKey !== null ? run.hits.findIndex((hit) => hit.key === run.selectedKey) : -1,
    runId: run.runId,
  };
}

export type Beat = 'summoned' | 'thinking' | 'presenting' | 'no-match' | 'goodbye' | 'selection';

/** Beats are edges: entering a state, or the same state for a new run. */
export function beatsBetween(previous: MotionState | null, next: MotionState): Beat[] {
  const beats: Beat[] = [];
  if (!previous) return beats;
  const newRun = previous.runId !== next.runId;
  if (!previous.open && next.open) beats.push('summoned');
  if (previous.open && !next.open) beats.push('goodbye');
  if (next.thinking && (!previous.thinking || newRun)) beats.push('thinking');
  if (next.presenting && (!previous.presenting || newRun)) beats.push('presenting');
  if (next.noMatch && (!previous.noMatch || newRun)) beats.push('no-match');
  if (next.selected >= 0 && (next.selected !== previous.selected || newRun)) beats.push('selection');
  return beats;
}

/** Expression channels that beats drive. Each is a scalar spring added on top of the pose springs. */
export const CHANNEL = {
  lift: 0, // root height, robot-local units
  bow: 1, // 0..1: root and head pitch forward
  nod: 2, // head pitch, radians, + is down
  shake: 3, // head yaw, -1..1 of a small shake
  glanceYaw: 4, // head yaw toward a source, radians (scaled per trigger)
  glancePitch: 5, // 0..1: head and pupils look down at the tray
  mittens: 6, // extra outward splay, radians
  shrug: 7, // 0..1: mittens up and out
  trayTilt: 8, // extra tray pitch toward the camera, radians
  smile: 9, // lower-lid raise, radians (negative raises)
} as const;
export const CHANNEL_COUNT = 10;
/** [omega rad/s, damping ratio] per channel, in CHANNEL order. */
export const CHANNEL_SPRINGS: readonly (readonly [number, number])[] = [
  [13, 0.32], [8, 0.75], [15, 0.38], [24, 0.55], [9, 0.8], [12, 0.85], [14, 0.3], [11, 0.6], [10, 0.4], [18, 0.9],
];

export interface BeatStep {
  readonly at: number;
  readonly channel: number;
  readonly target?: number;
  readonly impulse?: number;
  /** Multiply by the trigger's gain (used for the selection direction). */
  readonly scaled?: boolean;
}

const C = CHANNEL;
/** Beat timelines in seconds from the trigger. Steps set targets or kick velocities; springs do the motion. */
export const BEATS: Readonly<Record<Beat, readonly BeatStep[]>> = {
  summoned: [
    { at: 0, channel: C.lift, impulse: 0.36 },
    { at: 0, channel: C.smile, target: -0.1 },
    { at: 0.04, channel: C.mittens, impulse: 3.2 },
    { at: 0.36, channel: C.smile, target: 0 },
  ],
  thinking: [
    { at: 0, channel: C.nod, impulse: -1.1 },
  ],
  presenting: [
    { at: 0, channel: C.glancePitch, target: 1 },
    { at: 0, channel: C.lift, impulse: 0.14 },
    { at: 0.02, channel: C.trayTilt, impulse: 1.3 },
    { at: 0.06, channel: C.mittens, impulse: 3.6 },
    { at: 0.34, channel: C.glancePitch, target: 0 },
  ],
  'no-match': [
    { at: 0, channel: C.glancePitch, target: 0.8 },
    { at: 0.24, channel: C.glancePitch, target: 0 },
    { at: 0.28, channel: C.shrug, target: 1 },
    { at: 0.32, channel: C.shake, target: 1 },
    { at: 0.47, channel: C.shake, target: -1 },
    { at: 0.62, channel: C.shake, target: 0.8 },
    { at: 0.77, channel: C.shake, target: -0.6 },
    { at: 0.9, channel: C.shake, target: 0 },
    { at: 0.86, channel: C.shrug, target: 0 },
  ],
  goodbye: [
    { at: 0, channel: C.smile, target: -0.14 },
    { at: 0.04, channel: C.bow, target: 1 },
    { at: 0.06, channel: C.nod, impulse: 0.9 },
    { at: 0.5, channel: C.bow, target: 0 },
    { at: 0.7, channel: C.smile, target: 0 },
  ],
  selection: [
    { at: 0, channel: C.glanceYaw, target: 1, scaled: true },
    { at: 0.05, channel: C.nod, impulse: 2.2 },
    { at: 1.1, channel: C.glanceYaw, target: 0 },
  ],
};
