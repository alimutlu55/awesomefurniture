const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const url = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
  const spec = { specVersion: 1, wardrobes: [{ width: 200, height: 236, depth: 60, for: { long: 6, short: 10 } }] };
  try {
    for (const [width, height, variant] of [[1440, 900, '3'], [375, 812, '0']]) {
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: width < 500, isMobile: width < 500, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      await page.goto(url + '/editor/#spec=' + encodeURIComponent(JSON.stringify(spec)));
      const el = id => page.locator(`[data-editor-id="${id}"]`);
      await el('add-furniture-btn').waitFor();
      const view = await el('view').boundingBox();
      await page.mouse.click(view.x + view.width / 2, view.y + view.height * .44);
      const toolbar = el('toolbar');
      const design = await page.evaluate(() => JSON.stringify(window.furnidraw.describe()));
      await toolbar.locator('[data-action="make"]').click();
      await toolbar.locator('[data-action="make-parts"]').click();
      await page.getByLabel('PAX kit size').selectOption(variant);
      await page.getByRole('button', { name: /Install PAX sliding doors/ }).click();
      const studio = page.locator('.assembly-studio'), slider = studio.getByRole('slider');
      const action = name => studio.locator(`[data-studio="${name}"]`);
      await studio.getByText('PAX sliding doors', { exact: true }).waitFor();
      const openChapters = () => studio.locator('.as-caption [data-studio="chapters"]').click();
      await openChapters();
      assert.match(await studio.locator('.as-plan-overview').innerText(), variant === '3' ? /200 × 236 cm/ : /150 × 201 cm/);
      assert.equal(await studio.locator('.as-chapter').count(), 14);
      const marks = await studio.locator('.as-markers i').evaluateAll(nodes => nodes.map(n => parseFloat(n.style.left) * 10));
      await studio.getByRole('button', { name: /Hang the empty inner frame/ }).click();
      await action('guide').click();
      assert.match(await studio.locator('.as-guide').innerText(), /rear running lane/);
      assert.match(await studio.locator('.as-guide a').getAttribute('href'), /#page=14$/);
      await action('guide').click();
      for (const [chapter, part, file] of [[1, .77, 'rail'], [3, .81, 'frame'], [4, .73, 'hang'], [5, .45, 'lock'], [6, .54, 'panels'], [13, 1, 'closed']]) {
        const to = chapter === 13 ? 1000 : marks[chapter] + (marks[chapter + 1] - marks[chapter]) * part;
        await slider.fill(String(Number(to.toFixed(2))));
        await page.screenshot({ path: path.join(os.tmpdir(), `furnidraw-pax-${width}-${file}.png`) });
      }
      await action('reverse').click();
      await page.waitForTimeout(500);
      await action('play').click();
      assert.ok(Number(await slider.inputValue()) < 1000);
      if (variant === '0') {
        await page.goBack();
        await studio.waitFor({ state: 'hidden' });
        await page.goForward();
        await studio.getByText('PAX sliding doors', { exact: true }).waitFor();
        await openChapters();
        assert.match(await studio.locator('.as-plan-overview').innerText(), /150 × 201 cm/);
      }
      await action('exit').click();
      await studio.waitFor({ state: 'hidden' });
      await page.locator('.make-panel.show').waitFor();
      await page.waitForFunction(() => window.history.state?.furnidrawAssemblyStudio === undefined);
      await page.locator('.make-panel [data-assembly]').click();
      await studio.getByText('Assembly Studio', { exact: true }).waitFor();
      await action('exit').click();
      await page.locator('.make-panel.show .make-close').click();
      await toolbar.locator('[data-action="make-done"]').click();
      assert.equal(await page.evaluate(() => JSON.stringify(window.furnidraw.describe())), design);
      assert.deepEqual(errors, []);
      console.log(`PAX installation and Make restoration passed at ${width} × ${height}.`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
