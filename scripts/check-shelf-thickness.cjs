const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { selectFurniture } = require('./lib/select-furniture.cjs');

const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
const spec = { specVersion: 1, wardrobes: [{ width: 76, height: 220, depth: 60, autoDesign: false }] };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width === 375;
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
      await page.addInitScript(() => localStorage.setItem('wardrobeForge.lengthUnit', 'cm'));
      await page.goto(base + '/editor.html?lang=en#spec=' + encodeURIComponent(JSON.stringify(spec)));
      await selectFurniture(page, { touch, context: /^wardrobe$/ });
      const el = id => page.locator('[data-editor-id="' + id + '"]');
      const action = key => el('toolbar').locator('[data-action="' + key + '"]');
      const openSize = () => action('resize').click();
      const closeSize = () => touch ? page.keyboard.press('Escape') : el('left-close').click();
      const field = el('left').getByRole('spinbutton', { name: 'Shelf thickness (mm)' });
      const readStock = () => field.evaluate(input => [
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').get.call(input),
        input.parentElement.querySelector('small').textContent.trim(),
      ]);
      await openSize();
      const cm = await readStock();
      await closeSize();

      await action('add-item').click();
      await el('pop2').locator('[data-category="shelves"]').click();
      const fieldsInAdd = await el('pop2').getByRole('spinbutton', { name: /shelf thickness/i }).count();
      assert.equal(await el('pop2').locator('.mobile-add-products [data-m="shelf"]').isVisible(), true);
      await el('px').click();
      assert.deepEqual({ cm, fieldsInAdd }, { cm: ['18', 'mm'], fieldsInAdd: 0 });

      await el('menu-btn').click();
      await el('menu').locator('[data-unit="in"]').click();
      await el('menu-btn').click();
      await openSize();
      assert.deepEqual(await readStock(), ['18', 'mm']);
      await field.fill('25');
      await field.press('Enter');
      assert.deepEqual(await readStock(), ['25', 'mm']);
      if (process.env.SHELF_CHECK_SCREENSHOTS) await page.screenshot({ path: '/tmp/furnidraw-shelf-size-' + width + '.png' });
      await closeSize();

      await el('menu-btn').click();
      await el('menu').locator('[data-unit="mm"]').click();
      await el('menu-btn').click();
      await openSize();
      assert.deepEqual(await readStock(), ['25', 'mm']);
      await page.close();
      console.log(width + 'px: shelf thickness stays in millimetres in Size and is absent from Add item');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
