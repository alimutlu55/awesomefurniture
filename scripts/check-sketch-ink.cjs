// Real browser check: Sketch drawn freely and put right afterwards (docs/sketch.md#drawing-freely), at 1440×900 with the
// mouse and 375×812 by touch, every stroke a hand's (wobbling, unevenly paced). The first time Sketch opens its intro card
// shows, steps through and is put away, and does not show again; the empty sheet shows how to begin. An outline drawn in one
// stroke with its top corners curved becomes the frame with both corners curved, the corner picked with How curved at
// hand, and a note says what it became; a base, a shelf and an upright drawn line by line are boards; a V in a space is its
// door; a scratch-out takes the shelf away and the note's Undo puts it back; a squiggle changes nothing and says what can be
// drawn. Built, the piece is added. Screenshots after the outline, with the door, and of the note.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

let seed = 11;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - .5;
/** A hand's line through `points`: points every few pixels, each a little off. */
function hand(points, wobble = 1.6) {
  const out = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i], steps = Math.max(2, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / 6));
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) out.push({ x: a.x + (b.x - a.x) * k / steps + rnd() * wobble, y: a.y + (b.y - a.y) * k / steps + rnd() * wobble });
  }
  return out;
}
/** A quarter turn of radius `r` px from (x, y) heading `from` to heading `to` (unit vectors). */
function turn(x, y, r, from, to, n = 10) {
  const c = { x: x + to.x * r, y: y + to.y * r };
  return Array.from({ length: n + 1 }, (_, k) => {
    const a = k / n * Math.PI / 2;
    return { x: c.x - to.x * r * Math.cos(a) + from.x * r * Math.sin(a), y: c.y - to.y * r * Math.cos(a) + from.y * r * Math.sin(a) };
  });
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const dir = process.env.SHOT_DIR || '/tmp';
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, deviceScaleFactor: 2 });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      const cdp = touch ? await page.context().newCDPSession(page) : null;
      const draw = async points => {
        if (cdp) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...points[0], id: 1 }] });
          for (const p of points.slice(1)) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...p, id: 1 }] });
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else {
          await page.mouse.move(points[0].x, points[0].y); await page.mouse.down();
          for (const p of points.slice(1)) await page.mouse.move(p.x, p.y);
          await page.mouse.up();
        }
        await page.waitForTimeout(350);
      };
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 } })));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(800);
      await el('add-furniture-btn').click();
      await page.locator('[data-sketch-new]').first().click();
      const sheet = page.locator('.sketch-sheet'), said = sheet.locator('.sk-said'), pop = sheet.locator('.sk-pop'), card = sheet.locator('.intro-card');
      await sheet.waitFor({ state: 'visible' });

      // First time: the intro card, stepped through and put away.
      await card.waitFor({ state: 'visible' });
      assert.equal(await card.locator('video').count(), 1, `${width}: the first slide plays its clip`);
      for (let i = 0; i < 3; i++) await card.locator('[data-intro-next]').click();
      assert.match(await card.locator('[data-intro-next]').textContent(), /Got it/, `${width}: the last slide puts the card away`);
      await card.locator('[data-intro-next]').click();
      assert.ok(await card.isHidden(), `${width}: the card is put away`);
      assert.ok(await sheet.locator('.sk-empty').isVisible(), `${width}: the empty sheet says how to begin`);

      const stage = await sheet.locator('.sk-stage').boundingBox();
      const W = Math.min(stage.width * .5, 300), H = Math.min(stage.height * .62, 520), r = W * .16;
      const x0 = stage.x + stage.width * (touch ? .5 : .42) - W / 2, x1 = x0 + W, y1 = stage.y + stage.height * .14, y0 = y1 + H;
      // The outline in one go: up the left side, a curved corner, across, a curved corner, down the right.
      await draw(hand([{ x: x0, y: y0 }, { x: x0 + 1, y: y1 + r },
        ...turn(x0, y1 + r, r, { x: 0, y: -1 }, { x: 1, y: 0 }), { x: x1 - r, y: y1 },
        ...turn(x1 - r, y1, r, { x: 1, y: 0 }, { x: 0, y: 1 }), { x: x1, y: y0 }]));
      assert.match(await said.textContent(), /Frame \d+ × \d+ cm · Curved corners/, `${width}: the outline is the frame with curved corners`);
      assert.equal(await sheet.locator('.sk-svg .skc-panel.is-corner').count(), 2, `${width}: both top corners are curved`);
      assert.match(await pop.textContent(), /How curved/, `${width}: the corner just curved is picked, How curved at hand`);
      await page.screenshot({ path: `${dir}/sketch-ink-outline-${width}.png` });
      await sheet.locator('.sk-pop [data-corner-close]').click();

      // Line by line: the base, a shelf, an upright under it.
      const base = y0 - H * .06, shelf = y1 + H * .45;
      await draw(hand([{ x: x0 - 4, y: base }, { x: x1 + 3, y: base + 2 }]));
      assert.match(await said.textContent(), /Base/, `${width}: a line across the bottom is the base`);
      await draw(hand([{ x: x0 + 5, y: shelf }, { x: x1 - 6, y: shelf - 2 }]));
      assert.match(await said.textContent(), /Shelf/, `${width}: a line across is a shelf`);
      await draw(hand([{ x: (x0 + x1) / 2, y: shelf + 6 }, { x: (x0 + x1) / 2 + 2, y: base - 5 }]));
      assert.match(await said.textContent(), /Upright/, `${width}: a line up and down is an upright`);

      // A V in the lower left space: its door, hinged where the V points.
      const lx0 = x0 + W * .08, lx1 = (x0 + x1) / 2 - W * .1, ly0 = shelf + (base - shelf) * .2, ly1 = base - (base - shelf) * .2;
      const doors = () => sheet.locator('.sk-svg [class*="skc-front"], .sk-svg [class*="skc-door"]').count();
      const before = await doors();
      await draw(hand([{ x: lx0, y: ly0 }, { x: lx1, y: (ly0 + ly1) / 2 }, { x: lx0, y: ly1 }], 1));
      assert.match(await said.textContent(), /Door, hinged right/, `${width}: a V is a door hinged where it points`);
      assert.ok(await doors() > before, `${width}: the door is drawn`);
      await page.screenshot({ path: `${dir}/sketch-ink-door-${width}.png` });

      // Scratched out: the shelf goes; Undo on the note brings it back.
      const boards = () => sheet.locator('.sk-svg .skc-panel:not(.is-corner)').count(), withShelf = await boards();
      const sx = x0 + W * .7;
      await draw(hand(Array.from({ length: 9 }, (_, k) => ({ x: sx + (k % 2 ? 26 : -26), y: shelf + (k % 3 - 1) * 3 })), .8));
      assert.match(await said.textContent(), /Shelf taken out/, `${width}: a scratch-out takes the shelf away`);
      assert.equal(await boards(), withShelf - 1, `${width}: one board fewer`);
      await page.screenshot({ path: `${dir}/sketch-ink-said-${width}.png` });
      await said.locator('[data-act="undo"]').click();
      assert.equal(await boards(), withShelf, `${width}: Undo brings it back`);

      // A squiggle: nothing changes, and the note says what can be drawn.
      await draw(Array.from({ length: 40 }, (_, k) => ({ x: x0 + W * .3 + 12 * Math.cos(k / 3), y: y1 + H * .25 + 12 * Math.sin(k / 3) })));
      assert.match(await said.textContent(), /Draw a line for a board/, `${width}: a squiggle says what can be drawn`);
      assert.equal(await boards(), withShelf, `${width}: and changes nothing`);

      const pieces = () => page.evaluate(() => window.furnidraw.describe().wardrobes?.length ?? 0), before3d = await pieces();
      await sheet.locator('[data-act="build"]').click();
      await sheet.waitFor({ state: 'hidden' });
      assert.equal(await pieces(), before3d + 1, `${width}: built, the piece is added`);
      // Opened again after a reload: no intro card.
      await page.reload();
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(800);
      await el('add-furniture-btn').click();
      await page.locator('[data-sketch-new]').first().click();
      await sheet.waitFor({ state: 'visible' });
      await page.waitForTimeout(400);
      assert.ok(await card.isHidden(), `${width}: the intro card shows only the first time`);
      assert.deepEqual(errors, [], `${width}: no page errors`);
      console.log(`${width}: freehand sketch ok`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
