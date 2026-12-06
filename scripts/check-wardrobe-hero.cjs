// Real browser check of the wardrobe designer page's opening (marketing/wardrobe-hero.ts), at 1440×900 with the mouse and
// 375×812 by touch: the empty carcass is drawn for the size typed, the page scrolls over the drawing, and Build it in 3D
// opens the editor on that carcass, with nothing put inside.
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
      const card = page.locator('.wardrobe-sketch'), build = page.locator('.wardrobe-build');
      const spec = async () => JSON.parse(decodeURIComponent((await build.getAttribute('href')).split('#spec=')[1])).wardrobes[0];
      assert.match(await card.locator('svg').getAttribute('aria-label'), /240 by 240 cm/, `${width}: drawn before any script`);
      assert.ok(await card.locator('.skc-panel').count() >= 3, `${width}: its sides, top and base are drawn`);
      assert.equal(await card.locator('.skc-front, .skc-rail, .skc-shelf').count(), 0, `${width}: nothing is put inside`);
      await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);

      // A swipe that starts on the drawing scrolls the page.
      const box = await card.boundingBox(), x = Math.round(box.x + box.width / 2), y = Math.round(Math.min(height - 60, box.y + 120));
      if (touch) {
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let k = 1; k <= 10; k++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y: y - 25 * k }] }); await page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else { await page.mouse.move(x, y); await page.mouse.wheel(0, 250); }
      await page.waitForTimeout(700);
      assert.ok(await page.evaluate(() => scrollY) > 100, `${width}: the page scrolls over the drawing`);
      await page.evaluate(() => scrollTo(0, 0));

      // A size typed: drawn again, and Build it in 3D points at it.
      await page.locator('.wardrobe-measurements input[name="w"]').fill('180'); await page.waitForTimeout(700);
      assert.match(await card.locator('svg').getAttribute('aria-label'), /180 by 240 cm/, `${width}: drawn again at 180 cm`);
      assert.equal((await spec()).width, 180, `${width}: Build it in 3D opens the 180 cm wardrobe`);
      await page.locator('.wardrobe-measurements input[name="h"]').fill('20'); await page.waitForTimeout(700);
      assert.match(await page.locator('.wardrobe-planner-status').textContent(), /Enter a height between 40 and 300 cm/, `${width}: a size out of range says so`);
      await page.locator('.wardrobe-measurements input[name="h"]').fill('240'); await page.waitForTimeout(700);
      await card.scrollIntoViewIfNeeded();
      await page.screenshot({ path: `${shots}/wardrobe-hero-${width}.png` });

      // Build it in 3D: the editor, on the same piece.
      await (touch ? build.tap({ noWaitAfter: true }) : build.click({ noWaitAfter: true }));
      await page.waitForURL(/\/editor/);
      await page.waitForFunction(() => { try { return window.furnidraw.describe().wardrobes.length > 0; } catch { return false; } }, null, { timeout: 60000 });
      const piece = await page.evaluate(() => window.furnidraw.describe().wardrobes[0]);
      assert.equal(piece.width, 180, `${width}: the editor's piece is 180 cm`);
      assert.equal(piece.sections.length, 1, `${width}: one empty bay, as drawn`);
      assert.equal(piece.sections[0].fittings.length, 0, `${width}: nothing inside`);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${shots}/wardrobe-hero-editor-${width}.png` });
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Wardrobe designer drawing ${width}×${height} passed`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
