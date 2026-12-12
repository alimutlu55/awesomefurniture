// Real browser check: a door closes a compartment, never drawers alone (door-contents.ts), with the mouse at 1440×900
// and by touch at 375×812. A piece of two bays of four spaces: the left bay's bottom space holds one drawer, the space
// over it two. No layout draws a door on either; drawing doors, their spaces are not outlined, "1 per space" leaves them
// open and a tap on one says why. Hinged, in the panel, hangs the same, and the drawers keep their handles.
// Run with Vite on port 4173 (or MOBILE_TEST_URL); in cloud sessions with NODE_PATH=/opt/node-tools/node_modules.
// Then a kitchen drawer unit (mounted on a fixture page, kitchen-fixture.cjs): its drawers own their fronts, so Draw doors
// outlines no space, 1 per space hangs none, and a tap on the drawers says "Drawers alone take no door".
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { mountKitchen } = require('./lib/kitchen-fixture.cjs');
const space = { fill: 'empty', front: 'open' }, drawers = count => ({ fill: 'drawers', count, front: 'open' });
const column = (a, b) => ({ axis: 'h', at: 30, a, b: { axis: 'h', at: 62, a: b, b: { axis: 'h', at: 94, a: space, b: space } } });
const spec = { specVersion: 1, wardrobes: [{ width: 100, height: 140, depth: 40, layout: { axis: 'v', at: 48.2, a: column(drawers(1), drawers(2)), b: column(space, space) } }] };
/** A kitchen drawer unit: no space for a door, and a tap on its drawers says why. */
async function kitchenDrawers(browser, width, height, touch) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  const { at, read } = await mountKitchen(page, process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173', { unit: 'base', preset: 'drawers' });
  const el = id => page.locator(`#editor [data-editor-id="${id}"]`), settle = () => page.waitForTimeout(450);
  const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await settle(); };
  const before = await read();
  assert.deepEqual([before.leaves.length, before.spaces.length], [0, 0], `${width} kitchen drawers: no door and no space for one`);
  await tap(await at(before.w - .5, 20));
  await el('toolbar').locator('[data-action="more"]').click(); await page.waitForTimeout(250);
  await page.locator('#editor .contextual-popover [data-action="handles"]').click(); await page.waitForTimeout(800);
  await page.locator('#editor .dm-panel [data-door-draw]').click(); await page.waitForTimeout(1000);
  assert.equal(Number(await el('view').getAttribute('data-door-spaces')), 0, `${width} kitchen drawers: no space is outlined`);
  await page.locator('#editor .door-bar [data-door-layout="space"]').click().catch(() => {}); await settle();
  assert.equal((await read()).leaves.length, 0, `${width} kitchen drawers: 1 per space hangs none`);
  await tap(await at(before.w / 2, 40));
  const said = page.locator('#editor .mobile-feedback');
  assert.ok(await said.isVisible(), `${width} kitchen drawers: the reason is shown`);
  assert.match(await said.textContent(), /Drawers alone take no door: their own fronts close the space/, `${width} kitchen drawers: and says why`);
  assert.equal((await read()).leaves.length, 0, `${width} kitchen drawers: still no door`);
  if (await page.locator('#editor [data-door-done]').isVisible()) { await page.locator('#editor [data-door-done]').click(); await settle(); }
  assert.deepEqual(errors, [], `${width} kitchen drawers: no page errors`);
  await page.close();
  console.log(`${width}×${height}: kitchen drawer unit: no space, 1 per space hangs none, a tap says Drawers alone take no door: ok`);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]].filter(([w]) => !process.env.ONLY || String(w) === process.env.ONLY)) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173') + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(1000);
      const shot = name => page.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/door-cover-${name}-${width}.png` });
      const view = await el('view').boundingBox(), settle = () => page.waitForTimeout(450);
      const tapAt = async (x, y) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await settle(); };
      const openSpaces = async () => Number(await el('view').getAttribute('data-door-spaces') ?? -1);
      /** The layout the piece's doors make now, and how many doors its card draws. */
      const hung = async (box = '.door-bar') => { const card = page.locator(`${box} [aria-pressed="true"]`);
        return await card.count() ? `${await card.getAttribute('data-door-layout')}:${await card.locator('.dm-door').count()}` : 'own'; };
      const drawn = id => page.locator(`.dm-panel [data-door-layout="${id}"] .dm-door`).count();
      // Choose the piece, then More › Doors & handles.
      await tapAt(view.x + view.width / 2, view.y + view.height * (touch ? .5 : .45));
      await el('toolbar').locator('[data-action="more"]').click(); await page.waitForTimeout(250);
      await page.locator('.contextual-popover [data-action="handles"]').click(); await page.waitForTimeout(800);
      // The layouts' pictures: none draws a door on the single drawer.
      assert.equal(await drawn('space'), 6, `${width}: 1 per space draws 6 doors, none on the drawers`);
      assert.equal(await drawn('lower'), 1, `${width}: Lower only draws the right bay's door: the left bay's lower half is drawers alone`);
      await shot('panel');
      // Draw doors on the piece: six spaces are outlined, not eight.
      await page.locator('.dm-panel [data-door-draw]').click(); await page.waitForTimeout(1000);
      assert.equal(await openSpaces(), 6, `${width}: the two spaces of drawers take no door, so 6 are outlined`);
      const on = (await page.screenshot()).toString('base64');
      await shot('outlined');
      await page.locator('.door-bar [data-door-layout="space"]').click(); await settle();
      assert.equal(await openSpaces(), 0, `${width}: 1 per space leaves no space that takes a door open`);
      assert.equal(await hung(), 'space:6', `${width}: six doors, none on the drawers`);
      await shot('per-space');
      const off = (await page.screenshot()).toString('base64');
      await page.locator('[data-door-undo]').click(); await settle();
      assert.equal(await openSpaces(), 6, `${width}: Undo takes them off again`);
      // Where the piece is on screen: what differs between no doors and doors (the right bay has one on every space).
      const barTop = (await page.locator('.door-bar').boundingBox()).y;
      const box = await page.evaluate(([a, b, limit]) => Promise.all([a, b].map(src => new Promise(done => {
        const img = new Image(); img.onload = () => done(img); img.src = 'data:image/png;base64,' + src;
      }))).then(([p, q]) => {
        const read = img => { const g = document.createElement('canvas'); g.width = img.width; g.height = img.height;
          const x = g.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, g.width, g.height).data; };
        const P = read(p), Q = read(q), w = p.width, scale = w / innerWidth, top = Math.round(130 * scale), bottom = Math.min(p.height, Math.round((limit - 4) * scale));
        const rows = new Array(p.height).fill(0), cols = new Array(w).fill(0);
        for (let y = top; y < bottom; y++) for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (Math.abs(P[i] - Q[i]) + Math.abs(P[i + 1] - Q[i + 1]) + Math.abs(P[i + 2] - Q[i + 2]) < 40) continue;
          rows[y]++; cols[x]++;
        }
        const span = (counts) => { const max = Math.max(...counts), keep = counts.map((n, i) => n > max * .35 ? i : -1).filter(i => i >= 0);
          return [Math.min(...keep) / scale, Math.max(...keep) / scale]; };
        const [x0, x1] = span(cols), [y0, y1] = span(rows);
        return { x0, x1, y0, y1 };
      }), [on, off, barTop]);
      assert.ok(box.x1 - box.x0 > 100 && box.y1 - box.y0 > 100, `${width}: the piece is on screen (${JSON.stringify(box)})`);
      const cell = (bay, row) => ({ x: box.x0 + (box.x1 - box.x0) * (bay * 2 + 1) / 4, y: box.y1 - (box.y1 - box.y0) * (row * 2 + 1) / 8 });
      // A tap on the single drawer's space: no door, and the reason is said.
      await tapAt(cell(0, 0).x, cell(0, 0).y);
      assert.equal(await openSpaces(), 6, `${width}: a tap on the single drawer's space hangs nothing`);
      assert.equal(await hung(), 'none:0', `${width}: still no door`);
      const said = page.locator('.mobile-feedback');
      assert.ok(await said.isVisible(), `${width}: the reason is shown`);
      assert.match(await said.textContent(), /A drawer alone takes no door: its own front closes the space/, `${width}: and says the drawer's own front closes the space`);
      await shot('refused');
      // A tap on the two drawers over it: no door either.
      await tapAt(cell(0, 1).x, cell(0, 1).y);
      assert.equal(await openSpaces(), 6, `${width}: a tap on the two drawers' space hangs nothing`);
      assert.equal(await hung(), 'none:0', `${width}: still no door`);
      assert.match(await said.textContent(), /Drawers alone take no door: their own fronts close the space/, `${width}: and says why`);
      // A tap on the open space beside them: a door.
      await tapAt(cell(1, 1).x, cell(1, 1).y);
      assert.equal(await openSpaces(), 5, `${width}: a tap on an open space puts a door on it`);
      await shot('one-door');
      await page.locator('[data-door-undo]').click(); await settle();
      await page.locator('[data-door-done]').click(); await page.waitForTimeout(1200);
      // Hinged, for the whole piece: every space that takes a door gets one, the single drawer's stays open.
      await tapAt(view.x + view.width / 2, view.y + view.height * (touch ? .5 : .45));
      await el('toolbar').locator('[data-action="more"]').click(); await page.waitForTimeout(250);
      await page.locator('.contextual-popover [data-action="handles"]').click(); await page.waitForTimeout(800);
      await page.locator('[data-d="hinged"]:visible').first().click(); await page.waitForTimeout(900);
      assert.equal(await hung('.dm-panel'), 'space:6', `${width}: Hinged hangs a door on the six spaces that take one; the drawers' spaces stay open`);
      await shot('hinged');
      assert.deepEqual(errors, [], `${width}: no page errors`);
      console.log(`${width}×${height}: layouts, outlines, 1 per space, refused taps with their reason, a door beside the drawers, Hinged: ok`);
      await kitchenDrawers(browser, width, height, touch);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
