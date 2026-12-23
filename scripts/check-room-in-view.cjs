// Real browser check: in a flat of several rooms, Add furniture puts the new piece in the room the camera is focused on.
//   A flat as a person drew it: a hall across the top, a bedroom below on the left, two small rooms on the right. The
//   view is pointed at each room (tilted down, then panned with the right button) and a wardrobe is added from Add
//   furniture: it stands on that room's floor, against one of that room's walls (or on its open floor where no wall has
//   room for it), never in the room beyond a lowered dividing wall. Desktop with the mouse at 1440×900 and a phone by touch at 375×812 (ROOM_WIDTH=375 or 1440 runs one).
//   Screenshots go to SHOTS (default: the system temp folder's room-in-view). Run with Vite running.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const shots = process.env.SHOTS || path.join(require('node:os').tmpdir(), 'room-in-view');

const corners = [['a', -314, -503], ['b', 314, -503], ['c', 314, 300], ['d', 314, 503], ['e', 142, 503], ['f', 2, 503], ['g', -314, 503],
  ['h', -314, -70], ['i', 2, -70], ['j', 2, 300], ['k', 142, 300], ['l', 142, 117], ['m', 218, 117], ['n', 218, 300]];
const walls = [['w1', 'a', 'b', 24], ['w2', 'b', 'c', 24], ['w3', 'c', 'd', 24], ['w4', 'd', 'e', 24], ['w5', 'e', 'f', 24], ['w6', 'f', 'g', 24],
  ['w7', 'g', 'h', 22], ['w8', 'h', 'a', 22], ['w9', 'i', 'h', 22], ['w10', 'i', 'j', 20], ['w11', 'j', 'f', 20], ['w12', 'j', 'k', 12],
  ['w13', 'k', 'n', 12], ['w14', 'n', 'c', 12], ['w15', 'k', 'l', 12], ['w16', 'l', 'm', 10], ['w17', 'e', 'k', 12]];
const flat = { template: 'custom', openings: [], corners: corners.map(([id, x, z]) => ({ id, x, z })),
  walls: walls.map(([id, a, b, thickness]) => ({ id, a, b, thickness, height: 260 })) };
// A point on each room's floor, where the view is pointed.
const rooms = { hall: { x: -100, z: -300 }, bedroom: { x: -156, z: 216 }, small: { x: 72, z: 400 }, corner: { x: 260, z: 400 } };

(async () => {
 fs.mkdirSync(shots, { recursive: true });
 const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
 try {
  for (const width of [1440, 375].filter(w => !process.env.ROOM_WIDTH || w === Number(process.env.ROOM_WIDTH))) {
   const touch = width < 900, page = await browser.newPage({ viewport: { width, height: touch ? 812 : 900 }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
   page.setDefaultTimeout(10000);
   const errors = []; page.on('pageerror', e => errors.push(e.message));
   await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, contentType: 'application/json', body: '{}' }));
   await fixtureRoute(page, base, base + '/room-in-view-fixture',
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
   await page.goto(base + '/room-in-view-fixture');
   for (const [name, focus] of Object.entries(rooms)) {
    await page.evaluate(async studio => {
     const f = window.roomFixture ??= {};
     f.editor?.dispose?.(); document.querySelector('#editor').replaceChildren();
     const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
     f.THREE ??= await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name);
     // The view's orbit target: the live vector the camera looks at each frame, the one a pan moves.
     if (!f.lookPatched) {
      const look = f.THREE.Object3D.prototype.lookAt;
      f.THREE.Object3D.prototype.lookAt = function (x, y, z) { if (this.isPerspectiveCamera && x?.isVector3) f.target = x; return look.call(this, x, y, z); };
      f.lookPatched = true;
     }
     f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio } });
    }, flat);
    await page.waitForFunction(() => !!window.roomFixture.target);
    await page.waitForTimeout(600);
    // Pointed at the room as a person does it: the view tilted to look down on the flat (a drag), then panned with the
    // right button until the point it looks at is on that room's floor.
    const box = await page.locator('[data-editor-id="c"]').boundingBox(), cx = box.x + box.width / 2, cy = box.y + box.height * .45;
    const drag = async (dx, dy, button) => {
     await page.mouse.move(cx, cy); await page.mouse.down({ button });
     for (let i = 1; i <= 8; i++) await page.mouse.move(cx + dx * i / 8, cy + dy * i / 8);
     await page.mouse.up({ button }); await page.waitForTimeout(150);
    };
    const target = () => page.evaluate(() => { const t = window.roomFixture.target; return { x: t.x, z: t.z }; });
    await drag(0, box.height * .3, 'left');
    for (let step = 0; step < 6; step++) {
     const at = await target(), miss = { x: focus.x - at.x, z: focus.z - at.z };
     if (Math.hypot(miss.x, miss.z) < 25) break;
     // How the target answers a sideways and an upward drag, then the drag that closes the gap (solved, as a 2×2).
     await drag(40, 0, 'right'); const a = await target(); await drag(0, 40, 'right'); const b = await target();
     const ax = (a.x - at.x) / 40, az = (a.z - at.z) / 40, bx = (b.x - a.x) / 40, bz = (b.z - a.z) / 40, det = ax * bz - bx * az;
     const rest = { x: focus.x - b.x, z: focus.z - b.z };
     await drag((rest.x * bz - bx * rest.z) / det, (ax * rest.z - az * rest.x) / det, 'right');
    }
    const aimed = await target();
    assert.ok(Math.hypot(aimed.x - focus.x, aimed.z - focus.z) < 40, `${width} ${name}: the view could not be panned to it (at ${aimed.x}, ${aimed.z})`);
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(shots, `${width}-${name}-before.png`) });
    const app = page.locator('[data-editor-id="app"]');
    await app.locator('button', { hasText: 'Add furniture' }).first().click();
    const panel = app.locator('[data-add-context="furniture"]');
    await panel.getByText('Wardrobes', { exact: true }).first().click();
    await panel.locator('.fc-product:visible').first().click();
    await page.waitForFunction(() => window.roomFixture.editor.scene().wardrobes.length === 1);
    await page.waitForTimeout(500);
    const placed = await page.evaluate(async ([p]) => {
     const { roomAround, insideFloor } = await import('/src/room/domain/room-polygons.ts');
     const { standsAgainst } = await import('/src/room/domain/studio/studio-placement.ts');
     const scene = window.roomFixture.editor.scene(), c = scene.wardrobes[0], room = roomAround(scene.studio, p);
     const against = scene.studio.walls.filter(w => standsAgainst(scene.studio, w.id, c, { w: c.state.w, d: c.state.d })).map(w => w.id);
     return { x: c.x, z: c.z, inRoom: insideFloor(room.floor, c.x, c.z), against, roomWalls: room.walls };
    }, [focus]);
    await page.screenshot({ path: path.join(shots, `${width}-${name}-added.png`) });
    console.log(width, name, JSON.stringify(placed));
    assert.ok(placed.inRoom, `${width} ${name}: the wardrobe stands at ${placed.x}, ${placed.z}, outside the room in view`);
    // Against one of the room's walls; where none has room for it at its size, on the room's open floor.
    assert.ok(!placed.against.length || placed.against.some(w => placed.roomWalls.includes(w)), `${width} ${name}: against ${placed.against}, not one of ${placed.roomWalls}`);
   }
   assert.deepEqual(errors, []);
   await page.close();
  }
  console.log('room-in-view: ok');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exit(1); });
