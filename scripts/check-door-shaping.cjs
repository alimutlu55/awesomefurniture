// Real browser check: doors put where the person wants them (door-mode.ts), on a piece of two bays of four spaces with
// no doors, with the mouse at 1440×900 and by touch at 375×812. Doors & handles offers the layouts (one tap hangs them)
// and Draw doors on the piece, which shows a bar of layouts and outlines the open spaces; a layout card hangs its doors; Undo takes them back; a drag over two spaces makes one door,
// a tap on an open space puts a door on it and a tap on a door takes it off; a drag over both bays makes one door of two
// leaves over the doors it crosses; Done ends it. A door's own menu offers Separate doors and Take door off.
// Then kitchen units (mounted on a fixture page, kitchen-fixture.cjs): a base and a tall unit with a fixed shelf take 1 per space
// (two doors) and a drag over its two stacked spaces makes one door; a wall unit's door is tapped off, its Shelves stay,
// and tapped back on.
// Run with Vite on port 5173 (or MOBILE_TEST_URL); in cloud sessions with PLAYWRIGHT=/opt/node-tools/node_modules/playwright.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const { mountKitchen } = require('./lib/kitchen-fixture.cjs');
const space = { fill: 'empty', front: 'open' };
const column = { axis: 'h', at: 30, a: space, b: { axis: 'h', at: 62, a: space, b: { axis: 'h', at: 94, a: space, b: space } } };
const spec = { specVersion: 1, wardrobes: [{ width: 100, height: 140, depth: 40, layout: { axis: 'v', at: 48.2, a: column, b: column } }] };
/** Kitchen units hang doors as a wardrobe does: laid out, drawn over stacked spaces, taken off and put back. */
async function kitchenDoors(browser, width, height, touch) {
  const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
  for (const unit of ['base', 'tall', 'upper']) {
    const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
    page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
    // The base and the tall unit empty with a fixed shelf across: two spaces, one over the other.
    const shelfAt = { base: 36, tall: 100 }[unit];
    const edit = shelfAt ? `design.secs = design.secs.map(() => []); design.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: design.w - 3.6, y: ${shelfAt} }];` : '';
    const { at, read } = await mountKitchen(page, base, { unit, edit });
    const el = id => page.locator(`#editor [data-editor-id="${id}"]`), settle = () => page.waitForTimeout(450);
    const cdp = touch ? await page.context().newCDPSession(page) : null;
    const tap = async p => { if (touch) await page.touchscreen.tap(p.x, p.y); else await page.mouse.click(p.x, p.y); await settle(); };
    const drag = async (a, b) => {
      const steps = 8, step = i => ({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps });
      if (touch) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
        for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [step(i)] }); await page.waitForTimeout(30); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else {
        await page.mouse.move(a.x, a.y); await page.mouse.down();
        for (let i = 1; i <= steps; i++) { await page.mouse.move(step(i).x, step(i).y); await page.waitForTimeout(30); }
        await page.mouse.up();
      }
      await settle();
    };
    const middle = r => at((r.x0 + r.x1) / 2 - (r.x1 - r.x0) * .2, (r.y0 + r.y1) / 2);
    const before = await read();
    // Choose the unit, then More › Doors & handles.
    await tap(await at(before.w - .5, before.h * .3));
    await el('toolbar').locator('[data-action="more"]').click(); await page.waitForTimeout(250);
    await page.locator('#editor .contextual-popover [data-action="handles"]').click(); await page.waitForTimeout(800);
    if (shelfAt) {
      assert.equal(before.spaces.length, 2, `${width} kitchen ${unit}: two spaces over its fixed shelf`);
      await page.locator('#editor .dm-panel [data-door-layout="none"]').click(); await settle();
      assert.equal((await read()).leaves.length, 0, `${width} kitchen ${unit}: No doors takes them off`);
      // 1 per space: on two stacked spaces it is the same as Top & bottom, so the panel shows that card for it.
      const cards = await page.locator('#editor .dm-panel [data-door-layout]').evaluateAll(bs => bs.map(b => [b.dataset.doorLayout, b.querySelectorAll('.dm-door').length]));
      const each = cards.find(([, n]) => n === 2);
      assert.ok(each, `${width} kitchen ${unit}: a layout with a door on each space (${JSON.stringify(cards)})`);
      await page.locator(`#editor .dm-panel [data-door-layout="${each[0]}"]`).click(); await settle();
      assert.equal((await read()).leaves.length, 2, `${width} kitchen ${unit}: a door on each space`);
      // Draw doors over the two stacked spaces: one door.
      await page.locator('#editor .dm-panel [data-door-draw]').click(); await page.waitForTimeout(1000);
      const [low, high] = before.spaces;
      await drag(await middle(low), await middle(high));
      const one = (await read()).leaves;
      assert.equal(one.length, 1, `${width} kitchen ${unit}: a drag over both spaces makes one door`);
      assert.ok(one[0].y0 <= low.y0 + .01 && one[0].y1 >= high.y1 - .01, `${width} kitchen ${unit}: over both spaces`);
    } else {
      // A wall unit's door tapped off while drawing: its Shelves stay; tapped again, it is back.
      await page.locator('#editor .dm-panel [data-door-draw]').click(); await page.waitForTimeout(1000);
      await tap(await middle(before.leaves[0]));
      const off = await read();
      assert.equal(off.leaves.length, 0, `${width} kitchen wall unit: the door is off`);
      assert.deepEqual(off.items, ['cupboard'], `${width} kitchen wall unit: its Shelves stay`);
      await tap(await middle(before.spaces[0]));
      assert.deepEqual((await read()).leaves, before.leaves, `${width} kitchen wall unit: the door is back where it was`);
    }
    if (await page.locator('#editor [data-door-done]').isVisible()) { await page.locator('#editor [data-door-done]').click(); await settle(); }
    assert.deepEqual(errors, [], `${width} kitchen ${unit}: no page errors`);
    await page.close();
    console.log(`${width}×${height}: kitchen ${shelfAt ? `${unit} unit: 1 per space, one door drawn over two spaces` : 'wall unit: door off, Shelves stay, door on'}: ok`);
  }
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]].filter(([w]) => !process.env.ONLY || String(w) === process.env.ONLY)) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
      const el = id => page.locator(`[data-editor-id="${id}"]`), app = el('app');
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(1000);
      const shot = name => page.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/door-shaping-${name}-${width}.png` });
      const view = await el('view').boundingBox(), cdp = touch ? await page.context().newCDPSession(page) : null;
      const settle = () => page.waitForTimeout(450);
      const tapAt = async (x, y) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await settle(); };
      /** A drag on the canvas from one point to another, by finger or mouse; `hold` leaves it pressed at the end. */
      const drag = async (a, b, hold = false) => {
        const steps = 8, at = i => ({ x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps });
        if (touch) {
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] });
          for (let i = 1; i <= steps; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [at(i)] }); await page.waitForTimeout(30); }
          if (!hold) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        } else {
          await page.mouse.move(a.x, a.y); await page.mouse.down();
          for (let i = 1; i <= steps; i++) { await page.mouse.move(at(i).x, at(i).y); await page.waitForTimeout(30); }
          if (!hold) await page.mouse.up();
        }
        await settle();
      };
      const release = async () => { if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); else await page.mouse.up(); await settle(); };
      const openSpaces = async () => Number(await el('view').getAttribute('data-door-spaces') ?? -1);
      const pressed = () => page.locator('.door-bar [aria-pressed="true"]').getAttribute('data-door-layout');
      const bar = page.locator('.door-bar');
      /** More › Doors & handles: the layouts are there, over Draw doors on the piece. */
      const doorsPanel = async () => {
        await el('toolbar').locator('[data-action="more"]').click(); await page.waitForTimeout(250);
        const more = await page.locator('.contextual-popover [data-action]').evaluateAll(bs => bs.map(b => b.dataset.action));
        assert.ok(!more.includes('place-doors'), `${width}: doors are placed in Doors & handles, not from More (${more})`);
        await page.locator('.contextual-popover [data-action="handles"]').click(); await page.waitForTimeout(800);
      };
      const arrange = async () => {
        await doorsPanel();
        await page.locator('.dm-panel [data-door-draw]').click(); await page.waitForTimeout(1000);
      };
      // Choose the piece: a first tap on it chooses the piece, not what is inside.
      await tapAt(view.x + view.width / 2, view.y + view.height * (touch ? .5 : .45));
      // Doors & handles: a layout in one tap, from the panel.
      await doorsPanel();
      const panelCards = page.locator('.dm-panel [data-door-layout]');
      assert.deepEqual(await panelCards.evaluateAll(b => b.map(x => x.dataset.doorLayout)), ['none', 'bay', 'split', 'lower', 'space'], `${width}: layouts in Doors & handles`);
      await page.locator('.dm-panel [data-door-layout="split"]').click(); await settle();
      assert.equal(await page.locator('.dm-panel [aria-pressed="true"]').getAttribute('data-door-layout'), 'split', `${width}: Top & bottom hung from the panel`);
      await shot('panel');
      await page.locator('.dm-panel [data-door-layout="none"]').click(); await settle();
      assert.equal(await page.locator('.dm-panel [aria-pressed="true"]').getAttribute('data-door-layout'), 'none');
      // Draw doors on the piece: the panel steps aside and the bar comes.
      await page.locator('.dm-panel [data-door-draw]').click(); await page.waitForTimeout(1000);
      assert.ok(await bar.isVisible(), `${width}: Draw doors on the piece shows the doors bar`);
      assert.ok(!(await el('toolbar').isVisible()), `${width}: the bar takes the toolbar's place`);
      assert.equal(await openSpaces(), 8, `${width}: all 8 spaces open`);
      assert.deepEqual(await page.locator('.door-bar [data-door-layout]').evaluateAll(b => b.map(x => x.dataset.doorLayout)), ['none', 'bay', 'split', 'lower', 'space']);
      assert.equal(await pressed(), 'none');
      const cards = await page.locator('.door-bar [data-door-layout]').evaluateAll(b => b.map(x => { const r = x.getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; }));
      assert.ok(cards.every(Boolean), `${width}: every layout card fits on screen`);
      await shot('arrange');
      // Where the spaces are: what differs between no doors and a door on every space (1 per space, then Undo).
      const on = (await page.screenshot()).toString('base64');
      await page.locator('.door-bar [data-door-layout="space"]').click(); await settle();
      assert.equal(await openSpaces(), 0, `${width}: 1 per space: a door on every space`);
      const off = (await page.screenshot()).toString('base64');
      if (process.env.DEBUG) await shot('all-doors');
      await page.locator('[data-door-undo]').click(); await settle();
      assert.equal(await openSpaces(), 8, `${width}: Undo takes them off again`);
      const barTop = (await bar.boundingBox()).y;
      const box = await page.evaluate(([a, b, limit]) => Promise.all([a, b].map(src => new Promise(done => {
        const img = new Image(); img.onload = () => done(img); img.src = 'data:image/png;base64,' + src;
      }))).then(([p, q]) => {
        const read = img => { const g = document.createElement('canvas'); g.width = img.width; g.height = img.height;
          const x = g.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, g.width, g.height).data; };
        // Doors change the light round the piece a little; the piece itself changes a lot. Rows and columns where most
        // pixels changed are the piece's. The top 130 px are left out: a toast may come and go there.
        const P = read(p), Q = read(q), w = p.width, scale = w / innerWidth, top = Math.round(130 * scale), bottom = Math.min(p.height, Math.round((limit - 4) * scale));
        const rows = new Array(p.height).fill(0), cols = new Array(w).fill(0);
        for (let y = top; y < bottom; y++) for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4;
          if (Math.abs(P[i] - Q[i]) + Math.abs(P[i + 1] - Q[i + 1]) + Math.abs(P[i + 2] - Q[i + 2]) < 40) continue;
          rows[y]++; cols[x]++;
        }
        const span = (counts, size) => { const max = Math.max(...counts), keep = counts.map((n, i) => n > max * .35 ? i : -1).filter(i => i >= 0);
          return [Math.min(...keep) / scale, Math.max(...keep) / scale]; };
        const [x0, x1] = span(cols), [y0, y1] = span(rows), found = { x0, x1, y0, y1 };
        return found;
      }), [on, off, barTop]);
      if (process.env.DEBUG) console.log(width, JSON.stringify(box), barTop);
      assert.ok(box.x1 - box.x0 > 100 && box.y1 - box.y0 > 100, `${width}: the outlines are on screen (${JSON.stringify(box)})`);
      /** The middle of a space on screen: bay 0 or 1, row 0 (bottom) to 3. */
      const cell = (bay, row) => ({ x: box.x0 + (box.x1 - box.x0) * (bay * 2 + 1) / 4, y: box.y1 - (box.y1 - box.y0) * (row * 2 + 1) / 8 });
      // One tap on a layout card.
      await page.locator('.door-bar [data-door-layout="bay"]').click(); await settle();
      assert.equal(await openSpaces(), 0, `${width}: 1 per bay: no space left open`);
      assert.equal(await pressed(), 'bay');
      await shot('per-bay');
      await page.locator('[data-door-undo]').click(); await settle();
      assert.equal(await openSpaces(), 8, `${width}: Undo takes the layout back`);
      assert.equal(await pressed(), 'none');
      // A drag over two spaces: one door.
      await drag(cell(0, 0), cell(0, 1), true);
      await shot('dragging');
      await release();
      assert.equal(await openSpaces(), 6, `${width}: a drag over two spaces hangs one door over both`);
      // A tap on an open space puts a door on it; a tap on a door takes it off.
      await tapAt(cell(1, 3).x, cell(1, 3).y);
      assert.equal(await openSpaces(), 5, `${width}: a tap on an open space puts a door on it`);
      await tapAt(cell(0, 1).x, cell(0, 1).y);
      assert.equal(await openSpaces(), 7, `${width}: a tap on the two-space door takes it off`);
      // A drag over both bays, over the door it crosses: one door of two leaves over four spaces.
      await drag(cell(0, 2), cell(1, 3));
      assert.equal(await openSpaces(), 4, `${width}: one door over the four top spaces`);
      const described = await page.evaluate(() => JSON.stringify(window.furnidraw?.describe?.() ?? null));
      await shot('top-door');
      // Done; a tap on the door chooses it, and its menu offers Draw doors and Take door off.
      await page.locator('[data-door-done]').click(); await page.waitForTimeout(1200);
      assert.ok(!(await bar.isVisible()) && await el('toolbar').isVisible(), `${width}: Done gives the toolbar back`);
      // The view is the editor's own again: the top door is the first wood down the left bay's middle.
      const left = view.x + view.width / 2 - (box.x1 - box.x0) / 4, png = (await page.screenshot()).toString('base64');
      const doorTop = await page.evaluate(([src, x]) => new Promise(done => { const img = new Image(); img.onload = () => done(img); img.src = 'data:image/png;base64,' + src; })
        .then(img => { const g = document.createElement('canvas'); g.width = img.width; g.height = img.height; const c = g.getContext('2d'); c.drawImage(img, 0, 0);
          const scale = img.width / innerWidth, d = c.getImageData(Math.round(x * scale), 0, 1, img.height).data;
          for (let y = Math.round(90 * scale); y < img.height * .7; y++) { const [r, gr, b] = [d[y * 4], d[y * 4 + 1], d[y * 4 + 2]]; if (r > 150 && r - b > 55 && gr > 100) return y / scale; }
          return null; }), [png, left]);
      assert.ok(doorTop, `${width}: the top door is on screen`);
      await tapAt(left, doorTop + 25);
      await shot('door-chosen');
      assert.match(await app.getAttribute('data-leaf') ?? '', /^0\.2\.\d$/, `${width}: a tap on the top door chooses a leaf of it`);
      await el('toolbar').locator('[data-action="leaf-leaves"]').click(); await page.waitForTimeout(250);
      const offered = await page.locator('.contextual-popover [data-action]').evaluateAll(bs => bs.map(b => b.dataset.action));
      // Draw doors lives in the piece's Doors & handles (contextual-actions.js leafCountActions), not in a door's menu.
      assert.ok(offered.includes('leaves-0') && offered.includes('leaf-separate') && !offered.includes('place-doors'), `${width}: ${offered}`);
      assert.ok(!offered.some(k => k.startsWith('leaf-join-')), `${width}: no join list`);
      await shot('door-menu');
      assert.deepEqual(errors, [], `${width}: no page errors`);
      console.log(`${width}×${height}: arrange, layouts, undo, drag, tap on and off, drag over a door, door menu: ok`, described.length);
      await kitchenDoors(browser, width, height, touch);
      await page.close();
    }
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exit(1); });
