// Real browser check of the wardrobe designer page's opening (marketing/wardrobe-hero.ts), at 1440×900 with the mouse and
// 375×812 by touch: the empty carcass is drawn for the size typed, the page still scrolls, a line drawn up the middle
// becomes a divider (Undo takes it back), and Build it in 3D opens the editor on the piece as drawn.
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
      assert.match(await card.locator('svg.sk-svg').getAttribute('aria-label'), /240 by 240 cm/, `${width}: drawn before any script`);
      assert.ok(await card.locator('.skc-panel').count() >= 3, `${width}: its sides, top and base are drawn`);
      assert.equal(await card.locator('.skc-front, .skc-rail, .skc-shelf').count(), 0, `${width}: nothing is put inside`);
      await page.waitForLoadState('networkidle'); await page.waitForTimeout(500);

      // The page scrolls: on a phone, by a swipe beside the drawing.
      const cdp = touch && await page.context().newCDPSession(page);
      const swipe = async (points) => {
        if (!touch) { await page.mouse.move(...points[0]); await page.mouse.down(); for (const p of points.slice(1)) await page.mouse.move(...p, { steps: 4 }); await page.mouse.up(); return; }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: points[0][0], y: points[0][1] }] });
        for (const [x, y] of points.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x, y }] }); await page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      const head = await page.locator('.wardrobe-hero h1').boundingBox();
      if (touch) await swipe(Array.from({ length: 11 }, (_, k) => [Math.round(head.x / 2), Math.round(head.y + head.height / 2 + 200 - 25 * k)]));
      else { await page.mouse.move(head.x + 20, head.y + 10); await page.mouse.wheel(0, 250); }
      await page.waitForTimeout(700);
      assert.ok(await page.evaluate(() => scrollY) > 100, `${width}: the page scrolls`);
      await page.evaluate(() => scrollTo(0, 0));

      // A size typed: drawn again, and Build it in 3D points at it.
      await page.locator('.wardrobe-measurements input[name="w"]').fill('180'); await page.waitForTimeout(700);
      assert.match(await card.locator('svg.sk-svg').getAttribute('aria-label'), /180 by 240 cm/, `${width}: drawn again at 180 cm`);
      assert.equal((await spec()).width, 180, `${width}: Build it in 3D opens the 180 cm wardrobe`);
      await page.locator('.wardrobe-measurements input[name="h"]').fill('20'); await page.waitForTimeout(700);
      assert.match(await page.locator('.wardrobe-planner-status').textContent(), /Enter a height between 40 and 300 cm/, `${width}: a size out of range says so`);
      await page.locator('.wardrobe-measurements input[name="h"]').fill('240'); await page.waitForTimeout(700);
      await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);

      // A line drawn up the middle: a divider, two bays in what Build it in 3D opens; Undo takes it back.
      const panels = await card.locator('.skc-panel').evaluateAll(es => es.map(e => e.getBoundingClientRect()).map(r => [r.left, r.top, r.right, r.bottom]));
      const [l, t, r, b] = [Math.min(...panels.map(p => p[0])), Math.min(...panels.map(p => p[1])), Math.max(...panels.map(p => p[2])), Math.max(...panels.map(p => p[3]))];
      const mid = Math.round((l + r) / 2), line = Array.from({ length: 9 }, (_, k) => [mid, Math.round(t + 8 + (b - t - 16) * k / 8)]);
      const before = await page.evaluate(() => scrollY);
      await swipe(line); await page.waitForTimeout(400);
      assert.equal(await page.evaluate(() => scrollY), before, `${width}: drawing does not scroll the page`);
      assert.equal((await spec()).layout.axis, 'v', `${width}: the line became a divider`);
      await page.locator('[data-wardrobe-undo]').click();
      assert.equal((await spec()).layout.axis, undefined, `${width}: Undo takes it back`);
      await swipe(line); await page.waitForTimeout(400);
      await page.screenshot({ path: `${shots}/wardrobe-hero-${width}.png` });

      // Build it in 3D: the editor, on the same piece.
      await (touch ? build.tap({ noWaitAfter: true }) : build.click({ noWaitAfter: true }));
      await page.waitForURL(/\/editor/);
      await page.waitForFunction(() => { try { return window.furnidraw.describe().wardrobes.length > 0; } catch { return false; } }, null, { timeout: 60000 });
      const piece = await page.evaluate(() => window.furnidraw.describe().wardrobes[0]);
      assert.equal(await page.locator('[data-editor-id="toolbar"]').getAttribute('data-context'),'wardrobe');
      assert.equal(piece.width, 180, `${width}: the editor's piece is 180 cm`);
      assert.equal(piece.sections.length, 2, `${width}: two bays, as drawn`);
      assert.ok(piece.sections.every(s => !s.fittings.length), `${width}: nothing else put inside`);
      await page.waitForTimeout(1500);
      await page.screenshot({ path: `${shots}/wardrobe-hero-editor-${width}.png` });
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Wardrobe designer drawing ${width}×${height} passed`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
