// Kitchen runs of the door checks (C3: the editor on the one model), each on its own fixture page (kitchen-fixture.cjs):
// a tap on a shut door of a base cupboard, a wall cabinet or a fridge housing chooses that door as a wardrobe door is
// chosen, with a wardrobe door's tools; a tap on a drawer front, a dishwasher's door, an oven's face or a cargo front
// chooses its fitting (kitchenSelection). On a chosen kitchen door Hinge side flips it, Doors › 2 doors splits it, Take
// door off leaves its opening open with its shelves showing, and Undo restores each; a fridge's door flips, its Doors
// blocked as its fridge's (kitchenLeafTools).
const assert = require('node:assert/strict');
const { mountKitchen } = require('./kitchen-fixture.cjs');

const BASE = () => process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
/** A kitchen unit starts without doors (Doors & handles hangs them): the runs that choose a unit's door hang them first. */
const HUNG = 'design.doors = "hinged";';
/** A single door's tools, a wardrobe's and a kitchen's alike. */
const DOOR_TOOLS = ['leaf-open', 'leaf-hinge', 'leaf-style', 'leaf-handle', 'leaf-material', 'leaf-leaves', 'leaf-facts'];

async function open(browser, width, height, touch, unit, preset, edit = '') {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  const { at } = await mountKitchen(page, BASE(), { unit, preset, edit });
  const el = id => page.locator(`#editor [data-editor-id="${id}"]`), toolbar = el('toolbar');
  const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(450); };
  const press = async locator => { if (touch) await locator.tap(); else await locator.click(); await page.waitForTimeout(500); };
  /** The unit now: its fronts as the drawings set them out (each hung one with its key) and what is chosen. */
  const read = () => page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
    const { piecefronts } = await import('/src/domain/drawings/fronts.ts');
    const s = window.kitchenFixture.editor.scene().wardrobes[0].state;
    return { fronts: piecefronts(pageStudioCtx, s).fronts.map(f => ({ x0: f.x0, x1: f.x1, y0: f.y0, y1: Math.min(f.y1, s.h), type: f.type, leaf: f.leaf, hinge: f.hinge, item: f.item })),
      items: s.secs.map(sec => sec.map(it => it.k)), sel: s.sel, item: s.item, w: s.w, h: s.h, doors: s.doors };
  });
  /** Presses a tool: on the bar, or in More where a phone's bar folded it. */
  const use = async key => {
    const button = toolbar.locator(`.contextual-actions [data-action="${key}"]`);
    if (await button.isVisible()) return press(button);
    await press(toolbar.locator('.contextual-actions [data-action="more"]'));
    return press(page.locator(`#editor .contextual-popover [data-action="${key}"]`));
  };
  const tools = () => toolbar.locator('.contextual-actions button:not([data-overflow])').evaluateAll(es => es.map(e => e.dataset.action));
  const centre = f => at((f.x0 + f.x1) / 2, (f.y0 + f.y1) / 2);
  return { page, errors, at, el, toolbar, tap, press, use, read, tools, centre };
}

