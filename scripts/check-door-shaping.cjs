// Real browser check: doors put on in Fronts (door-mode.ts, door-panel.ts), with the mouse at 1440×900 and by touch at
// 390×844. Fronts opens its panel in three tabs over the piece, which shows the doors each opening would get. A wardrobe
// with three shelves takes whole doors from the plus and from Hinged and Glass alike (never one for each shelf); No doors
// takes them off; a tap on a door chooses it and shows its own bar; a bay too wide for doors says so and takes a divider
// where the person puts it, doors only when they are tapped. Drawers beside open shelves keep their own fronts and take no
// door; a chest its drawers close has no Doors tab.
// Run with Vite on port 5173 (or MOBILE_TEST_URL); in cloud sessions with PLAYWRIGHT=/opt/node-tools/node_modules/playwright.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const space = { fill: 'empty', front: 'open' }, over = (at, a, b) => ({ axis: 'h', at, a, b });
const SHELVES = { specVersion: 1, wardrobes: [{ width: 100, height: 230, depth: 60, layout: over(40, space, over(65, space, over(90, space, space))) }] };
const WIDE = { specVersion: 1, wardrobes: [{ width: 200, height: 230, depth: 60, layout: over(110, space, space) }] };
const drawers = count => ({ fill: 'drawers', count, front: 'open' }), column = (a, b) => over(30, a, over(62, b, over(94, space, space)));
const MIXED = { specVersion: 1, wardrobes: [{ width: 100, height: 140, depth: 40, layout: { axis: 'v', at: 48.2, a: column(drawers(1), drawers(2)), b: column(space, space) } }] };
const CHEST = { specVersion: 1, room: { width: 400, depth: 350, height: 260 }, storage: [{ piece: 'chest', against: 1, from: 120 }] };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  /** The editor with a design, its piece chosen and Fronts open. */
  async function fronts(spec, name, width, height) {
    const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
    await page.waitForFunction(() => window.furnidraw, null, { timeout: 60000 }); await page.waitForTimeout(3500);
    const el = id => page.locator(`[data-editor-id="${id}"]`), settle = (ms = 900) => page.waitForTimeout(ms);
    const tap = async (x, y) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await settle(); };
    const press = async locator => { const b = await locator.boundingBox(); await tap(b.x + b.width / 2, b.y + b.height / 2); };
    const tool = el('toolbar').locator('.contextual-actions [data-action="handles"]');
    for (const [x, y] of [[.5, .5], [.5, .57], [.45, .62], [.55, .62], [.5, .45], [.45, .7], [.55, .7]]) { if (await tool.isVisible()) break; await tap(width * x, height * y); }
    await press(tool); await settle(1200);
    /** The doors hung, by the layout they make (an unusual set is no layout). */
    const layout = async () => { const on = page.locator('.hp-doors [data-door-layout][aria-pressed="true"]'); return await on.count() ? on.getAttribute('data-door-layout') : null; };
    const tabs = () => page.getByRole('tab').filter({ visible: true }).allInnerTexts();
    const shot = async step => { if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/doors-${name}-${step}-${width}.png` }); };
    const done = async () => { assert.deepEqual(errors, [], `${width} ${name}: no page errors`); await page.close(); };
    return { page, el, tap, press, settle, layout, tabs, shot, done, plus: page.locator('.door-marks .fd-offer') };
  }
  try {
    for (const [width, height] of [[1440, 900], [390, 844]].filter(([w]) => !process.env.ONLY || String(w) === process.env.ONLY)) {
      let k = await fronts(SHELVES, 'shelves', width, height);
      assert.deepEqual(await k.tabs(), ['Doors', 'Style', 'Handles'], `${width}: Fronts has three tabs`);
      assert.deepEqual([await k.layout(), await k.plus.count()], ['none', 1], `${width}: three shelves, one opening to close`);
      assert.match(await k.plus.innerText(), /2 doors/);
      await k.shot('open');
      await k.press(k.plus);
      assert.deepEqual([await k.layout(), await k.plus.count()], ['bay', 0], `${width}: the plus hangs whole doors over the shelves`);
      assert.ok(await k.page.locator('.hp-doors').isVisible(), `${width}: and the panel stays`);
      for (const kind of ['hinged', 'glass']) {
        await k.page.locator('.hp-doors [data-door-layout="none"]').click(); await k.settle();
        assert.deepEqual([await k.layout(), await k.plus.count()], ['none', 1], `${width}: No doors takes them off`);
        await k.page.locator(`.hp-doors [data-d="${kind}"]`).click(); await k.settle();
        assert.equal(await k.layout(), 'bay', `${width}: ${kind} hangs the same whole doors, never one for each shelf`);
      }
      await k.shot('hung');
      const view = await k.el('view').boundingBox(), panel = await k.el('left').boundingBox(), clear = width < 900 ? { x: width / 2 - 50, y: panel.y * .6 } : { x: view.x + view.width / 2 - 40, y: height * .45 };
      await k.tap(clear.x, clear.y);
      assert.match(await k.el('app').getAttribute('data-leaf') ?? '', /^0\.0\.\d$/, `${width}: a tap on a door chooses it`);
      const tools = await k.el('toolbar').locator('.contextual-actions button').evaluateAll(es => es.map(e => e.dataset.action));
      for (const key of ['leaves-1', 'leaves-2', 'leaf-open', 'leaf-front']) assert.ok(tools.includes(key), `${width}: ${key} on the door's bar (${tools})`);
      await k.shot('door'); await k.done();

      k = await fronts(WIDE, 'wide', width, height);
      assert.equal(await k.plus.count(), 0, `${width}: no doors offered where none would hang true`);
      assert.match(await k.page.locator('.fd-tag').innerText(), /too wide for doors/);
      assert.ok(await k.page.locator('.hp-doors [data-d="hinged"]').isDisabled(), `${width}: Hinged is not offered there`);
      await k.press(k.page.locator('.fd-pill').filter({ hasText: 'Add divider' })); await k.shot('placing');
      await k.page.locator('[data-door-act="place"]').click(); await k.settle(1500);
      assert.deepEqual([await k.layout(), await k.plus.count()], ['none', 2], `${width}: a divider parts it, and nothing hangs until it is tapped`);
      await k.shot('parted'); await k.done();

      k = await fronts(MIXED, 'drawers', width, height);
      assert.equal(await k.page.locator('.hp-doors [data-door-layout="space"] .dm-door').count(), 6, `${width}: 1 per space draws six doors, none on the drawers`);
      assert.equal(await k.plus.count(), 2, `${width}: a plus over the drawers and one on the shelves beside them`);
      await k.page.locator('.hp-doors [data-d="hinged"]').click(); await k.settle();
      assert.equal(await k.plus.count(), 0, `${width}: Hinged closes both, the drawers keep their own fronts`);
      await k.shot('hung'); await k.done();

      k = await fronts(CHEST, 'chest', width, height);
      assert.deepEqual(await k.tabs(), ['Style', 'Handles'], `${width}: a piece its drawers close has no Doors`);
      await k.done();
      console.log(`${width}×${height}: plus, Hinged and Glass over shelves, No doors, a door's bar, a divider placed, drawers, a chest: ok`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
