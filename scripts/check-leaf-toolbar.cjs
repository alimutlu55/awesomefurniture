// Real browser check: a chosen door leaf's toolbar (P1-05b) at 1440×900 and 375×812. Leaves makes its opening one leaf,
// Hinge side hangs that leaf on its other side, each redrawn at once and undone in one step (the doors look as they did);
// Handle opens the door's own handle choice in the side panel. Then a kitchen run (lib/kitchen-door-run.cjs): Hinge side,
// Doors › 2 doors and Take door off on kitchen doors, each undone. Screenshots go to SHOT_DIR when it is set.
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
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, wardrobes: [{ width: 200, height: 230, depth: 60, doors: 'hinged' }] })));
      const el = id => page.locator(`[data-editor-id="${id}"]`), app = el('app'), toolbar = el('toolbar');
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(800);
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
      await tap(.5, .4); await tap(.62);
      assert.equal(await app.getAttribute('data-leaf'), '0.0.1', `${width}: the right leaf is chosen`);
      assert.equal(await toolbar.getAttribute('data-context'), 'leaf', `${width}: the toolbar is the leaf's`);
      // A leaf of a pair has no Hinge side (one leaf hangs each side): its tools are built from what it can do (D7), so the
      // tool is not there rather than hidden; it comes back once the opening is one leaf (below). A phone folds what does not
      // fit into an added More (contextual-toolbar.js fit()), which is not a tool of the leaf.
      assert.deepEqual(await toolbar.locator('.contextual-actions button:not([data-overflow])').evaluateAll(es => es.map(e => e.dataset.action)), ['leaf-front', 'leaf-material', 'leaf-open', 'leaf-leaves', 'more']);
      const shut = await doors();
      // Leaves: the opening as one leaf; the chosen right leaf is gone, so the one left is chosen.
      await tool('leaf-leaves');
      const menu = page.locator('.contextual-popover[role="menu"]');
      assert.deepEqual(await menu.locator('[data-action^="leaves-"]:not([data-action="leaves-0"])').allTextContents(), ['1 door', '2 doors']);
      assert.equal(await menu.locator('[aria-checked="true"]').textContent(), '2 doors', `${width}: the opening's count is checked`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leaf-leaves-menu-${width}x${height}.png` });
      await press(menu.locator('[data-action="leaves-1"]'));
      assert.equal(await app.getAttribute('data-leaf'), '0.0.0', `${width}: the leaf left is chosen`);
      const single = await doors();
      assert.ok(await changed(single, shut), `${width}: one leaf across the opening`);
      // Hinge side (a single leaf has a side to choose; a pair hangs one leaf each side): drawn at once, one undo step back.
      const side = await toolbar.locator('[data-action="leaf-hinge"]').textContent();
      assert.match(side, /^Hinged (left|right)$/, `${width}: the tool says which side the door hangs on`);
      await tool('leaf-hinge');
      assert.ok(await changed(await doors(), single), `${width}: the leaf hangs on its other side`);
      assert.equal(await toolbar.locator('[data-action="leaf-hinge"]').textContent(), side.endsWith('left') ? 'Hinged right' : 'Hinged left', `${width}: and now says the other`);
      assert.equal(await app.getAttribute('data-leaf'), '0.0.0', `${width}: the leaf stays chosen`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leaf-hinge-${width}x${height}.png` });
      await press(el('undo2'));
      assert.ok(await settled(single), `${width}: one undo hangs it back`);
      await press(el('undo2'));
      await tap(.62);
      assert.equal(await app.getAttribute('data-leaf'), '0.0.1', `${width}: the right leaf is back`);
      assert.ok(await settled(shut), `${width}: one undo splits it again (the selection is not part of the design)`);
      // How it opens (C4), in its Style panel: a 2 m wardrobe door cannot be a lift-up front, and says why; it can be a fixed panel.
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
