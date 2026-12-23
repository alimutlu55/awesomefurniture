// The cabinet standard's walk-through (C5), in the browser at 1440×900 (mouse) and 375×812 (touch): every piece Add
// furniture offers (each kitchen preset, each storage preset, and each category's empty carcass), added with the command
// Add furniture runs, then, as a person would: chosen with a tap, opened and closed from More, a shelf added behind a
// door from Add item while it is open, how a door opens changed in its Style panel, and Make opened, its checks with no
// blocking finding. CABINETS (a comma-separated list of names) walks only those.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { fixtureRoute } = require('./lib/fixture-page.cjs');

const BASE = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
const SHOTS = process.env.SHOT_DIR;
/** The toolbars of a chosen piece: a wardrobe's or storage piece's, a kitchen unit's. */
const PIECE = ['wardrobe', 'kitchen'];

/** The catalogue as the page lists it: [name, how it is added]. */
const catalogue = page => page.evaluate(async () => {
  const { KITCHEN_PRESETS } = await import('/src/furniture/domain/kitchen/kitchen-design.ts'), { PIECE_PRESETS } = await import('/src/furniture/domain/piece-presets.ts');
  return [...KITCHEN_PRESETS.map(p => ['kitchen ' + p.key, { kitchen: p.key }]), ...['base', 'upper', 'tall'].map(k => ['empty kitchen ' + k, { kitchen: k, empty: true }]),
    ...PIECE_PRESETS.map(p => [p.id, { preset: p.id }]), ...PIECE_PRESETS.map(p => ['empty ' + p.id, { preset: p.id, empty: true }])];
});

/** Mounts the editor on a fixture page with the piece added as Add furniture adds it (the scene commands), in a room. */
async function mount(page, add) {
  await fixtureRoute(page, BASE, BASE + '/cabinet-standard-fixture',
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
  await page.goto(BASE + '/cabinet-standard-fixture');
  await page.evaluate(async add => {
    const f = window.cabinetFixture = {};
    const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs'); (/** @type {any} */ (window)).platformKnown = platformMount().specOffer.studioCtx;
    const { createSceneCommands } = await import('/src/layout/application/commands/scene-commands.ts'); const { startingScene } = await import('/src/editing/application/projects/editor-scene.ts');
    const { studioContext } = await import('/src/catalogue/domain/studio-context.ts'); const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts');
    const { presetChoice } = await import('/src/furniture/domain/piece-presets.ts');
    const THREE = f.THREE = await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name);
    const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: studioContext(platformCatalog()) });
    const piece = add.kitchen ? commands.addKitchenUnit(add.kitchen, add.empty ? { empty: true } : {}) : commands.addCabinet(false, 'regular', undefined, presetChoice(studioContext(platformCatalog()), add.preset, !!add.empty));
    if (!piece) throw new Error('not added');
    const original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
    try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: scene }); }
    finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
  }, add);
  await page.waitForTimeout(900);
}

/** Where a point on the piece's front (cm from its left face and the floor) is on screen. */
const at = (page, x, y, z) => page.evaluate(([x, y, z]) => {
  const f = window.cabinetFixture, c = f.editor.scene().wardrobes[0], s = c.state, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
  f.camera.updateMatrixWorld(true);
  const v = new f.THREE.Vector3(x - s.w / 2, y, z ?? s.d / 2 + 2).applyAxisAngle(new f.THREE.Vector3(0, 1, 0), -c.angle * Math.PI / 180).add(new f.THREE.Vector3(c.x, 0, c.z)).project(f.camera);
  return { x: r.x + (v.x + 1) * r.width / 2, y: r.y + (1 - v.y) * r.height / 2 };
}, [x, y, z]);

