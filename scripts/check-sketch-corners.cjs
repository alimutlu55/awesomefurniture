// Real browser check: curved corners drawn in Sketch, at 1440×900 with the mouse and
// 375×812 by touch. On a piece drawn from a template, a curve drawn across the top left corner, from the side to the top,
// shows as ink while drawn and, let go, curves the corner as a quarter circle (an arc on the canvas), picked with How curved
// at hand; a line traced down the right side, round the corner and along the top curves that one. A tap on a curved corner
// picks it: its panel sets how curved it is on a slider, followed live, kept within the business's limit. A line drawn
// into the square corner makes it square again; a curve drawn across a plinth frame's bottom corner leaves it square and
// the note says why. Built, the piece is added. Screenshots while drawing, curved, and of How curved at both sizes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const dir = process.env.SHOT_DIR || '/tmp';
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      page.setDefaultTimeout(10000);
      // The intro card is check-sketch-ink.cjs's: not here.
      await page.addInitScript(() => localStorage.setItem('furnidraw.intros', JSON.stringify({ sketch: 999 })));
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      const cdp = touch ? await page.context().newCDPSession(page) : null;
      /** A line drawn through `points` (screen px): the mouse, or one finger. */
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
        await page.waitForTimeout(600);
      };
      const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(250); };
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 } })));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(800);
      await el('add-furniture-btn').click();
      await page.locator('[data-sketch-new]').first().click();
      const sheet = page.locator('.sketch-sheet'), said = sheet.locator('.sk-said'), pop = sheet.locator('.sk-pop');
      await sheet.waitFor({ state: 'visible' });
      // A phone shows no Start from…: the piece is put on all the same.
      await sheet.locator('.sk-start').evaluate(b => b.click());
      await sheet.locator('[data-sketch-template]').first().evaluate(b => b.click());
      await page.waitForTimeout(300);
      // The frame on screen (its boards), and centimetres to screen pixels.
      const frame = await sheet.locator('.sk-svg .skc-panel').evaluateAll(panels => {
        const rects = panels.map(p => p.getBoundingClientRect()), svg = panels[0].ownerSVGElement;
        return { left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right)), top: Math.min(...rects.map(r => r.top)), bottom: Math.max(...rects.map(r => r.bottom)), s: svg.getScreenCTM().a };
      });
      /** A quarter circle of `cm` drawn across the corner at (x, y), heading `dx`, `dy` into the piece, side to top. */
      const curve = (x, y, dx, dy, cm) => Array.from({ length: 13 }, (_, k) => {
        const a = (k / 12) * Math.PI / 2, r = cm * frame.s;
        return { x: x + dx * (r - r * Math.sin(a)), y: y + dy * (r - r * Math.cos(a)) };
      });
      const corners = sheet.locator('.sk-svg .skc-panel.is-corner');
      // A finger's curve is larger than the doors under it leave room for (their hinges need a straight 22 cm): it is made as
      // curved as can be built.
      const leg = touch ? 25 : 15;
      console.log(`${width}: ${frame.s.toFixed(2)} px a centimetre`);
      // Drawn as with a pen: the line shows as ink while it is drawn, nothing snapped; let go, the corner is curved.
      const first = curve(frame.left, frame.top, 1, 1, leg);
      if (!touch) {
        await page.mouse.move(first[0].x, first[0].y); await page.mouse.down();
        for (const p of first.slice(1)) await page.mouse.move(p.x, p.y);
        assert.equal(await sheet.locator('.sk-ink .sk-ink-line').count(), 1, `${width}: the line drawn shows as ink`);
        await page.screenshot({ path: `${dir}/sketch-corners-drawing-${width}.png` });
        await page.mouse.up();
      } else await draw(first);
      // Waited for, not timed: a browser without a graphics card draws slowly.
      await sheet.locator('.sk-ink .sk-ink-line').first().waitFor({ state: 'detached', timeout: 8000 }).catch(() => assert.fail(`${width}: the ink goes once the corner is made`));
      await page.waitForTimeout(200);
      assert.equal(await corners.count(), 1, `${width}: a curve drawn across the top left corner curves it`);
      assert.match(await corners.first().getAttribute('d'), /A/, `${width}: a drawn corner is a circle's, an arc`);
      assert.match(await pop.textContent(), /How curved/, `${width}: picked, How curved at hand: its panel says what it became`);
      await pop.locator('[data-corner-close]').click(); await page.waitForTimeout(150);
      // The top right traced in one line: down the side, round the corner, along the top.
      const traced = curve(frame.right, frame.top, -1, 1, leg).reverse();
      await draw([{ x: frame.right, y: frame.top + 3 * leg * frame.s }, ...traced.slice(1, -1), { x: frame.right - 3 * leg * frame.s, y: frame.top }]);
      assert.equal(await corners.count(), 2, `${width}: a line traced round the top right corner rounds it`);
      // On a phone the corner's panel covers the foot of the piece: put away first.
      if (await pop.isVisible()) { await pop.locator('[data-corner-close]').click(); await page.waitForTimeout(200); }
      // A plinth frame's bottom corner stays square, and the reason is said.
      await draw(curve(frame.left, frame.bottom, 1, -1, leg));
      assert.equal(await corners.count(), 2, `${width}: a bottom corner on a plinth frame stays square`);
      assert.match(await said.textContent(), /stays? square|there already/, `${width}: and says why`);
      assert.doesNotMatch(await sheet.locator('.sk-status').textContent(), /cannot be built/i, `${width}: no problem with the curved frame`);
      await page.screenshot({ path: `${dir}/sketch-corners-round-${width}.png` });
      // A tap on the curve picks the corner; its panel sets how curved it is on a slider, within the business's limit.
      await tap({ x: frame.left + .29 * leg * frame.s, y: frame.top + .29 * leg * frame.s });
      assert.match(await pop.textContent(), /Top left corner/, `${width}: a tap on the curve picks the corner`);
      assert.equal(await pop.locator('[data-corner-curve]').count(), 0, `${width}: one curve, no choice between curves`);
      const slider = pop.locator('input[type=range][data-corner-size]'), max = Number(await slider.getAttribute('max'));
      const before = await corners.first().getAttribute('d');
      await slider.evaluate((el, v) => { el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, 17);
      await page.waitForTimeout(150);
      assert.notEqual(await corners.first().getAttribute('d'), before, `${width}: the corner follows the slider as it moves`);
      assert.match(await pop.locator('[data-corner-out]').textContent(), /1[67](\.\d)? cm/, `${width}: and says its size`);
      await slider.evaluate(el => el.dispatchEvent(new Event('change', { bubbles: true })));
      await page.waitForTimeout(250);
      // The slider's steps are whole centimetres from its least, so its own value may be a few millimetres off.
      assert.ok(Math.abs(Number(await pop.locator('input[type=range][data-corner-size]').inputValue()) - 17) < 1, `${width}: kept at 17 cm when let go`);
      assert.ok(max >= 17, `${width}: within the limit (${max})`);
      assert.match(await corners.first().getAttribute('d'), /A/, `${width}: still the one even curve`);
      await page.screenshot({ path: `${dir}/sketch-corners-how-curved-${width}.png` });
      await pop.locator('[data-corner-close]').click(); await page.waitForTimeout(200);
      // The top, then a side, dragged with Move: the curved corners go with them all the way, never left where they were.
      await sheet.locator('[data-tool="move"]').click();
      const box = () => sheet.locator('.sk-svg .skc-panel:not(.is-drawing)').evaluateAll(ps => {
        const of = list => { const r = list.map(p => p.getBoundingClientRect()); return { left: Math.min(...r.map(x => x.left)), right: Math.max(...r.map(x => x.right)), top: Math.min(...r.map(x => x.top)) }; };
        return { boards: of(ps.filter(p => !p.classList.contains('is-corner'))), corners: of(ps.filter(p => p.classList.contains('is-corner'))) };
      });
      const along = async (from, to, name) => {
        const at = k => ({ x: from.x + (to.x - from.x) * k / 6, y: from.y + (to.y - from.y) * k / 6 });
        const step = async (type, p) => { if (cdp) await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ ...p, id: 1 }] });
          else if (type === 'touchStart') { await page.mouse.move(p.x, p.y); await page.mouse.down(); } else if (type === 'touchMove') await page.mouse.move(p.x, p.y); else await page.mouse.up(); };
        const was = await box();
        await step('touchStart', at(0));
        for (let k = 1; k <= 6; k++) {
          await step('touchMove', at(k)); await page.waitForTimeout(60);
          const now = await box();
          for (const edge of ['left', 'right', 'top']) assert.ok(Math.abs(now.boards[edge] - now.corners[edge]) < 1, `${width}: the corners follow ${name} (${edge}, step ${k}): ${JSON.stringify(now)}`);
        }
        await page.screenshot({ path: `${dir}/sketch-corners-${name.replace(/ /g, '-')}-${width}.png` });
        const last = await box();
        assert.ok(['left', 'right', 'top'].some(edge => Math.abs(last.boards[edge] - was.boards[edge]) > 2), `${width}: ${name} moved`);
        await step('touchEnd'); await page.waitForTimeout(600);
        await sheet.locator('[data-act="undo"]:visible').first().click(); await page.waitForTimeout(400);
      };
      const middle = (frame.left + frame.right) / 2;
      await along({ x: middle, y: frame.top + 2 }, { x: middle, y: frame.top - 24 }, 'the top up');
      // On the phone the curve is as large as the door under it takes: the top goes no lower there.
      if (!touch) await along({ x: middle, y: frame.top + 2 }, { x: middle, y: frame.top + 14 }, 'the top down');
      await along({ x: frame.right - 2, y: (frame.top + frame.bottom) / 2 }, { x: frame.right + 30, y: (frame.top + frame.bottom) / 2 }, 'a side out');
      // A side brought in past where the curves meet: they get smaller with the piece, never cross, and grow back with it.
      if (!touch) {
        const reach = () => corners.evaluateAll(ps => { const r = ps.map(p => p.getBoundingClientRect()).sort((a, b) => a.left - b.left); return { left: r[0].right, right: r.at(-1).left, width: r[0].width }; });
        const at = { x: frame.right - 2, y: (frame.top + frame.bottom) / 2 }, was = await reach();
        await page.mouse.move(at.x, at.y); await page.mouse.down();
        for (let k = 1; k <= 40; k++) { await page.mouse.move(at.x - 6 * k, at.y); const now = await reach(); assert.ok(now.left <= now.right + 1.5, `${width}: the curves never cross (step ${k}): ${JSON.stringify(now)}`); }
        for (let k = 39; k >= 0; k--) await page.mouse.move(at.x - 6 * k, at.y);
        assert.ok(Math.abs((await reach()).width - was.width) < 1, `${width}: pulled out again, as curved as before`);
        await page.mouse.up(); await page.waitForTimeout(300);
        if (await pop.isVisible()) await pop.locator('[data-close]').click();
      }
      await sheet.locator('[data-tool="draw"]').click();
      // A line drawn into the square corner, side to top, makes it square again.
      const r = 30 * frame.s;
      await draw([{ x: frame.right, y: frame.top + r }, { x: frame.right, y: frame.top + r / 2 }, { x: frame.right, y: frame.top }, { x: frame.right - r / 2, y: frame.top }, { x: frame.right - r, y: frame.top }]);
      assert.equal(await corners.count(), 1, `${width}: drawn into the corner, it is square again`);
      await sheet.locator('[data-act="build"]').click(); await page.waitForTimeout(800);
      assert.ok(!(await sheet.isVisible()), `${width}: built, the sheet closes`);
      const built = await page.evaluate(() => window.furnidraw.describe().wardrobes?.at(-1));
      assert.ok(built, `${width}: a piece was added`);
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Sketch corners ${width}×${height} passed`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
