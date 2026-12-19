// Real browser check: a sketch that cannot be built (here 280 cm in a 260 cm room) says why on the sketch sheet itself, at
// 1440×900 with the mouse and 375×812 by touch. The editor's toast is under the sheet, so the reason must be in the
// sheet's status line; the sheet stays open and nothing is added. A change to the drawing takes the reason away.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(10000);
      // The intro card is check-sketch-ink.cjs's: not here.
      await page.addInitScript(() => localStorage.setItem('furnidraw.intros', JSON.stringify({ sketch: 999 })));
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 }, wardrobes: [{ width: 120, height: 230, depth: 60, doors: "hinged" }] })));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(800);
      const pieces = () => page.evaluate(() => window.furnidraw.describe().wardrobes?.length ?? 0);
      const before = await pieces();
      await el('add-furniture-btn').click();
      await page.locator('[data-sketch-new]').first().click();
      const sheet = page.locator('.sketch-sheet'), status = sheet.locator('.sk-status');
      await sheet.waitFor({ state: 'visible' });
      // A phone shows no Start from…: the piece is put on all the same.
      await sheet.locator('.sk-start').evaluate(b => b.click());
      await sheet.locator('[data-sketch-template]').first().evaluate(b => b.click());
      const tall = sheet.locator('[data-frame="h"]');
      if (touch) await sheet.locator('.sk-rail [data-bar-show="size"]').click();
      await tall.fill('280'); await tall.dispatchEvent('change'); await page.waitForTimeout(200);
      assert.equal(await tall.inputValue(), '280', `${width}: the sketch is 280 tall`);
      const build = sheet.locator('[data-act="build"]');
      assert.ok(await build.isEnabled(), `${width}: Build in 3D can be pressed`);
      await build.click(); await page.waitForTimeout(400);
      assert.ok(await sheet.isVisible(), `${width}: the sheet stays open`);
      assert.match(await status.textContent(), /does not fit in the room/, `${width}: the sheet says why it was not built`);
      assert.ok(await status.evaluate(s => s.classList.contains('is-bad')), `${width}: said as a problem`);
      assert.equal(await pieces(), before, `${width}: nothing was added`);
      await page.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/sketch-build-refused-${width}.png` });
      await tall.fill('220'); await tall.dispatchEvent('change'); await page.waitForTimeout(200);
      assert.doesNotMatch(await status.textContent(), /does not fit/, `${width}: a change to the drawing takes the reason away`);
      await build.click(); await page.waitForTimeout(600);
      assert.ok(!(await sheet.isVisible()), `${width}: a piece that fits is built and the sheet closes`);
      assert.equal(await pieces(), before + 1, `${width}: the piece was added`);
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Sketch build refused ${width}×${height} passed`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
