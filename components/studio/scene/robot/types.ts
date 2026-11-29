import type * as THREE from 'three';
import type { StudioAssistantInput } from '@/lib/studio-contract';

export type RobotPose = 'neutral' | 'attention' | 'sources' | 'no-match' | 'dismissal';
export interface RobotAsset {
  root: THREE.Group;
  bindings: ReadonlyMap<string, THREE.Object3D>;
  occluders: THREE.Mesh[];
  activationSurfaces: THREE.Mesh[];
  dispose(): void;
}
export interface RobotPresentation {
  readonly asset: RobotAsset;
  readonly cards: readonly THREE.Mesh[];
  apply(input: StudioAssistantInput, reducedMotion: boolean, settle?: boolean): void;
  settle(): void;
  advance(now: number): boolean;
  /** PROTOTYPE: the motion clock in seconds, so the glow can breathe on the idle beat. */
  readonly time: number;
  /** Pointer in normalised device coordinates (-1..1) for the robot's gaze; null returns to idle gaze. */
  setPointer(ndc: { readonly x: number; readonly y: number } | null): void;
  /** Writes the current world-space anchors: head (visor) centre and tray centre. */
  readAnchors(head: THREE.Vector3, tray: THREE.Vector3): void;
  dispose(): void;
}
