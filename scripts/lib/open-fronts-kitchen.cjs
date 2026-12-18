// check-open-doors.cjs, kitchen part: each kitchen unit the cabinet standard names (C1) opened and closed from its More
// menu (Open / close). Mounted on a fixture page (kitchen-fixture.cjs: `#spec=` builds wardrobes only). The piece's label
// reads the travel its fronts reached (front-motion-state.ts cabinetLabel: Close only once every front is open), so a
// front the editor cannot move fails it; closing must give back the very pixels the shut unit had.
const assert = require('node:assert/strict');
const { mountKitchen } = require('./kitchen-fixture.cjs');

/** The units to open: [what it is, unit, preset, edit on the design]. Every one has a front that opens. */
const UNITS = [
  ['Fridge housing', 'tall', 'fridge'],
  ['Tall fridge-freezer', 'tall', 'fridge-tall', 'design.fridgeSplit = 80;'],
  ['Under-counter fridge', 'base', 'fridge-under'],
  ['Wall cabinet', 'upper', 'upper'],
  ['Sink base unit', 'base', 'base', "design.secs[0][0].k = 'sink';"],
  ['Base cabinet', 'base', 'base'],
  ['Corner pull-out', 'base', 'corner'],
  ['Lift-up wall cabinet', 'upper', 'lift'],
  ['Dishwasher', 'base', 'dishwasher'],
  ['Drawer unit', 'base', 'drawers'],
  ['Cargo pull-out', 'base', 'cargo'],
  ['Laundry baskets', 'base', 'laundry-baskets'],
];
/** A unit with nothing that opens: an oven alone (its own face does not move). */
const STILL = ['Oven alone', 'base', 'base', "design.secs[0][0].k = 'oven'; design.secs[0][0].h = 72; design.doors = 'none';"];

/** How many pixels of two screenshots of the same size differ by more than a trace (a label's text anti-aliasing, a
 * dimension line's hairline, differs by a few levels between two draws of the same thing). */
const changed = (page, a, b) => page.evaluate(async ([a, b]) => {
  const load = async src => { const img = new Image(); img.src = 'data:image/png;base64,' + src; await img.decode(); return img; };
  const [x, y] = await Promise.all([load(a), load(b)]), c = document.createElement('canvas');
  c.width = x.width; c.height = x.height;
  const g = c.getContext('2d'), px = img => { g.clearRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
  const p = px(x), q = px(y);
  let n = 0;
  for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) > 48) n++;
  return n;
}, [a.toString('base64'), b.toString('base64')]);

