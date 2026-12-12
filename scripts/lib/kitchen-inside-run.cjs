// Kitchen runs of the Add item check (C4: customize the inside), each on its own fixture page (kitchen-fixture.cjs):
// shelves in a wall cabinet (with it open, Add item › Shelf adds a third; a tap chooses one as a board; Held makes it fixed;
// a drag moves it; Remove takes them all out, one undo step each), and a tall unit takes a hanging rail from Add item's
// More (with its Shelves out, the bay is the space), a sink is offered nowhere but under a worktop.
const assert = require('node:assert/strict');
const { mountKitchen } = require('./kitchen-fixture.cjs');

const BASE = () => process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';

async function open(browser, width, height, touch, unit, preset, edit = '') {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  page.setDefaultTimeout(10000);
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  const { at } = await mountKitchen(page, BASE(), { unit, preset, edit });
  const el = id => page.locator(`#editor [data-editor-id="${id}"]`), toolbar = el('toolbar');
  const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(450); };
  const press = async locator => { if (touch) await locator.tap(); else await locator.click(); await page.waitForTimeout(500); };
  const use = async key => {
    const button = toolbar.locator(`.contextual-actions [data-action="${key}"]`);
    if (await button.isVisible()) return press(button);
    await press(toolbar.locator('.contextual-actions [data-action="more"]'));
    return press(page.locator(`#editor .contextual-popover [data-action="${key}"]`));
  };
  /** The unit now: its kinds and its first Shelves fitting's shelves (height in the piece, how each is held). */
  const read = () => page.evaluate(async () => {
    const { itemShelves, shelfSpanOf } = await import('/src/domain/kitchen/cupboard-shelves.ts');
    const s = window.kitchenFixture.editor.scene().wardrobes[0].state, j = s.secs[0].findIndex(it => it.k === 'cupboard'), span = j >= 0 ? shelfSpanOf(s, 0, j) : null;
    return { items: s.secs[0].map(it => it.k), w: s.w, item: j, sel: s.sel, chosen: s.item,
      shelves: span ? itemShelves(s.secs[0][j], span.y0, span.from, span.to).map(q => ({ y: q.y, held: q.held })) : [] };
  });
  /** An Add item card, on the desktop panel or the phone sheet. */
  const card = selector => page.locator(`#editor [data-editor-id="pop2"] ${selector}:visible`).first();
  return { page, errors, at, el, toolbar, tap, press, use, read, card };
}

