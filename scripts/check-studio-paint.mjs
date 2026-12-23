// Wall paint in the browser: the makers' colours in the Finish panel's layout, painting a wall or all walls behind
// furniture that overlaps a wall, sheen under More, search (a maker by name too), a row opened in place, undo and redo.
// Run with Vite running.
import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile, unlink } from 'node:fs/promises';

const base = process.env.STUDIO_PAINT_TEST_URL ?? process.env.MOBILE_TEST_URL ?? 'http://127.0.0.1:4173';
const output = process.env.STUDIO_PAINT_OUTPUT ?? '/tmp/wardrobe-wall-paint-verification';
const fixture = '.studio-paint-review.html';
await mkdir(output, { recursive: true });
await writeFile(fixture, `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0"><main id="fixture" style="height:100dvh;width:100%"></main><script type="module">
import { mountEditor } from '/src/editor/presentation/mount-editor.ts'; import { platformMount } from '/scripts/lib/platform-mount.mjs';
import { createEditorModel } from '/src/editing/application/projects/editor-model.ts';
import { studioContext } from '/src/catalogue/domain/studio-context.ts';
import { platformCatalog } from '/src/setup/domain/platform-catalog.ts';
const platform = studioContext(platformCatalog());
import { createStudio } from '/src/design/domain/studio/studio-templates.ts';
import { createCabinetGeometry } from '/src/layout/domain/geometry/cabinet-geometry.js';
import { studioObstacles } from '/src/room/domain/studio-obstacles.ts';
const model = createEditorModel(platform); model.scene.studio = createStudio('bedroom');
window.hasOverlap = createCabinetGeometry(platform, () => [], () => studioObstacles(model.scene.studio)).cabinetCollides(model.activeCabinet());
window.fixtureEditor = mountEditor({...platformMount(),root:document.querySelector('#fixture'),initialScene:model.scene});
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
      assert.equal(await panel.locator('.mp-part').count(), 1, 'one tile: the selected wall as it is');
      // Nothing runs past the panel's edge: the layout is Finish's, without a row of chips.
      const panelBox = await page.locator('[data-editor-id="left"]').boundingBox();
      const overflow = await panel.locator('button:visible').evaluateAll((bs, right) => bs.filter(b => b.getBoundingClientRect().right > right + 1).length, panelBox.x + panelBox.width);
      assert.equal(overflow, 0, 'every control fits inside the panel');
      await panel.locator('[data-paint-id="flugger:S1002-Y50R"]').click();
      await panel.locator('.mp-more-section > summary').click();
      await panel.locator('[data-wall-finish="satin"]').click();
      let painted = (await walls()).filter(w => w.paint === 'flugger:S1002-Y50R' && w.color === '#e3ded7' && w.finish === 'satin');
      assert.equal(painted.length, 1, 'one wall takes the paint and the sheen');
      assert.equal(await panel.locator('[data-paint-current] b').textContent(), 'S1002-Y50R');
      assert.equal(await panel.locator('[data-paint-current] small').textContent(), 'Selected · Satin');
      const card = panel.locator('[data-row="popular"] [data-paint-id="flugger:S1002-Y50R"] b');
      assert.equal(await card.evaluate(b => getComputedStyle(b.parentElement).backgroundColor), 'rgb(255, 255, 255)', 'a tapped card stays white');
      assert.equal(await panel.locator('[data-paint-id="flugger:S1002-Y50R"]').first().getAttribute('aria-pressed'), 'true');
      assert.deepEqual((await read()).wardrobes, furniture, 'paint never moves or resizes furniture');
      // Search finds a maker by name; a family's count opens it in place, with more a page at a time.
      await panel.locator('[data-mp-search]').click();
      assert.equal(await panel.locator('[data-paint-current]').isVisible(), false, 'searching, the wall\'s tile gives way to the results');
      await panel.locator('.mp-search').fill('farrow ball');
      assert.ok(await panel.locator('[data-row="results"] .mp-card').count() >= 60, 'Farrow & Ball found by name');
      assert.equal(await panel.locator('.mp-card:not([data-paint-id^="farrow-ball:"])').count(), 0, 'only Farrow & Ball');
      await panel.locator('[data-mp-cancel]').click();
      const more = panel.locator('[data-paint-row="green"]');
      await more.scrollIntoViewIfNeeded();
      const top = async () => (await panel.locator('[data-row="green"]').boundingBox()).y;
      const before = await top();
      await more.click();
      assert.ok(Math.abs(await top() - before) < 2, 'opening a row keeps it where it was');
      assert.equal(await panel.locator('[data-row="green"] .mp-card').count(), 60);
      await panel.locator('[data-paint-more="green"]').click();
      assert.equal(await panel.locator('[data-row="green"] .mp-card').count(), 120);
      // A colour from search paints the selected wall; More › All walls gives every wall its colour and sheen.
      assert.equal(await panel.locator('[data-paint-current]').isVisible(), true, 'the tile is back once search closes');
      await panel.locator('[data-mp-search]').click();
      await panel.locator('.mp-search').fill('clay 01');
      await panel.locator('[data-row="results"] [data-paint-id="flugger:FL0801"]').click();
      assert.equal((await walls()).filter(w => w.paint === 'flugger:FL0801').length, 1, 'only the selected wall takes Clay 01');
      await panel.locator('[data-mp-cancel]').click();
      if (!await panel.locator('.mp-more-section').evaluate(d => d.open)) await panel.locator('.mp-more-section > summary').click();
      await panel.locator('[data-paint-all]').click();
      assert.ok((await walls()).every(w => w.paint === 'flugger:FL0801' && w.color === '#e9e4db' && w.finish === 'satin'), 'every wall takes Clay 01, satin');
      assert.equal(await panel.locator('[data-paint-all]').isDisabled(), true, 'nothing left to copy');
      await page.keyboard.press('ControlOrMeta+z');
      assert.equal((await walls()).filter(w => w.paint === 'flugger:FL0801').length, 1, 'one undo puts back the walls as they were');
      await page.keyboard.press('ControlOrMeta+Shift+z');
      assert.ok((await walls()).every(w => w.paint === 'flugger:FL0801'));
      assert.deepEqual((await read()).wardrobes, furniture);
      assert.equal(await page.getByText('A wardrobe is in the way.', { exact: false }).count(), 0);
      assert.deepEqual(errors, []);
      await page.screenshot({ path: `${output}/paint-behind-furniture-${phone ? 'phone' : 'desktop'}.png` });
      console.log(`PASS ${width}px: makers' paints in rows, every control inside the panel, the selected wall's own tile (gone while searching), sheen and all walls under More, a maker by search, a row opened in place, undo/redo behind overlapping furniture`);
    } catch (error) {
      await page.screenshot({ path: `${output}/failure-${width}.png` }); throw error;
    } finally { await page.close(); }
  }
} finally { await browser.close(); await unlink(fixture).catch(() => {}); }
