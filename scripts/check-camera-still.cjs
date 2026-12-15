// Real browser check: the camera moves only when the user moves it. Three points of the room are followed on screen while
// furniture is chosen, its panels are opened and closed, fittings and furniture are added and the mode is switched, at
// 1440×900 with the mouse and at 375×812 by touch: none may leave its place, measured from the middle of the view (a
// phone's sheet makes the view shorter, so its middle goes up with it). A double click on empty space, which asks for the
// whole scene, must still move it.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const SPEC = { specVersion: 1, room: { width: 420, depth: 360, height: 260 }, wardrobes: [{ width: 200, height: 230, depth: 60 }] };
// On a phone the furniture keeps its size on screen as a sheet takes part of the view; what stands nearer or farther than
// it shifts by a few pixels.
const SHEET = 45;
(async () => {
  const browser = await chromium.launch({ headless: true, channel: process.env.CHROME_PATH ? undefined : 'chromium', executablePath: process.env.CHROME_PATH,
    args: process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] : [] });
  try {
    const moved = [];
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch }), errors = [];
      page.on('pageerror', e => errors.push(e.message)); page.setDefaultTimeout(8000);
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/editor.html');
      await page.waitForFunction(() => window.furnidraw?.build && window.__furnidrawEditor, null, { timeout: 60000 }); await page.waitForTimeout(1500);
      const built = await page.evaluate(spec => window.furnidraw.build(spec), SPEC);
      assert.ok(built.ok, JSON.stringify(built)); await page.waitForTimeout(2500);
      const view = () => page.locator('[data-editor-id="view"]').boundingBox();
      const tap = async (fx, fy) => { const v = await view(), x = v.x + v.width * fx, y = v.y + v.height * fy; if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); };
      const press = async locator => { if (touch) await locator.tap(); else await locator.click(); };
      const tool = async key => {
        const button = page.locator(`[data-editor-id="toolbar"] [data-action="${key}"]:visible`).first();
        if (!await button.count()) { await press(page.locator('[data-action="more"]:visible').first()); await page.waitForTimeout(400); }
        await press(page.locator(`[data-action="${key}"]:visible`).first());
      };
      const where = () => page.locator('[data-editor-id="view"]').evaluate(v => {
        const { width: w, height: h } = v.getBoundingClientRect();
        return [[0, 0, 0], [150, 0, 100], [-100, 220, -100]].map(p => { const at = window.__furnidrawEditor.projectPoint(...p); return [(at.x - .5) * w, (at.y - .5) * h]; });
      });
      const apart = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));
      /** Does `act`, and watches the points while anything could still be flying. */
      const still = async (name, act) => {
        const before = await where(); await act();
        let most = 0;
        for (let i = 0; i < 14; i++) { await page.waitForTimeout(90); most = Math.max(most, apart(before, await where())); }
        console.log(`${width}: ${name}: ${most.toFixed(1)} px`);
        if (most > (touch ? SHEET : 1.5)) moved.push(`${width}: ${name} moved the view ${most.toFixed(1)} px`);
      };
      // The user's own view: turned a little and zoomed.
      if (!touch) {
        await page.mouse.move(width * .9, height * .25); await page.mouse.down(); await page.mouse.move(width * .9 - 90, height * .25 + 40, { steps: 8 }); await page.mouse.up();
        await page.mouse.move(width * .5, height * .45); await page.mouse.wheel(0, -200); await page.waitForTimeout(1200);
      }
      await still('choose the wardrobe', () => tap(.5, .45));
      for (const key of ['fronts', 'handles', 'resize']) {
        await still('open ' + key, () => tool(key));
        await still('close ' + key, () => page.keyboard.press('Escape'));
        if (!await page.locator('[data-editor-id="toolbar"] [data-action="resize"]:visible, [data-action="more"]:visible').count()) await still('choose again', () => tap(.5, .45));
      }
      await still('open Add item', () => tool('add-item'));
      const card = page.locator('[data-editor-id="pop2"] .mobile-add-products [data-m]:visible').first();
      await still('add a fitting', () => press(card));
      await still('close the panels', async () => { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); });
      await still('switch to Room', () => press(page.locator('[data-view-mode="studio"]').first()));
      await still('choose a wall', () => tap(touch ? .5 : .3, .22));
      await still('switch to Furniture', () => press(page.locator('[data-view-mode="furniture"]').first()));
      await still('open Add furniture', () => press(page.locator('[data-editor-id="add-furniture-btn"]').first()));
      const pieces = () => page.evaluate(() => window.__furnidrawEditor.scene().wardrobes.length), had = await pieces();
      await still('add a wardrobe', async () => {
        await press(page.locator('[data-fc-category="wardrobe"]:visible').first()); await page.waitForTimeout(300);
        await press(page.getByRole('button', { name: 'Empty rectangular wardrobe', exact: true }));
      });
      assert.equal(await pieces(), had + 1, 'a wardrobe was added');
      await still('undo', () => press(page.locator('[data-editor-id="undo2"]:visible').first()));
      if (!touch) {
        const before = await where(); await page.mouse.dblclick(width * .5, 90); await page.waitForTimeout(1500);
        const after = apart(before, await where()); console.log(`${width}: double click on empty space: ${after.toFixed(1)} px`);
        assert.ok(after > 5, 'a double click on empty space still shows everything');
      }
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}-${width}.png` });
      assert.deepEqual(errors, []); await page.close();
    }
    assert.deepEqual(moved, [], 'the camera moved by itself');
    console.log('Camera: it moves only when the user moves it.');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
