import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const base = process.env.BASE_URL ?? 'http://127.0.0.1:5173';
try {
  for (const [width, height] of [[1440,900],[375,812]]) {
    const page = await browser.newPage({viewport:{width,height}, hasTouch:width < 600});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') console.error(m.text()); });
    // Sample the first render opportunity, before the editor's own scheduled callbacks.
    await page.addInitScript(() => {
      function sample() {
        for (const host of document.querySelectorAll('*')) {
          const root = host.shadowRoot;
          const canvas = root?.querySelector('main > canvas[aria-label^="Wardrobe editor"]');
          if (!canvas || !canvas.clientWidth) continue;
          window.firstStudioFrame = { visibility: getComputedStyle(canvas).visibility, card: !!root.querySelector('.fv-start') };
          return;
        }
        requestAnimationFrame(sample);
      }
      requestAnimationFrame(sample);
    });
    for (const welcome of [1,0]) {
      await page.goto(base + '/editor.html?lang=en&welcome=' + welcome);
      await page.waitForFunction(() => window.firstStudioFrame);
      const frame = await page.evaluate(() => window.firstStudioFrame);
      assert.deepEqual(frame, {visibility: welcome ? 'hidden' : 'visible', card: !!welcome});
      if (welcome) {
        if (process.env.PREVIEW_DIR) await page.screenshot({path:process.env.PREVIEW_DIR+'/startup-'+width+'.png'});
        await page.locator('.fv-start [data-start=skip]').click();
      }
      await page.locator('main > canvas[aria-label^="Wardrobe editor"]').waitFor({state:'visible'});
      assert.equal(await page.locator('.fv-start').count(),0);
      console.log(width, welcome, frame);
    }
    assert.deepEqual(errors,[]);
    await page.close();
  }
} finally { await browser.close(); }
