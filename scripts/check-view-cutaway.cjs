// Real browser check: the view is cut open towards the camera, and a selected piece's turn handle is at the piece.
//   1. A U-shaped kitchen. A wall unit is selected and the view turned to look in from behind the hob wall: that wall is
//      lowered, the wall units and the hood hung on it step aside (a dashed outline keeps their place), its base units and
//      the hob stay, and the selected unit's ↻ handle is right by the unit, not on the floor far under it. Turned back to
//      look from in front, everything is shown again.
//   2. Two rooms side by side with a dividing wall that faces the left room. Looking across the left room at the right
//      one, the dividing wall lowers; aimed at the left room it stands.
//   Desktop with the mouse at 1440×900 and a phone at 375×812 (CUTAWAY_WIDTH=375 or 1440 runs one). Screenshots go to
//   SHOTS (default: the system temp folder's view-cutaway). Run with Vite running (MOBILE_TEST_URL, default port 5173).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const shots = process.env.SHOTS || path.join(require('node:os').tmpdir(), 'view-cutaway');

const kitchen = { specVersion: 1, room: { width: 400, depth: 320, openings: [{ wall: 1, kind: 'window', from: 150, width: 100 }, { wall: 3, kind: 'door' }] },
  sets: [{ set: 'kitchen-u', against: 1, from: 0, lengths: [400, 180, 120] }] };
const corners = [['a', -300, 0], ['b', 0, 0], ['c', 300, 0], ['d', 300, 300], ['e', 0, 300], ['f', -300, 300]];
const walls = [['a1', 'a', 'b'], ['b1', 'b', 'c'], ['b2', 'c', 'd'], ['b3', 'd', 'e'], ['a3', 'e', 'f'], ['a4', 'f', 'a'], ['divider', 'b', 'e']];
const flat = { template: 'custom', openings: [], corners: corners.map(([id, x, z]) => ({ id, x, z })), walls: walls.map(([id, a, b]) => ({ id, a, b, thickness: 12, height: 260 })) };

/** Notes the view's camera, the point it looks at and the scene, as the editor draws them. */
const watch = page => page.evaluate(async () => {
  const T = await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name), f = window.cutawayCheck = { T };
  const look = T.Object3D.prototype.lookAt, update = T.Object3D.prototype.updateMatrixWorld;
  T.Object3D.prototype.lookAt = function (x, y, z) { if (this.isPerspectiveCamera && x?.isVector3) { f.cam = this; f.target = x; } return look.call(this, x, y, z); };
  T.Object3D.prototype.updateMatrixWorld = function (force) { if (this.isScene && this.getObjectByName('studio')) f.scene = this; return update.call(this, force); };
});
const view = page => page.evaluate(() => { const { cam, target } = window.cutawayCheck; return { x: cam.position.x, y: cam.position.y, z: cam.position.z, tx: target.x, tz: target.z }; });
/** How far each wall stands: 1 at full height. */
const lifts = page => page.evaluate(() => {
  const out = {};
  window.cutawayCheck.scene.getObjectByName('studio').traverse(o => {
   // Of everything drawn for a wall, its solid is what lowers: the lowest counts.
   for (let q = o; o.userData.studioWall && q; q = q.parent) out[o.userData.studioWall] = Math.min(out[o.userData.studioWall] ?? 1, Math.round(q.scale.y * 100) / 100);
  });
  return out;
});

