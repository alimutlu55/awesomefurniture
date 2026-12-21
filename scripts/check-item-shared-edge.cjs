// A drawer under a shelf space, a shelf space under a drawer and under a shelf board: the top handle of the lower one is
// dragged up with a real mouse and a real finger. The edge between two fittings moves both (the one above gives way and
// comes back); the fitting stops at the most height set for it, the one above at its least, a board stops both; a stop
// that cannot be seen is said on release. Run with Vite on port 4173 (MOBILE_TEST_URL to change it).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
const shots = process.env.SHOT_DIR || '/tmp';
const near = (a, b, message) => assert.ok(Math.abs(a - b) < .001, `${message}: ${a} != ${b}`);

(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
 try {
  for (const width of [375, 1440]) for (const kind of ['drawer-under-space', 'space-under-drawer', 'space-under-board']) {
   const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: width < 500, isMobile: width < 500, reducedMotion: 'reduce' });
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await fixtureRoute(page, base, base + '/shared-edge-fixture', '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
   await page.goto(base + '/shared-edge-fixture');
   await page.evaluate(async kind => {
    const { mountEditor } = await import('/src/presentation/editor/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs'); (/** @type {any} */ (window)).platformKnown = platformMount().specOffer.studioCtx;
    const { createEditorState } = await import('/src/application/projects/editor-state.ts'); const { studioContext } = await import('/src/domain/catalog/studio-context.ts'); const { platformCatalog } = await import('/src/domain/catalog/platform-catalog.ts');
    const { createWardrobeGeometry } = await import('/src/domain/geometry/wardrobe-geometry.js');
    const url = performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name;
    const THREE = await import(url), original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    const f = window.edgeFixture = { THREE };
    THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
    const state = { ...createEditorState(studioContext(platformCatalog())), n: 1, w: 100, h: 120, d: 60, doors: 'none', open: true, item: -1, dividers: [] };
    // On the base: a drawer with a shelf space standing on it, a shelf space with a drawer on it, or a shelf space with a
    // shelf board 45 cm up and nothing between.
    state.secs = [kind === 'drawer-under-space' ? [{ k: 'drawer', h: 22 }, { k: 'shelf', h: 30 }] : kind === 'space-under-drawer' ? [{ k: 'shelf', h: 22 }, { k: 'drawer', h: 30 }] : [{ k: 'shelf', h: 22 }]];
    if (kind === 'space-under-board') state.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: 96.4, y: 45.9 }];
    try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
     wardrobes: [{ id: 1, name: kind, x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2,
    } }); } finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
    f.rules = createWardrobeGeometry((/** @type {any} */ (window)).platformKnown, () => f.editor.scene().wardrobes[0].state);
   }, kind);
   await page.waitForTimeout(300);
   const read = () => page.evaluate(() => {
    const { editor, rules } = window.edgeFixture, state = editor.scene().wardrobes[0].state;
    return { items: structuredClone(state.secs[0]), spans: rules.computeLayout(0).map(q => [Math.round(q.relY0 * 100) / 100, Math.round(q.relY1 * 100) / 100]),
     board: rules.resizeObstacles(0).filter(q => q.minH === undefined).map(q => Math.round((q.y0 - rules.interiorFloor()) * 100) / 100)[0], selected: state.item,
     most: rules.effectiveMax(state.secs[0][0].k), least: state.secs[0][1] ? rules.effectiveMin(state.secs[0][1].k) : 0,
     mostAbove: state.secs[0][1] ? rules.effectiveMax(state.secs[0][1].k) : 0 };
   });
   // The lower fitting as drawn: a drawer's front, or the board on a shelf space's top (its empty middle is no object:
   // scene-picking.js drawnUnder).
   const project = async (frame = false) => page.evaluate(frame => {
    const f = window.edgeFixture, c = f.editor.scene().wardrobes[0], s = c.state, g = f.rules.itemGeom(0, 0);
    const r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    f.camera.updateMatrixWorld(true);
    const y = s.secs[0][0].k === 'drawer' ? (g.y0 + g.y1) / 2 : g.y1 - .9;
    const p = new f.THREE.Vector3(frame ? s.w / 2 - .9 : (g.x0 + g.x1) / 2 - s.w / 2, c.y + (frame ? s.h * .7 : y), s.d / 2).project(f.camera);
    return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
   }, frame);
   const tap = async point => {
    if (width < 500) await page.touchscreen.tap(point.x, point.y); else await page.mouse.click(point.x, point.y);
    await page.waitForTimeout(150);
   };
   await tap(await project(true)); await tap(await project());
   assert.equal((await read()).selected, 0, `${kind}: the lower fitting is selected`);
   const top = page.getByRole('button', { name: 'Resize item height from the top', exact: true });
   await top.waitFor({ state: 'visible' });
   const cdp = await page.context().newCDPSession(page);
   const start = async handle => {
    const box = await handle.boundingBox(), point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (width < 500) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...point, id: 1 }] });
    else { await page.mouse.move(point.x, point.y); await page.mouse.down(); }
    return point;
   };
   const move = async (point, dy) => {
    if (width < 500) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: point.x, y: point.y + dy, id: 1 }] });
    else await page.mouse.move(point.x, point.y + dy, { steps: 6 });
    await page.waitForTimeout(80); await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
   };
   const end = async () => {
    if (width < 500) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
    await page.waitForTimeout(150);
   };
   const before = await read();
   await page.screenshot({ path: `${shots}/shared-edge-${width}-${kind}-before.png` });
   const point = await start(top); await move(point, -25);
   const grown = await read();
   assert.ok(grown.items[0].h > before.items[0].h + 1, `${kind}: the fitting grows when its top edge is dragged up`);
   if (kind !== 'space-under-board') {
    near(grown.spans[1][0], grown.spans[0][1], 'the fitting above still stands on it: one edge, no gap');
    near(grown.spans[1][1], before.spans[1][1], 'the top of the fitting above did not move');
    await move(point, -400);
    const far = await read(), edge = kind === 'drawer-under-space' ? before.most : before.spans[1][1] - before.least;
    assert.deepEqual(far.spans, [[0, edge], [edge, before.spans[1][1]]], kind === 'drawer-under-space'
     ? 'dragged far, the drawer stops at the most height set for a drawer, never past it' : 'dragged far, the space stops where the drawer above is at its least');
    await move(point, 0);
    assert.deepEqual((await read()).items, before.items, 'back at the start nothing has changed');
    // Released against a stop that cannot be seen, the reason is said (feedback is hidden while the handle is held).
    await move(point, -400); await end();
    const said = page.locator('#editor .mobile-feedback');
    assert.ok(await said.isVisible(), 'the reason for the stop is shown on release');
    assert.match(await said.textContent(), kind === 'drawer-under-space' ? new RegExp(`Drawer: ${before.most} cm at most`) : new RegExp(`Drawer is at its smallest, ${before.least} cm`), 'and names the limit');
    await page.screenshot({ path: `${shots}/shared-edge-${width}-${kind}-grown.png` });
    await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(150);
    assert.deepEqual((await read()).items, before.items, 'one undo restores both fittings');
    const once = await start(top); await move(once, -25); await end();
    assert.deepEqual((await read()).spans, grown.spans, 'release keeps both fittings as they were shown');
    // The same edge taken again and dragged down: the fitting above comes with it.
    const again = await start(top); await move(again, 60); await end();
    const lowered = await read();
    assert.ok(lowered.items[0].h < grown.items[0].h - 1, 'the fitting is lower again');
    near(lowered.spans[1][0], Math.max(lowered.spans[0][1], before.spans[1][1] - before.mostAbove), 'the fitting above came down with the edge, as far as the most height set for it');
    near(lowered.spans[1][1], before.spans[1][1], 'and its top never moved');
    await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(150); await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(150);
    assert.deepEqual((await read()).items, before.items, 'two undos, one for each drag, restore the bay');
   } else {
    await move(point, -400);
    const far = await read();
    near(far.spans[0][1], far.board, 'dragged far, the shelf space fills the room up to the shelf board');
    await page.screenshot({ path: `${shots}/shared-edge-${width}-${kind}-grown.png` });
    await end();
    near((await read()).spans[0][1], far.board, 'release keeps it under the board');
    await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(150);
    assert.deepEqual((await read()).items, before.items, 'one undo restores the shelf space');
   }
   assert.deepEqual(errors, []);
   console.log(`PASS ${width}px ${kind}: the top edge ${kind === 'drawer-under-space' ? 'takes the space above with it and stops at the most height set for a drawer' : kind === 'space-under-drawer' ? 'takes the drawer above with it, to its least height and back' : 'fills the room up to the shelf board'}`);
   await page.evaluate(() => window.edgeFixture.editor.dispose()); await page.close();
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
