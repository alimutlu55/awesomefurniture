// The editor's gate in the real browser (reporting-history.ts, misfit.ts), at 1440×900 and 375×812: a size that would
// leave a piece unable to work (a drinks cabinet 60 cm high: the two hinges of its short glass doors need one place) is
// put back with the reason said and no undo step; the next, sound, edit is kept and undone as one step, and can be redone
// after one more refused edit. A design link with such a piece still opens, with a notice.
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const { openSize, setSize } = require('./lib/size-field.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
      await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, storage: [{ piece: 'drinks-cabinet', height: 110 }] })));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      const size = () => page.evaluate(() => { const p = window.furnidraw.describe().wardrobes[0]; return [p.width, p.height]; });
      await page.waitForFunction(() => window.furnidraw?.describe()?.wardrobes[0]?.height === 110);
      await el('c').click();
      await el('toolbar').locator('[data-action="resize"]').waitFor({ state: 'visible' });
      await openSize(page);
      const [w] = await size(), undoable = () => el('undo2').isEnabled(), before = await undoable();
      await setSize(page, 'h', 60);
      const said = page.getByText(/would not work that way, so it was not changed: .*hinge/).first();
      await said.waitFor({ state: 'visible' });
      assert.deepEqual(await size(), [w, 110], `${width}: the height goes back`);
      assert.equal(await undoable(), before, `${width}: a refused edit is no undo step`);
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/fit-refused-${width}.png` });
      await setSize(page, 'w', w + 10);
      await page.waitForFunction(to => window.furnidraw.describe().wardrobes[0].width === to, w + 10);
      await el('c').focus(); await page.keyboard.press('ControlOrMeta+z');
      await page.waitForFunction(to => window.furnidraw.describe().wardrobes[0].width === to, w);
      // What was undone can still be redone after another refused edit.
      await setSize(page, 'h', 60);
      await page.waitForFunction(to => window.furnidraw.describe().wardrobes[0].height === to, 110);
      await el('c').focus(); await page.keyboard.press('ControlOrMeta+Shift+z');
      await page.waitForFunction(to => window.furnidraw.describe().wardrobes[0].width === to, w + 10);
      // A link someone was given before opens all the same, and says what does not work.
      await page.evaluate(hash => { location.hash = hash; }, '#spec=' + encodeURIComponent(JSON.stringify({ specVersion: 1, storage: [{ piece: 'drinks-cabinet', height: 60 }] })));
      await page.waitForFunction(() => window.furnidraw.describe().wardrobes[0].height === 60);
      await page.getByText(/does not work as it is built: .*hinge/).first().waitFor({ state: 'visible' });
      if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/fit-link-${width}.png` });
      assert.deepEqual(errors, []);
      console.log(`PASS ${width}px: a size the piece cannot work at is put back with the reason (${await size()})`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
