// Wall paint in the browser: the makers' colours in the Finish panel's layout, painting a wall or all walls behind
// furniture that overlaps a wall, sheen, search, brands, a row opened in place, undo and redo. Run with Vite running.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';

const base = process.env.STUDIO_PAINT_TEST_URL ?? process.env.MOBILE_TEST_URL ?? 'http://127.0.0.1:4173';
const output = process.env.STUDIO_PAINT_OUTPUT ?? '/tmp/wardrobe-wall-paint-verification';
const fixture = '.studio-paint-review.html';
await mkdir(output, { recursive: true });
await writeFile(fixture, `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0"><main id="fixture" style="height:100dvh;width:100%"></main><script type="module">
import { mountEditor } from '/src/presentation/editor/mount-editor.ts';
import { createEditorModel } from '/src/application/projects/editor-model.ts';
import { createStudio } from '/src/domain/studio/studio-templates.ts';
import { createCabinetGeometry } from '/src/domain/geometry/cabinet-geometry.js';
import { studioObstacles } from '/src/domain/studio/studio-obstacles.ts';
const model = createEditorModel(); model.scene.studio = createStudio('bedroom');
window.hasOverlap = createCabinetGeometry(() => [], () => studioObstacles(model.scene.studio)).cabinetCollides(model.activeCabinet());
window.fixtureEditor = mountEditor({root:document.querySelector('#fixture'),initialScene:model.scene});
</script></body></html>`);
const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
try {
  for (const width of [1440, 375]) {
    const phone = width === 375;
    const page = await browser.newPage({ viewport: { width, height: phone ? 812 : 900 },
      isMobile: phone, hasTouch: phone, reducedMotion: 'reduce' });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    const read = () => page.evaluate(() => JSON.parse(window.fixtureEditor.snapshot()));
    const walls = async () => (await read()).studio.walls;
    try {
      await page.goto(`${base}/${fixture}`);
      await page.waitForFunction(() => window.fixtureEditor);
      assert.equal(await page.evaluate(() => window.hasOverlap), true);
      const furniture = (await read()).wardrobes;
      await page.locator('[data-view-mode="studio"]').click();
      await page.waitForTimeout(1200);
      const view = await page.locator('[data-editor-id="view"]').boundingBox();
      await page.mouse.click(view.x + view.width * (phone ? .87 : .68), view.y + view.height * (phone ? .41 : .38));
      await page.locator('[data-action="wall-paint"]').click();
      const panel = page.locator('.paint-picker');
      // Popular first, with the colours named one by one; the makers' colours load when the panel first opens.
      await panel.locator('[data-row="popular"] [data-paint-id="flugger:S1002-Y50R"]').waitFor();
      assert.equal(await panel.locator('[data-paint-scope="wall"]').getAttribute('aria-selected'), 'true', 'a fresh wall paints only itself');
      await panel.locator('[data-paint-id="flugger:S1002-Y50R"]').click();
      await panel.locator('[data-wall-finish="satin"]').click();
      let painted = (await walls()).filter(w => w.paint === 'flugger:S1002-Y50R' && w.color === '#e3ded7' && w.finish === 'satin');
      assert.equal(painted.length, 1, 'one wall takes the paint and the sheen');
      assert.equal(await panel.locator('[data-paint-scope="wall"] b').textContent(), 'S1002-Y50R');
      assert.equal(await panel.locator('[data-paint-id="flugger:S1002-Y50R"]').first().getAttribute('aria-pressed'), 'true');
      assert.deepEqual((await read()).wardrobes, furniture, 'paint never moves or resizes furniture');
      // A brand narrows every row; a family's count opens it in place, with more a page at a time.
      await panel.locator('[data-paint-brand="farrow-ball"]').click();
      assert.equal(await panel.locator('.mp-card:not([data-paint-id^="farrow-ball:"])').count(), 0, 'only Farrow & Ball');
      await panel.locator('[data-paint-brand="all"]').click();
      const more = panel.locator('[data-paint-row="green"]');
      await more.scrollIntoViewIfNeeded();
      const top = async () => (await panel.locator('[data-row="green"]').boundingBox()).y;
      const before = await top();
      await more.click();
      assert.ok(Math.abs(await top() - before) < 2, 'opening a row keeps it where it was');
      assert.equal(await panel.locator('[data-row="green"] .mp-card').count(), 60);
      await panel.locator('[data-paint-more="green"]').click();
      assert.equal(await panel.locator('[data-row="green"] .mp-card').count(), 120);
      // All walls, from search.
      await panel.locator('[data-paint-scope="all"]').click();
      await panel.locator('[data-mp-search]').click();
      await panel.locator('.mp-search').fill('clay 01');
      await panel.locator('[data-row="results"] [data-paint-id="flugger:FL0801"]').click();
      assert.ok((await walls()).every(w => w.paint === 'flugger:FL0801' && w.color === '#e9e4db'), 'every wall takes Clay 01');
      await page.keyboard.press('ControlOrMeta+z');
      painted = (await walls()).filter(w => w.paint === 'flugger:S1002-Y50R');
      assert.equal(painted.length, 1, 'one undo puts back the walls as they were');
      await page.keyboard.press('ControlOrMeta+Shift+z');
      assert.ok((await walls()).every(w => w.paint === 'flugger:FL0801'));
      assert.deepEqual((await read()).wardrobes, furniture);
      assert.equal(await page.getByText('A wardrobe is in the way.', { exact: false }).count(), 0);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: `${output}/paint-behind-furniture-${phone ? 'phone' : 'desktop'}.png` });
      console.log(`PASS ${width}px: makers' paints in rows, wall and all walls, sheen, brand, a row opened in place, search, undo/redo behind overlapping furniture`);
    } catch (error) {
      await page.screenshot({ path: `${output}/failure-${width}.png` }); throw error;
    } finally { await page.close(); }
  }
} finally { await browser.close(); await unlink(fixture).catch(() => {}); }
