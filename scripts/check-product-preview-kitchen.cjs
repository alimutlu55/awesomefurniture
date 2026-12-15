// Run beside npm run dev. A kitchen's picture and 3D export hold the whole kitchen: every unit and the worktop they share,
// not only the unit that was chosen last. Here that is the wall unit, added last: the base units still stand on the floor
// below it.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const base = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:5173';
const spec = { specVersion: 1, room: { width: 400, depth: 350 },
  kitchen: [{ unit: 'base', against: 1, from: 0 }, { unit: 'drawers' }, { unit: 'sink-top' }, { unit: 'base' }, { unit: 'upper' }] };

/** The width, height and depth (cm) of everything in a GLB (which is in metres), read from its nodes and their position bounds. */
function extent(glb) {
  const length = glb.readUInt32LE(12), json = JSON.parse(glb.subarray(20, 20 + length).toString('utf8'));
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  const multiply = (a, b) => Array.from({ length: 16 }, (_, i) => [0, 1, 2, 3].reduce((s, k) => s + a[k * 4 + i % 4] * b[Math.floor(i / 4) * 4 + k], 0));
  const local = n => {
    if (n.matrix) return n.matrix;
    const [x, y, z, w] = n.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = n.scale ?? [1, 1, 1], t = n.translation ?? [0, 0, 0];
    return [(1 - 2 * (y * y + z * z)) * sx, 2 * (x * y + z * w) * sx, 2 * (x * z - y * w) * sx, 0,
      2 * (x * y - z * w) * sy, (1 - 2 * (x * x + z * z)) * sy, 2 * (y * z + x * w) * sy, 0,
      2 * (x * z + y * w) * sz, 2 * (y * z - x * w) * sz, (1 - 2 * (x * x + y * y)) * sz, 0, t[0], t[1], t[2], 1];
  };
  const walk = (index, parent) => {
    const node = json.nodes[index], world = multiply(parent, local(node));
    for (const p of node.mesh === undefined ? [] : json.meshes[node.mesh].primitives) {
      const a = json.accessors[p.attributes.POSITION];
      for (const x of [a.min[0], a.max[0]]) for (const y of [a.min[1], a.max[1]]) for (const z of [a.min[2], a.max[2]]) {
        const v = [0, 1, 2].map(i => world[i] * x + world[4 + i] * y + world[8 + i] * z + world[12 + i]);
        v.forEach((c, i) => { min[i] = Math.min(min[i], c); max[i] = Math.max(max[i], c); });
      }
    }
    for (const child of node.children ?? []) walk(child, world);
  };
  for (const root of json.scenes[json.scene ?? 0].nodes) walk(root, [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  return max.map((m, i) => 100 * (m - min[i]));
}

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(base).origin ? route.continue() : route.abort());
    await page.goto(base + '/editor.html#spec=' + encodeURIComponent(JSON.stringify(spec)));
    await page.waitForFunction(() => window.furnidraw?.describe()?.wardrobes?.length === 5);
    const units = (await page.evaluate(() => window.furnidraw.describe())).wardrobes;
    // The base units stand side by side; the sink sits on their worktop and the wall unit hangs over them.
    const width = units.filter(u => u.kind === 'kitchen:base').reduce((s, u) => s + u.width, 0);
    const modal = page.locator('.product-preview');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.locator('.product-open').click();
    await modal.locator('.product-model:enabled').waitFor({ timeout: 90000 });
    const [download] = await Promise.all([page.waitForEvent('download'), modal.locator('.product-model').click()]);
    const [w, h] = extent(await fs.readFile(await download.path()));
    await modal.locator('canvas').screenshot({ path: process.env.SHOT ?? 'product-preview-kitchen.png' });
    console.log(`kitchen ${width} cm wide, ${units.length} units; exported ${w.toFixed(1)} × ${h.toFixed(1)} cm`);
    assert.ok(w >= width, `the export is ${w.toFixed(1)} cm wide, the kitchen ${width} cm: units are missing`);
    assert.ok(h > 150, `the export is ${h.toFixed(1)} cm tall: the wall unit is not hung over the base units`);
    assert.deepEqual(errors, []);
    console.log('Kitchen product preview holds every unit');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
