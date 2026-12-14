// Run beside npm run dev. Exercises the actual editor without a cloud session.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const open = { fill: 'empty', front: 'open' };
const layout = { axis: 'v', at: 98.2,
  a: { axis: 'h', at: 68, a: { fill: 'drawers', count: 3, front: 'open' }, b: { fill: 'shelves', count: 3, front: 'open' } },
  b: { axis: 'h', at: 170, a: open, b: open } };
const spec = { specVersion: 1, wardrobes: [{ width: 200, height: 230, depth: 60, layout }] };

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (/shader error|VALIDATE_STATUS|GL_INVALID/i.test(m.text())) errors.push(m.text()); });
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
    await page.waitForFunction(() => window.furnidraw?.describe()?.wardrobes?.length);
    const describe = () => page.evaluate(() => window.furnidraw.describe());
    const before = await describe();
    const modal = page.locator('.product-preview');
    async function show() {
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await page.locator('.product-open').click();
      await modal.waitFor();
    }
    await show();
    await modal.locator('[data-shot=angle]').click();
    await page.keyboard.press('Escape');
    await modal.waitFor({ state: 'hidden' });
    await show();
    await modal.locator('[data-shot=detail]').click();
    await modal.locator('[data-shot=front]').click();
    await modal.locator('.product-save:enabled').waitFor({ timeout: 90000 });
    assert.equal(await modal.locator('[aria-pressed=true]').getAttribute('data-shot'), 'front');
    for (const [button, signature] of [['.product-save', 'PNG'], ['.product-model', 'glTF']]) {
      const [download] = await Promise.all([page.waitForEvent('download'), modal.locator(button).click()]);
      const data = await fs.readFile(await download.path());
      assert.equal(data.indexOf(signature), signature === 'PNG' ? 1 : 0);
      assert.ok(data.length > 20000);
    }
    await modal.locator('.product-close').click();
    await modal.waitFor({ state: 'hidden' });
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.locator('.product-open').waitFor();
    assert.deepEqual(await describe(), before);
    assert.deepEqual(errors, []);
    console.log('Product preview cancellation, camera switching, PNG, GLB and editor restoration passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
