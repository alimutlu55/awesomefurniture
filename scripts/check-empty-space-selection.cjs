// Real browser check: only what is drawn inside a piece is chosen by a tap. Empty space is no object: a tap on it chooses
// the piece (no fitting chosen, the piece's toolbar), never an invisible fitting.
//   A kitchen base unit, a drawer over Shelves, its door opened: a tap on the empty cupboard space chooses the unit; a tap
//   on a shelf chooses the shelf; a tap on the drawer chooses the drawer; a tap on the shut door chooses the door.
//   Every shelf removed one by one through its Remove tool leaves the unit chosen, never the room the shelves stood in
//   (a space: part-natures.ts); the up and down keys step over that room to the drawer.
//   A sink unit: a tap on its basin (drawn in the worktop) chooses the sink; a tap on the empty cabinet under it the unit.
//   A wardrobe bay, two drawers, a Free space, a hanging rail and a shelf: a tap on the Free space chooses the piece; a tap
//   on the shelf board chooses the shelf; on the clothes the rail; on a drawer the drawer.
// Desktop with the mouse at 1440×900 and a phone by touch at 375×812 (EMPTY_WIDTH=375 or 1440 runs one). Screenshots go
// to SHOTS (default: the system temp folder's empty-space-selection). Run with Vite running.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const shots = process.env.SHOTS || path.join(require('node:os').tmpdir(), 'empty-space-selection');

