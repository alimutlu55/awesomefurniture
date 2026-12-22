// Real browser check: doors in Fronts (door-mode.ts, door-panel.ts), with the mouse at 1440×900 and by touch at 390×844.
// Fronts opens its panel in three tabs over the piece, with one row of pictures: the piece's door types, or, once a column of
// the piece is tapped, that column's doors. A wardrobe with three shelves takes whole doors from Hinged, Glass and its column
// alike (never one for each shelf); each choice changes its own column alone; a second tap, All doors or the piece beside it
// is the whole piece again. A bay too wide for doors says so and takes a divider where the person puts it, doors only when
// they are chosen. Drawers beside open shelves keep their own fronts; a chest its drawers close has no Doors tab. On a phone
// the piece stands whole over the panel.
// Run with Vite on port 5173 (or MOBILE_TEST_URL); in cloud sessions with PLAYWRIGHT=/opt/node-tools/node_modules/playwright.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const space = { fill: 'empty', front: 'open' }, over = (at, a, b) => ({ axis: 'h', at, a, b });
const SHELVES = { specVersion: 1, wardrobes: [{ width: 100, height: 230, depth: 60, layout: over(40, space, over(65, space, over(90, space, space))) }] };
const WIDE = { specVersion: 1, wardrobes: [{ width: 200, height: 230, depth: 60, layout: over(110, space, space) }] };
const drawers = count => ({ fill: 'drawers', count, front: 'open' }), column = (a, b) => over(30, a, over(62, b, over(94, space, space)));
const THREE = { specVersion: 1, wardrobes: [{ width: 180, height: 230, depth: 60, steps: [{ do: 'bays', count: 3 }, { do: 'place-shelf', bay: 2, at: 90 }, { do: 'place-shelf', bay: 2, at: 150 }] }] };
const BASE = { specVersion: 1, room: { width: 400, depth: 350, height: 260 }, kitchen: [{ unit: 'base', width: 60 }] };
const MIXED = { specVersion: 1, wardrobes: [{ width: 100, height: 140, depth: 40, layout: { axis: 'v', at: 48.2, a: column(drawers(1), drawers(2)), b: column(space, space) } }] };
const CHEST = { specVersion: 1, room: { width: 400, depth: 350, height: 260 }, storage: [{ piece: 'chest', against: 1, from: 120 }] };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  /** The editor with a design, its piece chosen and Fronts open. */
  async function fronts(spec, name, width, height, first = []) {
    const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    page.setDefaultTimeout(40000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
    await page.waitForFunction(() => window.furnidraw, null, { timeout: 60000 }); await page.waitForTimeout(3500);
    const el = id => page.locator(`[data-editor-id="${id}"]`), settle = (ms = 900) => page.waitForTimeout(ms);
    const tap = async (x, y) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await settle(); };
    const press = async locator => { const b = await locator.boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
    const tool = el('toolbar').locator('.contextual-actions [data-action="handles"]');
    for (const [x, y] of [...first, [.5, .5], [.5, .57], [.45, .62], [.55, .62], [.5, .45], [.45, .7], [.55, .7]]) { if (await tool.isVisible()) break; await tap(width * x, height * y); }
    await press(tool); await settle(1200);
    /** The door leaves hung on the piece, as the design has them: how many. */
    const doors = () => page.evaluate(() => window.furnidraw.describe().wardrobes[0].doors.reduce((n, d) => n + d.leaves, 0));
    const columns = page.locator('.door-marks .fd-choose'), row = () => page.locator('.hp-doors [data-column-doors]').evaluateAll(all => all.map(e => e.dataset.columnDoors + (e.classList.contains('on') ? '*' : '')).join(' '));
    /** Taps a column of the piece, where its middle is on screen. */
    const column = async i => { const b = await columns.nth(i).boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
    const choose = async id => { await page.locator(`.hp-doors [data-column-doors="${id}"]`).click(); await settle(); };
    const type = async kind => { await page.locator(`.hp-doors [data-d="${kind}"]`).click(); await settle(); };
    const tabs = () => page.getByRole('tab').filter({ visible: true }).allInnerTexts();
    const shot = async step => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/doors-${name}-${step}-${width}.png` }); };
    const done = async () => { assert.deepEqual(errors, [], `${width} ${name}: no page errors`); await page.close(); };
    return { page, el, tap, press, settle, doors, columns, column, row, choose, type, tabs, shot, done };
  }
  try {
    for (const [width, height] of [[1440, 900], [390, 844]].filter(([w]) => !process.env.ONLY || String(w) === process.env.ONLY)) {
      let k = await fronts(SHELVES, 'shelves', width, height);
      assert.deepEqual(await k.tabs(), ['Doors', 'Style', 'Handles'], `${width}: Fronts has three tabs`);
      assert.deepEqual([await k.doors(), await k.columns.count(), await k.row()], [0, 1, ''], `${width}: three shelves, one column, and the row is the whole piece's`);
      for (const kind of ['hinged', 'glass']) {
        await k.type(kind);
        assert.equal(await k.doors(), 2, `${width}: ${kind} hangs a pair over the shelves, never one for each`);
        await k.type('none'); assert.equal(await k.doors(), 0, `${width}: None takes them off`);
      }
      await k.column(0);
      assert.equal(await k.row(), 'none* pair split', `${width}: a wide column takes a pair, or an upper and a lower one`);
      await k.choose('pair');
      assert.deepEqual([await k.doors(), await k.row()], [2, 'none pair* split'], `${width}: chosen for the column, the same pair`);
      await k.choose('split'); assert.equal(await k.doors(), 4, `${width}: upper and lower`);
      assert.ok(await k.page.locator('.hp-doors').isVisible(), `${width}: and the panel stays`);
      await k.done();

      k = await fronts(THREE, 'columns', width, height);
      assert.equal(await k.columns.count(), 3); await k.shot('piece');
      if (width < 900) {
        const top = Math.min(...await k.page.locator('.door-marks .fd-column').evaluateAll(all => all.map(e => e.getBoundingClientRect().top))), panel = await k.el('left').boundingBox();
        assert.ok(top > 60 && panel.height < 300, `${width}: the piece stands whole over the panel (${top}, ${panel.height})`);
      }
      await k.column(1);
      assert.equal(await k.row(), 'none* left right split', `${width}: a narrow column takes one door, opening left or right`); await k.shot('column');
      await k.choose('right');
      assert.deepEqual([await k.doors(), await k.row()], [1, 'none left right* split'], `${width}: one door over all its shelves, and no other`); await k.shot('hung');
      await k.choose('left'); assert.deepEqual([await k.doors(), await k.row()], [1, 'none left* right split']);
      await k.column(1); assert.equal(await k.row(), '', `${width}: the same column again lets go`);
      await k.column(1); await k.page.locator('.hp-doors [data-doors-all]').click(); await k.settle();
      assert.equal(await k.row(), '', `${width}: All doors is the whole piece again`);
      await k.type('hinged');
      assert.equal(await k.doors(), 5, `${width}: Hinged closes the two columns still open and keeps the door that hangs`); await k.shot('all');
      await k.column(1); assert.equal(await k.row(), 'none left* right split', `${width}: as it was hung`);
      await k.choose('none'); assert.equal(await k.doors(), 4, `${width}: No door opens that column alone`);
      await k.done();

      k = await fronts(WIDE, 'wide', width, height);
      assert.equal(await k.columns.count(), 0, `${width}: nothing to choose where no door would hang true`);
      assert.match(await k.page.locator('.fd-tag').innerText(), /too wide for doors/);
      assert.ok(await k.page.locator('.hp-doors [data-d="hinged"]').isDisabled(), `${width}: Hinged is not offered there`); await k.shot('open');
      await k.press(k.page.locator('.fd-pill').filter({ hasText: 'Add divider' })); await k.shot('placing');
      await k.page.locator('[data-door-act="place"]').click(); await k.settle(1500);
      assert.deepEqual([await k.doors(), await k.columns.count()], [0, 2], `${width}: a divider parts it, and nothing hangs until it is chosen`);
      await k.shot('parted'); await k.done();

      k = await fronts(MIXED, 'drawers', width, height);
      assert.equal(await k.columns.count(), 2, `${width}: a column over the drawers and one on the shelves beside them`);
      await k.type('hinged');
      assert.equal(await k.doors(), 2, `${width}: Hinged closes both, the drawers keep their own fronts`);
      await k.shot('hung'); await k.done();

      k = await fronts(BASE, 'kitchen', width, height, [[.5, .66], [.5, .62]]);
      assert.equal(await k.columns.count(), 1); await k.shot('open');
      await k.column(0); await k.shot('column');
      assert.equal(await k.row(), 'none* left right', `${width}: a kitchen cabinet's own doors`);
      await k.choose('left'); assert.deepEqual([await k.doors(), await k.row()], [1, 'none left* right']); await k.shot('hung');
      await k.done();

      k = await fronts(CHEST, 'chest', width, height);
      assert.deepEqual(await k.tabs(), ['Style', 'Handles'], `${width}: a piece its drawers close has no Doors`);
      await k.done();
      console.log(`${width}×${height}: types and columns over shelves, each column alone, the way back, a divider placed, drawers, a kitchen cabinet, a chest: ok`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
