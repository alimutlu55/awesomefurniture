import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { ACCESSORY_FINISH_CATALOG, accessoryDescription, defaultMaterials, hardwareDescription, withAccessoryFinish, withHandleFinish } from '../../src/catalogue/domain/materials/configured-materials';
import { HANDLE_FINISH_DEFS, PUSH_TO_OPEN, findHandleFinish, handleFinishDef, handleLabel, resolveHandle } from '../../src/catalogue/domain/wardrobe/handles';
import { createCabinetMaterials } from '../../src/view-3d/presentation/cabinet-materials';
import { createTrouserRenderer } from '../../src/view-3d/presentation/trouser-renderer';
import { createHandlesPanel } from '../../src/furniture/presentation/handles-panel';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { completeProfile } from '../helpers/complete-profile';

// B82: every platform finish draws as it did before the finishes became items with a sheen and a frame colour. The
// expected values are the ones `cabinet-materials.ts` wrote by key before B82; no catalog is installed in this file.

const M = (color: string, options?: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ color: new THREE.Color(color), ...options });
const drawn = (handleFinish: string, internalAccessoryFinish = 'anodized_champagne') => {
  const made = createCabinetMaterials(PLATFORM_STUDIO, { M }, { fin: 'Oak', materials: { ...defaultMaterials(), handleFinish, internalAccessoryFinish } });
  const look = (m: THREE.Material) => {
    const s = m as THREE.MeshStandardMaterial;
    return { colour: '#' + s.color.getHexString(), metalness: s.metalness, roughness: s.roughness };
  };
  return { hardware: look(made.hardware), accessory: look(made.accessory), frame: made.door.userData.frameColor as string };
};

const BEFORE_HANDLES: Record<string, { colour: string; metalness: number; roughness: number; frame: string }> = {
  matte_black: { colour: '#242426', metalness: .35, roughness: .75, frame: '#242426' },
  brushed_brass: { colour: '#b99a57', metalness: .8, roughness: .4, frame: '#242426' },
  anodized_champagne: { colour: '#c2b69c', metalness: .8, roughness: .4, frame: '#c2b69c' },
  handleless_tip_on: { colour: '#242426', metalness: .8, roughness: .4, frame: '#242426' },
  satin_nickel: { colour: '#b7b6af', metalness: .8, roughness: .4, frame: '#b7b6af' },
  dark_bronze: { colour: '#66483a', metalness: .8, roughness: .4, frame: '#66483a' },
};
const BEFORE_ACCESSORIES: Record<string, string> = { matte_black: '#242426', brushed_steel: '#b9bdc2', anodized_champagne: '#c2b69c' };

test('every platform handle finish draws its old colour, metalness, roughness and sliding frame colour', () => {
  assert.deepEqual(HANDLE_FINISH_DEFS.map(f => f.key), Object.keys(BEFORE_HANDLES));
  for (const [key, before] of Object.entries(BEFORE_HANDLES)) {
    const { hardware, frame } = drawn(key);
    assert.deepEqual({ ...hardware, frame }, before, key);
  }
});

test('every platform accessory finish draws its old colour at the one sheen the fittings always had', () => {
  assert.deepEqual(ACCESSORY_FINISH_CATALOG.map(f => f.key), Object.keys(BEFORE_ACCESSORIES));
  for (const [key, colour] of Object.entries(BEFORE_ACCESSORIES)) {
    assert.deepEqual(drawn('brushed_brass', key).accessory, { colour, metalness: .8, roughness: .4 }, key);
  }
});

test('an unknown finish id draws as the platform\'s first finish and never throws', () => {
  assert.equal(findHandleFinish(PLATFORM_STUDIO, 'b:gone:bronze'), undefined);
  assert.equal(handleFinishDef(PLATFORM_STUDIO, 'b:gone:bronze'), HANDLE_FINISH_DEFS[0]);
  assert.deepEqual(drawn('b:gone:bronze', 'b:gone:steel'), { ...drawn('matte_black', 'matte_black') });
  assert.equal(withHandleFinish(PLATFORM_STUDIO, {}, 'b:gone:bronze'), null, 'an unknown id is not set');
  assert.equal(withAccessoryFinish(PLATFORM_STUDIO, {}, 'b:gone:steel'), null);
});

test('platform finishes keep their words in the hardware list, the material schedule and the image prompt', () => {
  const label = (finish: string) => handleLabel(PLATFORM_STUDIO, resolveHandle(PLATFORM_STUDIO, { handleFinish: finish })).split(' · ').at(-1);
  assert.deepEqual(['matte_black', 'brushed_brass', 'anodized_champagne'].map(label), ['matte black', 'brushed brass', 'anodized champagne']);
  assert.equal(hardwareDescription(PLATFORM_STUDIO, 'brushed_brass'), 'brushed brass pulls; preserve configured positions and orientation');
  assert.match(hardwareDescription(PLATFORM_STUDIO, PUSH_TO_OPEN), /^Flush handleless push-to-open fronts/);
  assert.deepEqual(ACCESSORY_FINISH_CATALOG.map(f => accessoryDescription(PLATFORM_STUDIO, f.key)), ['matte black', 'brushed steel', 'anodized champagne']);
  assert.ok(resolveHandle(PLATFORM_STUDIO, { handleFinish: PUSH_TO_OPEN }).none);
});

