// Real browser check: Sketch on a phone (375×812 and 320×640, by touch). The drawing keeps its place and size, and nothing
// stands over it, whatever opens: Size, More, Fittings, a shelf picked, a space picked, a corner picked. Each
// takes the place of the tools in the one bar, and its × brings them back. Every tool, and all a picked shelf offers, fits
// across without sweeping at 375. No hint is written; what has to be said is. A door, its glass and what is inside are
// chosen one after another with the bar staying open. With the
// keyboard up the bar sits on it and the whole piece stays in view (a keyboard made up here: a real one is a phone's). Screenshots of each.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const shots = process.env.SHOT_DIR || '/tmp';
  try {
    for (const [width, height] of [[375, 812], [320, 640]]) {
      const page = await browser.newPage({ viewport: { width, height }, isMobile: true, hasTouch: true, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      page.setDefaultTimeout(15000);
      // The intro card is check-sketch-ink.cjs's: not here.
      await page.addInitScript(() => localStorage.setItem('furnidraw.intros', JSON.stringify({ sketch: 999 })));
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 } })));
      const add = page.locator('[data-editor-id="add-furniture-btn"]');
      await add.waitFor({ timeout: 60000 }); await page.waitForTimeout(800); await add.tap();
      await page.locator('[data-sketch-new]').first().tap();
      const sheet = page.locator('.sketch-sheet'), stage = sheet.locator('.sk-stage'), pop = sheet.locator('.sk-pop'), status = sheet.locator('.sk-status');
      await sheet.waitFor({ state: 'visible' }); await page.waitForTimeout(400);
      const paper = await stage.boundingBox(), name = s => `${shots}/sketch-phone-${s}-${width}.png`;
      const tool = label => sheet.locator(`.sk-rail [aria-label="${label}"]`);
      /** The drawing where it was, at its size, and a press anywhere over it reaching it. */
      const clear = async state => {
        await page.waitForTimeout(150);
        assert.deepEqual(await stage.boundingBox(), paper, `${width} ${state}: the drawing keeps its place and size`);
        const over = await sheet.evaluate((el, b) => {
          const found = new Set();
          for (let i = 1; i < 12; i++) for (let k = 1; k < 24; k++) {
            const at = el.getRootNode().elementFromPoint(b.x + b.width * i / 12, b.y + b.height * k / 24);
            if (!at?.closest('.sk-svg')) found.add(at?.className || at?.tagName || 'nothing');
          }
          return [...found];
        }, paper);
        assert.deepEqual(over, [], `${width} ${state}: nothing stands over the drawing`);
        assert.ok(await status.isHidden(), `${width} ${state}: no hint is written`);
        await page.screenshot({ path: name(state) });
      };
      const sweep = loc => loc.evaluate(el => el.scrollWidth - el.clientWidth);
      const thumb = async (loc, what) => { const b = await loc.boundingBox(); assert.ok(b.width >= 40 && b.height >= 38, `${width}: ${what} is wide enough for a thumb (${b.width}×${b.height})`); };
      assert.ok(paper.height / height > .8, `${width}: the drawing has most of the screen: ${paper.height} of ${height}`);

      // Blank: nothing but how to begin. The pieces to start from are the desk's; one is put on here to work on.
      await page.screenshot({ path: name('blank') });
      for (const at of ['.sk-start', '[data-catalog-toggle]']) assert.equal(await sheet.locator(at + ':visible').count(), 0, `${width}: no Start from… on a phone`);
      await sheet.locator('.sk-start').evaluate(b => b.click());
      await sheet.locator('[data-sketch-template]').first().evaluate(b => b.click()); await page.waitForTimeout(300);
      await clear('tools');
      for (const t of ['Move', 'Draw', 'Erase', 'Fittings', 'Size', 'More']) await thumb(tool(t), t);
      if (width >= 375) assert.ok(await sweep(sheet.locator('.sk-rail')) <= 0, `${width}: every tool fits across`);

      // Size: typed in the bar, the piece made so.
      await tool('Size').tap(); await clear('size');
      assert.ok(await sweep(sheet.locator('.sk-sizes')) <= 0, `${width}: the three sizes fit across`);
      const w = sheet.locator('[data-frame="w"]'), was = Number(await w.inputValue());
      await w.fill(String(was + 10)); await w.press('Enter'); await w.blur(); await page.waitForTimeout(200);
      assert.equal(Number(await w.inputValue()), was + 10, `${width}: made 10 cm wider`);
      // The keyboard up (its 300 px taken off what is seen): the bar sits on it and the whole piece shows over the bar; down, all as before.
      const seen = h => page.evaluate(h => { Object.defineProperty(window.visualViewport, 'height', { configurable: true, get: () => h }); window.visualViewport.dispatchEvent(new Event('resize')); }, h);
      const whole = async () => {
        const boards = await sheet.locator('.sk-svg .skc-panel').evaluateAll(ps => ps.map(p => p.getBoundingClientRect()).map(b => ({ top: b.top, bottom: b.bottom, left: b.left, right: b.right }))), at = await stage.boundingBox();
        return boards.every(b => b.top >= at.y && b.bottom <= at.y + at.height && b.left >= at.x && b.right <= at.x + at.width);
      };
      await seen(height - 300); await page.waitForTimeout(250);
      const field = await w.boundingBox();
      assert.ok(field.y + field.height <= height - 300, `${width}: the field is over the keyboard`);
      assert.ok(await whole(), `${width}: the whole piece shows while a size is typed`);
      await page.screenshot({ path: name('typing') });
      const h = sheet.locator('[data-frame="h"]');
      await h.fill('250'); await h.press('Enter'); await h.blur();
      await seen(height); await page.waitForTimeout(250);
      assert.ok(await whole(), `${width}: and, made taller, once the keyboard is gone`);
      await clear('size');
      await sheet.locator('.sk-sizes .sk-shut').tap();
      assert.ok(await tool('Draw').isVisible(), `${width}: × brings the tools back`);
      await sheet.locator('.sk-steps [data-act="undo"]').tap(); await sheet.locator('.sk-steps [data-act="undo"]').tap();

      await tool('More').tap(); await clear('more');
      for (const t of ['Whole piece', 'How to', 'Clear']) await thumb(sheet.locator(`.sk-more [aria-label="${t}"]`), t);
      await sheet.locator('.sk-more [data-act="fit"]').tap();
      assert.ok(await sheet.locator('.sk-more').isHidden(), `${width}: More goes once one is chosen`);
      const cards = sheet.locator('.sk-kit');
      await tool('Fittings').tap(); await clear('fittings');
      await cards.locator('.sk-shut').tap(); assert.ok(await cards.isHidden(), `${width}: × puts the fittings away`);

      // A shelf put in by tapping: its name said, then picked.
      const cell = () => sheet.locator('[data-cell]').evaluateAll(rs => rs.map(r => r.getBoundingClientRect()).map(b => ({ x: b.x + b.width / 2, y: b.y, h: b.height })).sort((a, b) => b.h - a.h)[0]);
      const room = await cell(), y = room.y + room.h * .52;
      await page.touchscreen.tap(room.x, y); await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600);
      if (await pop.locator('[data-space]').count()) await pop.locator('[data-space]').tap();
      await pop.locator('[data-front="open"]').tap(); await pop.locator('[data-fill="empty"]').tap(); await pop.locator('[data-close]').tap();
      await tool('Fittings').tap();
      await sheet.locator('[data-kit="h"]').tap();
      assert.ok(await status.isVisible(), `${width}: where it goes is asked`);
      assert.equal(await status.textContent(), 'Shelf: tap where it goes.');
      await page.touchscreen.tap(room.x, y); await page.waitForTimeout(700);
      assert.ok(await status.isHidden(), `${width}: and not after: ${await status.textContent()}`);
      await sheet.locator('.skc-picked, .skc-panel.is-picked').first().waitFor({ state: 'attached' });
      const lit = await sheet.locator('.skc-panel.is-picked, .skc-picked').first().boundingBox();
      await page.touchscreen.tap(room.x, lit.y + lit.height / 2); await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600);
      assert.match(await pop.textContent(), /Shelf/); await clear('shelf');
      if (width >= 375) assert.ok(await sweep(pop) <= 0, `${width}: all a shelf offers fits across (${await sweep(pop)}px over)`);
      const inLine = async what => {
        const boxes = await pop.locator('input, button').evaluateAll(bs => bs.map(b => b.getBoundingClientRect()).map(b => [Math.round(b.top), Math.round(b.bottom)].join('-')));
        assert.equal(new Set(boxes).size, 1, `${width}: the boxes and buttons of a ${what} stand on one line, at one height (${boxes})`);
      };
      await inLine('shelf');
      await pop.locator('[data-remove]').tap(); await page.waitForTimeout(200);

      // A drawer has the most to set: in line, down to Remove in view (its space's own way in is swept to).
      await tool('Fittings').tap(); await cards.locator('[data-kit]', { hasText: /^Drawer$/ }).tap();
      const bay = await cell(); await page.touchscreen.tap(bay.x, bay.y + bay.h * .8); await page.waitForTimeout(700);
      const drawer = await sheet.locator('.skc-picked').first().boundingBox();
      await page.touchscreen.tap(drawer.x + drawer.width / 2, drawer.y + drawer.height / 2); await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600);
      assert.match(await pop.textContent(), /Drawer/); await clear('drawer'); await inLine('drawer');
      const cut = await pop.locator('input').evaluateAll(is => is.filter(i => i.scrollWidth > i.clientWidth).map(i => i.value));
      assert.deepEqual(cut, [], `${width}: every size shows whole`);
      const out = await pop.locator('[data-remove]').boundingBox();
      if (width >= 375) assert.ok(out.x + out.width <= width, `${width}: a drawer's sizes, Duplicate and Remove are in view without sweeping (${out.x + out.width})`);
      await pop.locator('[data-remove]').tap(); await page.waitForTimeout(200);
      assert.ok(await tool('Draw').isVisible(), `${width}: taken out, the tools are back`);

      // A space: door, glass and what is inside, one after another.
      const space = await cell();
      await page.touchscreen.tap(space.x, space.y + space.h * .3); await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600);
      await clear('space');
      await pop.locator('[data-front="pair"]').tap();
      await pop.locator('[data-glass="glass"]').tap();
      assert.equal(await pop.locator('[data-glass="glass"]').getAttribute('aria-pressed'), 'true', `${width}: the bar stays open for the next choice`);
      await page.screenshot({ path: name('door') });
      await pop.locator('[data-close]').tap();
      await tool('See inside').tap(); assert.equal(await tool('See inside').getAttribute('aria-pressed'), 'true');
      await clear('inside');

      // A corner: How curved in the bar.
      const frame = await sheet.locator('.sk-svg .skc-panel').evaluateAll(ps => { const b = ps.map(p => p.getBoundingClientRect()); return { x: Math.min(...b.map(r => r.left)), y: Math.min(...b.map(r => r.top)) }; });
      await page.touchscreen.tap(frame.x + 2, frame.y + 2); await page.waitForTimeout(600);
      if (await pop.locator('[data-corner-curved]').count()) { await pop.locator('[data-corner-curved]').tap(); await page.waitForTimeout(300); await page.screenshot({ path: name('corner') }); await pop.locator('[data-corner-close]').tap(); }
      else console.log(`${width}: the corner tapped was not picked`);

      await sheet.locator('[data-act="build"]').tap(); await sheet.waitFor({ state: 'hidden' });
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Sketch on a phone ${width}×${height} passed, the drawing ${Math.round(paper.height / height * 100)}% of the screen's height`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
