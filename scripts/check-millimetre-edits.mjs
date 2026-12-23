import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5178';
const output = 'output/millimetre-edits'; await mkdir(output, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const width_ of [375, 1440]) {
    const page = await browser.newPage({ viewport: { width: width_, height: 950 }, isMobile: width_ === 375, hasTouch: width_ === 375 });
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route(base + '/millimetre-fixture', route => route.fulfill({ contentType: 'text/html', body:
      '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>' }));
    await page.goto(base + '/millimetre-fixture');
    await page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
    const { sceneToProject } = createEditorMapper({ studioCtx: pageStudioCtx });
      const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
      const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts'); const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts'); const platform = studioContext(platformCatalog());
      const { createEditorMapper } = await import('/src/saving/application/editor-mapper.ts');
      const { setLengthUnit } = await import('/src/kit/presentation/length-unit-state.ts'); setLengthUnit('mm');
      const state = { ...createEditorState(platform), w: 100, h: 200, d: 60, n: 1 };
      const scene = { wardrobes: [{ id: 1, name: 'A', x: 0, y: 0, z: 0, angle: 0, state },
        { id: 2, name: 'B', x: 101, y: 0, z: 0, angle: 0, state: structuredClone(state) }], activeWardrobe: 1, nextWardrobeId: 3 };
      const editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: scene });
      window.mmEditor = editor;
      const project = sceneToProject({ schemaVersion: 1, id: 'mm', name: 'Millimetre precision', units: 'mm', wardrobes: [] }, editor.scene());
      editor.viewport.render(project, { selection: { wardrobeId: project.wardrobes[0].id, sectionId: null, itemId: null, dividerId: null }, tool: 'select', openPanel: null });
    });
    await page.locator('.contextual-actions [data-action="resize"]').click();
    // A wardrobe's Size is its drawing: the width is typed in millimetres there and grows about the centre.
    const width = page.locator('[data-shape-field="width"]'); await width.waitFor({ state: 'visible' });
    const gap = () => page.evaluate(() => {
      const [a, b] = window.mmEditor.scene().wardrobes;
      return Math.round((b.x - b.state.w / 2 - a.x - a.state.w / 2) * 1e6) / 1e5;
    });
    const type = async value => { await width.fill(value); await width.press('Tab'); };
    assert.equal(await gap(), 10);
    await type('1010'); assert.equal(await gap(), 5, 'exact entry keeps a 5 mm gap');
    await page.screenshot({ path: output + '/gap-5mm-' + width_ + '.png' });
    await type('1018'); assert.equal(await gap(), 1, 'exact entry keeps a 1 mm gap');
    await type('1019'); assert.equal(await gap(), .5, 'the nearby wardrobe never closes the last half millimetre');
    await type('1010'); assert.equal(await gap(), 5, 'shrinking is exact too');
    await type('1030'); assert.equal(await gap(), 5, 'a width that runs into the neighbour is refused');
    assert.equal(await width.inputValue(), '1010');
    await type('1020'); assert.equal(await gap(), 0, 'touching the neighbour is allowed');
    await type('1010'); assert.equal(await gap(), 5, 'contact does not hold when shrinking');
    assert.deepEqual(errors, []); await page.close();
  }
  console.log('Phone and desktop: typed 5, 1 and 0.5 mm gaps kept, overlap refused, contact allowed and left when shrinking.');
} finally { await browser.close(); }
