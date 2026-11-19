// Assistant framing at 1024x768 (and 1280x800): screenshot with the dialog hidden, plus the dialog's box.
import { join } from 'node:path';
import { launch, connect, newPage, navigate, waitForRoom, waitForRobot, ask, screenshot, evaluate, sleep, canvasData } from './studio-cdp.mjs';
const browser = await launch({ port: 9356, profile: join(process.env.TEMP, 'studio-frame1024') });
const cdp = await connect(browser.wsUrl);
try {
  for (const [width, height] of [[1024, 768], [1280, 800]]) {
    const page = await newPage(cdp, { width, height, dpr: 1 });
    await navigate(page, 'http://localhost:4211/studio');
    await waitForRoom(page); await waitForRobot(page);
    await ask(page, 'What have you built with retrieval?');
    await sleep(800);
    const dialog = await evaluate(page, "(() => { const d = [...document.querySelectorAll('dialog')].find((x) => x.open) ?? document.querySelector('[role=dialog]'); if (!d) return null; const r = d.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; })()");
    await screenshot(page, `frame-${width}-ask.jpg`);
    await evaluate(page, "document.querySelectorAll('dialog, [role=dialog]').forEach((d) => { d.style.visibility = 'hidden' })");
    await sleep(300);
    await screenshot(page, `frame-${width}-scene.jpg`);
    const d = await canvasData(page);
    console.log(width, height, 'dialog', JSON.stringify(dialog), 'view', d.studioAssistantView, 'yaw', d.studioYaw, 'fov', d.studioFov);
    await page.close();
  }
} finally { cdp.close(); browser.proc.kill(); }
