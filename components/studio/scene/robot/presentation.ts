import * as THREE from 'three';
import type { StudioAssistantInput } from '@/lib/studio-contract';
import profile from './runtime-profile.json';
import { CARD_LAYOUT, createCards } from './cards';
import { beatsBetween, readMotionState, HIDDEN_PHASES, type MotionState } from './motion/beats';
import { createRig, MOTION, type PoseTransform } from './motion/rig';
import type { RobotAsset, RobotPose, RobotPresentation } from './types';

/** Seconds the dismissal pose holds before the robot returns to neutral. */
export const DISMISS_HOLD = 0.6;
/** Longest frame step; a longer gap (a stalled tab) is treated as this. */
const MAX_FRAME = 0.1;
const moving = profile.bindings.filter((binding) => binding.moving);
const poses = Object.fromEntries(Object.entries(profile.poses).map(([name, nodes]) => [name,
  moving.map((binding) => {
    const trs = nodes[binding.name as keyof typeof nodes];
    if (!trs || ![...trs.translation, ...trs.rotationXyzw, ...trs.scale].every(Number.isFinite)
      || trs.scale.some((value) => value !== 1) || Math.abs(Math.hypot(...trs.rotationXyzw) - 1) > 1e-6) throw new Error('Invalid robot pose subset');
    return { position: new THREE.Vector3().fromArray(trs.translation), rotation: new THREE.Quaternion().fromArray(trs.rotationXyzw).normalize() };
  }),
])) as Record<RobotPose, PoseTransform[]>;

export interface PresentationOptions {
  /** Seed for blinks and saccades; the default keeps runs reproducible. */
  seed?: number;
}

/**
 * Transform-only presentation: spring-driven poses, idle life, pointer gaze and
 * beats, plus the tray projector. No timer, transport, source text or RAF; the
 * only material writes are the projector's and shards' own brightness.
 */
export function createPresentation(asset: RobotAsset, options: PresentationOptions = {}): RobotPresentation {
  const owned = createCards(asset.bindings.get('APA_tray')!);
  let rig: ReturnType<typeof createRig>;
  try { rig = createRig(asset, owned, moving.map((binding) => binding.name), Object.values(poses), options.seed); } catch (error) { owned.dispose(); throw error; }
  let latest: StudioAssistantInput | null = null;
  let state: MotionState | null = null;
  let reduced = false;
  let disposed = false;
  let settledTarget: RobotPose = 'neutral';
  let dismissEpoch: number | null = null;
  let dismissAt: number | null = null;
  // A field, not a closure variable: V8 updates the double in place every frame.
  const clock = { last: 0, synced: false };

  function begin(pose: RobotPose) { rig.setPose(poses[pose]); }
  function settle() {
    if (disposed) return;
    dismissEpoch = null; dismissAt = null; clock.synced = false;
    begin(settledTarget);
    rig.settle();
  }
  function glanceToward(index: number) {
    const yaw = THREE.MathUtils.degToRad(0.4 * (CARD_LAYOUT.angles[index] ?? 0));
    return Math.max(-MOTION.glanceClamp, Math.min(MOTION.glanceClamp, yaw));
  }
  return {
    asset, cards: owned.cards,
    apply(input, reducedMotion, forceSettle = false) {
      if (disposed) return;
      const previous = latest;
      const { snapshot } = input;
      const hits = snapshot.run.hits;
      if (hits.length > 4 || snapshot.count !== hits.length || new Set(hits.map((hit) => hit.key)).size !== hits.length
        || hits.some((hit, i) => hit.rank !== i + 1) || (hits.length > 0 && !snapshot.run.runId)) throw new Error('Invalid assistant marker snapshot');
      const show = input.panelOpen && snapshot.tray === 'hits' && !HIDDEN_PHASES.includes(snapshot.run.phase);
      let replaced = false;
      owned.cards.forEach((card, i) => {
        const hit = show ? hits[i] : undefined;
        const identity = hit ? JSON.stringify([snapshot.run.runId, hit.key]) : null;
        if (card.userData.identity !== identity) {
          replaced = true;
          if (hit) rig.launchShard(i, i * CARD_LAYOUT.rise.stagger); else rig.restShard(i);
        }
        card.visible = Boolean(hit);
        // Never retain passage text, score or source records in WebGL.
        card.userData = hit ? { identity, runId: snapshot.run.runId, key: hit.key, rank: hit.rank } : { identity: null };
      });
      owned.cards.forEach((card, i) => rig.setSelection(i, Number(card.visible && card.userData.key === snapshot.run.selectedKey), replaced));
      const previousTarget = settledTarget;
      // An open panel with no question yet is attention ("summoned"), not neutral.
      settledTarget = input.panelOpen ? (snapshot.pose === 'idle' || snapshot.pose === 'dismissal' ? 'attention' : snapshot.pose)
        : input.attentionRequested ? 'attention' : 'neutral';
      const semanticChange = !previous || previous.panelOpen !== input.panelOpen
        || (dismissEpoch !== null && previous.presentationEpoch !== input.presentationEpoch)
        || previous.snapshot.run.runId !== snapshot.run.runId || previousTarget !== settledTarget;
      const next = readMotionState(input);
      const beats = beatsBetween(state, next);
      state = next;
      latest = input;
      rig.setState(next);
      if (semanticChange) {
        dismissEpoch = previous?.panelOpen && !input.panelOpen && settledTarget === 'neutral' ? input.presentationEpoch : null;
        dismissAt = dismissEpoch === null ? null : rig.time + DISMISS_HOLD;
        begin(dismissEpoch === null ? settledTarget : 'dismissal');
      }
      // OFF is deliberately inert. Initial/late attachment and suspension adopt data settled.
      const settleNow = !previous || forceSettle || reducedMotion || (reduced && !reducedMotion);
      reduced = reducedMotion;
      if (settleNow) { settle(); return; }
      for (const beat of beats) rig.trigger(beat, beat === 'selection' ? glanceToward(next.selected) : 1);
    },
    settle,
    advance(now) {
      if (disposed) return false;
      if (!Number.isFinite(now)) { settle(); return false; }
      if (reduced || !latest) return false;
      // The first frame after creation or a settle only syncs the clock, so it leaves the settled pose exact.
      const dt = clock.synced ? Math.min(Math.max((now - clock.last) / 1000, 0), MAX_FRAME) : 0;
      clock.last = now; clock.synced = true;
      rig.advance(dt);
      if (dismissAt !== null && rig.time >= dismissAt) {
        dismissAt = null;
        if (dismissEpoch !== null && latest.presentationEpoch === dismissEpoch && !latest.panelOpen) { dismissEpoch = null; begin(settledTarget); }
      }
      // Idle life counts as motion: the robot animates while visible and motion is allowed.
      return true;
    },
    setPointer(ndc) {
      if (disposed) return;
      if (!ndc || !Number.isFinite(ndc.x) || !Number.isFinite(ndc.y)) { rig.setPointer(0, 0, false); return; }
      // Values exceed +/-1 outside the canvas; clamp to the visible frame.
      rig.setPointer(Math.max(-1, Math.min(1, ndc.x)), Math.max(-1, Math.min(1, ndc.y)), true);
    },
    get time() { return rig.time; },
    readAnchors(headOut, trayOut) {
      rig.readAnchors(headOut, trayOut);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      dismissAt = null;
      try { rig.dispose(); } finally { owned.dispose(); }
    },
  };
}