test('the trouser rack takes its colour from the catalog (steel is #b9bdc2) and keeps its wire\'s own sheen', () => {
  for (const f of ACCESSORY_FINISH_CATALOG) {
    const renderer = createTrouserRenderer(PLATFORM_STUDIO), parent = new THREE.Group();
    renderer.beginBuild();
    const rack = renderer.trouserPullOut(parent, 0, 80, 0, 60, 44, 60, 3, f.key);
    renderer.endBuild();
    const runner = rack.children.find(c => c.name === 'slide-runner') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    const expected = new THREE.Color(f.colour).convertSRGBToLinear();
    assert.ok(runner.material.color.equals(expected), `${f.key}: ${runner.material.color.getHexString()}`);
    assert.deepEqual([runner.material.roughness, runner.material.metalness], [.4, .6], f.key);
  }
});

/** The Fronts panel's markup, drawn with a stub document. */
const panelHtml = (profile: Record<string, unknown>) => {
  const result = resolveCatalog(completeProfile({ collections: profile }) as never, { business: 'biz' });
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  const panel = { className: '', innerHTML: '', querySelector: () => ({ children: [] }), querySelectorAll: () => [] };
  createHandlesPanel({ createElement: () => panel } as unknown as Document,
    { studioCtx: studioContext(result.catalog), handleFinish() {}, handle() {}, accessory() {}, pieces: () => 1 });
  return panel.innerHTML;
};
const values = (html: string, attr: string) => [...html.matchAll(new RegExp(`${attr}="([^"]+)"`, 'g'))].map(m => m[1]);

test('Fronts shows the offered colours and fittings; push to open only where it is offered', () => {
  const platform = panelHtml({});
  assert.deepEqual(values(platform, 'data-handle-finish'), ['matte_black', 'brushed_brass', 'anodized_champagne', 'satin_nickel', 'dark_bronze']);
  assert.match(platform, /<button type="button" class="mp-card mp-handle" data-handle-none>/);
  const narrowed = panelHtml({ 'handle-finishes': { retired: [PUSH_TO_OPEN, 'brushed_brass'], defaults: { handles: { wardrobe: 'matte_black', kitchen: 'matte_black' } } },
    'accessory-finishes': { allow: ['brushed_steel'], defaults: { accessories: { wardrobe: 'brushed_steel', kitchen: 'brushed_steel' } } } });
  assert.deepEqual(values(narrowed, 'data-handle-finish'), ['matte_black', 'anodized_champagne', 'satin_nickel', 'dark_bronze']);
  assert.deepEqual(values(narrowed, 'data-accessory-finish'), ['brushed_steel']);
  assert.match(narrowed, /data-handle-none hidden>/, 'no Push to open card');
});

test('Fronts keeps a piece\'s finish it no longer offers: its dot first and on, then the offered ones (D3)', () => {
  const result = resolveCatalog(completeProfile({ collections: {
    'handle-finishes': { retired: ['brushed_brass'], defaults: { handles: { wardrobe: 'matte_black', kitchen: 'matte_black' } } },
    'accessory-finishes': { retired: ['brushed_steel'] },
  } }) as never, { business: 'biz' });
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  // Just enough of a document: one element per selector, so a redrawn row can be read back.
  const elements = new Map<string, { innerHTML: string }>();
  const tabs = [0, 1, 2, 3].map(() => ({ hidden: false, addEventListener() {}, getAttribute: () => null, setAttribute() {} }));
  const panel = { className: '', innerHTML: '', dataset: {}, querySelectorAll: (s: string) => s === '[role="tab"]' ? tabs : [],
    querySelector: (s: string) => elements.get(s) ?? elements.set(s, { children: [], innerHTML: '', hidden: false, querySelector: () => null, classList: { toggle() {} }, setAttribute() {}, replaceChildren() {} } as never).get(s) };
  // The panel first, then the size chips it makes.
  let made0 = false;
  const createElement = () => made0 ? { dataset: {}, style: {} } : (made0 = true, panel);
  const made = createHandlesPanel({ createElement } as unknown as Document,
    { studioCtx: studioContext(result.catalog), handleFinish() {}, handle() {}, accessory() {}, pieces: () => 1 });
  made.sync({ ...defaultDesignForPanel(), materials: { ...defaultMaterials(), handleFinish: 'brushed_brass', internalAccessoryFinish: 'brushed_steel' } } as never);
  const colour = elements.get('[data-row="colour"] .hp-dots')!.innerHTML, fittings = elements.get('[data-row="fittings"] .hp-dots')!.innerHTML;
  assert.deepEqual(values(colour, 'data-handle-finish'), ['brushed_brass', 'matte_black', 'anodized_champagne', 'satin_nickel', 'dark_bronze']);
  assert.match(colour, /^<button type="button" class="hp-dot on" aria-pressed="true" data-handle-finish="brushed_brass" aria-label="Brushed brass"><i style="background:#b99a57"/);
  assert.deepEqual(values(fittings, 'data-accessory-finish'), ['brushed_steel', 'matte_black', 'anodized_champagne']);
  assert.match(fittings, /^<button type="button" class="hp-dot on" aria-pressed="true" data-accessory-finish="brushed_steel" aria-label="Steel"><i style="background:#b9bdc2"/);
});

/** A plain wardrobe as the panel reads it: a width, one bay, hinged doors. */
const defaultDesignForPanel = () => ({ w: 100, h: 220, d: 60, n: 1, doors: 'hinged', secs: [[]] });
