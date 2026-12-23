// Hover cost (scene-picking.js cast on every pointer move): three 4-bay wardrobes with rails and clothes, the first chosen and its inside reached, 2100 pointermoves
// over its inside. Prints ms per move. Run with Vite running: node scripts/bench-hover.cjs [base url, default
// http://127.0.0.1:5173] (in cloud sessions with NODE_PATH=/opt/node-tools/node_modules).
const { chromium } = require('playwright');
const { fixtureRoute } = require('./lib/fixture-page.cjs');
const base = process.argv[2] || 'http://127.0.0.1:5173';
(async () => {
 const browser = await chromium.launch({ headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
 const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
 await page.route('https://*.supabase.co/**', r => r.fulfill({ status: 400, body: '{}' }));
 await fixtureRoute(page, base, base + '/hover-bench', '<!doctype html><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
 await page.goto(base + '/hover-bench');
 await page.evaluate(async () => {
  const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
  const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts');
  const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts');
  const THREE = await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name), f = window.bench = { THREE };
  const original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
  THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
  const { nothingChosen } = await import('/src/editing/application/projects/editor-scene.ts');
  const bay = () => [{ k: 'drawer', h: 22 }, { k: 'drawer', h: 22 }, { k: 'long', h: 150 }, { k: 'shelf', h: 24 }];
  const piece = (id, x) => ({ id, name: 'W' + id, x, y: 0, z: 0, angle: 0, state: { ...createEditorState(studioContext(platformCatalog())), n: 4, w: 200, h: 230, d: 60, wt: [1, 1, 1, 1], doors: 'none', dividers: [], secs: [bay(), bay(), bay(), bay()] }, chosen: nothingChosen() });
  try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: { wardrobes: [piece(1, 0), piece(2, 220), piece(3, -220)], activeWardrobe: 1, nextWardrobeId: 4 } }); }
  finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
 });
 await page.waitForTimeout(1500);
 const at = (x, y) => page.evaluate(([x, y]) => {
  const f = window.bench, c = f.editor.scene().wardrobes[0], r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
  f.camera.updateMatrixWorld(true); const p = new f.THREE.Vector3(x - 100, y, 31).project(f.camera);
  return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
 }, [x, y]);
 // Choose the first wardrobe (its side), then reach inside (a drawer).
 let p = await at(199.1, 115); await page.mouse.click(p.x, p.y); await page.waitForTimeout(400);
 p = await at(25, 21); await page.mouse.click(p.x, p.y); await page.waitForTimeout(800);
 const inside = await page.evaluate(() => window.bench.editor.scene().wardrobes[0].chosen.item);
 const a = await at(5, 15), b = await at(195, 220);
 const result = await page.evaluate(([a, b]) => {
  const cv = document.querySelector('#editor').shadowRoot.querySelector('canvas'), pts = [];
  for (let n = 0; n < 2100; n++) pts.push({ x: a.x + (b.x - a.x) * ((n % 30) + .5) / 30, y: b.y + (a.y - b.y) * (Math.floor(n / 30) + .5) / 70 });
  const move = q => cv.dispatchEvent(new PointerEvent('pointermove', { clientX: q.x, clientY: q.y, pointerId: 7, pointerType: 'mouse', bubbles: true }));
  for (let n = 0; n < 200; n++) move(pts[n]);
  const t0 = performance.now(); for (const q of pts) move(q); return (performance.now() - t0) / pts.length;
 }, [a, b]);
 console.log(JSON.stringify({ base, chosenItem: inside, msPerMove: +result.toFixed(4) }));
 await browser.close();
})();
