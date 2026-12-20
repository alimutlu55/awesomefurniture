// Real browser check: Measure takes the toolbar's place, and every way out of it brings the toolbar back: Done, Escape
// (which keeps the piece selected) and switching between Room and Furniture. Copy finish ends with a switch too.
// ENGINE=webkit runs it in Safari's engine. Screenshots go to SHOT_DIR when it is set.
const playwright = require('playwright');
const assert = require('node:assert/strict');
const { selectFurniture } = require('./lib/select-furniture.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173', engine = process.env.ENGINE || 'chromium';
(async () => {
  const browser = await playwright[engine].launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const wardrobe = { width: 160, height: 230, depth: 60, doors: 'hinged' };
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, ...(touch ? { isMobile: true, hasTouch: true } : {}) });
      page.setDefaultTimeout(20000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, room: { width: 500, depth: 400 }, wardrobes: [wardrobe, wardrobe] })));
      const el = id => page.locator(`[data-editor-id="${id}"]`), bar = el('toolbar'), press = t => touch ? t.tap() : t.click();
      const mode = m => press(page.locator(`[data-view-mode="${m}"]`)), toolBar = page.locator('.piece-picker:not(.next-step):visible');
      await bar.locator('[data-action="add"]:visible').waitFor({ timeout: 60000 });
      await page.waitForTimeout(600);
      const back = async (why, context) => {
        await toolBar.waitFor({ state: 'hidden' }); await bar.waitFor({ state: 'visible' });
        await page.waitForTimeout(400);
        assert.ok(await bar.locator('.tb:visible').count(), `${width} ${why}: the toolbar shows its tools`);
        if (context) assert.equal(await bar.getAttribute('data-context'), context, `${width} ${why}`);
        if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/leave-${engine}-${width}-${why.replace(/\W+/g, '-')}.png` });
      };
      const tool = async key => {
        await selectFurniture(page, { touch });
        await press(bar.locator('[data-action="more"]:visible')); await press(page.locator(`.contextual-drawer [data-action="${key}"]:visible`));
        await toolBar.waitFor(); assert.equal(await bar.isVisible(), false, `${width} ${key}: the tool stands in the toolbar's place`);
      };
      await tool('measure'); await press(page.locator('[data-tool-done]')); await back('Done', 'wardrobe');
      await tool('measure'); await page.keyboard.press('Escape'); await back('Escape', 'wardrobe');
      await tool('measure'); await mode('studio'); await back('to Room', 'studio');
      await mode('furniture'); await back('back to Furniture', 'all');
      await tool('copy-finish'); await mode('studio'); await back('Copy finish to Room', 'studio');
      await mode('furniture'); await back('after Copy finish', 'all');
      assert.deepEqual(errors, []);
      console.log(`PASS ${engine} ${width}: the toolbar is back after every way out`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
