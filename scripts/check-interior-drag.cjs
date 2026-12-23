const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
const attached = process.env.INTERIOR_ATTACHED === '1';

(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
 try {
  for (const width of (process.env.INTERIOR_WIDTH ? [Number(process.env.INTERIOR_WIDTH)] : [375, 1440]))
  for (const furniture of (process.env.INTERIOR_FURNITURE ? [process.env.INTERIOR_FURNITURE] : ['wardrobe', 'cabinet'])) {
   const page = await browser.newPage({ viewport: { width, height: 812 }, hasTouch: true, isMobile: width <= 900, reducedMotion: 'reduce' });
   page.setDefaultTimeout(10000);
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await fixtureRoute(page, base, base + '/interior-drag-fixture', '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style></head><body><div id="editor"></div></body></html>');
   await page.goto(base + '/interior-drag-fixture');
   await page.evaluate(async ({ furniture, attached }) => {
    const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs'); (/** @type {any} */ (window)).platformKnown = platformMount().specOffer.studioCtx;
    const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts'); const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts'); const platform = studioContext(platformCatalog());
    const { createKitchenDesign } = await import('/src/furniture/domain/kitchen/kitchen-design.ts');
    const { createWardrobeGeometry } = await import('/src/furniture/domain/geometry/wardrobe-geometry.js');
    const url = performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name;
    const THREE = await import(url), original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    let camera;
    THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); camera = this; };
    // The scene as drawn, to find where the fitting is drawn (a tap takes only that: scene-picking.js drawnUnder).
    const update = THREE.Scene.prototype.updateMatrixWorld;
    THREE.Scene.prototype.updateMatrixWorld = function (force) { if (this.children.length > 3 && window.dragFixture) window.dragFixture.scene = this; return update.call(this, force); };
    const cabinet = furniture === 'cabinet', state = cabinet ? { ...createEditorState(platform), ...createKitchenDesign(platform, 'base') } : createEditorState(platform);
    state.n = 1; state.w = cabinet ? 60 : 100; state.doors = 'none'; state.open = true;
    // A fitting with something drawn to take hold of: a wardrobe's shelf of folded clothes, a kitchen unit's drawer.
    state.secs = [[cabinet ? { k: 'drawer', h: 15, x: 0, y: 0, w: state.w - 3.6 } : { k: 'shelf', purpose: 'folded', h: 30, x: 0, y: 0, w: state.w - 3.6 }]];
    const rules = createWardrobeGeometry((/** @type {any} */ (window)).platformKnown, () => state), sw = rules.widths()[0];
    state.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: sw, y: cabinet ? 32 : 100 },
     { i: 0, orientation: 'vertical', x: sw / 2, y0: cabinet ? 45 : 130, y1: rules.ih(), roofFit: true }];
    if (attached) {
     state.secs[0][0].w = sw / 2 - .9;
     state.dividers[0] = { i: 0, orientation: 'horizontal', x0: 0, x1: sw / 2 - .9, y: rules.ih() * .25 };
     state.dividers[1].y0 = 0;
     state.dividers.push({ i: 0, orientation: 'horizontal', x0: sw / 2 + .9, x1: sw, y: rules.ih() * .65 });
    }
    let editor;
    try { editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
     wardrobes: [{ id: 1, name: 'Furniture', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2,
    } }); } finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
    editor.snapshot();
    window.dragFixture = { editor, camera, THREE, rules: createWardrobeGeometry((/** @type {any} */ (window)).platformKnown, () => editor.scene().wardrobes[0].state) };
   }, { furniture, attached });
   const canvas = page.locator('#editor').locator('canvas'), bar = page.locator('[data-editor-id="toolbar"]');
   const state = () => page.evaluate(() => window.dragFixture.editor.scene().wardrobes[0].state);
   const pose = () => page.evaluate(() => { const c = window.dragFixture.editor.scene().wardrobes[0]; return { x: c.x, y: c.y, z: c.z, angle: c.angle }; });
   const point = async (kind, index = 0) => page.evaluate(({ kind, index }) => {
    const { editor, rules } = window.dragFixture, c = editor.scene().wardrobes[0], s = c.state;
    if (kind === 'frame') return [(index < 5 ? 1 : -1) * (s.w / 2 - .9), s.h * [.7, .9, .3, .15, .5][index % 5], s.d / 2];
    if (kind === 'space') return [s.w * .3, s.h * .7, s.d / 2];
    if (kind === 'fitting') {
     // A point of its front where what is seen is drawn by the fitting itself (its clothes, a drawer front), not a board,
     // and no control is drawn over it: nearest its middle.
     const g = rules.itemGeom(0, index), { THREE, camera, scene } = window.dragFixture, ray = new THREE.Raycaster();
     let parts; scene.traverse(o => { if (o.userData?.parts && o.userData.j === index && o.userData.divider === undefined) parts = o.userData.parts; });
     const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return o.isMesh && o.material?.opacity !== 0 && !o.userData.highlight && !o.userData.floorShadow; };
     const within = o => { for (let q = o; q; q = q.parent) if (q === parts) return true; return false; };
     camera.updateMatrixWorld(true);
     const tries = [];
     for (let a = .05; a < 1; a += .05) for (let b = .05; b < 1; b += .05) tries.push([a, b]);
     tries.sort((p, q) => Math.hypot(p[0] - .5, p[1] - .5) - Math.hypot(q[0] - .5, q[1] - .5));
     for (const [a, b] of tries) {
      const p = new THREE.Vector3(g.x0 + (g.x1 - g.x0) * a - s.w / 2, g.y0 + (g.y1 - g.y0) * b, s.d / 2);
      ray.set(camera.position, p.clone().sub(camera.position).normalize());
      const seen = ray.intersectObject(scene, true).find(h => shown(h.object));
      // Clear of the controls drawn over the model (its size handles and labels), as a person takes hold of it.
      const r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect(), q = p.clone().project(camera);
      const open = document.querySelector('#editor').shadowRoot.elementFromPoint(r.x + (q.x + 1) * r.width / 2, r.y + (1 - q.y) * r.height / 2)?.tagName === 'CANVAS';
      if (open && seen && within(seen.object) && !seen.object.material.userData?.board) return p.toArray();
     }
     throw new Error('the fitting draws nothing to take hold of');
    }
    const r = rules.visibleRect(s.dividers[index]);
    return [-s.w / 2 + 1.8 + (r.x0 + r.x1) / 2, rules.interiorFloor() + (r.y0 + r.y1) / 2, s.d / 2];
   }, { kind, index });
   const project = p => page.evaluate(p => {
    const { camera, THREE } = window.dragFixture, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    camera.updateMatrixWorld(true); const q = new THREE.Vector3(...p).project(camera);
    return { x: r.x + (q.x + 1) * r.width / 2, y: r.y + (1 - q.y) * r.height / 2 };
   }, p);
   const onCanvas = q => page.evaluate(q => document.querySelector('#editor').shadowRoot.elementFromPoint(q.x, q.y)?.tagName === 'CANVAS', q);
   const framePoint = async () => {
    // Array grips and Add labels are real controls. Grab an exposed part of
    // the frame, as a person would, rather than dragging through those buttons.
    for (let n = 0; n < 10; n++) { const p = await point('frame', n); if (await onCanvas(await project(p))) return p; }
    throw new Error('No exposed frame point to drag');
   };
   const tap = async p => { const q = await project(p); if (width <= 900) await page.touchscreen.tap(q.x, q.y); else await page.mouse.click(q.x, q.y); await page.waitForTimeout(100); };
   const cdp = await page.context().newCDPSession(page);
   const checkDistances = async () => {
    // The labels are drawn with the frame: wait for two, as a phone's close-up of the divider can take most of 100 ms to draw.
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    const result = await page.evaluate(() => {
     const { rules } = window.dragFixture, m = rules.dividerMeasurements(1);
     return ['before', 'after'].map(side => ({ expected: m[side], side }));
    });
    for (const { expected, side } of result) {
     // Canvas measurements show the gaps and take a drag or a typed value; the divider's Size panel has the same fields.
     const badge = page.getByRole('slider', { name: side === 'before' ? 'Distance left of divider' : 'Distance right of divider', exact: true });
     assert.ok(expected > 1, 'a real opening has a positive distance');
     assert.ok(Math.abs(Number(await badge.getAttribute('aria-valuenow')) - expected) < .001, 'control value follows the moving divider');
     assert.equal(await badge.textContent(), await badge.getAttribute('aria-valuetext'), 'visible distance matches the control value');
    }
   };
   const drag = async (p, dx, dy, during) => {
    const a = await project(p), b = await project([p[0] + dx, p[1] + dy, p[2]]);
    assert.equal(await page.evaluate(a => document.querySelector('#editor').shadowRoot.elementFromPoint(a.x, a.y)?.tagName, a), 'CANVAS', 'drag starts on the model rather than an overlay control');
    if (width <= 900) {
     await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...a, id: 1 }] });
     // A finger that drags moves off at once, past the tap slop: held within a few pixels for a moment, a kitchen unit pulls
     // out copies instead (kitchen-array-gesture.ts), and a loaded machine can deliver small first steps after that moment.
     const lead = Math.min(1, 12 / Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)));
     for (let n = 1; n <= 10; n++) { const t = lead + (1 - lead) * (n - 1) / 9;
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, id: 1 }] }); }
     if (during) await during();
     await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 10 }); if (during) await during(); await page.mouse.up(); }
    await page.waitForTimeout(100);
   };
   await canvas.waitFor(); await page.waitForTimeout(200);
   await tap(await point('fitting'));
   assert.match(await bar.getAttribute('data-context'), /wardrobe|kitchen/);
   assert.equal(await page.locator('[data-editor-id="crumb"]').textContent(), 'Furniture', 'first click selects furniture without an interior selection');
   const initialPose = await pose();
   // Cross the touch tap tolerance in screen pixels even when the scene is framed far away.
   await drag(await framePoint(), 20, 0);
   assert.notDeepEqual(await pose(), initialPose, 'the furniture layer can move furniture');
   await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(100);
   assert.deepEqual(await pose(), initialPose);
   await tap(await point('board', 1));
   assert.equal((await state()).divider, 1, 'second click selects the vertical divider');
   await checkDistances();
   const vertical = (await state()).dividers[1].x;
   await drag(await point('board', 1), 8, 0, checkDistances);
   assert.ok((await state()).dividers[1].x > vertical + 3, 'vertical divider follows a horizontal drag');
   assert.deepEqual(await pose(), initialPose);
   assert.equal(await page.locator('.ground-rotate:visible,.array-grip:visible').count(), 0, 'interior selection has no furniture transform grips');
   if (attached) {
    await checkDistances();
    await page.locator('[data-action="resize"]:visible').click();
    const left = page.getByRole('slider', { name: 'Distance left of divider', exact: true }), gap = page.locator('[data-editor-id="dgap0"]');
    const value = Number(await left.getAttribute('aria-valuenow'));
    await gap.fill(String(Math.round((value - 1) * 10) / 10)); await gap.press('Tab'); await page.waitForTimeout(150);
    assert.ok(Math.abs(Number(await left.getAttribute('aria-valuenow')) - (value - 1)) < .051, 'opening remains editable with attached shelves');
    await checkDistances();
    await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(100); await checkDistances();
    await page.screenshot({ path: `/tmp/wardrobe-divider-distances-${width}-${furniture}.png` });
    assert.deepEqual(errors, []);
    console.log(`PASS ${width}px ${furniture}: attached shelves and fitting, live distance labels/control values, exact positioning and undo`);
    await page.evaluate(() => window.dragFixture.editor.dispose()); await page.close(); continue;
   }
   await tap(await point('board', 0));
   const shelf = (await state()).dividers[0].y;
   await drag(await point('board', 0), 0, furniture === 'cabinet' ? 5 : 12);
   assert.ok((await state()).dividers[0].y > shelf + 2, 'shelf board follows a vertical drag');
   assert.deepEqual(await pose(), initialPose);
   await tap(await point('fitting')); assert.equal((await state()).item, 0);
   const before = (await state()).secs[0][0].y;
   await drag(await point('fitting'), 0, 12, async () => {
    await page.waitForTimeout(50);
    assert.ok(await page.locator('[data-smart-guides]').isVisible(), 'fitting movement has alignment guides');
   });
   assert.equal(await page.locator('[data-smart-guides]').isVisible(), false, 'drop clears fitting guides');
   assert.ok((await state()).secs[0][0].y > before + 2, 'fitting follows a vertical drag: ' + JSON.stringify({ before, after: (await state()).secs[0][0] }));
   assert.deepEqual(await pose(), initialPose);
   await drag(await framePoint(), 10, 0); assert.deepEqual(await pose(), initialPose, 'dragging the frame cannot move furniture while an item is selected');
   await canvas.focus(); await page.keyboard.press('Escape');
   assert.equal((await state()).item, -1); assert.equal((await state()).divider, -1);
   await drag(await framePoint(), 10, 0); assert.deepEqual(await pose(), initialPose, 'a selected section cannot move furniture');
   assert.deepEqual(errors, []);
   console.log(`PASS ${width}px ${furniture}: two selection layers, direct vertical-divider/shelf/fitting drags, furniture locked inside`);
   await page.evaluate(() => window.dragFixture.editor.dispose()); await page.close();
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
