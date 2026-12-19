// Real browser check: the toolbar's drawer (src/presentation/editor/toolbar-drawer.ts). Its handle is pulled up and down
// or tapped on a phone, rested on or clicked with a mouse, and worked by keyboard; every action is a tile on the screen.
// Screenshots go to SHOT_DIR when it is set.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height, locale] of [[320, 568, 'en'], [390, 844, 'de'], [844, 390, 'en'], [1440, 900, 'en']]) {
      const touch = width <= 900;
      const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, locale });
      page.setDefaultTimeout(20000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, wardrobes: [{ width: 200, height: 230, depth: 60, doors: 'hinged' }] })));
      const bar = page.locator('[data-editor-id="toolbar"]'), handle = bar.locator('.toolbar-handle'), drawer = page.locator('.contextual-drawer');
      const open = (want, why) => drawer.waitFor({ state: want ? 'visible' : 'hidden', timeout: 5000 }).catch(() => assert.fail(`${width}: ${why}`));
      /** Every transition on the bar and the drawer has ended. */
      const still = () => page.evaluate(() => Promise.all(document.querySelector('#editor-root').shadowRoot.getAnimations()
        .filter(a => a.effect.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {}))));
      await page.locator('[data-editor-id="add-furniture-btn"]').waitFor({ timeout: 60000 });
      await page.evaluate(() => document.fonts.ready);
      const view = await page.locator('[data-editor-id="view"]').boundingBox();
      const chosen = () => page.waitForFunction(() => document.querySelector('#editor-root').shadowRoot
        .querySelector('[data-editor-id="toolbar"]').dataset.context === 'wardrobe', null, { timeout: 5000 }).then(() => true, () => false);
      for (let tries = 0; tries < 5 && await bar.getAttribute('data-context') !== 'wardrobe'; tries++) {
        const x = view.x + view.width / 2, y = view.y + view.height * .45;
        if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        await chosen();
      }
      assert.equal(await bar.getAttribute('data-context'), 'wardrobe', `${width}: the wardrobe is chosen`);
      await handle.waitFor();
      assert.equal(await bar.locator('.tb[data-action="more"]').count(), 0, `${width}: More takes no tool's place`);
      const grip = async () => { const b = await handle.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

      if (touch) {
        const cdp = await page.context().newCDPSession(page);
        const send = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
        const pull = async dy => {
          const { x, y } = await grip();
          await send('touchStart', x, y);
          for (let i = 1; i <= 6; i++) await send('touchMove', x, y + dy * i / 6);
          await send('touchEnd');
          await still();
        };
        await pull(-14); await open(false, 'a small pull goes back');
        await pull(-110); await open(true, 'a pull up opens the drawer');
        await pull(14); await open(true, 'a small pull down leaves it open');
        await pull(75); await open(false, 'a pull down closes it');
        await handle.tap(); await open(true, 'a tap opens it');
        await still(); await handle.tap(); await open(false, 'a tap closes it');
        await still(); await handle.tap(); await open(true, 'it opens again');
      } else {
        const at = await grip(), away = { x: 300, y: 300 };
        await page.mouse.move(at.x, at.y); await open(true, 'a mouse resting on the handle opens it');
        await still();
        const tile = await drawer.locator('button').first().boundingBox();
        await page.mouse.move(tile.x + tile.width / 2, tile.y + tile.height / 2, { steps: 8 });
        await page.waitForTimeout(450); await open(true, 'it stays while the mouse is on a tile');
        await page.mouse.move(away.x, away.y); await open(false, 'it closes when the mouse leaves');
        await still();
        await page.mouse.move(at.x, at.y); await open(true, 'it opens again');
        await page.mouse.down(); await page.mouse.up();
        await page.mouse.move(away.x, away.y);
        await page.waitForTimeout(450); await open(true, 'a click on the handle keeps it open');
        await page.keyboard.press('Escape'); await open(false, 'Escape closes it');
        await still();
        await handle.focus(); await page.keyboard.press('Enter'); await open(true, 'Enter opens it');
        const active = () => page.evaluate(() => document.querySelector('#editor-root').shadowRoot.activeElement?.dataset.action);
        const first = await active();
        await page.keyboard.press('ArrowRight');
        assert.notEqual(await active(), first, 'an arrow goes to the next tile');
        await page.keyboard.press('ArrowLeft');
        assert.equal(await active(), first, 'and back');
      }
      await still();
      const tiles = await drawer.locator('button').evaluateAll(bs => bs.map(b => {
        const r = b.getBoundingClientRect(), t = b.querySelector('span'), range = document.createRange(); range.selectNodeContents(t);
        return { action: b.dataset.action, x: r.x, right: r.right, y: r.y, bottom: r.bottom, text: range.getBoundingClientRect().width, width: r.width };
      }));
      const frame = await bar.boundingBox();
      assert.ok(['open-fronts', 'drawings', 'handles', 'duplicate', 'reset', 'remove'].every(k => tiles.some(t => t.action === k)), `${width}: every action has a tile`);
      for (const t of tiles) {
        assert.ok(t.x >= 0 && t.right <= width && t.text <= t.width, `${width}: ${t.action} and its label fit: ${JSON.stringify(t)}`);
        assert.ok(t.y >= 0 && t.bottom <= frame.y, `${width}: ${t.action} stands above the bar: ${JSON.stringify(t)}`);
      }
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/toolbar-drawer-${width}.png` });
      const remove = drawer.locator('[data-action="remove"]');
      if (touch) await remove.tap(); else await remove.click();
      await page.waitForFunction(() => document.querySelector('#editor-root').shadowRoot.querySelector('[data-editor-id="toolbar"]').dataset.context === 'none');
      await open(false, 'choosing an action closes it');
      assert.equal(await handle.count(), 0, `${width}: nothing chosen, no handle`);
      assert.deepEqual(errors, []);
      console.log(`PASS ${width} ${locale}: handle, tiles and actions`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
