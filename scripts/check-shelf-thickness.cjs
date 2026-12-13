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
      const field = el('left').getByRole('spinbutton', { name: 'Panel thickness (mm)' });
      const readStock = (field) => field.evaluate(input => [
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').get.call(input),
        input.parentElement.querySelector('small').textContent.trim(),
      ]);
      await openSize();
      const cm = await readStock(field);
      await closeSize();

      await action('add-item').click();
      await el('pop2').locator('[data-category="shelves"]').click();
      const fieldsInAdd = await el('pop2').getByRole('spinbutton', { name: /thickness/i }).count();
      await el('pop2').locator('.mobile-add-products [data-m="shelf"]').click();
      await el('px').click();
      assert.deepEqual({ cm, fieldsInAdd }, { cm: ['18', 'mm'], fieldsInAdd: 0 });

      await el('menu-btn').click();
      await el('menu').locator('[data-unit="in"]').click();
      await el('menu-btn').click();
      await openSize();
      assert.deepEqual(await readStock(field), ['18', 'mm']);
      assert.equal(await field.getAttribute('max'), '25');
      await field.fill('26');
      await field.press('Enter');
      assert.deepEqual(await readStock(field), ['18', 'mm']);
      await field.fill('25');
      await field.press('Enter');
      assert.deepEqual(await readStock(field), ['25', 'mm']);
      if (process.env.SHELF_CHECK_SCREENSHOTS) await page.screenshot({ path: '/tmp/furnidraw-shelf-size-' + width + '.png' });
      await closeSize();

      await el('menu-btn').click();
      await el('menu').locator('[data-unit="mm"]').click();
      await el('menu-btn').click();
      await openSize();
      assert.deepEqual(await readStock(field), ['25', 'mm']);
      await closeSize();

      // Select the shelf board in the viewport, then change stock through its own Size panel.
      const hit = touch ? (x, y) => page.touchscreen.tap(x, y) : (x, y) => page.mouse.click(x, y);
      for (const y of [.5, .47, .53, .44, .56, .41, .59, .38, .62]) {
        const view = await el('view').boundingBox();
        await hit(view.x + view.width / 2, view.y + view.height * y);
        if (await el('toolbar').getAttribute('data-context') === 'divider') break;
      }
      assert.equal(await el('toolbar').getAttribute('data-context'), 'divider');
      await action('resize').click();
      const shelfField = el('pop4').getByRole('spinbutton', { name: 'Shelf and divider thickness (mm)' });
      assert.deepEqual(await readStock(shelfField), ['25', 'mm']);
      assert.equal(await shelfField.getAttribute('max'), '25');
      await shelfField.fill('22');
      await shelfField.press('Enter');
      assert.deepEqual(await readStock(shelfField), ['22', 'mm']);
      if (process.env.SHELF_CHECK_SCREENSHOTS) await page.screenshot({ path: '/tmp/furnidraw-selected-shelf-' + width + '.png' });
      await page.keyboard.press('Escape');
      await selectFurniture(page, { touch, context: /^wardrobe$/ });
      if (!await action('make').isVisible()) await action('more').click();
      await page.locator('[data-action="make"]:visible').click();
      await action('make-parts').click();
      await page.locator('.make-panel [data-tab="cutting"]').click();
      await page.locator('.make-panel').getByText(/· 22 mm/).first().waitFor();
      await page.locator('.make-panel').getByText(/· 25 mm/).first().waitFor();
      await page.close();
      console.log(width + 'px: wardrobe stock and one shelf override stay in millimetres and reach Cutting');
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
