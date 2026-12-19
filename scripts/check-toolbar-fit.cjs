// Real browser check: on a phone the selection toolbar's tools share the bar equally, and a tool whose label would not
// fit its share moves into More (a More is added where the selection has none), so labels never run into each other.
// A tool moved into More works from there. On a desktop nothing moves. Screenshots go to SHOT_DIR when it is set.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
// The room a label keeps clear inside its button (contextual-toolbar.js LABEL_ROOM).
const ROOM = 4;
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[320, 700], [375, 812], [1440, 900]]) {
      const touch = width < 900;
      const open = async wardrobe => {
        const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
        page.setDefaultTimeout(10000);
        const errors = []; page.on('pageerror', e => errors.push(e.message));
        await page.goto(base + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, wardrobes: [wardrobe] })));
        await page.locator('[data-editor-id="add-furniture-btn"]').waitFor();
        await page.evaluate(async () => { await document.fonts.ready; });
        await page.waitForTimeout(800);
        return { page, errors };
      };
      const el = (page, id) => page.locator(`[data-editor-id="${id}"]`);
      const tap = async (page, fx, fy) => {
        const view = await el(page, 'view').boundingBox(), x = view.x + view.width * fx, y = view.y + view.height * fy;
        if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        await page.waitForTimeout(500);
      };
      /** Every label on the bar fits its button, the bar fits the screen, and what moved into More. */
      const bar = async (page, context) => {
        const toolbar = el(page, 'toolbar');
        assert.equal(await toolbar.getAttribute('data-context'), context, `${width}: the toolbar is the ${context}'s`);
        const shown = await toolbar.evaluate((t, room) => [...t.querySelectorAll('button.tb')].filter(b => !b.hidden && b.getClientRects().length).map(b => {
          const text = b.querySelector('span'), range = t.ownerDocument.createRange(); range.selectNodeContents(text);
          const box = b.getBoundingClientRect();
          return { action: b.dataset.action ?? b.id, label: text.textContent, fits: range.getBoundingClientRect().width <= box.width - room, x: box.x, right: box.right };
        }), ROOM);
        for (const b of shown) {
          assert.ok(b.fits, `${width} ${context}: "${b.label}" fits its button: ${JSON.stringify(shown)}`);
          assert.ok(b.x >= 0 && b.right <= width + 1, `${width} ${context}: "${b.label}" is on the screen`);
        }
        const folded = await toolbar.locator('.contextual-actions [data-folded]').evaluateAll(es => es.map(e => e.dataset.action));
        return { shown: shown.map(b => b.action), folded };
      };
      const moreItems = async page => {
        const more = el(page, 'toolbar').locator('.contextual-actions [data-action="more"]:visible');
        assert.equal(await more.count(), 1, `${width}: one More on the bar`);
        if (touch) await more.tap(); else await more.click();
        await page.waitForTimeout(300);
        return page.locator('.contextual-popover[role="menu"] button');
      };

      // A piece of drawers, one drawer chosen: Open, Size, Material, Duplicate, Remove, More, Undo, Redo.
      {
        const { page, errors } = await open({ width: 100, height: 90, depth: 50, layout: { fill: 'drawers', count: 3, front: 'open' } });
        await tap(page, .5, .5);
        if (await el(page, 'toolbar').getAttribute('data-context') !== 'item') await tap(page, .5, .5);
        const { folded } = await bar(page, 'item');
        if (touch) {
          if (folded.length) {
            const items = await moreItems(page);
            assert.deepEqual((await items.evaluateAll(es => es.map(e => e.dataset.action))).slice(0, folded.length), folded,
              `${width}: the tools moved into More come first, in their order on the bar`);
            if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/toolbar-fit-item-more-${width}.png` });
            await page.keyboard.press('Escape');
          }
        } else assert.deepEqual(folded, [], `${width}: nothing moves into More on a desktop`);
        if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/toolbar-fit-item-${width}.png` });
        assert.deepEqual(errors, []);
        await page.close();
      }

      // A chosen door leaf, whose tools have no More of their own: one is added when a tool has to move.
      {
        const { page, errors } = await open({ width: 200, height: 230, depth: 60, doors: 'hinged' });
        await tap(page, .5, .4); await tap(page, .62, touch ? .56 : .4);
        const { shown, folded } = await bar(page, 'leaf');
        if (touch && width === 320) assert.ok(folded.length, `${width}: the leaf's tools do not all fit, so some move into More`);
        if (folded.length) {
          assert.ok(await el(page, 'toolbar').locator('.toolbar-handle').isVisible(), `${width}: the drawer's handle is there to reach them`);
          const items = await moreItems(page);
          assert.deepEqual((await items.evaluateAll(es => es.map(e => e.dataset.action))).slice(0, folded.length), folded, `${width}: the drawer lists them first`);
          // A tool that opens fields (Details) or a menu (Doors) does so from More too.
          if (folded.includes('leaf-facts')) {
            await page.locator('.contextual-popover [data-action="leaf-facts"]').click();
            await page.waitForTimeout(300);
            assert.equal(await page.locator('.contextual-popover[role="dialog"]').getAttribute('aria-label'), 'Details', `${width}: Details opens from More`);
            await page.keyboard.press('Escape');
          }
          if (folded.includes('leaf-leaves')) {
            // The drawer is still open where Details was not among the moved tools: shut it, so the handle opens it.
            await page.keyboard.press('Escape'); await page.waitForTimeout(450);
            await moreItems(page);
            await page.locator('.contextual-popover [data-action="leaf-leaves"]').click();
            await page.waitForTimeout(300);
            assert.deepEqual(await page.locator('.contextual-popover[role="menu"] button').evaluateAll(es => es.map(e => e.dataset.action).slice(0, 2)),
              ['leaves-1', 'leaves-2'], `${width}: Doors opens its own menu from More`);
          }
        } else assert.ok(!touch || width > 320, `${width}: everything fits`);
        if (!touch) assert.deepEqual(folded, [], `${width}: nothing moves into More on a desktop`);
        if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/toolbar-fit-leaf-${width}.png` });
        assert.deepEqual(errors, []);
        await page.close();
      }

      // A chosen wardrobe: its own More keeps its menu after the tools moved into it.
      {
        const { page, errors } = await open({ width: 200, height: 230, depth: 60 });
        await tap(page, .5, .4);
        const { shown, folded } = await bar(page, 'wardrobe');
        if (folded.length) {
          const actions = await (await moreItems(page)).evaluateAll(es => es.map(e => e.dataset.action));
          assert.deepEqual(actions.slice(0, folded.length), folded, `${width}: the moved tools come first`);
          for (const key of ['fronts', 'handles', 'duplicate', 'remove']) assert.ok([...shown,...actions].includes(key), `${width}: toolbar or More still has ${key}`);
        }
        assert.deepEqual(errors, []);
        await page.close();
      }
      console.log(`PASS ${width}: drawer, door leaf and wardrobe toolbars fit, with what does not fit in More`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
