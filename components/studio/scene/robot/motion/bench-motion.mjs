// Micro-benchmark for the robot motion layer. CPU only; no WebGL, so it times
// advance() alone, not rendering. Run: node --expose-gc components/studio/scene/robot/motion/bench-motion.mjs
import { PerformanceObserver, performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import * as THREE from 'three';
import { realAsset, input, presentationModule } from '../test-support.mjs';

function probe(p, start, count) {
  let clock = start;
  for (let i = 0; i < count; i++) { clock += 1000 / 60; p.advance(clock); }
  return process.memoryUsage().heapUsed;
}

export async function benchMotion({ frames = 20000, warmup = 3000, gcFrames = 300000 } = {}) {
  const asset = await realAsset();
  const p = presentationModule.createPresentation(asset);
  const camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 30);
  camera.position.set(-0.7, 2.8, 3.4); camera.lookAt(0.8, 2.8, -0.2); camera.updateMatrixWorld(true);
  asset.root.updateMatrixWorld(true);
  // Worst realistic frame: open panel, sources presenting, pointer gaze with a camera, a beat running.
  p.apply(input({ count: 4, panelOpen: false }), false);
  p.apply(input({ count: 4, selected: 'key-1' }), false);
  p.cards[0].parent.children.find((child) => child.name === 'AssistantTrayProjector').onBeforeRender(null, null, camera);
  let now = 0, x = 0;
  const step = () => {
    now += 1000 / 60; x = Math.sin(now / 900);
    p.setPointer({ x, y: 0.2 });
    p.advance(now);
  };
  for (let i = 0; i < warmup; i++) step();
  const times = new Float64Array(frames);
  for (let i = 0; i < frames; i++) {
    const start = performance.now(); step(); times[i] = performance.now() - start;
  }
  const sorted = Array.from(times).sort((a, b) => a - b);
  const mean = sorted.reduce((sum, value) => sum + value, 0) / frames;
  const timing = { frames, meanMs: mean, p50Ms: sorted[Math.floor(frames * 0.5)], p99Ms: sorted[Math.floor(frames * 0.99)], maxMs: sorted.at(-1) };

  // Allocation probe: a long loop of advance() with no other work. Zero per-frame
  // allocation means no young-generation collections; any garbage shows up as scavenges.
  const gcEvents = [];
  const observer = new PerformanceObserver((list) => gcEvents.push(...list.getEntries()));
  observer.observe({ entryTypes: ['gc'] });
  globalThis.gc?.();
  await new Promise((resolve) => setTimeout(resolve, 50));
  gcEvents.length = 0;
  const heapBefore = process.memoryUsage().heapUsed;
  // Pointer fixed so the probe measures advance() itself, not this harness's object literals.
  // The clock is a block-local, uncaptured variable: a closure-captured counter would itself box.
  p.setPointer({ x: 0.4, y: 0.2 });
  const heapAfter = probe(p, now, gcFrames);
  await new Promise((resolve) => setTimeout(resolve, 50));
  observer.disconnect();
  const allocation = { frames: gcFrames, gcEvents: gcEvents.length, heapDeltaBytes: heapAfter - heapBefore, bytesPerFrame: Math.max(0, heapAfter - heapBefore) / gcFrames };
  p.dispose(); asset.dispose();
  return { timing, allocation };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(await benchMotion(), null, 2));
}
