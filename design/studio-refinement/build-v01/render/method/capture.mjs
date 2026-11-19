// Captures idle and Ask states at the two reference sizes.
// Usage: node capture.mjs <outDir> [tag] [port]; FORCE_DIRECT=1 hides half-float render targets so
// the pipeline takes its direct fallback (post on/off comparison without code changes).
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch, connect, newPage, navigate, waitForRoom, waitForRobot, waitFor, ask, screenshot, canvasData, evaluate, sleep, WEBGL_RENDERER } from './studio-cdp.mjs';

const [outDir, tag = 'v', port = '4211'] = process.argv.slice(2);
const forceDirect = process.env.FORCE_DIRECT === '1';
const sizes = (process.env.SIZES ?? 'desktop,phone').split(',');
const states = (process.env.STATES ?? 'idle,ask').split(',');
const ext = process.env.EXT ?? 'png';
const probe = forceDirect ? `(() => {
  const hidden = new Set(['EXT_color_buffer_float', 'EXT_color_buffer_half_float']);
  const original = WebGL2RenderingContext.prototype.getExtension;
  WebGL2RenderingContext.prototype.getExtension = function (name) { return hidden.has(name) ? null : original.call(this, name); };
})();` : '';
mkdirSync(outDir, { recursive: true });
const browser = await launch({ port: 9336, profile: join(process.env.TEMP, 'studio-cdp-profile-capture') });
const cdp = await connect(browser.wsUrl);
const record = { browser: browser.version, forceDirect, captures: [] };
const CANVAS = "document.querySelector('canvas')";
const settle = async (page) => { await waitFor(page, `${CANVAS}?.dataset.studioLoopMode === 'on-demand'`, 30000).catch(() => {}); await sleep(400); };
try {
  for (const [name, width, height, dpr] of [['desktop', 1440, 900, 2], ['phone', 390, 844, 1.5]].filter(([n]) => sizes.includes(n))) {
    const page = await newPage(cdp, { width, height, dpr, probe });
    record.webgl ??= await evaluate(page, WEBGL_RENDERER);
    await navigate(page, `http://localhost:${port}/studio`);
    await waitForRoom(page);
    await waitForRobot(page);
    await settle(page);
    // Robot silhouette crops (CSS px), at twice the device scale, for the halo and stair-step check.
    const crops = { 'desktop-idle': { x: 1010, y: 200, width: 240, height: 280 }, 'desktop-ask': { x: 720, y: 140, width: 380, height: 520 },
      'phone-ask': { x: 70, y: 40, width: 250, height: 380 } };
    const crop = async (key) => {
      const clip = crops[key];
      if (!clip) return;
      await page.s('Page.bringToFront');
      const { data } = await page.s('Page.captureScreenshot', { ...(ext === 'png' ? { format: 'png' } : { format: 'jpeg', quality: 92 }), clip: { ...clip, scale: 2 } });
      writeFileSync(join(outDir, `${tag}-${key}-robot-crop.${ext}`), Buffer.from(data, 'base64'));
    };
    if (states.includes('idle')) {
      const idle = join(outDir, `${tag}-${name}-idle.${ext}`);
      await screenshot(page, idle);
      record.captures.push({ state: 'idle', name, file: idle, data: await canvasData(page) });
      await crop(`${name}-idle`);
    }
    if (states.includes('ask')) {
      await ask(page, 'What have you built with retrieval?');
      await settle(page);
      const asked = join(outDir, `${tag}-${name}-ask.${ext}`);
      await screenshot(page, asked);
      record.captures.push({ state: 'ask', name, file: asked, data: await canvasData(page) });
      // The same frame with the panel hidden for the capture only, to show the scene's framing and dim.
      await evaluate(page, "document.querySelectorAll('dialog').forEach((d) => { d.style.visibility = 'hidden' }); document.documentElement.style.setProperty('--capture', '1')");
      await sleep(300);
      const scene = join(outDir, `${tag}-${name}-ask-scene.${ext}`);
      await screenshot(page, scene);
      record.captures.push({ state: 'ask-scene', name, file: scene, data: await canvasData(page) });
      await crop(`${name}-ask`);
    }
    await page.close();
  }
} finally {
  writeFileSync(join(outDir, `${tag}-capture.json`), JSON.stringify(record, null, 2));
  cdp.close();
  browser.proc.kill();
}
for (const c of record.captures) {
  const d = c.data;
  console.log(c.state, c.name, d.studioRenderPath, d.studioRenderFallback || '-', d.studioLoopMode, 'draws', d.studioDrawCalls, 'tris', d.studioTriangles,
    'fov', d.studioFov, 'yaw', Number(d.studioYaw).toFixed(2), 'pitch', Number(d.studioPitch).toFixed(2), 'dim', d.studioDim, 'view', d.studioAssistantView, 'rooms', d.studioRoomRenders);
}
console.log(record.webgl);
