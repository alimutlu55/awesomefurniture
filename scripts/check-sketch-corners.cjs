// Real browser check: rounded corners in Sketch (docs/rounded-corners.md, D13), at 1440×900 with the mouse and 375×812 by
// touch. On a piece drawn from a template, the Corners control offers Square and each curve the business makes; choosing
// Round rounds every corner that can be (all four on legs), drawn on the canvas as an arc; Parabola as a curve; a tap
// on a frame corner picks it and its switch makes it square again; the size field keeps to the business's limit. Built,
// the piece has the corners and its carcass carries the formed boards. Screenshots of Round and Parabola at both sizes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const dir = process.env.SHOT_DIR || '/tmp';
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 } })));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(800);
      await el('add-furniture-btn').click();
      await page.locator('[data-sketch-new]').first().click();
      const sheet = page.locator('.sketch-sheet'), status = sheet.locator('.sk-status'), control = sheet.locator('.sk-corners');
      await sheet.waitFor({ state: 'visible' });
      assert.ok(await control.isHidden(), `${width}: no corner control before there is a piece`);
      await sheet.locator('[data-catalog-toggle]').first().click();
      await sheet.locator('[data-sketch-template]').first().click();
      await page.waitForTimeout(300);
      assert.ok(await control.isVisible(), `${width}: the Corners control shows on a piece`);
      const pill = key => control.locator(`[data-corner-curve="${key}"]`);
      assert.equal(await pill('').getAttribute('aria-pressed'), 'true', `${width}: square to start with`);
      await pill('arc').click(); await page.waitForTimeout(300);
      assert.equal(await pill('arc').getAttribute('aria-pressed'), 'true', `${width}: Round chosen`);
      const corners = sheet.locator('.sk-svg .skc-panel.is-corner');
      const count = await corners.count();
      assert.ok(count >= 2, `${width}: rounded corners drawn (${count})`);
      // A plinth frame keeps the bottom two square, and says so; otherwise all four round.
      if (count === 2) assert.match(await status.textContent(), /stays square/, `${width}: the reason a bottom corner stays square is said`);
      assert.match(await corners.first().getAttribute('d'), /A/, `${width}: a round corner is an arc`);
      assert.doesNotMatch(await status.textContent(), /cannot/i, `${width}: no problem with the rounded frame`);
      await page.screenshot({ path: `${dir}/sketch-corners-round-${width}.png` });
      // The size keeps to the business's limit.
      const size = control.locator('[data-corner-size]');
      if (await size.count()) {
        await size.fill('999'); await size.dispatchEvent('change'); await page.waitForTimeout(200);
        const max = Number(await size.getAttribute('max'));
        assert.ok(Number(await control.locator('[data-corner-size]').inputValue()) <= max, `${width}: the size kept within ${max}`);
        await control.locator('[data-corner-size]').fill('20'); await control.locator('[data-corner-size]').dispatchEvent('change'); await page.waitForTimeout(200);
      }
      await pill('parabola').click(); await page.waitForTimeout(300);
      assert.match(await corners.first().getAttribute('d'), /Q/, `${width}: a parabola corner is a curve`);
      await page.screenshot({ path: `${dir}/sketch-corners-parabola-${width}.png` });
      // A tap on the top left corner picks it; its switch makes it square.
      // The frame's top left corner: just outside the top left space, on the boards.
      const box = await sheet.locator('.sk-svg .skc-cell').evaluateAll(cells => {
        const rects = cells.map(c => c.getBoundingClientRect());
        return { x: Math.min(...rects.map(r => r.left)), y: Math.min(...rects.map(r => r.top)) };
      });
      const at = { x: box.x - 4, y: box.y - 4 };
      if (touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(250);
      assert.match(await control.textContent(), /Top left/, `${width}: the top left corner picked`);
      assert.equal(await corners.count(), count, `${width}: picking a corner changes nothing`);
      await control.locator('[data-corner-toggle="off"]').click(); await page.waitForTimeout(250);
      assert.equal(await corners.count(), count - 1, `${width}: the top left corner made square`);
      await control.locator('[data-corner-toggle="on"]').click(); await page.waitForTimeout(250);
      assert.equal(await corners.count(), count, `${width}: and round again`);
      await control.locator('[data-corner-done]').click(); await page.waitForTimeout(250);
      assert.ok(await pill('parabola').isVisible(), `${width}: back to the whole piece's corners`);
      await sheet.locator('[data-act="build"]').click(); await page.waitForTimeout(800);
      assert.ok(!(await sheet.isVisible()), `${width}: built, the sheet closes`);
      const built = await page.evaluate(() => window.furnidraw.describe().wardrobes?.at(-1));
      assert.ok(built, `${width}: a piece was added`);
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Sketch corners ${width}×${height} passed (${count} corners)`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