/** A tap on a shut door chooses it, with a wardrobe door's tools; a tap on a front a fitting carries chooses its fitting. */
async function kitchenSelection(browser, width, height, touch) {
  for (const [unit, preset, label] of [['base', 'base', 'base cupboard'], ['upper', 'upper', 'wall cabinet'], ['tall', 'fridge', 'fridge housing']]) {
    const k = await open(browser, width, height, touch, unit, preset, HUNG), state = await k.read();
    const door = state.fronts.find(f => f.type === 'hinged' && f.leaf);
    assert.ok(door, `${width} ${label}: a hinged door`);
    await k.tap(await k.centre(door));
    assert.equal(await k.el('app').getAttribute('data-leaf'), null, `${width} ${label}: the first tap chooses the unit`);
    await k.tap(await k.centre(door));
    assert.equal(await k.el('app').getAttribute('data-leaf'), door.leaf, `${width} ${label}: a tap on its shut door chooses that door`);
    assert.equal(await k.toolbar.getAttribute('data-context'), 'leaf', `${width} ${label}: the door's toolbar`);
    assert.deepEqual(await k.tools(), DOOR_TOOLS, `${width} ${label}: a wardrobe door's tools`);
    if (process.env.SHOT_DIR) await k.page.screenshot({ path: `${process.env.SHOT_DIR}/kitchen-door-${preset}-${width}x${height}.png` });
    assert.deepEqual(k.errors, [], `${width} ${label}: no page errors`);
    await k.page.close();
    console.log(`${width}×${height}: a ${label}'s door is chosen as a door: ok`);
  }
  // A front a fitting carries chooses its fitting: a drawer's, a dishwasher's door, an oven's face, a cargo pull-out's.
  for (const [unit, preset, kind] of [['base', 'drawers', 'drawer'], ['base', 'dishwasher', 'dishwasher'], ['base', 'oven-under', 'oven'], ['base', 'cargo', 'cargo']]) {
    const k = await open(browser, width, height, touch, unit, preset), state = await k.read();
    const index = state.items[0].indexOf(kind), front = state.fronts.find(f => f.item && f.item[0] === 0 && f.item[1] === index);
    assert.ok(front, `${width} ${preset}: the ${kind}'s front`);
    await k.tap(await k.centre(front)); await k.tap(await k.centre(front));
    const now = await k.read();
    assert.equal(await k.el('app').getAttribute('data-leaf'), null, `${width} ${preset}: no door chosen`);
    assert.equal(now.items[now.sel][now.item], kind, `${width} ${preset}: a tap on its front chooses the ${kind}`);
    assert.equal(await k.toolbar.getAttribute('data-context'), 'item', `${width} ${preset}: the fitting's toolbar`);
    assert.deepEqual(k.errors, [], `${width} ${preset}: no page errors`);
    await k.page.close();
    console.log(`${width}×${height}: a tap on the ${kind}'s front chooses the ${kind}: ok`);
  }
}

