// Real browser check: rounded corners drawn in Sketch (docs/rounded-corners.md, D13), at 1440×900 with the mouse and
// 375×812 by touch. On a piece drawn from a template, a curve drawn across the top left corner, from the side to the top,
// shows as ink with the corner and its size while drawn, and rounds it as a quarter circle (an arc on the canvas); a line
// traced down the right side, round the corner and along the top rounds that one. A
// tap on a rounded corner picks it: its panel turns it to Parabola (a curve on the canvas) and keeps its size within the
// business's limit. A line drawn into the square corner makes it square again; a curve drawn across a plinth frame's bottom
// corner leaves it square and says why. Built, the piece is added. Screenshots of Round and Parabola at both sizes.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const dir = process.env.SHOT_DIR || '/tmp';
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce', deviceScaleFactor: 2 });
      page.setDefaultTimeout(10000);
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
        await page.waitForTimeout(250);
      };
      const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(250); };
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400, height: 260 } })));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(800);
      await el('add-furniture-btn').click();
      await page.locator('[data-sketch-new]').first().click();
      const sheet = page.locator('.sketch-sheet'), status = sheet.locator('.sk-status'), pop = sheet.locator('.sk-pop');
      await sheet.waitFor({ state: 'visible' });
      await sheet.locator('[data-catalog-toggle]').first().click();
      await sheet.locator('[data-sketch-template]').first().click();
      await page.waitForTimeout(300);
      assert.match(await status.textContent(), /Draw a curve across a corner/, `${width}: the status says how to round a corner`);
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
      // A fingertip draws larger on a phone's small piece: the curve is drawn about as many screen pixels as with the mouse.
      const leg = touch ? 25 : 15;
      console.log(`${width}: ${frame.s.toFixed(2)} px a centimetre`);
      // Drawn as with a pen: the line shows as ink while it is drawn and the corner it makes, with its size, before letting go.
      const first = curve(frame.left, frame.top, 1, 1, leg);
      if (!touch) {
        await page.mouse.move(first[0].x, first[0].y); await page.mouse.down();
        for (const p of first.slice(1)) await page.mouse.move(p.x, p.y);
        assert.equal(await sheet.locator('.sk-svg .skc-ink').count(), 1, `${width}: the line drawn shows as ink`);
        assert.ok(await sheet.locator('.sk-svg .skc-panel.is-drawing').count(), `${width}: the corner it makes shows while drawing`);
        assert.match(await sheet.locator('.sk-svg .skc-corner-size').textContent(), /cm/, `${width}: with its size`);
        await page.screenshot({ path: `${dir}/sketch-corners-drawing-${width}.png` });
        await page.mouse.up(); await page.waitForTimeout(250);
      } else await draw(first);
      assert.equal(await sheet.locator('.sk-svg .skc-ink').count(), 0, `${width}: the ink goes once the corner is made`);
      assert.equal(await corners.count(), 1, `${width}: a curve drawn across the top left corner rounds it`);
      assert.match(await corners.first().getAttribute('d'), /A/, `${width}: a drawn corner is Round, an arc`);
      // The top right traced in one line: down the side, round the corner, along the top.
      const traced = curve(frame.right, frame.top, -1, 1, leg);
      await draw([{ x: frame.right, y: frame.top + 3 * leg * frame.s }, ...traced.slice(1, -1), { x: frame.right - 3 * leg * frame.s, y: frame.top }]);
      assert.equal(await corners.count(), 2, `${width}: a line traced round the top right corner rounds it`);
      // A plinth frame's bottom corner stays square, and the reason is said.
      await draw(curve(frame.left, frame.bottom, 1, -1, leg));
      assert.equal(await corners.count(), 2, `${width}: a bottom corner on a plinth frame stays square`);
      assert.match(await status.textContent(), /stays square/, `${width}: and says why`);
      assert.doesNotMatch(await status.textContent(), /cannot be built/i, `${width}: no problem with the rounded frame`);
      await page.screenshot({ path: `${dir}/sketch-corners-round-${width}.png` });
      // A tap on the curve picks the corner; its panel turns it to a parabola and keeps its size within the limit.
      await tap({ x: frame.left + .29 * leg * frame.s, y: frame.top + .29 * leg * frame.s });
      assert.match(await pop.textContent(), /Top left corner/, `${width}: a tap on the curve picks the corner`);
      await pop.locator('[data-corner-curve="parabola"]').click(); await page.waitForTimeout(250);
      assert.match(await corners.first().getAttribute('d'), /Q/, `${width}: Parabola is a curve`);
      const size = pop.locator('[data-corner-size]');
      if (await size.count()) {
        await size.fill('999'); await size.dispatchEvent('change'); await page.waitForTimeout(250);
        assert.ok(Number(await pop.locator('[data-corner-size]').inputValue()) <= Number(await size.getAttribute('max')), `${width}: the size kept within the limit`);
        await pop.locator('[data-corner-size]').fill('20'); await pop.locator('[data-corner-size]').dispatchEvent('change'); await page.waitForTimeout(250);
      }
      await page.screenshot({ path: `${dir}/sketch-corners-parabola-${width}.png` });
      await pop.locator('[data-corner-close]').click(); await page.waitForTimeout(200);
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
