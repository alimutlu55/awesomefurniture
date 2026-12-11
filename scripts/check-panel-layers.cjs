// Panels show whole and readable over the editor, on a desktop and a phone. Run with Vite running.
//   Auto design (desktop): a dialog over the editor; neither the action bar nor the mode switcher shows over it.
//   Studio › Add to room: the chosen room keeps its name as readable as the others.
//   Add furniture: every category picture stays inside its card.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { selectFurniture } = require('./lib/select-furniture.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const SPEC = JSON.stringify({ specVersion: 1, wardrobes: [{ width: 200, height: 230, depth: 60 }] });
(async () => {
 const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
 try {
  for (const [name, opts, touch] of [['desktop', { viewport: { width: 1440, height: 900 } }, false], ['phone', { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, true]]) {
   const page = await browser.newPage({ ...opts, reducedMotion: 'reduce' });
   page.setDefaultTimeout(15000);
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
   await page.goto(base + '/#spec=' + encodeURIComponent(SPEC));
   const el = id => page.locator(`[data-editor-id="${id}"]`), click = loc => touch ? loc.tap() : loc.click();
   await el('add-furniture-btn').waitFor(); await page.waitForTimeout(500);

   // Add furniture: each category's picture is drawn inside its card (the SVG's own drawing, not only its box).
   await click(el('add-furniture-btn')); await page.waitForTimeout(400);
   const spills = await el('pop2').locator('.fc-tile').evaluateAll(tiles => tiles.flatMap(t => {
    const svg = t.querySelector('svg'), m = svg?.getScreenCTM(), bb = svg?.getBBox(), c = t.getBoundingClientRect();
    if (!m || !bb) return [];
    const ys = [bb.y, bb.y + bb.height].map(y => m.d * y + m.f), xs = [bb.x, bb.x + bb.width].map(x => m.a * x + m.e);
    const over = Math.max(c.top - Math.min(...ys), Math.max(...ys) - c.bottom, c.left - Math.min(...xs), Math.max(...xs) - c.right);
    return over > 2 ? [`${t.textContent.trim()} by ${Math.round(over)} px`] : [];
   }));
   assert.deepEqual(spills, [], `${name}: category pictures stay inside their cards`);
   await click(el('px')); await page.waitForTimeout(300);

   // Studio › Add to room: the chosen room's name is coloured as the others are.
   await click(page.locator('[data-view-mode="studio"]').first()); await page.waitForTimeout(400);
   await click(el('toolbar').locator('[data-action="new"]:visible').first()); await page.waitForTimeout(400);
   const colour = sel => el('pop2').locator(`.mobile-add-products ${sel} > span`).first().evaluate(e => getComputedStyle(e).color);
   assert.equal(await colour('.room-choice.on'), await colour('.room-choice:not(.on)'), `${name}: the chosen room shows its name`);
   await click(el('px')); await page.waitForTimeout(300);
   await click(page.locator('[data-view-mode="furniture"]').first()); await page.waitForTimeout(400);

   // Auto design on a desktop: nothing of the editor over the dialog.
   if (!touch) {
    await selectFurniture(page); await page.waitForTimeout(300);
    const bar = await el('toolbar').boundingBox(), modes = await page.locator('[data-view-mode="studio"]').boundingBox();
    await el('toolbar').locator('[data-action="auto"]:visible').click();
    await el('wizard').waitFor(); await page.waitForTimeout(500);
    for (const [what, box] of [['the action bar', bar], ['the mode switcher', modes]]) {
     const onTop = await el('wizard').evaluate((w, [x, y]) => w.contains(w.getRootNode().elementFromPoint(x, y)), [box.x + box.width / 2, box.y + box.height / 2]);
     assert.ok(onTop, `${name}: Auto design shows over ${what}`);
    }
    await el('close-wizard').click(); await page.waitForTimeout(300);
    assert.equal(await el('toolbar').isVisible(), true, `${name}: closing Auto design brings the action bar back`);
   }
   assert.deepEqual(errors, [], `${name}: no page errors`);
   console.log(`PASS ${name}: category pictures inside their cards, the chosen room named${touch ? '' : ', Auto design over the editor'}`);
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
