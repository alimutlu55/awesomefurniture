// Real browser check: a chosen door leaf's toolbar (P1-05b) at 1440×900 and 375×812. Hinge side hangs
// the door on its other side and 2 doors makes it a pair, each redrawn at once and undone in one step (the doors look as they did);
// Handle opens the door's own handle choice in the side panel. Then a kitchen run (lib/kitchen-door-run.cjs): Hinge side,
// 2 doors and the bin on kitchen doors, each undone. Screenshots go to SHOT_DIR when it is set.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const { kitchenFrontType, kitchenLeafTools } = require('./lib/kitchen-door-run.cjs');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, wardrobes: [{ width: 60, height: 230, depth: 60, doors: 'hinged' }] })));
      const el = id => page.locator(`[data-editor-id="${id}"]`), app = el('app'), toolbar = el('toolbar');
      await el('view').waitFor(); await page.waitForTimeout(3000);
      const view = await el('view').boundingBox(), fy = touch ? .56 : .4;
      const tap = async (fx, y = fy) => {
        const x = view.x + view.width * fx, yy = view.y + view.height * y;
        if (touch) await page.touchscreen.tap(x, yy); else await page.mouse.click(x, yy);
        await page.waitForTimeout(400);
      };
      const press = async locator => { if (touch) await locator.tap(); else await locator.click(); await page.waitForTimeout(500); };
      // A leaf tool on the bar, or under the More a phone folds it into (contextual-toolbar.js fit()).
      const tool = async key => {
        const button = toolbar.locator(`.contextual-actions [data-action="${key}"]`);
        if (await button.isVisible()) return press(button);
        await press(toolbar.locator('.contextual-actions [data-action="more"]'));
        return press(page.locator(`.contextual-popover [data-action="${key}"]`));
      };
      // The doors as drawn: the part of the view the wardrobe stands in, without the toolbar or labels.
      // How much of it differs between two shots: the share of pixels whose brightness moved by more than a little.
      const differ = (a, b) => page.evaluate(async ([a, b]) => {
        const read = async data => { const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode();
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0);
          return g.getImageData(0, 0, c.width, c.height).data; };
        const [p, q] = [await read(a), await read(b)], luma = (d, i) => d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11;
        let n = 0; for (let i = 0; i < p.length; i += 4) if (Math.abs(luma(p, i) - luma(q, i)) > 24) n++;
        return n / (p.length / 4);
      }, [a.toString('base64'), b.toString('base64')]);
      const changed = async (a, b) => await differ(a, b) > .001;
      // The doors look as they did once the view has settled (a sheet or menu fading out tints the whole scene for a moment).
      const settled = async before => {
        for (let k = 0; k < 8; k++) { if (await differ(await doors(), before) < .0002) return true; await page.waitForTimeout(250); }
        return false;
      };
      const doors = () => page.screenshot({ clip: { x: view.x + view.width * .25, y: view.y + view.height * (touch ? .38 : .2), width: view.width * .5, height: view.height * (touch ? .1 : .3) } });
      const leaf = () => app.getAttribute('data-leaf');
      // A tile of the open drawer, read and the drawer shut again.
      const inMore = async (key, attribute) => {
        const more = toolbar.locator('.contextual-actions [data-action="more"]');
        await press(more);
        if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leaf-more-${key}-${width}x${height}.png` });
        const value = await page.locator(`.contextual-popover [data-action="${key}"]`).getAttribute(attribute);
        await press(more);
        return value;
      };
      for (let k = 0; k < 3 && !await leaf(); k++) await tap(.5);
      assert.equal(await leaf(), '0.0.0', `${width}: the door is chosen`);
      assert.equal(await toolbar.getAttribute('data-context'), 'leaf', `${width}: the toolbar is the door's`);
      // Every front has a drawer's bar; how many doors hang in the opening, and its hinge side, are in More.
      assert.deepEqual(await toolbar.locator('.contextual-actions button:not([data-overflow])').evaluateAll(es => es.map(e => e.dataset.action)), ['resize', 'leaf-front', 'leaf-material', 'leaf-open', 'more']);
      assert.equal(await inMore('leaves-1', 'aria-checked'), 'true', `${width}: the opening's count is marked`);
      const single = await doors();
      // Hinge side: drawn at once, one undo step back.
      const side = async () => (await toolbar.innerText()).match(/hinges (left|right)/)?.[1], first = await side();
      assert.ok(first, `${width}: the bar says which side the door hangs on`);
      await tool('leaf-hinge');
      assert.ok(await changed(await doors(), single), `${width}: the door hangs on its other side`);
      assert.equal(await side(), first === 'left' ? 'right' : 'left', `${width}: and now says the other`);
      assert.equal(await leaf(), '0.0.0', `${width}: the door stays chosen`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leaf-hinge-${width}x${height}.png` });
      await press(el('undo2'));
      assert.ok(await settled(single), `${width}: one undo hangs it back`);
      // 2 doors: a pair, one hung on each side, so there is no side to choose; one undo makes it one door again.
      await tool('leaves-2');
      assert.ok(await changed(await doors(), single), `${width}: a pair closes the opening`);
      assert.equal(await inMore('leaves-2', 'aria-checked'), 'true', `${width}: the pair is marked`);
      assert.equal(await inMore('leaf-hinge', 'data-blocked'), 'A pair hangs one door on each side.', `${width}: a pair has no side to choose`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leaf-pair-${width}x${height}.png` });
      await press(el('undo2'));
      for (let k = 0; k < 3 && !await leaf(); k++) await tap(.5);
      assert.ok(await settled(single), `${width}: one undo makes it one door again`);
      // How it opens (C4), in its Front panel: a 2 m wardrobe door cannot be a lift-up front, and says why; it can be a fixed panel.
      await tool('leaf-front');
      const opens = page.locator('[data-wardrobe-controls="leaf-panel"] .leaf-panel');
      assert.equal(await opens.locator('[data-front-type="lift-up"]').isDisabled(), true, `${width}: a tall door is no lift-up front`);
      assert.match(await opens.locator('[data-front-type-why="lift-up"]').textContent() ?? '', /60 cm high at most/, `${width}: and the panel says why`);
      assert.equal(await opens.locator('[data-front-type="fixed"]').isDisabled(), false, `${width}: it can be a fixed panel`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leaf-opens-${width}x${height}.png` });
      await page.keyboard.press('Escape'); await page.waitForTimeout(400);
      // Handle: this door's own handle choice, in the side panel (leaf-popovers.ts).
      await tool('leaf-front');
      await press(page.locator('[data-front-tab="handle"]'));
      assert.equal(await el('left').getAttribute('data-context-section'), 'leaf-front', `${width}: the door's handle choice opens`);
      assert.ok(await page.locator('[data-leaf-handle-kind]').count() > 0, `${width}: its handles are offered`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leaf-handle-${width}x${height}.png` });
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Leaf toolbar ${width}×${height} passed`);
      // A kitchen run: a base cupboard's, a wall cabinet's and a fridge housing's door take the same tools (C3).
      await kitchenLeafTools(browser, width, height, touch);
      await kitchenFrontType(browser, width, height, touch);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
