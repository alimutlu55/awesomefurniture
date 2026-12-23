// A shelf board an opening brings with it (Auto design's shelves, a room of folded clothes) is chosen as a board: a tap
// on it chooses the board, a tap in the empty opening keeps the piece selected. The board is dragged where it lies, and Remove takes it out: its
// two rooms join within the heights set for the piece, a room no use fits is left free, and a board a drawer stands on
// stays and says so. With a real mouse and a real finger. Run with Vite on port 4173 (MOBILE_TEST_URL to change it).
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
const shots = process.env.SHOT_DIR || '/tmp';

(async () => {
 const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
 try {
  for (const width of [375, 1440]) {
   const page = await browser.newPage({ viewport: { width, height: 900 }, hasTouch: width < 500, isMobile: width < 500, reducedMotion: 'reduce' });
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await fixtureRoute(page, base, base + '/shelf-board-fixture', '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
   await page.goto(base + '/shelf-board-fixture');
   await page.evaluate(async () => {
    const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs'); (/** @type {any} */ (window)).platformKnown = platformMount().specOffer.studioCtx;
    const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts'); const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts');
    const { createWardrobeGeometry } = await import('/src/furniture/domain/geometry/wardrobe-geometry.js'); const { interiorOf } = await import('/src/furniture/domain/interior/interior.ts');
    const url = performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name;
    const THREE = await import(url), original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    const f = window.boardFixture = { THREE, interiorOf };
    THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
    const state = { ...createEditorState(studioContext(platformCatalog())), n: 1, w: 100, h: 160, d: 60, doors: 'none', open: true, item: -1, dividers: [] };
    // From the base up: two open shelf rooms, a drawer, two rooms of folded clothes. Every board here is a fitting's own.
    state.secs = [[{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }, { k: 'drawer', h: 22 }, { k: 'folded', h: 30, purpose: 'folded' }, { k: 'folded', h: 30, purpose: 'folded' }]];
    try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
     wardrobes: [{ id: 1, name: 'Shelves', x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2,
    } }); } finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
    f.rules = createWardrobeGeometry((/** @type {any} */ (window)).platformKnown, () => f.editor.scene().wardrobes[0].state);
   });
   await page.waitForTimeout(300);
   const read = () => page.evaluate(() => {
    const { editor, rules, interiorOf } = window.boardFixture, state = editor.scene().wardrobes[0].state, round = v => Math.round(v * 100) / 100;
    return { items: state.secs[0].map(({ id, ...it }) => structuredClone(it)), kinds: state.secs[0].map(it => it.k), spans: rules.computeLayout(0).map(q => [round(q.relY0), round(q.relY1)]),
     boards: interiorOf((/** @type {any} */ (window)).platformKnown, state)[0].boards.map(b => round(b.y1 - rules.interiorFloor())).sort((a, b) => a - b), loose: (state.dividers || []).length, selected: state.item,
     mostFolded: rules.effectiveMax('folded') };
   });
   /** A point on the piece's front, `y` cm above the base board, as a place on the screen: a quarter of the way in from
    * the left, clear of the handle in the middle of a chosen fitting's edge. `frame`: on the piece's side panel. */
   const project = (y, frame = false) => page.evaluate(([y, frame]) => {
    const f = window.boardFixture, c = f.editor.scene().wardrobes[0], s = c.state;
    const r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    f.camera.updateMatrixWorld(true);
    const p = new f.THREE.Vector3(frame ? s.w / 2 - .9 : -s.w / 4, c.y + (frame ? s.h * .7 : f.rules.interiorFloor() + y), s.d / 2).project(f.camera);
    return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
   }, [y, frame]);
   const tap = async point => {
    if (width < 500) await page.touchscreen.tap(point.x, point.y); else await page.mouse.click(point.x, point.y);
    await page.waitForTimeout(200);
   };
   const context = () => page.locator('#editor [data-context]').first().getAttribute('data-context');
   const handles = () => page.locator('#editor .item-resize-handle:not([hidden])').evaluateAll(list => list.map(h => h.dataset.edge).sort());
   const said = page.locator('#editor .edit-notice');
   const undo = async () => { await page.keyboard.press('ControlOrMeta+z'); await page.waitForTimeout(200); };
   const remove = async key => {
    if (key) await page.keyboard.press('Delete'); else await page.locator('#editor .tb[data-action="remove"]').click();
    await page.waitForTimeout(250);
   };
   const before = await read();
   assert.deepEqual(before.boards, [30, 60, 82, 112, 142], 'a board over each room and over the drawer');
   await tap(await project(0, true));

   // 1. The room, then the board over it.
   await tap(await project(15));
   assert.equal((await read()).selected, -1); assert.equal(await context(), 'wardrobe', 'empty space keeps the piece selected');
   assert.deepEqual(await handles(), [], 'empty space has no fitting handles');
   await tap(await project(29.1));
   assert.equal((await read()).selected, 0); assert.equal(await context(), 'shelf', 'a tap on the board chooses the board');
   assert.deepEqual(await handles(), ['top'], 'the board has one handle, on the edge it lies on');
   assert.ok(await page.locator('#editor .shelf-board-width').isVisible(), 'the board shows its width');
   assert.deepEqual(await page.locator('#editor .tb[data-action]:not([hidden])').evaluateAll(list => list.map(b => b.dataset.action).filter(a => !['undo', 'redo'].includes(a))), ['resize', 'remove']);
   await page.screenshot({ path: `${shots}/shelf-board-${width}-chosen.png` });

   // 2. Dragged where it lies: the room under it grows, the room over it gives the same back.
   const cdp = await page.context().newCDPSession(page), grip = await project(29.1);
   if (width < 500) await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ ...grip, id: 1 }] }); else { await page.mouse.move(grip.x, grip.y); await page.mouse.down(); }
   if (width < 500) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: grip.x, y: grip.y - 24, id: 1 }] }); else await page.mouse.move(grip.x, grip.y - 24, { steps: 6 });
   await page.waitForTimeout(120);
   if (width < 500) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up();
   await page.waitForTimeout(200);
   const dragged = await read();
   assert.ok(dragged.items[0].h > 31, 'the board went up with the pointer: ' + dragged.items[0].h);
   assert.equal(dragged.spans[1][0], dragged.spans[0][1], 'one board, no gap');
   assert.equal(dragged.spans[1][1], 60, 'the board over the upper room stayed');
   assert.equal(await context(), 'shelf', 'the board is still what is chosen');
   await undo();
   assert.deepEqual((await read()).items, before.items);

   // 3. Removed: the two open shelf rooms are one room of 60 cm, and that room is chosen.
   await tap(await project(29.1)); assert.equal(await context(), 'shelf');
   await remove(width > 500);
   const joined = await read();
   assert.deepEqual(joined.kinds, ['shelf', 'drawer', 'folded', 'folded']);
   assert.equal(joined.items[0].h, 60); assert.deepEqual(joined.spans[0], [0, 60]);
   assert.deepEqual(joined.boards, [60, 82, 112, 142], 'only that board is gone');
   assert.equal(joined.selected, 0); assert.equal(await context(), 'item', 'the joined room is chosen');
   assert.match(await said.textContent(), /Shelf removed/);
   await page.screenshot({ path: `${shots}/shelf-board-${width}-joined.png` });
   await undo();
   assert.deepEqual((await read()).items, before.items, 'one undo puts the board back');

   // 4. The board the drawer stands on stays, and says why.
   await tap(await project(59.1)); assert.equal(await context(), 'shelf'); assert.equal((await read()).selected, 1);
   await remove(false);
   assert.deepEqual((await read()).items, before.items, 'nothing changed');
   assert.ok(await said.isVisible()); assert.match(await said.textContent(), /Drawer stands on this shelf/);
   await page.screenshot({ path: `${shots}/shelf-board-${width}-kept.png` });

   // 5. Two rooms of folded clothes are taller together than a folded shelf may be: the room is left free, no height is
   // passed, and the board over it stays as a board of its own.
   await tap(await project(111.1)); assert.equal(await context(), 'shelf'); assert.equal((await read()).selected, 3);
   await remove(false);
   const freed = await read();
   assert.ok(60 > freed.mostFolded, 'a folded shelf of 60 cm is over the height set for it');
   assert.deepEqual(freed.kinds, ['shelf', 'shelf', 'drawer'], 'no fitting is 60 cm of folded shelf');
   assert.deepEqual(freed.boards, [30, 60, 82, 142], 'only that board is gone');
   assert.equal(freed.loose, 1, 'the board over the room is a board of its own now');
   assert.equal(freed.selected, -1);
   assert.match(await said.textContent(), new RegExp(`${freed.mostFolded} cm at most`));
   await page.screenshot({ path: `${shots}/shelf-board-${width}-free.png` });
   await undo();
   const back = await read();
   assert.deepEqual(back.items, before.items); assert.equal(back.loose, 0);
   assert.deepEqual(errors, []);
   console.log(`PASS ${width}px: a shelf board is chosen, dragged and removed as a board; rooms join within the set heights`);
   await page.evaluate(() => window.boardFixture.editor.dispose()); await page.close();
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
