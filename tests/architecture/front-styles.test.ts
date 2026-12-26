import { FRONT_STYLES, type FrontStyleDef } from '../../src/catalogue/domain/wardrobe/front-style-items';
import { FRONT_OVERLAYS, type FrontOverlayDef } from '../../src/design/domain/wardrobe/front-settings';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FRONT, frontOverlay, frontStyle, styleOverlays } from '../../src/furniture/domain/wardrobe/front-styles';
import { frontGeometry } from '../../src/furniture/domain/wardrobe/front-geometries';
import { checkField } from '../../src/catalogue/domain/construction/field-descriptors';
import { FRONT_REVEAL_MM, frontRevealMmOf, frontRevealSteps, isFrontRevealIn } from '../../src/furniture/domain/wardrobe/front-values';
import { cabinetOpenings } from '../../src/furniture/domain/wardrobe/door-layout';
import { PLINTH } from '../fixtures/platform-carcass';
import { MATERIAL_FAMILIES } from '../../src/catalogue/domain/materials/decor-types';
import { decorCatalog as DECORS } from '../../src/catalogue/domain/materials/decor-catalog';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());

/**
 * Adding a front style means adding one entry to front-styles.ts. These tests walk EVERY style, overlay and reveal
 * through every field. A failure names the entry and what is missing.
 */

const styles = FRONT_STYLES as readonly FrontStyleDef[], overlays = FRONT_OVERLAYS as readonly FrontOverlayDef[];

test('front styles · keys are unique words with names', () => {
  for (const list of [styles, overlays] as const) {
    const keys = list.map(e => e.key);
    assert.equal(new Set(keys).size, keys.length, 'keys are unique');
    for (const e of list) {
      assert.match(e.key, /^[a-z]+$/, `${e.key}: one lowercase word, it is saved in projects`);
      assert.ok(e.name.length > 0, `${e.key}: has a name`);
    }
  }
});

test('front styles · every style names overlays, decors and handles that exist', () => {
  const frontCategories = new Set<string>(DECORS.filter(d => d.allowedZones.includes('fronts')).map(d => d.category));
  for (const s of styles) {
    assert.ok(styleOverlays(s).length > 0, `${s.key}: it hangs with at least one overlay`);
    assert.ok(s.decors.length > 0, `${s.key}: give it at least one decor category`);
    for (const c of s.decors) {
      assert.ok(c in MATERIAL_FAMILIES, `${s.key}: unknown decor category ${c}`);
      assert.ok(frontCategories.has(c), `${s.key}: no decor in ${c} is allowed for fronts`);
    }
    // Its handles, frame, moulding and grip are its geometry's numbers (front-geometries.ts), each within its field's limits.
    const geometry = frontGeometry(s.geometry);
    assert.ok(geometry, `${s.key}: unknown geometry ${s.geometry}`);
    assert.deepEqual(Object.keys(s.numbers).sort(), geometry.numbers.map(f => f.key).sort(), `${s.key}: exactly its geometry's numbers`);
    for (const f of geometry.numbers) assert.deepEqual(checkField(f, s.numbers[f.key], () => true), [], `${s.key}: ${f.key}`);
    assert.equal(frontStyle(PLATFORM_STUDIO, s.key), s);
  }
  assert.equal(frontStyle(PLATFORM_STUDIO, 'nope'), undefined);
});

test('front styles · every decor category allowed for fronts can be used by some style', () => {
  const used = new Set(styles.flatMap(s => s.decors));
  for (const d of DECORS.filter(x => x.allowedZones.includes('fronts'))) assert.ok(used.has(d.category), `${d.id}: no style takes ${d.category}`);
});