/** On a chosen kitchen door: Hinge side, Doors › 2 doors, Take door off, each undone in one step; a fridge door flips. */
async function kitchenLeafTools(browser, width, height, touch) {
  for (const [unit, preset, label] of [['base', 'base', 'base cupboard'], ['upper', 'upper', 'wall cabinet'], ['tall', 'fridge', 'fridge housing']]) {
    const k = await open(browser, width, height, touch, unit, preset, HUNG), first = await k.read();
    const door = first.fronts.find(f => f.type === 'hinged' && f.leaf), hinged = async () => (await k.read()).fronts.filter(f => f.type === 'hinged');
    await k.tap(await k.centre(door)); await k.tap(await k.centre(door));
    assert.equal(await k.el('app').getAttribute('data-leaf'), door.leaf, `${width} ${label}: its door is chosen`);
    // Hinge side flips it, at once; Undo hangs it back.
    const side = await k.toolbar.locator('[data-action="leaf-hinge"]').textContent();
    await k.use('leaf-hinge');
    assert.equal((await hinged())[0].hinge, door.hinge === 'left' ? 'right' : 'left', `${width} ${label}: Hinge side flips it`);
    assert.equal(await k.toolbar.locator('[data-action="leaf-hinge"]').textContent(), side.endsWith('left') ? 'Hinged right' : 'Hinged left');
    await k.press(k.el('undo2'));
    assert.equal((await hinged())[0].hinge, door.hinge, `${width} ${label}: Undo hangs it back`);
    const menu = k.page.locator('#editor .contextual-popover[role="menu"]'), doors = k.toolbar.locator('[data-action="leaf-leaves"]');
    if (preset === 'fridge') {
      // A fridge's door comes with its fridge: Doors is there, blocked, saying why (on the bar, or in More where the bar folds it).
      let blockedDoors = doors;
      if (!await doors.isVisible()) {
        await k.press(k.toolbar.locator('.contextual-actions [data-action="more"]'));
        blockedDoors = k.page.locator('#editor .contextual-popover [data-action="leaf-leaves"]');
      }
      assert.ok(await blockedDoors.isDisabled(), `${width} ${label}: its Doors are its fridge's`);
      assert.equal(await blockedDoors.getAttribute('data-blocked'), 'It comes with its fridge', `${width} ${label}: and it says so`);
      if (blockedDoors !== doors) { await k.page.keyboard.press('Escape'); await k.page.waitForTimeout(300); }
    } else {
      await k.use('leaf-leaves');
      // Doors › 2 doors splits it; Undo makes it one again.
      await k.press(menu.locator('[data-action="leaves-2"]'));
      assert.equal((await hinged()).length, 2, `${width} ${label}: 2 doors splits it`);
      await k.press(k.el('undo2'));
      assert.equal((await hinged()).length, 1, `${width} ${label}: Undo makes it one door again`);
      // Take door off: the opening is open, its Shelves stay; Undo hangs it back.
      await k.tap(await k.centre(door));
      assert.equal(await k.el('app').getAttribute('data-leaf'), door.leaf);
      await k.use('leaf-leaves');
      await k.press(menu.locator('[data-action="leaves-0"]'));
      const off = await k.read();
      assert.equal(off.fronts.filter(f => f.type === 'hinged').length, 0, `${width} ${label}: Take door off leaves the opening open`);
      assert.deepEqual(off.items[0], first.items[0], `${width} ${label}: its Shelves stay`);
      if (process.env.SHOT_DIR) await k.page.screenshot({ path: `${process.env.SHOT_DIR}/kitchen-door-off-${preset}-${width}x${height}.png` });
      await k.press(k.el('undo2'));
      assert.equal((await hinged()).length, 1, `${width} ${label}: Undo hangs the door back`);
    }
    assert.deepEqual(k.errors, [], `${width} ${label}: no page errors`);
    await k.page.close();
    console.log(`${width}×${height}: a ${label}'s door: ${preset === 'fridge' ? 'Hinge side, Undo, Doors blocked as its fridge\'s' : 'Hinge side, Doors, Take door off, Undo'}: ok`);
  }
}

/** How a chosen door opens (C4), in its Style panel: a wall cabinet's door made a lift-up front tilts up when opened, is
 * hung on a lift fitting pair (Make lists no hinge), and is one undo step; made a fixed panel it has no Open, Handle or
 * Hinge side. A unit starts without doors: these are hung on it first. */
