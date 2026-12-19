// Real browser check: a wardrobe Auto design filled (shoe racks, upper boxes, boards that stop under a shelf) opens with
// its Sketch tool, with no refusal, at 1440×900 with the mouse and 375×812 by touch. A space picked and emptied; a shoe
// rack and a pull-out basket dragged in from the cards beside the drawing stand there one over the other, the rack moved
// over the basket by hand, and both built into the piece by Update piece. On a phone the cards wait in the row Fittings opens:
// a press on the drawing puts them away and picks what is there, a card pulled up or tapped closes it, and the next tap on the
// drawing puts what was tapped there; See inside shows on the drawing only while the piece has doors.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const shots = process.env.SHOT_DIR || '/tmp';
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      page.setDefaultTimeout(30000);
      // The intro card is check-sketch-ink.cjs's: not here.
      await page.addInitScript(() => localStorage.setItem('furnidraw.intros', JSON.stringify({ sketch: 999 })));
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      const spec = { specVersion: 1, room: { width: 500, depth: 400, height: 260 }, wardrobes: [{ width: 200, height: 230, depth: 60, for: { short: 12, long: 4, folded: 16, shoes: 12 } }] };
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify(spec)));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor({ timeout: 60000 }); await page.waitForTimeout(1200);
      const press = async loc => (touch ? loc.tap({ noWaitAfter: true }) : loc.click({ noWaitAfter: true }));
      // The wardrobe picked in the room: its toolbar has Sketch (on a phone under More when it does not fit).
      const canvas = await page.locator('canvas').first().boundingBox();
      const sketchBtn = page.locator('button[data-action="sketch"]:visible').first();
      for (let i = 0; i < 4 && !(await sketchBtn.count()); i++) {
        const x = canvas.x + canvas.width * .54, y = canvas.y + canvas.height * (touch ? .42 : .45);
        if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        await page.waitForTimeout(600);
        if (!(await sketchBtn.count()) && await page.locator('button[data-action="more"]:visible').count()) { await press(page.locator('button[data-action="more"]:visible').first()); await page.waitForTimeout(400); }
      }
      await page.screenshot({ path: `${shots}/sketch-redraw-before-${width}.png` });
      await press(sketchBtn);
      const sheet = page.locator('.sketch-sheet'), status = sheet.locator('.sk-status');
      await sheet.waitFor({ state: 'visible' }); await page.waitForTimeout(500);
      assert.doesNotMatch(await page.locator('body').innerText(), /cannot draw|cannot be redrawn/, `${width}: no refusal`);
      assert.doesNotMatch(await status.textContent(), /stops short/, `${width}: no board to put right`);
      assert.ok(await sheet.locator('[data-act="build"]').isEnabled(), `${width}: Update piece can be pressed`);
      await page.screenshot({ path: `${shots}/sketch-redraw-opened-${width}.png` });
      // The tallest space of the first bay: picked, emptied, then a shoe rack and a basket put in.
      const cells = await sheet.locator('[data-cell]').evaluateAll(rs => rs.map(r => { const b = r.getBoundingClientRect(); return { path: r.dataset.cell, x: b.x + b.width / 2, y: b.y + b.height / 2, h: b.height, left: b.x }; }));
      const left = Math.min(...cells.map(c => c.left)), first = cells.filter(c => c.left < left + 5).sort((a, b) => b.h - a.h)[0];
      if (touch) await page.touchscreen.tap(first.x, first.y); else await page.mouse.click(first.x, first.y);
      const pop = sheet.locator('.sk-pop');
      await pop.waitFor({ state: 'visible' });
      assert.equal(await pop.locator('select').count(), 0, `${width}: no second picker beside Inside`);
      await press(pop.locator('[data-fill="empty"]'));
      // On a phone a choice closes the panel and the piece is framed again: the same space, found again, opens it.
      if (touch && !(await pop.isVisible())) {
        await page.waitForTimeout(600);
        const b = await sheet.locator(`[data-cell="${first.path}"]`).boundingBox();
        await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); await pop.waitFor({ state: 'visible' });
      }
      const offered = await sheet.locator('[data-kit] span').allTextContents();
      for (const name of ['Shelf', 'Upright', 'Drawer', 'Shoe rack', 'Pull-out basket', 'Trouser pull-out']) assert.ok(offered.some(o => o.includes(name)), `${width}: ${name} is there to drag in: ${offered.join(', ')}`);
      if (await pop.isVisible()) await press(pop.locator('[data-close]'));
      const cdp = touch ? await page.context().newCDPSession(page) : null;
      const drag = async (a, b) => {
        const at = k => ({ x: a.x + (b.x - a.x) * k / 12, y: a.y + (b.y - a.y) * k / 12 });
        if (cdp) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at(0)] });
          // Up off the strip of cards first: along it, a finger scrolls them.
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x, y: a.y - 30 }] });
          for (let k = 1; k <= 12; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(k)] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else { await page.mouse.move(a.x, a.y); await page.mouse.down(); for (let k = 1; k <= 12; k++) await page.mouse.move(at(k).x, at(k).y); await page.mouse.up(); }
        await page.waitForTimeout(250);
      };
      const cards = sheet.locator('.sk-kit'), add = sheet.locator('.sk-add');
      const openCards = async () => { await press(add); await cards.waitFor({ state: 'visible' }); await cards.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished))); };
      const box = () => sheet.locator(`[data-cell="${first.path}"]`).boundingBox();
      for (const [kind, up] of [['shoe', 4], ['basket', .55]]) {
        if (touch) await openCards();
        const card = sheet.locator(`[data-kit="${kind}"]`); await card.scrollIntoViewIfNeeded();
        const from = await card.boundingBox(), space = await box();
        // A finger holds what it drags in a little under it.
        await drag({ x: from.x + from.width / 2, y: from.y + from.height / 2 }, { x: space.x + space.width / 2, y: (up > 1 ? space.y + space.height - up : space.y + space.height * (1 - up)) + (touch ? 46 : 0) });
      }
      await page.screenshot({ path: `${shots}/sketch-redraw-dragged-${width}.png` });
      assert.equal(await add.isVisible(), touch, `${width}: Fittings is the phone's`);
      if (touch) {
        assert.ok(await cards.isHidden(), `${width}: the cards went away when one was pulled out`);
        const things = () => sheet.locator('.sk-svg').evaluate(el => el.querySelectorAll('.skc-panel, .skc-shelf, .skc-box, .skc-rail').length);
        const before = await things(), space = await box(), middle = [space.x + space.width / 2, space.y + space.height * .18];
        await openCards();
        const look = loc => loc.evaluate(async el => { await Promise.all(el.getAnimations().map(a => a.finished)); const c = getComputedStyle(el); return [c.backgroundColor, c.color, c.borderColor, c.fontWeight]; });
        assert.deepEqual(await look(add), await look(sheet.locator('.sk-rail [data-tool="draw"]')), `${width}: Fittings open looks as any chosen tool`);
        const row = await cards.boundingBox(), paper = await sheet.locator('.sk-stage').boundingBox();
        assert.ok(row.y >= paper.y + paper.height - 1, `${width}: the cards are under the drawing, not over it`);
        await page.screenshot({ path: `${shots}/sketch-add-open-${width}.png` });
        await page.touchscreen.tap(...middle);
        await cards.waitFor({ state: 'hidden' });
        await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600); await press(pop.locator('[data-close]'));
        await openCards();
        await press(sheet.locator('[data-kit="h"]'));
        await cards.waitFor({ state: 'hidden' });
        assert.equal(await status.textContent(), 'Shelf: tap where it goes.', `${width}: what is in hand is named`);
        await page.touchscreen.tap(...middle);
        await page.waitForTimeout(300);
        assert.ok(await things() > before, `${width}: the shelf tapped in stands there`);
        await page.screenshot({ path: `${shots}/sketch-add-tapped-${width}.png` });
        await press(sheet.locator('.sk-steps [data-act="undo"]'));
        assert.equal(await things(), before, `${width}: one undo takes it out`);
        // See inside: on the drawing while there are doors to see behind, and nowhere else.
        const inside = sheet.locator('.sk-inside');
        assert.ok(await inside.isHidden(), `${width}: no doors, no See inside`);
        await page.touchscreen.tap(...middle); await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600);
        await press(pop.locator('[data-front="door"]').first());
        await inside.waitFor({ state: 'visible' });
        if (await pop.isVisible()) await press(pop.locator('[data-close]'));
        await press(inside);
        assert.equal(await inside.getAttribute('aria-pressed'), 'true', `${width}: See inside looks behind the door`);
        await page.screenshot({ path: `${shots}/sketch-add-inside-${width}.png` });
        await press(inside);
        await press(sheet.locator('.sk-steps [data-act="undo"]'));
        await inside.waitFor({ state: 'hidden' });
        const rail = await sheet.locator('.sk-rail').evaluate(el => el.scrollWidth - el.clientWidth);
        assert.ok(rail <= 0, `${width}: every tool fits across the phone (${rail}px over)`);
      }
      // The space itself, tapped where it is clear (a share of its height from the top): both are listed, the lower first.
      const inSpace = async share => {
        const space = await box(), x = space.x + space.width / 2, y = space.y + space.height * share;
        if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y);
        await pop.waitFor({ state: 'visible' }); await page.waitForTimeout(600);
        const listed = await pop.locator('.skp-items li span').allTextContents();
        await press(pop.locator('[data-close]')); await page.waitForTimeout(200);
        return listed;
      };
      assert.deepEqual(await inSpace(.18), ['Shoe rack', 'Pull-out basket'], `${width}: both stand in the space`);
      const space = await box();
      await drag({ x: space.x + space.width / 2, y: space.y + space.height - 12 }, { x: space.x + space.width / 2, y: space.y + space.height * .14 });
      assert.deepEqual(await inSpace(.8), ['Pull-out basket', 'Shoe rack'], `${width}: the rack carried over the basket, which did not move`);
      await page.screenshot({ path: `${shots}/sketch-redraw-fittings-${width}.png` });
      await press(sheet.locator('[data-act="build"]'));
      await page.waitForTimeout(800);
      assert.ok(!(await sheet.isVisible()), `${width}: Update piece built it and closed the sheet`);
      const kinds = await page.evaluate(() => JSON.stringify(window.furnidraw.describe()));
      assert.match(kinds, /basket/i, `${width}: the basket is in the piece`);
      await page.screenshot({ path: `${shots}/sketch-redraw-built-${width}.png` });
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Sketch redraw with fittings ${width}×${height} passed`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
