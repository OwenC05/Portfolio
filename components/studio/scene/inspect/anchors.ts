import { Vector3, type Object3D, type PerspectiveCamera } from 'three';
import type { InspectObject, InspectProjection } from '@/lib/studio-contract';
import type { StudioModel } from '../types';
import { SYNC } from '../robot/motion/rig';

export function projectInspectRoom(model: StudioModel, camera: PerspectiveCamera, width: number, height: number): InspectProjection {
  const point = new Vector3();
  const project = (object: Object3D, x: number, y: number, z: number) => {
    point.set(x, y, z).applyMatrix4(object.matrixWorld).project(camera);
    return { x: (point.x + 1) * width / 2, y: (1 - point.y) * height / 2 };
  };
  const portrait = width < height && width < 768;
  const face = (id: string) => model.targets.find(target => target.id === id)!.surface;
  const anchors: Record<InspectObject, { x: number; y: number }> = {
    research: project(face('studio'), portrait ? 0 : .49, portrait ? .49 : 0, 0),
    projects: project(face(portrait ? 'dissertation' : 'copilot'), 0, -.49, 0),
    coffee: project(model.scene.getObjectByName('Coffee on coaster')!, 0, .18, 0),
    keyboards: project(model.scene.getObjectByName('Compact frosted pastel keyboard')!, 0, .11, .10),
    music: project(model.scene.getObjectByName('Listening headphones on desk')!, 0, 0, 0),
  };
  const screens = model.targets.map(({surface}) => {
    const xs: number[] = [], ys: number[] = [];
    for (const x of [-.5, .5]) for (const y of [-.5, .5]) {
      point.set(x, y, 0).applyMatrix4(surface.matrixWorld).project(camera);
      xs.push((point.x + 1) * width / 2); ys.push((1 - point.y) * height / 2);
    }
    return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  });
  return { width, height, beatSeconds: SYNC.beat, pins: anchors, screens };
}
