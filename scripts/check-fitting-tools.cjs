// Real browser check: every fitting in the registry, in the first piece it goes in (a kitchen unit it names, else a
// wardrobe), chosen with a tap as a person chooses it, gets the tools its front has and each tool does what it says:
//   Open    shows exactly where its front moves (a drawer, a pull-out, a cupboard's door, a blind corner's door), and
//           moves it: the front's place on screen changes, the tool reads Close, and again closes it.
//   Hinge side shows where its single door or its pull-out's handle may go on either side, and turns it over.
//   Finish shows where its front is cut from board (itemFrontTools), and the front takes the decor chosen.
// Then the doors, the same on every piece (a kitchen wall unit's, a kitchen base unit's, a wardrobe's): a tap chooses the
// leaf and gives it the leaf toolbar (1 door, 2 doors, Hinge side, Open, Style); Open swings it; the bin takes
// it off (what is inside stays), and Fronts puts it back.
// A fitting that draws nothing in its own space (Free space; Shelves, whose shelves are chosen as shelves; a sink, whose
// basin is in the worktop) is not chosen by a tap on its middle: the piece is (check-empty-space-selection.cjs).
// Desktop with the mouse at 1440×900, every fitting and door; a phone by touch at 375×812 for a drawer, a blind corner,
// a kitchen wall unit's door and a wardrobe's door (FITTING_WIDTH=375 or 1440 runs one; FITTINGS=cupboard,pan,door-upper
// runs those). Run with Vite running.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const { drawnPoint } = require('./lib/drawn-point.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const PHONE = ['drawer', 'corner', 'door-upper', 'door-wardrobe'];
const DOORS = ['door-upper', 'door-base', 'door-wardrobe'];

