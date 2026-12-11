// Real browser check: every fitting in the registry, in the first piece it goes in (a kitchen unit it names, else a
// wardrobe), chosen with a tap as a person chooses it, gets the tools its front has and each tool does what it says:
//   Open    shows exactly where its front moves (a drawer, a pull-out, a cupboard's door, a blind corner's door), and
//           moves it: the front's place on screen changes, the tool reads Close, and again closes it.
//   Hinge side shows where its single door or its pull-out's handle may go on either side, and turns it over.
//   Material shows where its front is cut from board (itemFrontTools), and the front takes the decor chosen.
// Desktop with the mouse at 1440×900; a phone by touch at 375×812 for a drawer, a cupboard and a blind corner
// (FITTING_WIDTH=375 or 1440 runs one; FITTINGS=cupboard,pan runs those). Run with Vite running.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const PHONE = ['cutlery', 'cupboard', 'corner'];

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
   const kinds = await page.evaluate(async () => (await import('/src/domain/wardrobe/fittings.ts')).FITTINGS.map(f => f.key));
   const wanted = process.env.FITTINGS?.split(',') ?? (touch ? PHONE : kinds);
   for (const kind of kinds.filter(k => wanted.includes(k))) {
    // A fresh editor holding one fitting of this kind, filling its piece as Add item fills it.
    const expected = await page.evaluate(async kind => {
     const f = window.fittingFixture ??= {};
     f.editor?.dispose?.(); document.querySelector('#editor').replaceChildren();
     const { mountEditor } = await import('/src/presentation/editor/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
     const { createEditorState } = await import('/src/application/projects/editor-state.ts'); const { catalogPort } = await import('/src/domain/catalog/catalog-port.ts');
     const { platformCatalog } = await import('/src/domain/catalog/platform-catalog.ts'); const { FITTINGS } = await import('/src/domain/wardrobe/fittings.ts');
     const { createKitchenDesign, kitchenInside } = await import('/src/domain/kitchen/kitchen-design.ts');
     const { createWardrobeGeometry } = await import('/src/domain/geometry/wardrobe-geometry.js');
     const { itemFrontTools, itemDoorLeaves, kitchenFrontSwings } = await import('/src/domain/drawings/fronts.ts');
     const { hasTrait } = await import('/src/domain/wardrobe/fittings.ts');
     const url = performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name;
     const THREE = f.THREE = await import(url), original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
     THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
     const def = FITTINGS.find(d => d.key === kind), unit = def.kitchen?.units[0], w = Math.min(def.maxWidth ?? 60, Math.max(60, def.minWidth ?? 0));
     const platform = catalogPort(platformCatalog());
     const state = unit ? { ...createEditorState(platform), ...createKitchenDesign(unit), w } : { ...createEditorState(platform), n: 1, w: 100, h: 230, d: 60, wt: [1] };
     Object.assign(state, { doors: 'none', item: -1, dividers: [], secs: [[{ k: kind, h: unit ? kitchenInside(state.h, unit) : def.height }]] });
     f.y = unit === 'upper' ? 142 : 0;
     try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
      wardrobes: [{ id: 1, name: kind, x: 0, y: f.y, z: 0, angle: 0, state }], activeWardrobe: 1, nextWardrobeId: 2 } }); }
     finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
     f.rules = createWardrobeGeometry(() => f.editor.scene().wardrobes[0].state);
     const tools = itemFrontTools(state, state.secs[0][0]);
     // What moves: a pull-out slides (but a blind corner opens by its door), a kitchen door that is not an appliance's swings.
     const moves = (hasTrait(kind, 'pullout') && !kitchenFrontSwings(kind)) || (unit !== undefined && kitchenFrontSwings(kind));
     return { open: moves, hinge: !!tools.side && (tools.side === 'handle' || itemDoorLeaves(state, 0, 0) === 1), material: tools.ownDecor };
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
    const chosen = await page.evaluate(() => window.fittingFixture.editor.scene().wardrobes[0].state.item);
    assert.equal(chosen, 0, `${width} ${kind}: a tap chooses the fitting`);
    const tool = key => page.locator(`#editor [data-editor-id="toolbar"] .contextual-actions button[data-action="${key}"]`);
    const shown = async key => (await tool(key).count()) > 0 && await tool(key).isVisible();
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
    const press = async key => { if (touch) await tool(key).tap(); else await tool(key).click(); };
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
     const read = () => page.evaluate(() => window.fittingFixture.editor.scene().wardrobes[0].state.secs[0][0].hinge ?? null);
     const label = (await tool('item-hinge').textContent()).trim(), before = await read();
     await press('item-hinge'); await page.waitForTimeout(400);
     assert.notEqual(await read(), before, `${width} ${kind}: Hinge side turns it over`);
     assert.notEqual((await tool('item-hinge').textContent()).trim(), label, `${width} ${kind}: Hinge side reads the new side`);
    }
    if (expected.material) {
     const plain = await shot();
     await press('drawer-material');
     const card = page.locator('#editor [data-drawer-decor-id="kronospan-0164-pe"], #editor [data-drawer-decor-id]:not(.on)').first();
     await card.waitFor();
     const id = await card.getAttribute('data-drawer-decor-id');
     await card.click(); await page.waitForTimeout(500);
     assert.equal(await page.evaluate(() => window.fittingFixture.editor.scene().wardrobes[0].state.secs[0][0].decor), id, `${width} ${kind}: Material sets its decor`);
     await page.keyboard.press('Escape'); await page.waitForTimeout(600);
     assert.ok(await changed(plain, await shot()) > .03, `${width} ${kind}: its front shows the decor chosen`);
    }
    console.log(`PASS ${width} ${kind}: ${Object.entries(expected).filter(([, on]) => on).map(([k]) => k).join(', ') || 'no front tools'}`);
   }
   assert.deepEqual(errors, [], `${width}: no page errors`);
   await page.close();
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
