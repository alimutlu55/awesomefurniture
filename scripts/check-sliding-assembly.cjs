const assert = require('node:assert/strict');
const path = require('node:path');
const os = require('node:os');
const { chromium } = require('playwright');

const title = '.as-step-title';
const chapters = [
  'Fit the upper and lower sliding tracks',
  'Assemble the sliding leaves and fit their gear',
  'Seat each sliding leaf on its tracks',
  'Align the sliding leaves and set the stops',
  'Test each sliding leaf’s travel',
];

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
  try {
    for (const [width, height, carriage] of [[1440, 900, 'top'], [375, 812, 'bottom']]) {
      const touch = width < 500;
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      const spec = { specVersion: 1, wardrobes: [{ width: 200, height: 224, depth: 64, doors: 'hinged',
        fronts: { sliding: { carriage, leaves: 2, build: 'aluminium', panels: { '0': { at: [50, 100, 150] } } } } }] };
      await page.goto(base + '/editor/#spec=' + encodeURIComponent(JSON.stringify(spec)));
      const el = id => page.locator(`[data-editor-id="${id}"]`), press = locator => touch ? locator.tap() : locator.click();
      await el('add-furniture-btn').waitFor();
      const bounds = await el('view').boundingBox();
      const x = bounds.x + bounds.width / 2, y = bounds.y + bounds.height * .44;
      await (touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
      const toolbar = el('toolbar');
      const design = await page.evaluate(() => JSON.stringify(window.furnidraw.describe()));
      await press(toolbar.locator('[data-action="make"]'));
      await press(toolbar.locator('[data-action="make-assembly"]'));
      const studio = page.locator('.assembly-studio'), slider = studio.getByRole('slider');
      const action = name => studio.locator(`[data-studio="${name}"]`);
      await studio.getByText('Assembly Studio', { exact: true }).waitFor();
      await press(studio.locator('.as-caption [data-studio="chapters"]'));
      const names = await studio.locator('.as-chapter b').allTextContents();
      const active = studio.getByRole('button', { name: new RegExp(chapters[2]) });
      await press(active);
      assert.deepEqual(names.slice(-5), chapters);
      assert.match(await studio.locator(title).innerText(), new RegExp(chapters[2]));
      await press(action('guide'));
      assert.match(await studio.locator('.as-guide').innerText(), carriage === 'top' ? /Engage its hangers/ : /lower both bottom rollers/);
      await press(action('guide'));
      const marks = await studio.locator('.as-markers i').evaluateAll(elements => elements.map(el => parseFloat(el.style.left) * 10));
      for (const [j, fraction] of [[0, .35], [1, .41], [2, .335], [3, .32], [4, .21]]) {
        const index = marks.length - 5 + j, from = marks[index], to = marks[index + 1] ?? 1000;
        await slider.fill(String(Number((from + fraction * (to - from)).toFixed(2))));
        assert.ok((await studio.locator(title).innerText()).includes(chapters[j]));
        await page.screenshot({ path: path.join(os.tmpdir(), `furnidraw-sliding-${width}-${j}.png`) });
      }
      await press(action('exit'));
      await studio.waitFor({ state: 'hidden' });
      await press(toolbar.locator('[data-action="make-done"]'));
      assert.equal(await page.evaluate(() => JSON.stringify(window.furnidraw.describe())), design);
      assert.deepEqual(errors, []);
      console.log(`Normal Assembly used ${carriage} sliding gear at ${width} × ${height}.`);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
