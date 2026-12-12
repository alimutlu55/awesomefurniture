// Exercise the front controls on desktop and phone: a wardrobe's piece Open / close (More), then its drawer below a
// separate door each on its own; then each kitchen unit the cabinet standard names (C1), opened and closed from More
// (lib/open-fronts-kitchen.cjs).
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { openKitchenUnits } = require('./lib/open-fronts-kitchen.cjs');

const spec = { specVersion: 1, wardrobes: [{ width: 60, height: 140, depth: 60, layout: {
  axis: 'h', at: 30, a: { fill: 'drawers', count: 1, front: 'open' }, b: { fill: 'empty', front: 'door' },
} }] };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900;
      const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', error => { errors.push(error.message); console.error(error); });
      page.setDefaultTimeout(20000);
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173') + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      const tool = action => el('toolbar').locator(`button[data-action="${action}"]`);
      const tap = async (x, y) => {
        const view = await el('view').boundingBox();
        const point = [view.x + view.width * x, view.y + view.height * y];
        if (touch) await page.touchscreen.tap(...point);
        else await page.mouse.click(...point);
        await page.waitForTimeout(300);
      };
      const press = action => touch ? tool(action).tap() : tool(action).click();
      const label = (action, expected) => tool(action).filter({ hasText: new RegExp(`^${expected}$`) }).waitFor();
      const shot = name => page.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/furnidraw-fronts-${name}-${width}.png` });
      await page.waitForFunction(() => window.furnidraw?.describe()?.wardrobes.length === 1);
      await page.locator('.mobile-feedback:visible').waitFor({ state: 'hidden', timeout: 20000 });
      await page.waitForTimeout(500);
      await tap(.5, .42);
      await shot('selected');
      // The whole piece: More › Open / close opens its door and its drawer, and closes them again (not an undo step).
      const more = async () => { await press('more'); await page.waitForTimeout(250); return page.locator('.contextual-popover [data-action="open-fronts"]'); };
      const undoText = () => el('undo2').evaluate(b => b.disabled + '|' + b.textContent), undoBefore = await undoText();
      const pieceEntry = async expected => { const entry = await more(); assert.equal((await entry.textContent()).trim(), expected, `${width}: the piece's More says ${expected}`); return entry; };
      await (await pieceEntry('Open')).click();
      await page.waitForTimeout(400);
      await shot('piece-open');
      await (await pieceEntry('Close')).click();
      await page.waitForTimeout(400);
      await pieceEntry('Open');
      await page.keyboard.press('Escape');
      assert.equal(await undoText(), undoBefore, `${width}: opening and closing is not an undo step`);
      await tap(.46, touch ? .58 : .65);
      await label('open-drawer', 'Open');
      await press('open-drawer');
      await label('open-drawer', 'Close');
      await shot('drawer-open');
      await tap(.46, touch ? .26 : .42);
      assert.equal(await el('app').getAttribute('data-leaf'), '0.1.0');
      await label('leaf-open', 'Open');
      await tap(.46, touch ? .52 : .70);
      if (touch && !await tool('open-drawer').isVisible()) await tap(.46, .61);
      await label('open-drawer', 'Close');
      await press('open-drawer');
      await label('open-drawer', 'Open');
      await tap(.46, touch ? .26 : .42);
      assert.match(await el('app').getAttribute('data-leaf') ?? '', /^0\.1\.0$/);
      await label('leaf-open', 'Open');
      await press('leaf-open');
      await label('leaf-open', 'Close');
      await shot('door-open');
      await press('leaf-open');
      await label('leaf-open', 'Open');
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Independent front controls passed at ${width}×${height}`);
      await openKitchenUnits(browser, width, height, touch, (name, on) => on.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/furnidraw-fronts-${name}-${width}.png` }));
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