(async () => {
 fs.mkdirSync(shots, { recursive: true });
 const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
 try {
  for (const width of [1440, 375].filter(w => !process.env.EMPTY_WIDTH || w === Number(process.env.EMPTY_WIDTH))) {
   const touch = width < 900, page = await browser.newPage({ viewport: { width, height: touch ? 812 : 900 }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
   page.setDefaultTimeout(10000);
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
   await fixtureRoute(page, base, base + '/empty-space-fixture',
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
   await page.goto(base + '/empty-space-fixture');
   // A fresh editor holding one piece: a kitchen base unit (a drawer over Shelves, behind one door) or a wardrobe bay.
   const mount = piece => page.evaluate(async piece => {
    const f = window.emptyFixture ??= {};
    f.editor?.dispose?.(); document.querySelector('#editor').replaceChildren();
    const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs'); (/** @type {any} */ (window)).platformKnown = platformMount().specOffer.studioCtx;
    const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts');
    const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts');
    const { createKitchenDesign, kitchenInside } = await import('/src/furniture/domain/kitchen/kitchen-design.ts');
    const { createWardrobeGeometry } = await import('/src/furniture/domain/geometry/wardrobe-geometry.js');
    f.THREE ??= await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name);
    const THREE = f.THREE, original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
    // The scene as drawn, to see what a person sees at a point (emptyAt).
    if (!f.renderPatched) {
     const update = THREE.Scene.prototype.updateMatrixWorld;
     THREE.Scene.prototype.updateMatrixWorld = function (force) { if (this.children.length > 3) f.scene = this; return update.call(this, force); };
     f.renderPatched = true;
    }
    const platform = studioContext(platformCatalog());
    let state;
    if (piece === 'kitchen') {
     state = { ...createEditorState(platform), ...createKitchenDesign(platform, 'base') };
     const inside = kitchenInside(state.h, 'base'), cupboard = state.secs[0].find(it => it.k === 'cupboard');
     state.secs[0] = [{ ...cupboard, h: inside - 22 }, { k: 'drawer', h: 22 }];
    } else if (piece === 'sink') {
     // A sink unit as check-fitting-tools builds one: the sink fills it, no door; its basin and tap sit in the worktop.
     state = { ...createEditorState(platform), ...createKitchenDesign(platform, 'base') };
     Object.assign(state, { doors: 'none', secs: [[{ k: 'sink', h: kitchenInside(state.h, 'base') }]] });
    } else {
     state = { ...createEditorState(platform), n: 1, w: 80, h: 230, d: 60, wt: [1], doors: 'none', dividers: [],
      secs: [[{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'void', h: 60 }, { k: 'short', h: 92 }, { k: 'shelf', h: 22 }]] };
    }
    Object.assign(state, { item: -1, sel: 0 });
    try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
     wardrobes: [{ id: 1, name: piece, x: 0, y: 0, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 } }); }
    finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
    f.rules = createWardrobeGeometry((/** @type {any} */ (window)).platformKnown, () => f.editor.scene().wardrobes[0].state);
    return state.secs[0].map(it => it.k);
   }, piece);
   // A point on the piece's front (cm from its left and floor) on screen.
   const at = (x, y) => page.evaluate(([x, y]) => {
    const f = window.emptyFixture, c = f.editor.scene().wardrobes[0], s = c.state, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    f.camera.updateMatrixWorld(true);
    const p = new f.THREE.Vector3(x - s.w / 2, c.y + y, s.d / 2 + 1).project(f.camera);
    return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
   }, [x, y]);
   // A point on screen inside fitting `j`'s space where what is seen is drawn by no fitting (the back panel, a side, the
   // floor beyond): its empty space. Scanned from its middle outwards.
   const emptyAt = (j, avoid = []) => page.evaluate(([j, avoid]) => {
    const f = window.emptyFixture, THREE = f.THREE, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    f.camera.updateMatrixWorld(true);
    const hits = [], drawn = []; f.scene.traverse(o => { if (o.userData?.parts) { drawn.push(o.userData.parts); if (o.userData.i === 0 && o.userData.j === j) hits.push(o); } });
    assert(hits.length === 1, 'one volume for the fitting');
    const volume = hits[0], ray = new THREE.Raycaster();
    const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return o.isMesh && o.material?.visible !== false && o.material?.opacity !== 0 && !o.userData.floorShadow; };
    const inParts = o => { for (let q = o; q; q = q.parent) if (drawn.includes(q)) return true; return false; };
    const box = new THREE.Box3().setFromObject(volume), corners = [];
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) corners.push(new THREE.Vector3(x, y, z).project(f.camera));
    const x0 = Math.min(...corners.map(c => c.x)), x1 = Math.max(...corners.map(c => c.x)), y0 = Math.min(...corners.map(c => c.y)), y1 = Math.max(...corners.map(c => c.y));
    const tries = [];
    for (let a = .1; a <= .9; a += .025) for (let b = .02; b <= .98; b += .02) tries.push([a, b]);
    tries.sort((p, q) => Math.hypot(p[0] - .5, p[1] - .5) - Math.hypot(q[0] - .5, q[1] - .5));
    for (const [a, b] of tries) {
     const ndc = new THREE.Vector2(x0 + (x1 - x0) * a, y0 + (y1 - y0) * b);
     ray.setFromCamera(ndc, f.camera);
     // Away from the boards above and below it and the shelves in it (`avoid`), past a finger's reach (board-focus.ts).
     const front = ray.intersectObject(volume)[0];
     if (!front || front.point.y < box.min.y + 3 || front.point.y > box.max.y - 3 || avoid.some(y => Math.abs(front.point.y - y) < 3.5)) continue;
     const seen = ray.intersectObject(f.scene, true).find(h => shown(h.object));
     if (seen && !inParts(seen.object)) return { x: r.x + (ndc.x + 1) * r.width / 2, y: r.y + (1 - ndc.y) * r.height / 2 };
    }
    return null;
    function assert(ok, what) { if (!ok) throw new Error(what); }
   }, [j, avoid]);
   const geom = j => page.evaluate(j => window.emptyFixture.rules.itemGeom(0, j), j);
   const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(400); };
   const app = page.locator('#editor [data-editor-id="app"]'), toolbar = page.locator('#editor [data-editor-id="toolbar"]');
   const read = () => page.evaluate(() => {
    const s = window.emptyFixture.editor.scene().wardrobes[0].state, root = document.querySelector('#editor').shadowRoot ?? document;
    const bar = root.querySelector('[data-editor-id="toolbar"]');
    return { item: s.item, divider: s.divider, context: bar?.dataset.context, actions: [...(bar?.querySelectorAll('.contextual-actions button') ?? [])].map(b => b.dataset.action) };
   });
   const shot = name => page.screenshot({ path: path.join(shots, `${width}-${name}.png`) });
   // The piece's frame (a side), to choose the piece first, as a person does before reaching inside it: a point of it
   // with no control drawn over it (a chosen fitting's size handles and labels). The toolbar it gives is the piece's,
   // which a tap on empty space inside it must give too.
   let pieceContext;
   const choosePiece = async () => {
    const s = await page.evaluate(() => window.emptyFixture.editor.scene().wardrobes[0].state);
    const open = q => page.evaluate(q => document.querySelector('#editor').shadowRoot.elementFromPoint(q.x, q.y)?.tagName === 'CANVAS', q);
    let frame;
    for (const [x, y] of [[s.w - .9, .5], [.9, .5], [s.w - .9, .3], [.9, .3], [s.w - .9, .75], [.9, .75]]) if (await open(frame = await at(x, s.h * y))) break;
    await tap(frame);
    const got = await read();
    assert.equal(got.item, -1, `${width}: a tap on the frame chooses the piece`);
    pieceContext = got.context;
   };
   const isPiece = (got, what) => {
    assert.equal(got.item, -1, `${width} ${what}: no fitting chosen (${JSON.stringify(got)})`);
    assert.ok(!(got.divider >= 0), `${width} ${what}: no board chosen`);
    assert.equal(got.context, pieceContext, `${width} ${what}: the piece's toolbar (${got.context}: ${got.actions})`);
   };

   // The kitchen base unit.
   const kinds = await mount('kitchen');
   await page.waitForTimeout(500);
   const cupboard = kinds.indexOf('cupboard'), drawer = kinds.indexOf('drawer');
   const cg = await geom(cupboard), dg = await geom(drawer);
   await choosePiece();
   // The door: a tap chooses its leaf; Open swings it.
   const doorAt = await at(cg.x0 + (cg.x1 - cg.x0) * .3, (cg.y0 + cg.y1) / 2);
   await tap(doorAt);
   if (!(await app.getAttribute('data-leaf'))) await tap(doorAt);
   assert.equal(await app.getAttribute('data-leaf'), '0.0.0', `${width} kitchen: a tap on the door chooses it`);
   assert.equal(await toolbar.getAttribute('data-context'), 'leaf', `${width} kitchen: the door's toolbar`);
   const open = toolbar.locator('.contextual-actions button[data-action="leaf-open"]');
   if (await open.evaluate(b => 'folded' in b.dataset)) {
    const more = toolbar.locator('.contextual-actions button[data-action="more"]');
    if (touch) await more.tap(); else await more.click();
    await page.waitForTimeout(250);
    const item = page.locator('#editor .contextual-popover [data-action="leaf-open"]');
    if (touch) await item.tap(); else await item.click();
   } else if (touch) await open.tap(); else await open.click();
   await page.waitForTimeout(1600);
   assert.equal((await open.textContent()).trim(), 'Close', `${width} kitchen: the door is open`);
   await shot('kitchen-door-open');
   // Empty cupboard space: a point where the back or a side is seen past the shelves.
   const shelves = await page.evaluate(async j => {
    const { itemShelves, shelfSpansOf } = await import('/src/domain/kitchen/cupboard-shelves.ts');
    const s = window.emptyFixture.editor.scene().wardrobes[0].state, span = shelfSpansOf(s)[0][j];
    return itemShelves(s.secs[0][j], span.y0, span.from, span.to).map(q => q.y);
   }, cupboard);
   assert.ok(shelves.length > 0, `${width} kitchen: Shelves hold a shelf`);
   const empty = await emptyAt(cupboard, shelves);
   assert.ok(empty, `${width} kitchen: the cupboard shows empty space`);
   await tap(empty);
   isPiece(await read(), 'kitchen empty cupboard space');
   await shot('kitchen-empty-space');
   await tap(await at(cg.x0 + (cg.x1 - cg.x0) * .5, shelves[0]));
   let got = await read();
   assert.equal(got.item, cupboard, `${width} kitchen: a tap on the shelf chooses it (${JSON.stringify(got)})`);
   assert.equal(got.context, 'shelf', `${width} kitchen: the shelf's toolbar (${got.actions})`);
   assert.ok(got.actions.includes('shelf-held'), `${width} kitchen: the shelf's tools, On pins among them (${got.actions})`);
   await shot('kitchen-shelf');
   // Every shelf taken out through its Remove tool: the room they stood in is a space (part-natures.ts), so with a shelf
   // gone nothing invisible is left chosen: the unit is, with its toolbar, after each one and after the last.
   const use = async key => {
    const button = toolbar.locator(`.contextual-actions button[data-action="${key}"]`);
    if (await button.evaluate(b => 'folded' in b.dataset)) {
     const more = toolbar.locator('.contextual-actions button[data-action="more"]');
     if (touch) await more.tap(); else await more.click();
     await page.waitForTimeout(250);
     const item = page.locator(`#editor .contextual-popover [data-action="${key}"]`);
     if (touch) await item.tap(); else await item.click();
    } else if (touch) await button.tap(); else await button.click();
    await page.waitForTimeout(400);
   };
   const shelvesNow = () => page.evaluate(async j => {
    const { itemShelves, shelfSpansOf } = await import('/src/domain/kitchen/cupboard-shelves.ts');
    const s = window.emptyFixture.editor.scene().wardrobes[0].state, span = shelfSpansOf(s)[0][j];
    return itemShelves(s.secs[0][j], span.y0, span.from, span.to).map(q => q.y);
   }, cupboard);
   for (let left = await shelvesNow(); left.length; left = await shelvesNow()) {
    await tap(await at(cg.x0 + (cg.x1 - cg.x0) * .5, left[0]));
    assert.equal((await read()).context, 'shelf', `${width} kitchen: a shelf of the ${left.length} left is chosen`);
    await use('remove');
    assert.equal((await shelvesNow()).length, left.length - 1, `${width} kitchen: the shelf is taken out`);
    isPiece(await read(), `kitchen with a shelf removed, ${left.length - 1} left`);
   }
   await shot('kitchen-no-shelves');
   // The room where the shelves stood: a tap in it chooses the unit still.
   await tap(await at(cg.x0 + (cg.x1 - cg.x0) * .5, (cg.y0 + cg.y1) / 2));
   isPiece(await read(), 'kitchen room with no shelves left');
   // Up and down the bay by keyboard steps over the space: only the drawer is a thing there.
   if (!touch) for (const key of ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown']) {
    await page.keyboard.press(key); await page.waitForTimeout(250);
    got = await read();
    assert.equal(got.item, drawer, `${width} kitchen: ${key} chooses the drawer, never the space (${JSON.stringify(got)})`);
   }
   await tap(await at(dg.x0 + (dg.x1 - dg.x0) * .3, (dg.y0 + dg.y1) / 2));
   got = await read();
   assert.equal(got.item, drawer, `${width} kitchen: a tap on the drawer chooses it (${JSON.stringify(got)})`);
   await shot('kitchen-drawer');
   console.log(`PASS ${width} kitchen: door, empty cupboard space → the unit, shelf, shelves removed → the unit, drawer`);

   // The sink unit: its basin, drawn in the run's worktop outside the unit, chooses the sink; the empty cabinet the unit.
   await mount('sink');
   await page.waitForTimeout(500);
   await choosePiece();
   const basin = await page.evaluate(() => {
    const f = window.emptyFixture, THREE = f.THREE, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    f.camera.updateMatrixWorld(true);
    const drawn = []; f.scene.traverse(o => { if (o.userData?.fittingOf?.piece !== undefined) drawn.push(o); });
    // The basin: of what is drawn for the sink, the part with the widest footprint (the tap is tall and narrow).
    const area = b => (b.max.x - b.min.x) * (b.max.z - b.min.z);
    const box = drawn.map(o => new THREE.Box3().setFromObject(o)).sort((a, b) => area(b) - area(a))[0];
    const tagged = o => { for (let q = o; q; q = q.parent) if (drawn.includes(q)) return true; return false; };
    const shown = o => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return o.isMesh && o.material?.opacity !== 0 && !o.userData.highlight; };
    const ray = new THREE.Raycaster();
    for (let a = .5, n = 0; n < 9; n++, a = .5 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * .1) {
     const p = new THREE.Vector3(box.min.x + (box.max.x - box.min.x) * a, box.max.y - .5, (box.min.z + box.max.z) / 2).project(f.camera);
     ray.setFromCamera(new THREE.Vector2(p.x, p.y), f.camera);
     const seen = ray.intersectObject(f.scene, true).find(h => shown(h.object));
     if (seen && tagged(seen.object)) return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
    }
    return null;
   });
   assert.ok(basin, `${width} sink: its basin is seen`);
   await tap(basin);
   got = await read();
   assert.equal(got.item, 0, `${width} sink: a tap on the basin chooses the sink (${JSON.stringify(got)})`);
   await shot('sink-basin');
   await choosePiece();
   const under = await emptyAt(0);
   assert.ok(under, `${width} sink: the cabinet under it shows empty space`);
   await tap(under);
   isPiece(await read(), 'sink empty cabinet space');
   await shot('sink-empty-space');
   console.log(`PASS ${width} sink: basin → the sink, empty cabinet space → the unit`);

   // The wardrobe bay.
   const items = await mount('wardrobe');
   await page.waitForTimeout(500);
   await choosePiece();
   const free = items.indexOf('void'), rail = items.indexOf('short'), shelf = items.indexOf('shelf'), drawers = items.flatMap((k, j) => k === 'drawer' ? [j] : []);
   const fg = await geom(free), rg = await geom(rail), sg = await geom(shelf);
   const freeAt = await emptyAt(free);
   assert.ok(freeAt, `${width} wardrobe: the Free space is seen`);
   await tap(freeAt);
   isPiece(await read(), 'wardrobe Free space');
   await shot('wardrobe-free-space');
   // The shelf's board is its floor: the top board of the rail's opening below (interior.ts).
   const board = await page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
    const { interiorOf } = await import('/src/furniture/domain/interior/interior.ts');
    return interiorOf(pageStudioCtx, window.emptyFixture.editor.scene().wardrobes[0].state)[0].boards.find(b => b.owner.edge === 'top' && b.y1 > 150);
   });
   await tap(await at(sg.x0 + (sg.x1 - sg.x0) * .5, (board.y0 + board.y1) / 2));
   got = await read();
   assert.ok(got.item === shelf || got.item === rail, `${width} wardrobe: a tap on the shelf board chooses it (${JSON.stringify(got)})`);
   assert.notEqual(got.context, pieceContext, `${width} wardrobe: the board's toolbar, not the piece's (${got.actions})`);
   await shot('wardrobe-shelf');
   // The clothes on the rail, a little under it.
   await tap(await at(rg.x0 + (rg.x1 - rg.x0) * .5, rg.y1 - 20));
   got = await read();
   assert.equal(got.item, rail, `${width} wardrobe: a tap on the clothes chooses the rail (${JSON.stringify(got)})`);
   await shot('wardrobe-rail');
   // The piece chosen again, from its free space.
   await choosePiece(); await page.waitForTimeout(800);
   for (const j of drawers) {
    const g = await geom(j);
    await tap(await at(g.x0 + (g.x1 - g.x0) * .3, (g.y0 + g.y1) / 2));
    got = await read();
    assert.equal(got.item, j, `${width} wardrobe: a tap on drawer ${j} chooses it (${JSON.stringify(got)})`);
   }
   await shot('wardrobe-drawer');
   console.log(`PASS ${width} wardrobe: Free space → the piece, shelf, rail, drawers`);
   assert.deepEqual(errors, [], `${width}: no page errors`);
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
