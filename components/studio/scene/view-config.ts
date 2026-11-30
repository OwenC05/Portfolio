import type { AssistantViewConfiguration, StudioViewConfiguration } from './types';

/**
 * Art-owned framing for the enclosed studio. Heading zero faces -Z, positive yaw
 * looks right (+X), positive pitch looks up; angles are degrees. The eye never
 * translates, so every occlusion relationship in the room is authored for this point.
 * Rationale and sightline arithmetic: design/studio-v2/scene-art-direction.md.
 */
export const STUDIO_VIEW: StudioViewConfiguration = {
  // About 1.35 m above the floor at two units per metre, one metre back from the desk edge.
  eye: [-0.7, 2.8, 3.4],
  desktopFov: 58,
  mobileFov: 64,
  desktopHome: { yaw: -4, pitch: -6 },
  mobileHome: { yaw: -13, pitch: -8 },
  yawBounds: [-38, 58],
  pitchBounds: [-16, 12],
  near: 0.1,
  far: 30,
};

/**
 * Art-owned framing while the assistant is open. The eye stays at STUDIO_VIEW.eye; yaw and
 * pitch are solved each layout so the robot's head lands at (headX, headY) of the scene.
 * Desktop leaves the left of the room for the chat window (north-star frame 07); the phone
 * view centres the robot in the upper part of the screen, above the bottom sheet (frame 08).
 * Opening and closing ease over LOOK.transitions.assistantMs (render/look.ts).
 */
export const ASSISTANT_VIEW: AssistantViewConfiguration = {
  // Visor centre of the apprentice at rest: the head anchor the living robot publishes in its
  // neutral pose (robot/motion/rig.ts). verify-controller.mjs checks it stays within 5 cm.
  focus: [0.748, 2.981, -0.082],
  desktop: { headX: 0.62, headY: 0.40, fov: 40 },
  phone: { headX: 0.5, headY: 0.22, fov: 48 },
};

/** Framing from the two project sheets reviewed in round 2. Offsets use normalised device coordinates. */
export const PROJECT_VIEW = {
  turnMs: 650,
  dockedRail: { ndcY: 0.05, widthShare: 0.75, heightShare: 0.46, minFov: 30, maxFov: 58, dim: 0.9 },
  stackedRail: { top: 0.04, widthShare: 0.74, heightShare: 0.34, minFov: 40, maxFov: 74, dim: 1 },
  screen: { ndcY: 0.02, desktopFov: 34, phoneFov: 46, dim: 0.5 },
};

/** The first view arrives from the left of the visitor's home heading, at a fixed eye. */
export const ARRIVAL_VIEW = {
  leftDegrees: 12,
  durationMs: 1400,
  fadeMs: 900,
  maxFrameMs: 50,
  robotWaitMs: 800,
  phoneOpen: { yaw: 17, pitch: -8 },
  phoneHoldMs: 1400,
  phoneTurnMs: 1800,
  easeInOutCubic: (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2,
  easeOutCubic: (progress: number) => 1 - (1 - progress) ** 3,
};
