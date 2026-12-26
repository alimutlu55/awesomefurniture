// Run beside Vite: MOBILE_TEST_URL=http://127.0.0.1:5173 node scripts/render-room-pictures.cjs [room...]
// The gallery's room pictures (public/onboarding/<room>.jpg): each ready-made room as its card opens it, photographed in the
// editor's own 3D view from a little to one side. Nothing is drawn. Run it after a room, or how one is built, has changed.
const { chromium } = require('playwright');
const fs = require('node:fs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const out = process.env.OUT || 'public/onboarding';
const width = 800, height = 500;
/** Where the eye stands, radians: to the right of the middle, a little over the furniture. */
const FROM = { az: .3, el: .2, padding: .78 };
/** A room better seen from the other side: what it is about stands along its right wall. */
const FROM_LEFT = new Set([]);
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2, reducedMotion: 'reduce' });
    await page.routeWebSocket('**/*', ws => ws.close());
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.origin !== base) return route.abort();
      if (!url.pathname.endsWith('/camera-controller.js')) return route.continue();
      // The camera set to a pose of ours, by its own fitting.
      const response = await route.fetch(), was = await response.text(), at = 'function resize() {';
      if (!was.includes(at)) throw Error('camera-controller.js has no ' + at);
      await route.fulfill({ response, body: was.replace(at, 'window.roomView = (az, el, padding) => { const box = sceneBox(); cameraApply(fittedCamera(az, el, padding, { ...box, x: box.x - box.w * .06, y: box.h * .4 })); };\n    ' + at) });
    });
    await page.goto(base + '/editor.html');
    const rooms = await page.evaluate(async () => (await import('/src/ideas/domain/rooms/room-templates.ts')).ROOM_TEMPLATES.map(room => room.id));
    for (const room of rooms.filter(id => process.argv.length <= 2 || process.argv.slice(2).includes(id))) {
      await page.goto(`${base}/editor.html?starter=room&room=${room}`);
      await page.waitForFunction(() => window.roomView && window.furnidraw?.build, null, { timeout: 60000 });
      await page.waitForTimeout(2500);
      // The room as a whole: a start link opens on its main piece, all else faded.
      await page.keyboard.press('Escape');
      await page.waitForTimeout(700);
      // The 3D view alone: all else in the editor's page is put away.
      await page.locator('[data-editor-id="c"]').evaluate(canvas => {
        const root = canvas.getRootNode();
        for (let el = canvas; el; el = el.parentElement) for (const other of el.parentElement?.children ?? root.children) if (other !== el) other.style?.setProperty('display', 'none', 'important');
        for (const other of document.body.children) if (!other.contains(root.host)) other.style.display = 'none';
      });
      await page.evaluate(({ az, el, padding }) => window.roomView(az, el, padding), { ...FROM, az: FROM_LEFT.has(room) ? -FROM.az : FROM.az });
      await page.waitForTimeout(700);
      const shot = await page.screenshot({ type: 'jpeg', quality: 82, scale: 'css' });
      fs.writeFileSync(`${out}/${room}.jpg`, shot);
      console.log(room, Math.round(shot.length / 1024) + ' kB');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