/** The piece now: its doors (keys and rectangles), its shelf count, whether Make blocks it. */
const read = page => page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
  const { piecefronts } = await import('/src/furniture/domain/drawings/fronts.ts'), { cabinetBoards } = await import('/src/furniture/domain/boards/cabinet-boards.ts');
  const c = window.cabinetFixture.editor.scene().wardrobes[0], s = c.state;
  return { doors: piecefronts(pageStudioCtx, s).fronts.filter(f => f.leaf && !f.item && f.type !== 'sliding').map(f => ({ leaf: f.leaf, type: f.type, x0: f.x0, x1: f.x1, y0: f.y0, y1: Math.min(f.y1, s.h) })),
    shelves: cabinetBoards(pageStudioCtx, s).filter(b => b.name === 'Shelf').length, w: s.w, h: s.h, y: c.y || 0, sel: s.sel, item: s.item, unit: s.unit };
});

/** A sideboard hung on its wall from Size, then dragged along the wall and up by mouse or finger: it stays on its wall, off
 * the floor, square to the wall; Undo puts it back where it was before the drag. */
async function hungDrag(browser, width, height, touch) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  await mount(page, { preset: 'sideboard' });
  const el = id => page.locator(`#editor [data-editor-id="${id}"]`), toolbar = el('toolbar'), label = `${width} hung sideboard`;
  const press = async locator => { if (touch) await locator.tap(); else await locator.click(); await page.waitForTimeout(450); };
  const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(450); };
  const pose = () => page.evaluate(async () => {
    const { wallAgainst } = await import('/src/room/domain/scene-gaps.ts');
    const sc = window.cabinetFixture.editor.scene(), c = sc.wardrobes[0], wall = wallAgainst({ x: c.x, z: c.z, angle: c.angle, d: c.state.d }, sc.studio);
    return { x: c.x, y: c.y || 0, z: c.z, angle: c.angle, wall: wall?.id ?? null, off: wall ? Math.round(wall.dist * 10) / 10 : null, h: c.state.h, w: c.state.w, stands: c.state.stands ?? null };
  });
  let p = await pose();
  for (let n = 0; n < 3 && await toolbar.getAttribute('data-context') !== 'wardrobe'; n++) await tap(await at(page, p.w / 2, p.h / 2));
  const resize = toolbar.locator('.contextual-actions [data-action="resize"]');
  if (await resize.isVisible()) await press(resize);
  else { await press(toolbar.locator('.contextual-actions [data-action="more"]')); await press(page.locator('#editor .contextual-popover [data-action="resize"]')); }
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cabinet-hung-sideboard-size-${width}.png` });
  await press(page.locator('#editor .construction-options > summary'));
  await press(page.locator('#editor [data-stand="wall"]'));
  const hung = await pose();
  assert.equal(hung.stands, 'wall', `${label}: hung from Size`);
  assert.equal(hung.y, 30, `${label}: its underside at the hanging height`);
  assert.ok(hung.wall, `${label}: on its wall`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  for (let n = 0; n < 3 && await toolbar.getAttribute('data-context') !== 'wardrobe'; n++) await tap(await at(page, hung.w / 2, hung.y + hung.h / 2));
  // Dragged along the wall and up: a press on its front, moved right and up, let go.
  const from = await at(page, hung.w / 2, hung.y + hung.h / 2), to = { x: from.x + (touch ? 60 : 140), y: from.y - (touch ? 40 : 80) };
  if (touch) {
    const cdp = await page.context().newCDPSession(page), point = q => [{ x: q.x, y: q.y, id: 1 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(from) });
    for (let k = 1; k <= 12; k++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point({ x: from.x + (to.x - from.x) * k / 12, y: from.y + (to.y - from.y) * k / 12 }) });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else {
    await page.mouse.move(from.x, from.y); await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 12 }); await page.mouse.up();
  }
  await page.waitForTimeout(600);
  const moved = await pose();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/cabinet-hung-sideboard-dragged-${width}.png` });
  assert.ok(Math.hypot(moved.x - hung.x, moved.z - hung.z) > 1, `${label}: it slid along its wall (${JSON.stringify([hung, moved])})`);
  assert.ok(moved.y > hung.y + .5, `${label}: and up it`);
  assert.equal(moved.wall, hung.wall, `${label}: on the same wall`);
  assert.equal(moved.off, hung.off, `${label}: against it`);
  assert.equal(moved.angle, hung.angle, `${label}: square to it`);
  await press(el('undo2'));
  const undone = await pose();
  assert.deepEqual({ x: undone.x, y: undone.y, z: undone.z }, { x: hung.x, y: hung.y, z: hung.z }, `${label}: Undo puts it back`);
  assert.deepEqual(errors, [], `${label}: no page errors`);
  await page.close();
  console.log(`${label}: hung, dragged and undone`);
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  const only = process.env.CABINETS?.split(',');
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900;
      const probe = await browser.newPage(); await probe.goto(BASE + '/editor.html'); const pieces = await catalogue(probe); await probe.close();
      for (const [name, add] of pieces.filter(([n]) => !only || only.includes(n))) {
        const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
        page.setDefaultTimeout(10000);
        const errors = []; page.on('pageerror', e => errors.push(e.message));
        await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
        await mount(page, add);
        const el = id => page.locator(`#editor [data-editor-id="${id}"]`), toolbar = el('toolbar');
        /** What is chosen ('wardrobe' a piece, 'leaf' a door, 'item' a fitting...), null when nothing is. */
        const context = async () => { const c = await toolbar.getAttribute('data-context'); return c && c !== 'none' ? c : null; };
        const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(450); };
        const press = async locator => { if (touch) await locator.tap(); else await locator.click(); await page.waitForTimeout(450); };
        const use = async key => {
          const button = toolbar.locator(`.contextual-actions [data-action="${key}"]`);
          if (await button.isVisible()) return press(button);
          await press(toolbar.locator('.contextual-actions [data-action="more"]'));
          return press(page.locator(`#editor .contextual-popover [data-action="${key}"]`));
        };
        const shot = async step => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/cabinet-${name.replace(/\W+/g, '-')}-${step}-${width}.png` }); };
        const label = `${width} ${name}`;
        /** Back up to the piece: Escape from what is chosen in it; where that leaves something chosen (a phone), a tap on
         * the room clears the choice and a tap on the piece chooses it. */
        const toPiece = async (want, p) => {
          for (let n = 0; n < 3 && await context() !== want; n++) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
          for (let n = 0; n < 3 && await context() !== want; n++) {
            if (await context()) { const v = await el('view').boundingBox(); await tap({ x: v.x + v.width * .5, y: v.y + 8 }); }
            if (!await context()) await tap(await at(page, p.w * .5, p.y + p.h * .5));
          }
        };
        let piece = await read(page);
        const fixture = !piece.w || piece.unit === 'sink-top' || piece.unit === 'hob-top' || piece.unit === 'shelf' || piece.unit === 'filler' || piece.unit === 'end-panel';
        await shot('added');
        // A sink or hob placed on its own stands on whatever worktop it is put on (B52): it has no carcass, nothing to open,
        // no shelf and no Make. It is added; its own checks are the room's.
        if (piece.unit === 'sink-top' || piece.unit === 'hob-top') { assert.deepEqual(errors, [], `${label}: no page errors`); await page.close(); console.log(`${label}: added`); continue; }
        // Chosen with a tap on its front.
        await tap(await at(page, piece.w * .5, piece.y + piece.h * .5));
        for (let n = 0; n < 4 && (fixture ? !await context() : !PIECE.includes(await context())); n++) {
          if (await context()) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
          // A sink, a hob or a wall shelf is low and thin: a tap on its top.
          else await tap(fixture ? await at(page, piece.w * .5, piece.y + (n % 2 ? piece.h : 1), 0) : await at(page, piece.w * .5, piece.y + piece.h * .5));
        }
        // An installation strip, an end panel, a sink, a hob and a wall shelf have toolbars of their own.
        const chosen = await context();
        assert.ok(chosen, `${label}: a tap chooses the piece`);
        assert.equal(await context(), chosen, `${label}: a tap chooses the piece`);
        if (fixture && !PIECE.includes(chosen) && chosen !== 'installation') { assert.deepEqual(errors, [], `${label}: no page errors`); await page.close(); console.log(`${label}: chosen`); continue; }
        await shot('chosen');
        if (!fixture) {
          // More › Open: every front opens (the label reads Close only once every one is open); More › Close.
          await press(toolbar.locator('.contextual-actions [data-action="more"]'));
          const entry = page.locator('#editor .contextual-popover [data-action="open-fronts"]');
          const opens = await entry.count() && !(await entry.isDisabled());
          if (opens) {
            assert.equal((await entry.textContent()).trim(), 'Open', `${label}: More offers Open`);
            await press(entry); await page.waitForTimeout(900);
            await shot('open');
            await press(toolbar.locator('.contextual-actions [data-action="more"]'));
            assert.equal((await entry.textContent()).trim(), 'Close', `${label}: every front opened`);
            await press(entry); await page.waitForTimeout(700);
          } else await page.keyboard.press('Escape');
        }
        piece = await read(page);
        const door = piece.doors[0];
        if (door) {
          // A shelf behind a door: the piece opened, the space behind the door chosen, Add item › Shelf.
          await press(toolbar.locator('.contextual-actions [data-action="more"]'));
          await press(page.locator('#editor .contextual-popover [data-action="open-fronts"]')); await page.waitForTimeout(900);
          const before = piece.shelves;
          // A tap inside chooses what is behind the door (its bay); back up to the piece, Add item adds to that bay.
          await tap(await at(page, (door.x0 + door.x1) / 2, piece.y + door.y0 + (door.y1 - door.y0) * .2));
          await toPiece(chosen, piece);
          await use('add-item');
          const shelfButton = () => page.locator('#editor [data-a="shelf-item"]:visible, #editor [data-m="shelf"]:visible').first();
          const open = async () => (await shelfButton().getAttribute('aria-disabled')) !== 'true' && !(await shelfButton().isDisabled());
          let added = false;
          if (await open()) {
            await press(shelfButton());
            await page.keyboard.press('Escape'); await page.waitForTimeout(300);
            added = (await read(page)).shelves > before;
          } else await page.keyboard.press('Escape');
          let emptied = before;
          for (let n = 0; n < 6 && !added; n++) {
            // A bay with no room 15 cm clear either side of another shelf (a sideboard's with its shelf, a shoe cabinet's full
            // of racks): its top fitting is chosen with a tap and removed, until Add item › Shelf can put one in.
            const top = await page.evaluate(async x => {
              const { createWardrobeGeometry } = await import('/src/furniture/domain/geometry/wardrobe-geometry.js');
              const s = window.cabinetFixture.editor.scene().wardrobes[0].state, g = createWardrobeGeometry((/** @type {any} */ (window)).platformKnown, () => ({ ...s, item: -1, divider: -1, space: null }));
              let left = 1.8;
              for (let i = 0; i < s.n; i++) {
                const w = g.widths()[i];
                if (x > left && x < left + w) { const lay = g.computeLayout(i), k = lay.length - 1; return k < 0 ? null : { x: left + lay[k].off + lay[k].w / 2, y: lay[k].y0 + s.secs[i][k].h * .5 }; }
                left += w + 1.8;
              }
              return null;
            }, (door.x0 + door.x1) / 2);
            assert.ok(top, `${label}: no room for a shelf, and nothing to take out`);
            await tap(await at(page, top.x, piece.y + top.y));
            await use('remove');
            if (await context() === 'item') await use('remove');
            emptied = (await read(page)).shelves;
            await toPiece(chosen, piece);
            await use('add-item');
            if (!await open()) { await page.keyboard.press('Escape'); continue; }
            await press(shelfButton());
            await page.keyboard.press('Escape'); await page.waitForTimeout(300);
            added = (await read(page)).shelves > emptied;
          }
          assert.ok(added, `${label}: a shelf added behind its door`);
          await shot('shelf');
          // Back up to the piece (the new shelf is chosen), then More › Close.
          await toPiece(chosen, piece);
          const close = page.locator('#editor .contextual-popover [data-action="open-fronts"]');
          // More › Close shuts every front. (Its label reads Open while any front is shut, so a door left open beside a shut
          // one reads Open: Open first opens them all, then Close shuts them all.)
          for (let n = 0; n < 3; n++) {
            await press(toolbar.locator('.contextual-actions [data-action="more"]'));
            const closing = (await close.textContent()).trim() === 'Close';
            await press(close); await page.waitForTimeout(900);
            if (closing) break;
          }
          // How its door opens, changed in the door's Style panel.
          piece = await read(page);
          const shut = piece.doors[0];
          // The first tap on a piece chooses it, the next its door (a phone's bar may hold a menu open in between).
          for (let n = 0; n < 4 && await el('app').getAttribute('data-leaf') !== shut.leaf; n++) {
            if (n === 2) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
            await tap(await at(page, (shut.x0 + shut.x1) / 2, piece.y + (shut.y0 + shut.y1) / 2));
          }
          if (await el('app').getAttribute('data-leaf') !== shut.leaf) await shot('door-not-chosen');
          assert.equal(await el('app').getAttribute('data-leaf'), shut.leaf, `${label}: a tap chooses its door`);
          await use('leaf-front');
          const other = page.locator('#editor [data-wardrobe-controls="leaf-panel"] [data-front-type]:not([aria-pressed="true"]):not([disabled])').first();
          const to = await other.getAttribute('data-front-type');
          await press(other);
          assert.equal((await read(page)).doors.find(d => d.leaf.startsWith(shut.leaf.split('.').slice(0, 2).join('.')))?.type, to, `${label}: its door made ${to}`);
          await shot('type');
          await page.keyboard.press('Escape'); await page.waitForTimeout(400);
        }
        // The piece chosen again: Escape back up from what is chosen, else a tap on it.
        for (let n = 0; n < 4 && await context() !== chosen; n++) {
          if (await context()) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
          else await tap(await at(page, piece.w * .5, piece.y + piece.h * .5));
        }
        // Make: its checks show no blocking finding.
        // (An installation strip or an end panel is one board, with no Make of its own: its checks are Design check's.)
        if (PIECE.includes(chosen) && !fixture) {
          await use('make');
          assert.equal(await context(), 'make', `${label}: Make opens`);
          await use('make-parts');
          const panel = page.locator('#editor .make-panel');
          await panel.locator('[data-tab="hardware"]').click().catch(() => {});
          assert.equal(await panel.locator('.make-check.bad').count(), 0, `${label}: Make finds nothing to fix`);
        }
        const blocking = await page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
          const { buildModel } = await import('/src/checks/domain/build-model.ts'), { evaluate, RULE_PACKS } = await import('/src/checks/domain/rules/rule-packs.ts');
          const sc = window.cabinetFixture.editor.scene();
          return evaluate(pageStudioCtx, buildModel(pageStudioCtx, { studio: sc.studio, pieces: sc.wardrobes.map(p => ({ id: p.id, name: p.name, x: p.x, y: p.y || 0, z: p.z, angle: p.angle, design: p.state })) }), RULE_PACKS)
            .findings.filter(f => f.severity === 'blocking').map(f => f.id);
        });
        assert.deepEqual(blocking, [], `${label}: Design check blocks nothing`);
        await shot('make');
        assert.deepEqual(errors, [], `${label}: no page errors`);
        await page.close();
        console.log(`${label}: walked`);
      }
      if (!only || only.includes('hung sideboard')) await hungDrag(browser, width, height, touch);
    }
  } finally { await browser.close(); }
  console.log('Cabinet standard walk-through passed');
})().catch(error => { console.error(error); process.exitCode = 1; });
