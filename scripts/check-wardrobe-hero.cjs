// Real browser check of the wardrobe designer page's opening (marketing/wardrobe-hero.ts), at 1440×900 with the mouse and
// 375×812 by touch: the page still scrolls over the drawing; a size typed draws the wardrobe again; a space tapped and
// changed is kept when the size changes after (stretched, a door too wide made a pair); Build it in 3D opens the editor on
// the same piece.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const shots = process.env.SHOT_DIR || '/tmp', base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(30000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(base + '/wardrobe-designer/');
      const card = page.locator('.wardrobe-sketch'), pop = card.locator('.sk-pop'), build = page.locator('.wardrobe-build');
      await card.locator('.sketch-sheet.is-inline').waitFor(); await page.waitForTimeout(800);
      const press = loc => (touch ? loc.tap({ noWaitAfter: true }) : loc.click({ noWaitAfter: true }));
      const spec = async () => JSON.parse(decodeURIComponent((await build.getAttribute('href')).split('#spec=')[1])).wardrobes[0];
      assert.equal((await spec()).width, 240, `${width}: the 240 cm wardrobe opens`);

      // A swipe that starts on the drawing scrolls the page and picks nothing.
      const box = await card.boundingBox(), x = Math.round(box.x + box.width / 2), y = Math.round(Math.min(height - 60, box.y + 120));
      if (touch) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 25 * k }] }); await page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else { await page.mouse.move(x, y); await page.mouse.wheel(0, 250); }
      await page.waitForTimeout(700);
      assert.ok(await page.evaluate(() => scrollY) > 100, `${width}: the page scrolls over the drawing`);
      assert.ok(!(await pop.isVisible()), `${width}: a swipe picks nothing`);
      await page.evaluate(() => scrollTo(0, 0));

      // A new size: drawn again for it.
      const field = page.locator('.wardrobe-measurements input[name="w"]');
      await field.fill('180'); await page.waitForTimeout(900);
      assert.equal((await spec()).width, 180, `${width}: drawn again at 180 cm`);

      // A space tapped and made drawers; then a wider size keeps it, every door still buildable.
      await card.scrollIntoViewIfNeeded();
      const cells = await card.locator('[data-cell]').evaluateAll(rs => rs.map(r => { const b = r.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2, h: b.height, left: b.x }; }));
      const left = Math.min(...cells.map(c => c.left)), first = cells.filter(c => c.left < left + 5).sort((a, b) => b.h - a.h)[0];
      if (touch) await page.touchscreen.tap(first.x, first.y); else await page.mouse.click(first.x, first.y);
      await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600);
      await press(pop.locator('[data-fill="drawers"]')); await page.waitForTimeout(600);
      assert.ok(await page.locator('[data-wardrobe-redraw]').isVisible(), `${width}: Draw it again is offered once a space is changed`);
      await field.fill('200'); await page.waitForTimeout(900);
      const changed = await spec();
      assert.equal(changed.width, 200, `${width}: stretched to 200 cm`);
      assert.match(JSON.stringify(changed.layout.a), /"drawers"/, `${width}: the first bay keeps its drawers`);
      assert.equal(await build.getAttribute('aria-disabled'), null, `${width}: Build it in 3D can be pressed`);
      await page.screenshot({ path: `${shots}/wardrobe-hero-${width}.png` });

      // Build it in 3D: the editor, on the same piece.
      await press(build);
      await page.waitForURL(/\/editor/);
      await page.waitForFunction(() => { try { return window.furnidraw.describe().wardrobes.length > 0; } catch { return false; } }, null, { timeout: 60000 });
      const piece = await page.evaluate(() => window.furnidraw.describe().wardrobes[0]);
      assert.equal(piece.width, 200, `${width}: the editor's piece is 200 cm`);
      assert.equal(piece.sections.length, 3, `${width}: in three bays`);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${shots}/wardrobe-hero-editor-${width}.png` });
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Wardrobe designer Sketch ${width}×${height} passed`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
