// Real browser check: doors put where the person wants them, on a piece of two bays of four spaces with no doors, with
// the mouse at 1440×900 and by touch at 375×812. Chosen, the piece shows nothing over its spaces; More › Place doors shows
// "+ Door" on each open space; a tap on one hangs
// a door there and chooses it; its Doors menu joins it with the space above (over the fixed shelf), offers only the joins
// that can be made, separates it again and takes it off. Each change is one undo step.
// Run with Vite on port 5173 (or MOBILE_TEST_URL); in cloud sessions with PLAYWRIGHT=/opt/node-tools/node_modules/playwright.
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright');
const assert = require('node:assert/strict');
const space = { fill: 'empty', front: 'open' };
const column = { axis: 'h', at: 30, a: space, b: { axis: 'h', at: 62, a: space, b: { axis: 'h', at: 94, a: space, b: space } } };
const spec = { specVersion: 1, wardrobes: [{ width: 100, height: 140, depth: 40, layout: { axis: 'v', at: 48.2, a: column, b: column } }] };
(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    for (const [width, height] of [[1440, 900], [375, 812]]) {
      const touch = width < 900, page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
      page.setDefaultTimeout(10000);
      const errors = []; page.on('pageerror', e => errors.push(e.message));
      await page.goto((process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173') + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
      const el = id => page.locator(`[data-editor-id="${id}"]`), app = el('app');
      await el('add-furniture-btn').waitFor(); await page.waitForTimeout(1000);
      const shot = name => page.screenshot({ path: `${process.env.SHOT_DIR || '/tmp'}/door-shaping-${name}-${width}.png` });
      const view = await el('view').boundingBox();
      const tapAt = async (x, y) => { if (touch) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); await page.waitForTimeout(450); };
      /** How many open spaces show "+ Door" (the editor names it for checks while doors are being placed). */
      const chipCount = async () => Number(await app.getAttribute('data-door-chips') ?? 0);
      /** Where the chips are on screen: what differs between the piece with them and without (More › Place doors twice). */
      const placeDoors = async () => {
        await el('toolbar').locator('[data-action="more"]').click(); await page.waitForTimeout(250);
        await page.locator('.contextual-popover [data-action="place-doors"]').click(); await page.waitForTimeout(1000);
      };
      const chipsOnScreen = async () => {
        const on = (await page.screenshot()).toString('base64');
        await placeDoors();
        const off = (await page.screenshot()).toString('base64');
        await placeDoors();
        return page.evaluate(([a, b]) => Promise.all([a, b].map(src => new Promise(done => {
          const img = new Image(); img.onload = () => done(img); img.src = 'data:image/png;base64,' + src;
        }))).then(([withChips, without]) => {
          const read = img => { const g = document.createElement('canvas'); g.width = img.width; g.height = img.height;
            const x = g.getContext('2d'); x.drawImage(img, 0, 0); return x.getImageData(0, 0, g.width, g.height).data; };
          const p = read(withChips), q = read(without), w = withChips.width, h = withChips.height, scale = w / innerWidth, found = [];
          for (let y = Math.round(h * .2); y < h * .85; y += 2) for (let x = 0; x < w; x += 2) {
            const i = (y * w + x) * 4;
            if (Math.abs(p[i] - q[i]) + Math.abs(p[i + 1] - q[i + 1]) + Math.abs(p[i + 2] - q[i + 2]) < 90 || p[i] > 90) continue;
            const near = found.find(f => Math.abs(f.sx / f.n - x) < 70 * scale && Math.abs(f.sy / f.n - y) < 14 * scale);
            if (near) { near.n++; near.sx += x; near.sy += y; } else found.push({ n: 1, sx: x, sy: y });
          }
          return found.filter(f => f.n > 8).map(f => ({ x: f.sx / f.n / scale, y: f.sy / f.n / scale }));
        }), [on, off]);
      };
      const leaf = () => app.getAttribute('data-leaf');
      // Choose the piece: a first tap on it chooses the piece, not what is inside.
      await tapAt(view.x + view.width / 2, view.y + view.height * (touch ? .5 : .45));
      assert.equal(await chipCount(), 0, `${width}: choosing a piece puts no "+ Door" in the way of its spaces`);
      // More › Place doors: a "+ Door" on each open space.
      await placeDoors();
      await shot('placing');
      assert.equal(await chipCount(), 8, `${width}: a "+ Door" on each of the 8 open spaces`);
      const chips = await chipsOnScreen();
      assert.equal(chips.length, 8, `${width}: 8 chips on screen`);
      // The lowest chip on the left: the bottom space of the left bay.
      const left = chips.filter(c => c.x < view.x + view.width / 2).sort((a, b) => b.y - a.y)[0];
      const undo = el('undo2');
      await tapAt(left.x, left.y);
      assert.equal(await leaf(), '0.0.0', `${width}: a tap on "+ Door" hangs a door there and chooses it`);
      assert.ok(await undo.isEnabled(), `${width}: putting a door on is an undo step`);
      assert.equal(await chipCount(), 7, `${width}: that space has its door, the other 7 stay open`);
      assert.equal(await el('toolbar').locator('[data-action="leaf-leaves"]').innerText(), '1 door');
      await shot('door-on');
      // Its Doors menu: join with the space above; nothing below or to its left to join.
      const doorsMenu = async () => { await el('toolbar').locator('[data-action="leaf-leaves"]').click(); await page.waitForTimeout(250); };
      await doorsMenu();
      const offered = await page.locator('.contextual-popover [data-action]').evaluateAll(bs => bs.map(b => b.dataset.action));
      assert.ok(offered.includes('leaf-join-up') && offered.includes('leaf-join-right'), `${width}: joins offered (${offered})`);
      assert.ok(!offered.includes('leaf-join-down') && !offered.includes('leaf-join-left') && !offered.includes('leaf-separate'), `${width}: no join where there is nothing (${offered})`);
      await shot('menu');
      await page.locator('.contextual-popover [data-action="leaf-join-up"]').click(); await page.waitForTimeout(450);
      assert.equal(await leaf(), '0.0.0', `${width}: the joined door stays chosen`);
      await doorsMenu();
      await page.locator('.contextual-popover [data-action="leaf-join-up"]').click(); await page.waitForTimeout(450);
      assert.equal(await chipCount(), 5, `${width}: the door carries on over two fixed shelves: 5 spaces left open`);
      await shot('joined');
      // Separated again, then taken off: the space is open, the piece has no doors.
      await doorsMenu();
      await page.locator('.contextual-popover [data-action="leaf-separate"]').click(); await page.waitForTimeout(450);
      assert.equal(await chipCount(), 5, `${width}: separated, each of its 3 spaces keeps a door`);
      await doorsMenu();
      assert.ok(!(await page.locator('.contextual-popover [data-action="leaf-separate"]').count()), `${width}: one space: nothing to separate`);
      await page.keyboard.press('Escape').catch(() => {}); await page.waitForTimeout(200);
      // The lowest of the separated doors stays chosen: taken off, its space is open again and the piece has no doors.
      await doorsMenu();
      await page.locator('.contextual-popover [data-action="leaves-0"]').click(); await page.waitForTimeout(450);
      assert.equal(await leaf(), null, `${width}: a door taken off lets go`);
      assert.equal(await chipCount(), 6, `${width}: its space is open again`);
      await shot('taken-off');
      assert.deepEqual(errors, [], `${width}: no page errors`);
      await page.close();
      console.log(`Door shaping ${width}×${height} passed`);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