async function kitchenShelves(browser, width, height, touch) {
  const k = await open(browser, width, height, touch, 'upper', 'upper'), first = await k.read();
  const front = await k.at(first.w / 2, 35);
  await k.tap(front);
  // Open the cabinet: its shelves are in reach.
  await k.use('open-fronts'); await k.page.waitForTimeout(1500);
  for (let n = first.shelves.length; n < 3; n++) {
    await k.use('add-item');
    await k.press(k.card('[data-a="shelf-item"]'));
    if (await k.el('pop2').isVisible()) await k.press(k.el('px'));
  }
  const three = await k.read();
  assert.equal(three.shelves.length, 3, `${width}: a third shelf added (${JSON.stringify(three.shelves)})`);
  assert.deepEqual(three.items, first.items, `${width}: still one Shelves fitting`);
  // A tap on a shelf chooses it as a board, with Held.
  const shelf = three.shelves[1];
  await k.tap(await k.at(first.w / 2, shelf.y));
  if (await k.toolbar.getAttribute('data-context') !== 'shelf') await k.tap(await k.at(first.w / 2, shelf.y));
  assert.equal(await k.toolbar.getAttribute('data-context'), 'shelf', `${width}: the shelf is chosen as a board`);
  const held = k.toolbar.locator('[data-action="shelf-held"]');
  assert.equal((await held.textContent()).trim(), 'On pins');
  await k.use('shelf-held');
  assert.equal((await k.read()).shelves[1].held, 'fixed', `${width}: Held makes it fixed`);
  assert.equal((await held.textContent()).trim(), 'Fixed');
  if (process.env.SHOT_DIR) await k.page.screenshot({ path: `${process.env.SHOT_DIR}/kitchen-shelf-chosen-${width}x${height}.png` });
  await k.press(k.el('undo2'));
  assert.equal((await k.read()).shelves[1].held, 'pins', `${width}: one undo puts it back on pins`);
  // A drag moves it: with a mouse, or a finger (touch events, moving off at once past the tap slop).
  if (await k.toolbar.getAttribute('data-context') !== 'shelf') await k.tap(await k.at(first.w / 2, shelf.y));
  const from = await k.at(first.w / 2, shelf.y), to = await k.at(first.w / 2, shelf.y - 4);
  if (touch) {
    const cdp = await k.page.context().newCDPSession(k.page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: from.x, y: from.y, id: 1 }] });
    for (let s = 1; s <= 10; s++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: from.x, y: from.y + (to.y - from.y) * s / 10, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await k.page.mouse.move(from.x, from.y); await k.page.mouse.down();
    for (let s = 1; s <= 8; s++) await k.page.mouse.move(from.x, from.y + (to.y - from.y) * s / 8);
    await k.page.mouse.up();
  }
  await k.page.waitForTimeout(500);
  const moved = (await k.read()).shelves;
  assert.ok(Math.abs(moved[1].y - (shelf.y - 4)) < 1.5, `${width}: dragged 4 cm down (${shelf.y} → ${moved[1].y})`);
  await k.press(k.el('undo2'));
  assert.ok(Math.abs((await k.read()).shelves[1].y - shelf.y) < .05, `${width}: one undo puts it back`);
  // Remove takes them out one by one, down to none.
  for (let n = 3; n > 0; n--) {
    const now = (await k.read()).shelves;
    await k.tap(await k.at(first.w / 2, now[0].y));
    if (await k.toolbar.getAttribute('data-context') !== 'shelf') await k.tap(await k.at(first.w / 2, now[0].y));
    await k.use('remove');
    assert.equal((await k.read()).shelves.length, n - 1, `${width}: Remove takes one out`);
  }
  if (process.env.SHOT_DIR) await k.page.screenshot({ path: `${process.env.SHOT_DIR}/kitchen-shelves-none-${width}x${height}.png` });
  await k.press(k.el('undo2'));
  assert.equal((await k.read()).shelves.length, 1, `${width}: one undo brings the last back`);
  assert.deepEqual(k.errors, [], `${width}: no page errors`);
  await k.page.close();
  console.log(`${width}×${height}: shelves in a wall cabinet: a third added, chosen, held fixed, dragged${touch ? ' by a finger' : ''}, removed to none, each undone: ok`);
}

async function kitchenMore(browser, width, height, touch) {
  // A tall unit with its Shelves taken out: the space chosen is the whole bay (a space between two shelves is too low for
  // a rail, and Add item offers only what fits the space chosen).
  const k = await open(browser, width, height, touch, 'tall', 'tall', 'design.secs[0] = [];'), first = await k.read();
  await k.tap(await k.at(first.w / 2, 100));
  await k.use('add-item');
  // On the desktop panel what is not suggested for the space is under the folded More items.
  const fold = k.page.locator('#editor [data-editor-id="pop2"] details.more-items:not(.shape-add):not(.kitchen-add):not(.room-add) > summary');
  if (await fold.isVisible()) await k.press(fold);
  const rail = k.card('[data-m="short"]');
  assert.ok(await rail.count(), `${width}: a hanging rail is offered in a tall unit (under More)`);
  assert.equal(await k.card('[data-m="sink"]:not([aria-disabled="true"]):not(.no)').count(), 0, `${width}: no sink offered in a tall unit`);
  if (process.env.SHOT_DIR) await k.page.screenshot({ path: `${process.env.SHOT_DIR}/kitchen-add-more-${width}x${height}.png` });
  await k.press(rail);
  assert.ok((await k.read()).items.includes('short'), `${width}: the rail is added`);
  assert.deepEqual(k.errors, [], `${width}: no page errors`);
  await k.page.close();
  console.log(`${width}×${height}: a tall kitchen unit takes a hanging rail from Add item: ok`);
}

module.exports = { kitchenShelves, kitchenMore };
