// Real browser check: a room with one piece can always be given another. With nothing selected the bar is the room's and
// leads with Add furniture; a piece picked there stands beside the first. A tap on the piece brings its own tools, and
// the way back beside its name brings Add furniture again. Screenshots go to SHOT_DIR when it is set.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { selectFurniture } = require('./lib/select-furniture.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const wardrobe = { wardrobes: [{ width: 200, height: 230, depth: 60 }] }, kitchen = { kitchen: [{ unit: 'base' }] };
    for (const [width, height, locale, kind, spec] of [[1440, 900, 'en', 'wardrobe', wardrobe], [375, 812, 'en', 'wardrobe', wardrobe], [320, 700, 'de', 'wardrobe', wardrobe], [375, 812, 'en', 'kitchen', kitchen]]) {
      const touch = width < 900, at = `${width} ${locale} ${kind}`;
      const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, locale, reducedMotion: 'reduce' });
      page.setDefaultTimeout(30000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      const press = target => touch ? target.tap() : target.click();
      const shot = name => process.env.SHOT_DIR && page.screenshot({ path: `${process.env.SHOT_DIR}/add-second-${kind}-${width}-${name}.png` });
      const el = id => page.locator(`[data-editor-id="${id}"]`), bar = el('toolbar'), add = bar.locator('.contextual-actions [data-action="add"]:visible');
      const pieces = () => page.evaluate(() => window.furnidraw.describe().wardrobes.length);
      await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400 }, ...spec })));
      await add.waitFor({ timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      assert.equal(await pieces(), 1);
      const tools = await bar.locator('.contextual-actions .tb:visible').evaluateAll(bs => bs.map(b => {
        const s = b.querySelector('span'), r = b.getBoundingClientRect(), range = document.createRange(); range.selectNodeContents(s);
        return { key: b.dataset.action, text: s.textContent, fits: range.getBoundingClientRect().width <= r.width && r.x >= 0 && r.right <= innerWidth + 1 };
      }));
      assert.equal(tools[0].key, 'add', `${at}: Add furniture leads`);
      assert.ok(tools.every(t => t.fits), `${at}: every label fits: ${JSON.stringify(tools)}`);
      await shot('room');
      await selectFurniture(page, { touch });
      assert.ok(await bar.locator('[data-action="add-item"]:visible').count(), `${at}: the selected piece has its own tools`);
      assert.equal(await add.count(), 0);
      await shot('selected');
      await page.keyboard.press('Escape');
      await add.waitFor();
      // Finish and Doors for the room work on a single piece too.
      for (const action of ['all-finish', 'all-doors']) {
        // A tool whose label does not fit a narrow phone's bar is in More.
        const onBar = bar.locator(`[data-action="${action}"]:visible`);
        if (await onBar.count()) await press(onBar);
        else { await press(bar.locator('[data-action="more"]:visible')); await press(page.locator(`.contextual-drawer [data-action="${action}"]:visible`)); }
        await el('left').waitFor(); await el('left-close').evaluate(b => b.click()); await add.waitFor();
      }
      await press(add);
      const sheet = el('pop2');
      await press(sheet.locator('[data-fc-category="wardrobe"]:visible').first());
      const card = sheet.locator('button[data-product-category="wardrobe"]:visible').first();
      await card.waitFor(); await shot('sheet'); await press(card);
      await page.waitForFunction(() => window.furnidraw.describe().wardrobes.length === 2);
      await shot('two');
      assert.deepEqual(errors, []);
      console.log(`PASS ${at}: ${tools.map(t => t.text).join(' | ')}`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