(async () => {
 const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
 try {
  for (const width of [1440, 375].filter(w => !process.env.FITTING_WIDTH || w === Number(process.env.FITTING_WIDTH))) {
   const touch = width < 900, page = await browser.newPage({ viewport: { width, height: touch ? 812 : 900 }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
   page.setDefaultTimeout(10000);
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
   await fixtureRoute(page, base, base + '/fitting-tools-fixture',
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
   await page.goto(base + '/fitting-tools-fixture');
   const kinds = await page.evaluate(async () => (await import('/src/design/domain/wardrobe/fittings.ts')).FITTINGS.map(f => f.key));
   const wanted = process.env.FITTINGS?.split(',') ?? (touch ? PHONE : kinds);
   for (const kind of kinds.filter(k => wanted.includes(k) && !DOORS.includes(k))) {
    // A fresh editor holding one fitting of this kind, filling its piece as Add item fills it.
    const expected = await page.evaluate(async kind => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
     const f = window.fittingFixture ??= {};
     f.editor?.dispose?.(); document.querySelector('#editor').replaceChildren();
     const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs'); (/** @type {any} */ (window)).platformKnown = platformMount().specOffer.studioCtx;
     const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts');
     const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts'); const { FITTINGS } = await import('/src/design/domain/wardrobe/fittings.ts');
     const { createKitchenDesign, kitchenInside } = await import('/src/furniture/domain/kitchen/kitchen-design.ts');
     const { createWardrobeGeometry } = await import('/src/furniture/domain/geometry/wardrobe-geometry.js');
     const { itemFrontTools, itemDoorLeaves } = await import('/src/furniture/domain/drawings/fronts.ts');
     const { hasTrait } = await import('/src/design/domain/wardrobe/fittings.ts');
     const url = performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name;
     const THREE = f.THREE = await import(url), original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
     THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
     // The scene as drawn, to read what a fitting draws (a tap takes only that: scene-picking.js drawnUnder).
     if (!f.scenePatched) {
      const update = THREE.Scene.prototype.updateMatrixWorld;
      THREE.Scene.prototype.updateMatrixWorld = function (force) { if (this.children.length > 3) f.scene = this; return update.call(this, force); };
      f.scenePatched = true;
     }
     const { fittingFit } = await import('/src/furniture/domain/fitting-fit.ts');
     const def = FITTINGS.find(d => d.key === kind), w = Math.min(def.fits.maxWidth ?? 60, Math.max(60, def.fits.minWidth ?? 0));
     // The first kitchen unit a kitchen fitting fits (fitting-fit.ts), else a wardrobe bay.
     const unit = def.kitchen ? ['base', 'tall', 'upper'].find(u => fittingFit(pageStudioCtx, createKitchenDesign(pageStudioCtx, u), kind, 0, def.fits.minWidth).ok) : undefined;
     const platform = studioContext(platformCatalog());
     const state = unit ? { ...createEditorState(platform), ...createKitchenDesign(platform, unit), w } : { ...createEditorState(platform), n: 1, w: 100, h: 230, d: 60, wt: [1] };
     Object.assign(state, { doors: 'none', item: -1, dividers: [], secs: [[{ k: kind, h: unit ? kitchenInside(state.h, unit) : def.height }]] });
     f.y = unit === 'upper' ? 142 : 0;
     try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
      wardrobes: [{ id: 1, name: kind, x: 0, y: f.y, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 } }); }
     finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
     f.rules = createWardrobeGeometry((/** @type {any} */ (window)).platformKnown, () => f.editor.scene().wardrobes[0].state);
     const tools = itemFrontTools(state, state.secs[0][0]);
     // What moves: a pull-out slides (but a blind corner opens by its door), a kitchen door that is not an appliance's swings.
     const { FRONT_TYPES, fittingFrontType } = await import('/src/furniture/domain/wardrobe/front-types.ts');
     const type = FRONT_TYPES[fittingFrontType(kind)];
     const moves = hasTrait(kind, 'pullout') || (type?.family === 'carried' && type.motion !== null) || ['flap','corner','fridge'].includes(kind);
     return { open: moves, hinge: ['corner','fridge'].includes(kind) || !!tools.side && (tools.side === 'handle' || itemDoorLeaves(pageStudioCtx, state, 0, 0) === 1), material: ['flap','corner','fridge','cover'].includes(kind) || tools.ownDecor };
    }, kind);
    await page.waitForTimeout(400);
    const point = frame => page.evaluate(frame => {
     const f = window.fittingFixture, c = f.editor.scene().wardrobes[0], s = c.state, g = f.rules.itemGeom(0, 0);
     const r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
     f.camera.updateMatrixWorld(true);
     const at = (x, y) => { const p = new f.THREE.Vector3(x - s.w / 2, c.y + y, s.d / 2 + 1).project(f.camera); return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 }; };
     if (frame) return at(s.w - .9, s.h * .5);
     // The fitting's middle, a little off centre (a pair of doors meets in the middle), and its box on screen.
     const a = at(g.x0, g.y0), b = at(g.x1, g.y1);
     return { ...at(g.x0 + (g.x1 - g.x0) * .3, (g.y0 + g.y1) / 2), box: { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) } };
    }, frame);
    const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(300); };
    await tap(await point(true)); await tap(await point(false));
    const leaf = ['flap','corner','fridge'].includes(kind);
    // A tap takes a fitting only where it is drawn (scene-picking.js drawnUnder): one whose middle is empty is tapped
    // where it draws something, if it draws anything but boards.
    const at = () => page.evaluate(() => window.fittingFixture.editor.scene().wardrobes[0].state.item);
    if (!leaf && await at() === -1) { const drawn = await drawnPoint(page, 'fittingFixture', { item: 0 }).catch(() => null); if (drawn) await tap(drawn); }
    const chosen = await at();
    if (!leaf && chosen === -1) {
     // Empty space is no object: a fitting that draws nothing in its own space but its boards (Free space; a sink, whose
     // basin is in the worktop: check-empty-space-selection.cjs), or nothing but shelves chosen as shelves (Shelves:
     // holdsShelves), leaves the piece chosen when its middle is tapped. It has no front tools.
     const own = await page.evaluate(async () => {
      const { holdsShelves } = await import('/src/domain/kitchen/cupboard-shelves.ts');
      const f = window.fittingFixture, kind = f.editor.scene().wardrobes[0].state.secs[0][0].k;
      if (holdsShelves(kind)) return 0;
      let parts, n = 0;
      f.scene.traverse(o => { if (o.userData?.parts && o.userData.j === 0) parts = o.userData.parts; });
      parts?.traverse(o => { if (o.isMesh && o.visible && o.material?.opacity !== 0 && !o.material.userData?.board) n++; });
      return n;
     });
     assert.equal(own, 0, `${width} ${kind}: a tap chooses the fitting it draws`);
     assert.deepEqual(expected, { open: false, hinge: false, material: false }, `${width} ${kind}: a fitting with front tools draws its front`);
     console.log(`PASS ${width} ${kind}: nothing drawn in its space, a tap there chooses the piece`);
     continue;
    }
    if (leaf) assert.equal(await page.locator('#editor [data-editor-id="toolbar"]').getAttribute('data-context'), 'leaf');
    else assert.equal(chosen, 0, `${width} ${kind}: a tap chooses the fitting`);
    const action = key => leaf ? ({'open-drawer':'leaf-open','item-hinge':'leaf-hinge','drawer-material':'leaf-material'}[key] ?? key) : key;
    const tool = key => page.locator(`#editor [data-editor-id="toolbar"] .contextual-actions button[data-action="${action(key)}"]`);
    // A tool on show, or folded into More on a phone where the row is full (contextual-toolbar.js).
    const folded = async key => (await tool(key).count()) > 0 && await tool(key).evaluate(b => 'folded' in b.dataset);
    const shown = async key => (await tool(key).count()) > 0 && (await tool(key).isVisible() || await folded(key));
    const offered = { open: await shown('open-drawer'), hinge: await shown('item-hinge'), material: await shown('drawer-material') };
    assert.deepEqual(offered, expected, `${width} ${kind}: its toolbar has the tools its front has`);
    // Pixels of the fitting's box on screen (the 3D view, read from a screenshot), to see a front move or change colour.
    const box = (await point(false)).box;
    const clip = { x: Math.max(0, box.x - 20), y: Math.max(0, box.y - 20), width: box.w + 40, height: box.h + 40 };
    const shot = async () => (await page.screenshot({ clip })).toString('base64');
    const changed = (a, b) => page.evaluate(async ([a, b]) => {
     const load = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + src; });
     const [A, B] = await Promise.all([load(a), load(b)]), c = document.createElement('canvas'); c.width = A.width; c.height = A.height;
     const x = c.getContext('2d'); x.drawImage(A, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.drawImage(B, 0, 0);
     const db = x.getImageData(0, 0, c.width, c.height).data; let n = 0;
     for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 30) n++;
     return n / (da.length / 4);
    }, [a, b]);
    const press = async key => {
     if (await folded(key)) {
      const more = page.locator('#editor [data-editor-id="toolbar"] .contextual-actions button[data-action="more"]');
      if (touch) await more.tap(); else await more.click();
      await page.waitForTimeout(250);
      const item = page.locator(`#editor .contextual-popover [data-action="${action(key)}"]`);
      if (touch) await item.tap(); else await item.click();
      return;
     }
     if (touch) await tool(key).tap(); else await tool(key).click();
    };
    const settle = () => page.waitForTimeout(1600);
    if (expected.open) {
     const shut = await shot();
     assert.equal((await tool('open-drawer').textContent()).trim(), 'Open', `${width} ${kind}: Open reads Open while shut`);
     await press('open-drawer'); await settle();
     assert.equal((await tool('open-drawer').textContent()).trim(), 'Close', `${width} ${kind}: Open reads Close once open`);
     assert.ok(await changed(shut, await shot()) > .03, `${width} ${kind}: Open moves its front`);
     await press('open-drawer'); await settle();
     assert.ok(await changed(shut, await shot()) < .02, `${width} ${kind}: Close shuts it again`);
    }
    if (expected.hinge) {
     const read = () => page.evaluate(leaf => {
      const state = window.fittingFixture.editor.scene().wardrobes[0].state;
      return leaf ? JSON.stringify(state.fronts) : state.secs[0][0].hinge ?? null;
     },leaf);
     const label = (await tool('item-hinge').textContent()).trim(), before = await read();
     await press('item-hinge'); await page.waitForTimeout(400);
     assert.notEqual(await read(), before, `${width} ${kind}: Hinge side turns it over`);
     assert.notEqual((await tool('item-hinge').textContent()).trim(), label, `${width} ${kind}: Hinge side reads the new side`);
    }
    if (expected.material) {
     const plain = await shot();
     await press('drawer-material');
     const attr = leaf ? 'data-leaf-decor-id' : 'data-drawer-decor-id';
     const card = page.locator(`#editor [${attr}="kronospan-0164-pe"], #editor [${attr}]:not(.on)`).first();
     await card.waitFor();
     const id = await card.getAttribute(attr);
     await card.click(); await page.waitForTimeout(500);
     if (leaf) assert.ok(await page.evaluate(id=>Object.values(window.fittingFixture.editor.scene().wardrobes[0].state.fronts.leaves).some(l=>l.decor===id),id));
     else assert.equal(await page.evaluate(() => window.fittingFixture.editor.scene().wardrobes[0].state.secs[0][0].decor), id, `${width} ${kind}: Finish sets its decor`);
     await page.keyboard.press('Escape'); await page.waitForTimeout(600);
     assert.ok(await changed(plain, await shot()) > .03, `${width} ${kind}: its front shows the decor chosen`);
    }
    console.log(`PASS ${width} ${kind}: ${Object.entries(expected).filter(([, on]) => on).map(([k]) => k).join(', ') || 'no front tools'}`);
   }
   for (const door of DOORS.filter(d => wanted.includes(d) || (!touch && !process.env.FITTINGS))) {
    // A fresh editor holding one piece with one door: a kitchen unit, or a wardrobe.
    await page.evaluate(async door => {
     const f = window.fittingFixture ??= {};
     f.editor?.dispose?.(); document.querySelector('#editor').replaceChildren();
     const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs'); (/** @type {any} */ (window)).platformKnown = platformMount().specOffer.studioCtx;
     const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts');
     const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts'); const { createKitchenDesign } = await import('/src/furniture/domain/kitchen/kitchen-design.ts');
     f.THREE ??= await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name);
     const platform = studioContext(platformCatalog()), unit = door === 'door-wardrobe' ? undefined : door.slice('door-'.length);
     const state = unit ? { ...createEditorState(platform), ...createKitchenDesign(platform, unit), doors: 'hinged' } : { ...createEditorState(platform), n: 1, w: 60, h: 230, d: 60, wt: [1], doors: 'hinged', secs: [[], [], [], [], [], []] };
     Object.assign(state, { item: -1 });
     f.y = unit === 'upper' ? 142 : 0;
     const THREE = f.THREE, original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
     THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
     try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
      wardrobes: [{ id: 1, name: door, x: 0, y: f.y, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 } }); }
     finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
    }, door);
    await page.waitForTimeout(400);
    const read = () => page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
     const { cabinetDoorLeaves } = await import('/src/furniture/domain/wardrobe/door-layout.ts'); const { sectionWidths } = await import('/src/furniture/domain/wardrobe/shape/wardrobe-shape.ts');
     const s = window.fittingFixture.editor.scene().wardrobes[0].state;
     return { leaves: cabinetDoorLeaves(pageStudioCtx, s, sectionWidths(pageStudioCtx, s)).map(l => ({ x0: l.x0, x1: l.x1, y0: l.y0, y1: Math.min(l.y1, s.h) })), items: s.secs[0].map(it => it.k) };
    });
    const before = await read();
    assert.equal(before.leaves.length, 1, `${width} ${door}: one door`);
    const at = (x, y) => page.evaluate(([x, y]) => {
     const f = window.fittingFixture, c = f.editor.scene().wardrobes[0], s = c.state, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
     f.camera.updateMatrixWorld(true);
     const p = new f.THREE.Vector3(x - s.w / 2, c.y + y, s.d / 2 + 2).project(f.camera);
     return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
    }, [x, y]);
    const l = before.leaves[0], tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(350); };
    const middle = () => at(l.x0 + (l.x1 - l.x0) * .3, (l.y0 + l.y1) / 2);
    await tap(await at(l.x1 - .5, l.y0 + 2)); await tap(await middle());
    const app = page.locator('#editor [data-editor-id="app"]'), toolbar = page.locator('#editor [data-editor-id="toolbar"]');
    if (!(await app.getAttribute('data-leaf'))) await tap(await middle());
    assert.equal(await app.getAttribute('data-leaf'), '0.0.0', `${width} ${door}: a tap chooses the leaf`);
    assert.equal(await toolbar.getAttribute('data-context'), 'leaf', `${width} ${door}: the toolbar is the leaf's`);
    const actions = await toolbar.locator('.contextual-actions button').evaluateAll(es => es.map(e => e.dataset.action));
    for (const key of ['resize', 'leaf-front', 'leaf-material', 'leaf-open']) assert.ok(actions.includes(key), `${width} ${door}: ${key} on the leaf toolbar (${actions})`);
    const tool = key => toolbar.locator(`.contextual-actions button[data-action="${key}"]`);
    const press = async locator => { if (touch) await locator.tap(); else await locator.click(); await page.waitForTimeout(400); };
    // A leaf tool on show, or through More where a phone's row folded it (contextual-toolbar.js).
    const use = async key => {
     if (!(await tool(key).evaluate(b => 'folded' in b.dataset))) return press(tool(key));
     await press(tool('more'));
     await press(page.locator(`#editor .contextual-popover [data-action="${key}"]`));
    };
    const box = await middle(), clip = { x: Math.max(0, box.x - 60), y: Math.max(0, box.y - 60), width: 120, height: 120 };
    const shut = (await page.screenshot({ clip })).toString('base64');
    await use('leaf-open'); await page.waitForTimeout(1400);
    assert.equal((await tool('leaf-open').textContent()).trim(), 'Close', `${width} ${door}: Open reads Close once open`);
    const open = (await page.screenshot({ clip })).toString('base64');
    assert.notEqual(open, shut, `${width} ${door}: Open swings the door`);
    await use('leaf-open'); await page.waitForTimeout(1400);
    // The bin beside its name takes it off: no door left; what is inside stays.
    await press(toolbar.locator('[data-action="leaf-remove"]'));
    const off = await read();
    assert.equal(off.leaves.length, 0, `${width} ${door}: the door is off`);
    assert.deepEqual(off.items, before.items, `${width} ${door}: what is inside stays`);
    assert.notEqual(await toolbar.getAttribute('data-context'), 'leaf', `${width} ${door}: the bar lets go of the door that is gone`);
    // Fronts puts it back: one door down the bay.
    if (!await toolbar.locator('.contextual-actions [data-action="handles"]').isVisible()) await tap(await at(l.x1 - .5, l.y0 + 2));
    await press(toolbar.locator('[data-action="handles"]'));
    await page.locator('#editor .hp-doors [data-d="hinged"]').click(); await page.waitForTimeout(500);
    const back = await read();
    assert.deepEqual(back.leaves, before.leaves, `${width} ${door}: the door is back where it was`);
    console.log(`PASS ${width} ${door}: leaf chosen, leaf toolbar, Open, Take door off, put back`);
   }
   assert.deepEqual(errors, [], `${width}: no page errors`);
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
