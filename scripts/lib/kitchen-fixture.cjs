// A check's own page holding one kitchen unit (`#spec=` builds wardrobes only): the editor mounted on a fixture page
// (fixture-page.cjs) with a unit made by createKitchenDesign, changed by `edit` (a source string run on the design in the
// page). Returns where a point on the unit's front is on screen and what its doors are, for door checks.
const { fixtureRoute } = require('./fixture-page.cjs');

/** Mounts `unit` (`preset`) on `page`; `edit` is the body of `design => { ... }`, run on it before it is mounted. */
async function mountKitchen(page, base, { unit, preset, edit = '' }) {
  await fixtureRoute(page, base, base + '/kitchen-doors-fixture',
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#editor{margin:0;width:100%;height:100%;overflow:hidden}</style><div id="editor"></div>');
  await page.goto(base + '/kitchen-doors-fixture');
  await page.evaluate(async ([unit, preset, edit]) => {
    const f = window.kitchenFixture = {};
    const { mountEditor } = await import('/src/editor/presentation/mount-editor.ts'); const { platformMount } = await import('/scripts/lib/platform-mount.mjs');
    const { createEditorState } = await import('/src/furniture/application/projects/editor-state.ts'); const { studioContext } = await import('/src/catalogue/domain/studio-context.ts');
    const { platformCatalog } = await import('/src/setup/domain/platform-catalog.ts'); const { createKitchenDesign } = await import('/src/furniture/domain/kitchen/kitchen-design.ts');
    const THREE = f.THREE = await import(performance.getEntriesByType('resource').find(e => /\/three\.js\?/.test(e.name)).name);
    const { nothingChosen } = await import('/src/editing/application/projects/editor-scene.ts');
    const platform = studioContext(platformCatalog());
    const state = { ...createEditorState(platform), ...createKitchenDesign(platform, unit, preset) };
    new Function('design', edit)(state);
    f.y = unit === 'upper' ? 142 : 0;
    const original = THREE.PerspectiveCamera.prototype.updateProjectionMatrix;
    THREE.PerspectiveCamera.prototype.updateProjectionMatrix = function () { original.call(this); f.camera = this; };
    try { f.editor = mountEditor({ ...platformMount(), root: document.querySelector('#editor'), initialScene: {
      wardrobes: [{ id: 1, name: 'K', x: 0, y: f.y, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 } }); }
    finally { THREE.PerspectiveCamera.prototype.updateProjectionMatrix = original; }
  }, [unit, preset ?? unit, edit]);
  await page.waitForTimeout(600);
  /** Where a point on the unit's front (cm from its left face and its bottom) is on screen. */
  const at = (x, y) => page.evaluate(([x, y]) => {
    const f = window.kitchenFixture, c = f.editor.scene().wardrobes[0], s = c.state, r = document.querySelector('#editor').shadowRoot.querySelector('canvas').getBoundingClientRect();
    f.camera.updateMatrixWorld(true);
    const p = new f.THREE.Vector3(x - s.w / 2, c.y + y, s.d / 2 + 2).project(f.camera);
    return { x: r.x + (p.x + 1) * r.width / 2, y: r.y + (1 - p.y) * r.height / 2 };
  }, [x, y]);
  /** The unit now: its leaves and door spaces (cm from its left face and its bottom) and its fittings. */
  const read = () => page.evaluate(async () => { const pageStudioCtx = (await import('/scripts/lib/platform-mount.mjs')).platformMount().specOffer.studioCtx;
    const { cabinetDoorLeaves, doorSpaces } = await import('/src/furniture/domain/wardrobe/door-layout.ts'); const { sectionWidths } = await import('/src/furniture/domain/wardrobe/shape/wardrobe-shape.ts');
    const s = window.kitchenFixture.editor.scene().wardrobes[0].state, ws = sectionWidths(pageStudioCtx, s), cap = r => ({ x0: r.x0, x1: r.x1, y0: r.y0, y1: Math.min(r.y1, s.h) });
    return { leaves: cabinetDoorLeaves(pageStudioCtx, s, ws).map(cap), spaces: doorSpaces(pageStudioCtx, s, ws).map(cap), items: s.secs[0].map(it => it.k), h: s.h, w: s.w };
  });
  return { at, read };
}

module.exports = { mountKitchen };