(async () => {
 fs.mkdirSync(shots, { recursive: true });
 const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
 try {
  for (const width of [1440, 375].filter(w => !process.env.CUTAWAY_WIDTH || w === Number(process.env.CUTAWAY_WIDTH))) {
   const page = await browser.newPage({ viewport: { width, height: width < 900 ? 812 : 900 }, reducedMotion: 'reduce' });
   page.setDefaultTimeout(15000);
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
   const canvas = () => page.locator('[data-editor-id="c"]').boundingBox();
   const drag = async (dx, dy, button = 'left') => {
    const box = await canvas(), x = box.x + 30, y = box.y + box.height * .8;
    await page.mouse.move(x, y); await page.mouse.down({ button });
    for (let i = 1; i <= 10; i++) await page.mouse.move(x + dx * i / 10, y + dy * i / 10);
    await page.mouse.up({ button }); await page.waitForTimeout(250);
   };
   const project = async p => {
    const box = await canvas(), v = await page.evaluate(p => { const { T, cam } = window.cutawayCheck; cam.updateMatrixWorld(); const v = new T.Vector3(p.x, p.y, p.z).project(cam); return { x: v.x, y: v.y }; }, p);
    return { x: box.x + (v.x * .5 + .5) * box.width, y: box.y + (-v.y * .5 + .5) * box.height };
   };

   // 1. The kitchen.
   await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(kitchen)));
   await page.waitForFunction(() => window.furnidraw?.describe?.()?.wardrobes?.length > 0);
   await watch(page);
   await page.waitForFunction(() => !!window.cutawayCheck.cam && !!window.cutawayCheck.scene);
   const pieces = await page.evaluate(() => window.furnidraw.describe().wardrobes.map(w => ({ id: w.wardrobe, kind: w.kind, wall: w.against, height: w.height })));
   const hung = wall => pieces.filter(p => p.wall === wall && p.kind === 'kitchen:upper').map(p => p.id);
   const hobWall = 4, hobUnits = hung(hobWall), standing = pieces.filter(p => p.wall === hobWall && p.kind !== 'kitchen:upper').map(p => p.id);
   assert.ok(hobUnits.length >= 2 && standing.length >= 2, 'the hob wall has wall units and base units');
   // The wall unit on the wall opposite the hob wall is selected from above, where nothing covers it.
   const target = pieces.find(p => p.wall === 2 && p.kind === 'kitchen:upper');
   const box0 = await canvas(); await page.mouse.move(box0.x + box0.width / 2, box0.y + box0.height / 2);
   for (let i = 0; i < 8; i++) { await page.mouse.wheel(0, 200); await page.waitForTimeout(120); }
   await drag(0, 110);
   const place = await page.evaluate(id => {
    const w = window.furnidraw.describe().wardrobes.find(x => x.wardrobe === id), room = window.furnidraw.describe().room.walls;
    // Wall 2 is the right wall of a room laid out as the built-in rooms are: its face at x = width / 2, running towards the front.
    return { x: room[0].length / 2 - w.depth / 2, z: w.from + w.width / 2, width: w.width, depth: w.depth, height: w.height };
   }, target.id);
   const hangsAt = 142, body = { x: place.x, y: hangsAt, z: place.z };
   const top = await project({ x: body.x, y: hangsAt + place.height, z: body.z });
   await page.mouse.click(top.x, top.y); await page.waitForTimeout(700);
   await page.locator('.ground-rotate').first().waitFor();
   const hiddenIds = async () => (await page.locator('[data-editor-id="view"]').getAttribute('data-hidden-wardrobes') || '').split(' ').filter(Boolean).map(Number);
   const aside = async () => (await hiddenIds()).filter(id => hobUnits.includes(id));
   assert.deepEqual(await aside(), [], 'from in front nothing on the hob wall steps aside');
   // Turned to look in from behind the hob wall (the left wall).
   await drag(0, -60);
   for (let i = 0; i < 12 && (await view(page)).x > -300; i++) await drag(60, 0);
   await page.waitForTimeout(600);
   assert.ok((await view(page)).x < -300, 'the camera is behind the hob wall');
   await page.screenshot({ path: path.join(shots, `kitchen-${width}.png`) });
   const gone = await hiddenIds();
   assert.deepEqual(await aside(), hobUnits, 'what hangs on the lowered wall steps aside');
   assert.deepEqual(gone.filter(id => standing.includes(id)), [], 'its base units and the hob stay');
   assert.equal(await page.evaluate(() => window.cutawayCheck.scene.getObjectByName('stepped-aside').children.length), gone.length, 'each leaves its outline');
   // The handle is at the unit: within its own size of the unit as drawn, not on the floor under it.
   const cornersOf = [-1, 1].flatMap(sx => [0, 1].flatMap(sy => [-1, 1].map(sz => ({ x: body.x + sx * place.depth / 2, y: hangsAt + sy * place.height, z: body.z + sz * place.width / 2 }))));
   const drawn = await Promise.all(cornersOf.map(project)), xs = drawn.map(p => p.x), ys = drawn.map(p => p.y);
   const handle = await page.locator('.ground-rotate').first().boundingBox(), hx = handle.x + handle.width / 2, hy = handle.y + handle.height / 2;
   const away = Math.hypot(Math.max(Math.min(...xs) - hx, 0, hx - Math.max(...xs)), Math.max(Math.min(...ys) - hy, 0, hy - Math.max(...ys)));
   const floor = await project({ x: body.x, y: 0, z: body.z });
   assert.ok(away <= Math.max(handle.width, 30), `the turn handle is ${away.toFixed(0)} px from the unit (its own width: ${handle.width})`);
   assert.ok(floor.y - Math.max(...ys) > handle.height * 1.5 || hy < floor.y, 'and not down on the floor under it');
   // Handles are one size, drawn smaller while the room is drawn small, over a touch area that stays a finger wide.
   const sizes = () => page.locator('.ground-rotate:visible,.array-grip:visible').evaluateAll(els => els.map(e => e.getBoundingClientRect().width));
   const small = await sizes();
   assert.ok(small.length >= 2, 'the turn handle and a pull grip are shown');
   assert.ok(Math.max(...small) - Math.min(...small) <= 3, `the turn handle and the pull grips are one size: ${small.map(n => n.toFixed(1))}`);
   const touched = await page.locator('.ground-rotate').first().evaluate(e => { const b = e.getBoundingClientRect(); return [[20, 0], [-20, 0], [0, 20], [0, -20]].some(([dx, dy]) => e.getRootNode().elementFromPoint(b.left + b.width / 2 + dx, b.top + b.height / 2 + dy)?.closest('.ground-rotate')); });
   assert.ok(touched, 'a touch 20 px from the handle\'s middle, beside what lies over it, still takes it');
   for (let i = 0; i < 14 && (await sizes())[0] < 30; i++) { await page.mouse.move(hx, hy - 40); await page.mouse.wheel(0, -240); await page.waitForTimeout(160); }
   const near = await sizes();
   assert.ok(Math.abs(near[0] - 30) < .5, `close to, the handle is its drawn size: ${near[0]}`);
   if (Math.max(...small) < 29) assert.ok(near[0] > small[0] + 3, 'and it was drawn smaller with the room');
   else assert.ok(width > 1000, 'only a wide screen draws the room large enough for full-size handles');
   await page.screenshot({ path: path.join(shots, `kitchen-near-${width}.png`) });
   for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 240); await page.waitForTimeout(100); }
   // Back in front: everything is shown again.
   for (let i = 0; i < 12 && (await view(page)).x < -40; i++) await drag(-60, 0);
   await page.waitForTimeout(600);
   assert.deepEqual(await aside(), [], 'turned back, they are shown again');
   // Walked all the way round, at three heights: the chosen unit never steps aside, its handle stays at it, nothing comes and goes while the camera is still.
   for (const tilt of [0, -170, 340]) {
    if (tilt) await drag(0, tilt);
    const sides = new Set();
    for (let stop = 0; stop < 12; stop++) {
     await page.waitForTimeout(450);
     const at = await view(page), hiddenNow = await hiddenIds(), where = `${stop * 30}° round, camera at ${Math.round(at.y)} cm`;
     assert.ok(!hiddenNow.includes(target.id), `${where}: the chosen unit stepped aside`);
     const spots = await Promise.all(cornersOf.map(project)), px = spots.map(q => q.x), py = spots.map(q => q.y);
     const turn = await page.locator('.ground-rotate:visible').first().boundingBox();
     assert.ok(turn, `${where}: the turn handle is shown`);
     const tx = turn.x + turn.width / 2, ty = turn.y + turn.height / 2;
     const off = Math.hypot(Math.max(Math.min(...px) - tx, 0, tx - Math.max(...px)), Math.max(Math.min(...py) - ty, 0, ty - Math.max(...py)));
     assert.ok(off <= 30, `${where}: the turn handle is ${off.toFixed(0)} px from the unit`);
     await page.waitForTimeout(500);
     assert.deepEqual(await hiddenIds(), hiddenNow, `${where}: what steps aside holds while the camera is still`);
     sides.add(hiddenNow.join(' '));
     await drag(62, 0);
    }
    assert.ok(sides.size >= 3, 'what steps aside follows the side the camera is on');
   }
   await drag(0, -170);

   // 2. Two rooms.
   await fixtureRoute(page, base, base + '/view-cutaway-fixture',
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
   await page.goto(base + '/view-cutaway-fixture');
   await page.evaluate(async studio => {
    const { mountEditor } = await import('/src/presentation/editor/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
    const T = await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name), f = window.cutawayCheck = { T };
    const look = T.Object3D.prototype.lookAt, update = T.Object3D.prototype.updateMatrixWorld;
    T.Object3D.prototype.lookAt = function (x, y, z) { if (this.isPerspectiveCamera && x?.isVector3) { f.cam = this; f.target = x; } return look.call(this, x, y, z); };
    T.Object3D.prototype.updateMatrixWorld = function (force) { if (this.isScene && this.getObjectByName('studio')) f.scene = this; return update.call(this, force); };
    mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio } });
   }, flat);
   await page.waitForFunction(() => !!window.cutawayCheck.cam && !!window.cutawayCheck.scene);
   await page.waitForTimeout(600);
   // From the left, looking down a little; then the view is panned (right button) until it is aimed at each room.
   await drag(0, 60);
   for (let i = 0; i < 12 && !((await view(page)).x < -300 && Math.abs((await view(page)).z - 150) < 500); i++) await drag(60, 0);
   const aimAt = async x => {
    for (let i = 0; i < 30 && Math.abs((await view(page)).tx - x) > 50; i++) {
     const before = await view(page);
     await drag(0, 40, 'right');
     const after = await view(page), gain = after.tx - before.tx;
     // Whichever way the pan runs on screen, keep going the way that brings the aim closer.
     if (Math.abs(after.tx - x) > Math.abs(before.tx - x)) await drag(0, -80, 'right');
     if (Math.abs(gain) < 1) await drag(40, 0, 'right');
    }
    await page.waitForTimeout(500);
    return view(page);
   };
   const right = await aimAt(150);
   assert.ok(right.tx > 60 && right.x < -300, `aimed at the right room from the left (${JSON.stringify(right)})`);
   let up = await lifts(page);
   if (process.env.DEBUG_CUTAWAY) console.log(JSON.stringify({ right, up, errors }));
   await page.screenshot({ path: path.join(shots, `rooms-right-${width}.png`) });
   assert.ok(up.divider < .5 && up.a4 < .5, `the dividing wall and the outer wall are lowered (${JSON.stringify(up)})`);
   assert.equal(up.b2, 1, 'the far wall of the room in view stands');
   const left = await aimAt(-150);
   assert.ok(left.tx < -60, `aimed at the left room (${JSON.stringify(left)})`);
   up = await lifts(page);
   await page.screenshot({ path: path.join(shots, `rooms-left-${width}.png`) });
   assert.equal(up.divider, 1, 'aimed at the left room, the dividing wall stands behind it');
   assert.deepEqual(errors, [], 'no page errors');
   await page.close();
   console.log(`view cutaway ok at ${width}px`);
  }
 } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exit(1); });
