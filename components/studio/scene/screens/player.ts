import type { CanvasTexture, MeshBasicMaterial } from 'three';
import type { StudioTarget } from '../types';
import { LIVE_LAYER, ROOM_LAYER } from '../render/pipeline';
import { createCopilot } from './copilot';
import { createDissertation } from './dissertation';
import { createResearch } from './research';
import { createTypeforge } from './typeforge';
import type { Fonts, ScreenFace } from './paint';

const builders = { studio: createResearch, dissertation: createDissertation, copilot: createCopilot, typeforge: createTypeforge };
const interval = 1000 / 30;

export function createScreenPlayer(host: HTMLElement, targets: readonly StudioTarget[], wake: () => void) {
  const document = host.ownerDocument;
  const styles = document.defaultView!.getComputedStyle(host);
  const fonts: Fonts = { ui: styles.getPropertyValue('--font-hanken').trim(), mono: styles.getPropertyValue('--font-plex-mono').trim() };
  const requests = [fonts.ui, fonts.mono].flatMap(family => [400, 500].map(weight => `${weight} 20px ${family}`));
  const entries = targets.map(({id, surface}) => {
    const material = surface.material as MeshBasicMaterial;
    const texture = material.map as CanvasTexture<HTMLCanvasElement>;
    // CPU-backed paint avoids a GPU canvas readback when WebGL uploads a changed monitor.
    const context = texture.image.getContext('2d', { alpha: false, willReadFrequently: true });
    if (!context) throw new Error('Missing monitor canvas context');
    return { id, surface, material, texture, context, face: null as ScreenFace | null };
  });
  let status: 'loading' | 'ready' | 'unavailable' = 'loading';
  let disposed = false, refresh = true;
  let origin: number | null = null, lastSample = -Infinity, wasStill: boolean | null = null;
  function fontsArrived(event: FontFaceSetLoadEvent) {
    const relevant = event.fontfaces.some(f => [fonts.ui, fonts.mono].some(family => family.includes(f.family.replace(/['"]/g, ''))));
    if (status !== 'loading' && relevant && requests.every(request => document.fonts.check(request))) {
      status = 'ready'; refresh = true; wake();
    }
  }
  document.fonts.addEventListener('loadingdone', fontsArrived);
  // With a failed font request the room remains available. A later successful load
  // rebuilds all cached lettering the next time the room is visible.
  void Promise.allSettled(requests.map(request => document.fonts.load(request))).then(results => {
    if (disposed) return;
    status = results.every(result => result.status === 'fulfilled' && result.value.length > 0) ? 'ready' : 'unavailable';
    wake();
  });

  return {
    get status() { return status; },
    draw(now: number, still: boolean) {
      if (status !== 'ready' || disposed) return false;
      const changedMode = wasStill !== still;
      if (!refresh && !changedMode && (still || now - lastSample < interval - 1e-6)) return false;
      origin ??= now;
      wasStill = still; lastSample = now;
      let changed = false;
      for (const entry of entries) {
        if (refresh || !entry.face) entry.face = builders[entry.id](entry.context, fonts);
        if (changedMode) entry.surface.layers.set(still ? ROOM_LAYER : LIVE_LAYER);
        if (entry.face.draw(still ? entry.face.still : (now - origin) / 1000, still)) {
          entry.texture.needsUpdate = true;
          changed = true;
        }
      }
      refresh = false;
      return changed;
    },
    // The cached room compositor applies this linear multiplier to room pixels.
    // Live display faces need the same factor; the direct path uses exposure only.
    dim(value: number) {
      for (const {material} of entries) material.color.setScalar(value);
    },
    dispose() {
      disposed = true;
      document.fonts.removeEventListener('loadingdone', fontsArrived);
    },
  };
}
