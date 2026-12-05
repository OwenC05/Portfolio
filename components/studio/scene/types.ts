import type * as THREE from 'three';
import type { InspectTag, ProjectId } from '@/lib/studio-contract';

export type ScreenId = ProjectId | 'studio';

export interface StudioTarget {
  id: ScreenId;
  surface: THREE.Mesh;
  /** Dedicated unlit border material, excluded from static instancing. */
  border: THREE.MeshBasicMaterial;
}

export interface StudioModel {
  scene: THREE.Scene;
  targets: StudioTarget[];
  /** Original world-space mesh bounds, retained before the procedural room is batched. */
  inspectBounds?: Record<InspectTag, THREE.Box3>;
  /** Live opaque blockers after batching; excludes target faces and dedicated highlight planes. */
  occluders: THREE.Mesh[];
  /** Optional live surfaces; generated cards are blockers only. */
  assistant?: { activationSurfaces: readonly THREE.Mesh[]; occluders: readonly THREE.Mesh[] };
}

export type SceneActivation = { kind: 'project'; projectId: ProjectId } | { kind: 'assistant' } | { kind: 'research' };

/** A validated, placed pilot with its own idempotent imported-resource owner. */
export interface StudioPilotAsset {
  root: THREE.Group;
  dispose(): void;
}

/** Artistic framing is authored by the room owner; angles are degrees. */
export interface StudioViewConfiguration {
  eye: readonly [number, number, number];
  desktopFov: number;
  mobileFov: number;
  desktopHome: { yaw: number; pitch: number };
  mobileHome: { yaw: number; pitch: number };
  yawBounds: readonly [number, number];
  pitchBounds: readonly [number, number];
  near: number;
  far: number;
}

/** Where the robot's head lands on screen while the assistant is open, for one layout. */
export interface AssistantFraming {
  /** Head centre as a fraction of the scene width, from the left. */
  headX: number;
  /** Head centre as a fraction of the scene height, from the top. */
  headY: number;
  /** Vertical field of view in degrees. */
  fov: number;
}

/** Art-owned assistant view: rotation and field of view only, from the fixed STUDIO_VIEW eye. */
export interface AssistantViewConfiguration {
  /** World-space point that is framed: the robot's visor centre at rest. */
  focus: readonly [number, number, number];
  desktop: AssistantFraming;
  /** Used when the viewport is 640 px wide or less, or the scene is portrait. */
  phone: AssistantFraming;
}