async function openKitchenUnits(browser, width, height, touch, shot) {
  const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
  // OPEN_UNITS (a comma-separated list of names) runs only those, to look at one unit.
  const only = process.env.OPEN_UNITS?.split(','), cases = [...UNITS, [...UNITS.find(u => u[2] === 'lift'), '', false]];
  for (const [name, unit, preset, edit = '', reduced = true] of cases.filter(c => !only || only.includes(c[0]))) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: reduced ? 'reduce' : 'no-preference' });
    page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    const { at, read } = await mountKitchen(page, base, { unit, preset, edit });
    const el = id => page.locator(`#editor [data-editor-id="${id}"]`), settle = () => page.waitForTimeout(reduced ? 900 : 2500);
    const press = async locator => { if (touch) await locator.tap(); else await locator.click(); };
    const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await page.waitForTimeout(450); };
    // The 3D view alone: the labels and buttons the page lays over it (a pressed + after a touch) are hidden meanwhile.
    const labels = el('labels'), canvas = async () => {
      await labels.evaluate(l => { l.style.visibility = 'hidden'; });
      try { return await page.locator('#editor canvas').first().screenshot(); } finally { await labels.evaluate(l => { l.style.visibility = ''; }); }
    };
    const { w, h } = await read(), y = unit === 'upper' ? 1 : 0;
    // One tap chooses the piece; More holds Open / close.
    await tap(await at(w * .3, h * .5));
    const more = async () => { await press(el('toolbar').locator('[data-action="more"]')); await page.waitForTimeout(250); return page.locator('#editor .contextual-popover [data-action="open-fronts"]'); };
    // The shut unit as it is drawn, before any menu is over it.
    const shut = await canvas();
    let entry = await more();
    assert.equal((await entry.textContent()).trim(), 'Open', `${width} ${name}: More offers Open`);
    assert.equal(await el('open').isDisabled(), false, `${width} ${name}: Open / close in Doors & handles is on`);
    await press(entry);
    if (!reduced) {
      // Without reduced motion the fronts move over several frames: the view differs between two moments of the move.
      await page.waitForTimeout(120); const early = await canvas(); await page.waitForTimeout(250); const later = await canvas();
      assert.ok(await changed(page, early, later) > 50, `${width} ${name}: the fronts are still moving a moment after Open`);
    }
    await settle();
    await shot(`${name.replace(/\W+/g, '-').toLowerCase()}-open-${y ? 'wall' : 'floor'}${reduced ? '' : '-motion'}`, page);
    assert.ok(await changed(page, await canvas(), shut) > 50, `${width} ${name}: the view shows it open`);
    entry = await more();
    assert.equal((await entry.textContent()).trim(), 'Close', `${width} ${name}: every front opened`);
    if (name === 'Base cabinet') {
      // Open, what is inside can be tapped: the shelves behind its door are chosen (the piece stays chosen; More closes).
      await press(el('toolbar').locator('[data-action="more"]')); await page.waitForTimeout(250);
      await tap(await at(w * .5, h * .55));
      const chosen = await page.evaluate(() => window.kitchenFixture.editor.scene().wardrobes[0].state.item);
      assert.equal(chosen, 0, `${width} ${name}: open, a tap inside chooses what is there`);
      // Closed again with the button in Doors & handles; Escape lets the shelves go, the piece stays chosen.
      await el('open').evaluate(b => b.click());
      await settle();
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      entry = await more();
      assert.equal((await entry.textContent()).trim(), 'Open', `${width} ${name}: the button closed them`);
      await press(entry);
      await settle();
      entry = await more();
      assert.equal((await entry.textContent()).trim(), 'Close', `${width} ${name}: open again`);
    }
    await press(entry);
    await settle();
    // (The Base cabinet's selection changed on the way: its shelves were chosen, so its pixels are not compared.)
    const closed = await canvas();
    const moved = await changed(page, closed, shut);
    if (process.env.SHOT_DIR && moved) for (const [k, b] of [['shut', shut], ['closed', closed]]) require('node:fs').writeFileSync(`${process.env.SHOT_DIR}/${preset}-${k}-${width}.png`, b);
    if (name !== 'Base cabinet') assert.equal(moved, 0, `${width} ${name}: closed exactly where they were (pixels that changed)`);
    entry = await more();
    assert.equal((await entry.textContent()).trim(), 'Open', `${width} ${name}: pressed again, they close`);
    assert.deepEqual(errors, [], `${width} ${name}: no page errors`);
    await page.close();
    console.log(`${width}×${height}: ${name}${reduced ? '' : ' (moving)'} opens and closes from More: ok`);
  }
  // An oven alone: nothing opens, Open / close is shown disabled with its reason (D7).
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
  const [, unit, preset, edit] = STILL, { at, read } = await mountKitchen(page, base, { unit, preset, edit }), { w, h } = await read();
  const pt = await at(w * .3, h * .5);
  if (touch) await page.touchscreen.tap(pt.x, pt.y); else await page.mouse.click(pt.x, pt.y);
  await page.waitForTimeout(450);
  const toolbar = page.locator('#editor [data-editor-id="toolbar"]');
  await (touch ? toolbar.locator('[data-action="more"]').tap() : toolbar.locator('[data-action="more"]').click()); await page.waitForTimeout(250);
  // Open / close is on every piece (D7): here it is blocked, saying why.
  const entry = page.locator('#editor .contextual-popover [data-action="open-fronts"]');
  assert.equal(await entry.isDisabled(), true, `${width} ${STILL[0]}: Open / close is disabled in More`);
  assert.equal(await entry.getAttribute('data-blocked'), 'Nothing on it opens', `${width} ${STILL[0]}: and says why`);
  assert.equal(await page.locator('#editor [data-editor-id="open"]').isDisabled(), true, `${width} ${STILL[0]}: Open / close is off`);
  await page.close();
  console.log(`${width}×${height}: ${STILL[0]}: Open / close is disabled, saying why: ok`);
}

module.exports = { openKitchenUnits };