test('front styles · overlays and reveals are consistent', () => {
  for (const o of overlays) {
    assert.ok(o.cover >= 0 && o.cover <= 1, `${o.key}: cover is a share between 0 and 1`);
    assert.equal(o.inset, o.cover === 0, `${o.key}: only an inset leaf leaves the board showing`);
  }
  assert.deepEqual(frontRevealSteps(), [2, 3, 4], 'the platform offers 2, 3 and 4 mm, smallest first (FRONT_REVEAL_MM)');
  for (const r of frontRevealSteps()) assert.ok(Number.isInteger(r) && r > 0 && isFrontRevealIn(r), `${r} mm: whole positive millimetres`);
  assert.ok(!isFrontRevealIn(5) && !isFrontRevealIn(2.5));
  assert.deepEqual(frontRevealSteps({ min: 3, max: 4 }), [3, 4], 'a narrower range offers its own steps');
  assert.deepEqual({ ...FRONT_REVEAL_MM }, { min: 2, max: 4, step: 1 });
});

test('front styles · the materials profile maps to one style each', () => {
  const profiles = styles.map(s => s.materialProfile).filter(Boolean);
  assert.equal(new Set(profiles).size, profiles.length, 'one style per saved profile');
  assert.ok(profiles.includes('slab') && profiles.includes('micro_shaker'), 'both saved profiles have a style');
});

test('front styles · the default is slab, full overlay, 2 mm on a wardrobe: equal to today\'s door geometry', () => {
  assert.deepEqual({ ...DEFAULT_FRONT }, { style: 'slab', overlay: 'full' });
  assert.equal(frontRevealMmOf(createEditorState(platformPort)), 2);
  const style = frontStyle(PLATFORM_STUDIO, DEFAULT_FRONT.style)!, overlay = frontOverlay(DEFAULT_FRONT.overlay)!;
  assert.equal(styleOverlays(style)[0], overlay, 'the default style takes the default overlay first');
  assert.equal(overlay.cover, 1);
  assert.equal(overlay.inset, false);
  // Today's leaves: half a reveal inside the left outer face, one reveal apart where they meet, one reveal above the plinth.
  const state = createEditorState(platformPort);
  Object.assign(state, { w: 125.4, n: 2, wt: [60, 60], dividers: [] });
  const half = frontRevealMmOf(state) / 20, [a, b] = cabinetOpenings(PLATFORM_STUDIO, state as never, [60, 60]);
  assert.ok(Math.abs(a!.x0 - half) < 1e-9, 'left edge sits half a reveal inside the outer face');
  assert.ok(Math.abs(b!.x0 - a!.x1 - 2 * half) < 1e-9, 'leaves meet one reveal apart');
  assert.ok(Math.abs(a!.y0 - (PLINTH + 2 * half)) < 1e-9, 'bottom sits one reveal above the plinth');
});

test('front styles · the legacy frontProfile is read from the platform styles\' materialProfile', async () => {
  const { createMaterialsSchema } = await import('../../src/saving/infrastructure/serialization/materials-schema');
  const { defaultMaterials } = await import('../../src/catalogue/domain/materials/configured-materials');
  const { platformStudio } = await import('../../src/setup/domain/platform-catalog');
  const schema = createMaterialsSchema(platformStudio()), materials = defaultMaterials();
  for (const frontProfile of styles.flatMap(s => s.materialProfile ? [s.materialProfile] : [])) {
    assert.ok(schema.safeParse({ ...materials, frontProfile }).success, frontProfile);
  }
  const refused = schema.safeParse({ ...materials, frontProfile: 'ogee' });
  assert.ok(!refused.success && /front profile is one of slab, micro_shaker/.test(refused.error.message));
});

test('front styles · the door picker lists the catalog\'s styles, each card drawn from its geometry, overlays by their names', async () => {
  const { doorStyleHtml } = await import('../../src/doors/presentation/door-style-picker');
  const { frontStyleArt } = await import('../../src/furniture/presentation/front-style-art');
  const html = doorStyleHtml(platformPort);
  assert.deepEqual([...html.matchAll(/data-front-style="([^"]+)"/g)].map(m => m[1]), styles.map(s => s.key));
  assert.deepEqual([...html.matchAll(/data-front-overlay="[^"]+" title="[^"]+">([^<]+)</g)].map(m => m[1]), ['Full', 'Half', 'Inset']);
  const arts = styles.map(frontStyleArt);
  assert.equal(new Set(arts).size, arts.length, 'each style its own picture');
  assert.ok(!arts[styles.findIndex(s => s.key === 'rail')]!.includes('M30 19v6'), 'a handle rail is drawn without a handle');
});
