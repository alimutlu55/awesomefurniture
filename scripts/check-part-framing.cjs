// On a phone a chosen shelf comes close, faced straight on with its gaps in view, and stays framed above the Size
// sheet while it is edited; choosing back up returns to the view from before. Desktop keeps its view.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';

(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
 try {
  for (const [width, height] of [[375, 812], [844, 390], [1440, 900]]) {
   const phone = width <= 900;
   const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: phone, reducedMotion: 'reduce' });
   page.setDefaultTimeout(10000);
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await fixtureRoute(page, base, base + '/part-fixture', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style></head><body><div id="editor"></div></body></html>');
   await page.goto(base + '/part-fixture');
   await page.evaluate(async () => {
    const { mountEditor } = await import('/src/presentation/editor/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
    const { createEditorState } = await import('/src/application/projects/editor-state.ts'); const { catalogPort } = await import('/src/domain/catalog/catalog-port.ts'); const { platformCatalog } = await import('/src/domain/catalog/platform-catalog.ts'); const platform = catalogPort(platformCatalog());
    const { createWardrobeGeometry } = await import('/src/domain/geometry/wardrobe-geometry.js');
    const url = performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name;
    const THREE = await import(url), original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    let camera;
    THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); camera = this; };
    const state = { ...createEditorState(platform), w: 200, h: 230, n: 2, doors: 'none', open: true };
    state.secs = [[], [{ k: 'drawer', h: 20, y: 0 }]];
    const ws = createWardrobeGeometry(() => state).widths();
    state.dividers = [40, 80, 120].map(y => ({ i: 0, orientation: 'horizontal', x0: 0, x1: ws[0], y }));
    let editor;
    try { editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
     wardrobes: [{ id: 1, name: 'Furniture', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 } }); }
    finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
    window.fx = { editor, camera, THREE, rules: createWardrobeGeometry(() => editor.scene().wardrobes[0].state) };
   });
   const root = page.locator('#editor');
   const state = () => page.evaluate(() => window.fx.editor.scene().wardrobes[0].state);
   const project = p => page.evaluate(p => {
    const { camera, THREE } = window.fx, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    camera.updateMatrixWorld(true); const q = new THREE.Vector3(...p).project(camera);
    return { x: r.x + (q.x + 1) * r.width / 2, y: r.y + (1 - q.y) * r.height / 2 };
   }, p);
   const shelf = () => page.evaluate(() => {
    const { editor, rules } = window.fx, s = editor.scene().wardrobes[0].state, d = s.dividers[1], r = rules.visibleRect(d);
    return [-s.w / 2 + 1.8 + (r.x0 + r.x1) / 2, rules.interiorFloor() + (r.y0 + r.y1) / 2, s.d / 2];
   });
   /** Screen pixels for a centimetre at the shelf. */
   const scale = async () => { const p = await shelf(), a = await project(p), b = await project([p[0], p[1] + 1, p[2]]); return a.y - b.y; };
   const tap = async p => { const q = await project(p); if (phone) await page.touchscreen.tap(q.x, q.y); else await page.mouse.click(q.x, q.y); await page.waitForTimeout(250); };
   const settle = () => page.waitForTimeout(900);
   await root.locator('canvas').waitFor(); await settle();
   const start = await scale();
   // Furniture first, then the board (two selection layers).
   await tap(await shelf()); await tap(await shelf()); await settle();
   assert.equal((await state()).divider, 1, 'the shelf is chosen');
   const chosen = await scale(), at = await project(await shelf());
   if (phone) {
    assert.ok(chosen > start * 3, `${width}px: the shelf comes close (${start.toFixed(2)} → ${chosen.toFixed(2)} px/cm)`);
    assert.ok(at.x > 0 && at.x < width && at.y > 0 && at.y < height, 'and is in view');
   } else assert.ok(Math.abs(chosen - start) < .01, 'desktop keeps its view');
   await root.getByRole('button', { name: /^Size$/ }).first().click(); await settle();
   const sheet = await page.evaluate(() => document.querySelector('#editor').shadowRoot.querySelector('.pop.show')?.getBoundingClientRect().top ?? null);
   const sized = await scale(), above = await project(await shelf());
   if (phone) {
    assert.ok(sheet !== null && above.y < sheet && above.y > 0, `the shelf stays in view above the sheet (at ${Math.round(above.y)}, sheet at ${Math.round(sheet)})`);
    assert.ok(sized > start * 2.5, `and close while Size is open (${sized.toFixed(2)} px/cm)`);
   }
   await root.locator('[id$="dgap0"]').fill('30'); await root.locator('[id$="dgap0"]').press('Enter'); await settle();
   const edited = await project(await shelf());
   assert.ok(edited.y > 0 && (sheet === null || !phone || edited.y < sheet), 'the edited shelf is still in view');
   // Back up to the whole wardrobe: Escape twice (the sheet, then the shelf), or a tap on the floor on a phone.
   await root.locator('.pop.show [aria-label^="Close"]').first().click(); await page.waitForTimeout(300);
   if (phone) await page.touchscreen.tap(12, height / 2); else { await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); }
   await settle();
   assert.equal((await state()).divider, -1, 'the shelf is let go');
   const back = await scale();
   assert.ok(Math.abs(back - start) / start < .06, `the view from before returns (${start.toFixed(2)} → ${back.toFixed(2)} px/cm)`);
   assert.deepEqual(errors, []);
   console.log(`PASS ${width}x${height}: ${phone ? `shelf close-up ${start.toFixed(2)} → ${chosen.toFixed(2)} px/cm, framed above Size, view returns` : 'desktop view unchanged'}`);
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