async function kitchenFrontType(browser, width, height, touch) {
  const doors = HUNG;
  /** Opens the chosen door's Style panel and returns it; Close puts it away so the toolbar shows again. */
  const style = async k => { await k.use('leaf-style'); return k.page.locator('#editor [data-wardrobe-controls="leaf-panel"] .leaf-panel'); };
  const close = async k => { await k.page.keyboard.press('Escape'); await k.page.waitForTimeout(400); };
  const choose = async (k, door) => {
    for (let n = 0; n < 3 && await k.el('app').getAttribute('data-leaf') !== door.leaf; n++) await k.tap(await k.centre(door));
    assert.equal(await k.el('app').getAttribute('data-leaf'), door.leaf, `${width}: the wall cabinet's door is chosen`);
  };
  // A standard 70 cm wall door is past the registry's lift fitting (60 cm high at most): Lift-up shows disabled, saying so.
  const std = await open(browser, width, height, touch, 'upper', 'upper', doors), stdDoor = (await std.read()).fronts.find(f => f.type === 'hinged' && f.leaf);
  await choose(std, stdDoor);
  const stdPanel = await style(std);
  assert.equal(await stdPanel.locator('[data-front-type="lift-up"]').isDisabled(), true, `${width}: a 70 cm wall door takes no lift-up front`);
  assert.match(await stdPanel.locator('[data-front-type-why="lift-up"]').textContent() ?? '', /60 cm high at most/, `${width}: and the panel says why`);
  await std.page.close();
  // A wall cabinet sized to 60 cm: its door is within the lift fitting's limit.
  const k = await open(browser, width, height, touch, 'upper', 'upper', doors + ' design.h = 60;'), door = (await k.read()).fronts.find(f => f.type === 'hinged' && f.leaf);
  await choose(k, door);
  const panel = await style(k);
  assert.deepEqual(await panel.locator('[data-front-type]').evaluateAll(es => es.map(e => e.dataset.frontType)), ['hinged', 'lift-up', 'fixed'],
    `${width}: the ways a carcass door opens (a drop-down door hangs only on an appliance)`);
  assert.equal(await panel.locator('[data-front-type][aria-pressed="true"]').getAttribute('data-front-type'), 'hinged', `${width}: hinged now`);
  if (process.env.SHOT_DIR) await k.page.screenshot({ path: `${process.env.SHOT_DIR}/kitchen-door-opens-${width}x${height}.png` });
  await k.press(panel.locator('[data-front-type="lift-up"]'));
  assert.equal((await k.read()).fronts.find(f => f.leaf === door.leaf)?.type, 'lift-up', `${width}: the door is a lift-up front`);
  assert.equal(await panel.locator('[data-front-type][aria-pressed="true"]').getAttribute('data-front-type'), 'lift-up', `${width}: the panel shows it`);
  const kinds = await k.page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
    const { makePiece } = await import('/src/domain/make/make-parts.ts');
    const s = window.kitchenFixture.editor.scene().wardrobes[0].state, m = makePiece(pageStudioCtx, { pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design: s }] }, 1);
    return m.fittings.map(f => f.kind);
  });
  assert.ok(kinds.includes('liftFitting') && !kinds.includes('hinge'), `${width}: Make hangs it on a lift fitting, no hinges (${[...new Set(kinds)]})`);
  // Open: it tilts up about its top edge.
  await close(k);
  assert.equal(await k.el('app').getAttribute('data-leaf'), door.leaf, `${width}: the lift-up front stays chosen`);
  await k.use('leaf-open');
  await k.page.waitForTimeout(1400);
  if (process.env.SHOT_DIR) await k.page.screenshot({ path: `${process.env.SHOT_DIR}/kitchen-door-lift-open-${width}x${height}.png` });
  assert.equal(await k.toolbar.locator('[data-action="leaf-open"]').textContent(), 'Close', `${width}: it opens`);
  await k.use('leaf-open'); await k.page.waitForTimeout(1400);
  await k.press(k.el('undo2'));
  assert.equal((await k.read()).fronts.find(f => f.leaf === door.leaf)?.type, 'hinged', `${width}: one undo makes it a hinged door again`);
  // A fixed panel: no Open, Handle or Hinge side.
  await choose(k, door);
  await k.press((await style(k)).locator('[data-front-type="fixed"]'));
  assert.equal((await k.read()).fronts.find(f => f.leaf === door.leaf)?.type, 'fixed', `${width}: a fixed panel`);
  await close(k);
  const tools = await k.tools();
  for (const gone of ['leaf-open', 'leaf-handle', 'leaf-hinge']) assert.ok(!tools.includes(gone), `${width}: a fixed panel has no ${gone} (${tools})`);
  assert.deepEqual(k.errors, [], `${width}: no page errors`);
  await k.page.close();
  console.log(`${width}×${height}: a 70 cm wall door's lift-up disabled with why; a 60 cm wall cabinet's door made lift-up in Style (lifts, a lift fitting, one undo step) and a fixed panel: ok`);
}

module.exports = { kitchenSelection, kitchenLeafTools, kitchenFrontType, DOOR_TOOLS };
