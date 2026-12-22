// Real browser check: a shelf added behind a door leaves the door whole (fronts-kept.ts). Add item, Shelf, twice, on a
// wardrobe with one door and one with a pair, and on a kitchen base and wall cabinet, with the mouse at 1440×900 and by
// touch at 375×812: the doors `describe()` reports are the same before and after, and Undo takes the shelf out alone.
// Starts its own Vite server (vite-dev-server.mjs). SHOT_DIR=<folder> keeps a picture of each, shut and open.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const pieces = [
  ['wardrobe-one-door', { wardrobes: [{ width: 55, height: 200, depth: 60, doors: 'hinged' }] }],
  ['wardrobe-pair', { wardrobes: [{ width: 100, height: 200, depth: 60, doors: 'hinged' }] }],
  ['kitchen-base', { kitchen: [{ unit: 'base', width: 60, steps: [{ do: 'doors', layout: 'bay' }] }] }],
  ['kitchen-wall', { kitchen: [{ unit: 'upper', width: 60, steps: [{ do: 'doors', layout: 'bay' }] }] }, .25],
];
(async () => {
  const { startDevServer } = await import('./vite-dev-server.mjs');
  const dev = await startDevServer();
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) for (const [name, spec, high = .45] of pieces) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      page.setDefaultTimeout(15000);
      const errors = [], at = `${name} at ${width}`; page.on('pageerror', e => errors.push(e.message));
      await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, body: '{}' }));
      await page.goto(`http://localhost:${dev.port}/#spec=` + encodeURIComponent(JSON.stringify({ specVersion: 1, ...spec })));
      const el = id => page.locator(`[data-editor-id="${id}"]`), use = l => touch ? l.tap() : l.click();
      await page.locator('[data-editor-id="toolbar"] [data-action]:visible').first().waitFor(); await page.waitForTimeout(900);
      const read = () => page.evaluate(() => { const r = window.furnidraw.describe(), p = r.wardrobes[0]; return { doors: p.doors.filter(d => d.leaves > 0), boards: p.boards.length }; });
      const shot = async what => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/${name}-${width}-${what}.png` }); };
      const before = await read();
      assert.ok(before.doors.length, `${at}: has a door`);
      await shot('0-before');
      const view = await el('view').boundingBox(), x = view.x + view.width / 2, y = view.y + view.height * high;
      if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
      await page.waitForTimeout(700);
      for (const n of [1, 2]) {
        const card = el('pop2').locator('[data-m="shelf"]:visible, [data-a="shelf"]:visible').first();
        // On a phone the panel stays over the toolbar after the first shelf: the card is there to tap again.
        if (!await card.isVisible()) await use(page.locator('[data-editor-id="toolbar"] [data-action="add-item"]:visible, .lbl.add:visible').first());
        await use(card);
        await page.waitForTimeout(500);
        const now = await read();
        assert.equal(now.boards, before.boards + n, `${at}: shelf ${n} is in`);
        assert.deepEqual(now.doors, before.doors, `${at}: the doors are as they were with ${n} in`);
      }
      // Adding opens the doors, so the shelf is seen.
      await shot('1-open');
      await el('open').evaluate(b => b.click()); await page.waitForTimeout(1200); await shot('2-shut');
      await el('undo2').evaluate(b => b.click()); await page.waitForTimeout(400);
      const undone = await read();
      assert.equal(undone.boards, before.boards + 1, `${at}: Undo takes out the last shelf`); assert.deepEqual(undone.doors, before.doors, `${at}: and leaves the doors`);
      assert.deepEqual(errors, [], at);
      console.log(`PASS ${at}`);
      await page.close();
    }
  } finally { await browser.close(); await dev.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
