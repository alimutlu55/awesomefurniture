import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import type { CollectionChoice } from '../../src/setup/domain/resolve-collection';
import { technicalDrawings } from '../../src/documents/domain/technical-drawings';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { addKinds, fittingFit } from '../../src/furniture/domain/fitting-fit';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { isOwnUnitPreset } from '../../src/furniture/domain/kitchen/kitchen-unit-types';
import { kitchenUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { createProject } from '../../src/design/domain/project/project';
import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createKitchenPanel } from '../../src/furniture/presentation/kitchen-panel';
import { changeCollections } from '../helpers/complete-profile';

/** B73 with kitchen-studio installed: its own unit type Base 45 (B45, a base unit 45 cm wide) has a Cabinets card, adds
 * a base unit 45 cm wide with its type saved beside it, is named "B45 Base 45" on the drawings, takes the fittings of a
 * base unit, and a saved one opens after the business retires the type (own file: it installs a catalog for the whole
 * process). */
const OWN_ID = 'b:kitchen-studio:b45';
const text = readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8');
const profile = deserializeBusinessProfile(text);
const testCatalog = catalogFromSource({ business: 'kitchen-studio', profile });
const testStudio = studioContext(testCatalog);
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: testStudio });
const catalog = studioContext(testCatalog), offer = furnitureOffer(catalog);

const kitchen = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { report: message => said.push(message), studioCtx: catalog }) };
};
const addB45 = () => {
  const { scene, said, commands } = kitchen();
  const added = commands.addKitchenUnit(OWN_ID);
  assert.ok(added, said.join('; '));
  return { scene, added, state: added.state as EditorDesign };
};

test('kitchen-studio · offer.kitchenPresets holds a Base 45 card: a plain preset of its base unit', () => {
  const card = offer.kitchenPresets.find(entry => entry.id === OWN_ID);
  assert.ok(card);
  assert.equal(card.label, 'Base 45');
  assert.equal(card.layer, 'own');
  assert.ok(isOwnUnitPreset(card.item));
  assert.deepEqual({ ...card.item }, { key: OWN_ID, unit: 'base', name: 'Base 45', parts: [], unitType: OWN_ID, ownSize: { w: 45 } });
  const element = { innerHTML: '' };
  createKitchenPanel({ studioCtx: testStudio, dom: { $: () => element } as never, add: () => true, offer }).render();
  assert.match(element.innerHTML, new RegExp(`data-add-kitchen="${OWN_ID}" title="Base 45 · ${kitchenUnit('base').description}"`));
});

test('kitchen-studio · an own unit is offered only when its base unit and that unit\'s plain preset are', () => {
  const offerWith = (collections: Record<string, CollectionChoice>) => {
    const resolved = resolveCatalog(changeCollections(profile, collections), { business: 'kitchen-studio' });
    assert.ok(resolved.ok, JSON.stringify(resolved.ok || resolved.problems));
    return furnitureOffer(studioContext(resolved.catalog));
  };
  // A kitchen starts from the plain base unit, so kitchen-studio must offer both: a wall unit type shows the rule.
  const W60 = 'b:kitchen-studio:w60', own = [...profile.collections!['kitchen-units']!.own!, { id: 'w60', name: 'Wall 60', basedOn: 'upper' }];
  assert.ok(offerWith({ 'kitchen-units': { allow: ['base', 'upper', 'tall'], own } }).offersKitchenPreset(W60), 'offered');
  assert.ok(!offerWith({ 'kitchen-units': { allow: ['base', 'tall'], own } }).offersKitchenPreset(W60), 'its base unit not offered');
  assert.ok(!offerWith({ 'kitchen-units': { allow: ['base', 'upper', 'tall'], own },
    'kitchen-presets': { allow: ['base', 'drawers', 'tall'] } }).offersKitchenPreset(W60), 'its unit\'s plain preset not offered');
  assert.ok(!offerWith({ 'kitchen-units': { allow: ['base', 'upper', 'tall'], own, retired: [OWN_ID] } }).offersKitchenPreset(OWN_ID), 'retired');
});

test('kitchen-studio · an own unit type outside the business\'s limits for its base unit is refused', () => {
  const withWidth = (widthCm: number) => resolveCatalog({ ...profile, collections: { ...profile.collections,
    'kitchen-units': { ...profile.collections!['kitchen-units'], own: [{ id: 'b45', name: 'Base 45', code: 'B45', basedOn: 'base', widthCm }] } } },
  { business: 'kitchen-studio' });
  const refused = withWidth(95);
  assert.ok(!refused.ok);
  assert.deepEqual(refused.problems.map(p => `${p.path}: ${p.message}`), [
    'collections.kitchen-units: offers Base 45 at 95 cm wide, outside Base cabinet widths 30–90 cm (parameters.baseUnitMaxWidth): leave it out or widen the limit',
  ]);
  assert.ok(withWidth(45).ok, 'inside 30–90 cm');
  assert.ok(withWidth(60).ok, 'the base unit\'s own start is checked once, by startingSizesFitSizeLimits');
});

test('kitchen-studio · adding Base 45 makes a base unit 45 cm wide with unitType set, named by its code', () => {
  const { added, state } = addB45();
  assert.equal(state.product, 'kitchen');
  assert.equal(state.unit, 'base');
  assert.equal(state.unitType, OWN_ID);
  assert.equal(state.w, 45, 'its own width, not the base unit\'s 60');
  const { commands } = kitchen(), plain = commands.addKitchenUnit('base')!.state;
  assert.equal(plain.w, kitchenUnit('base').w, 'a platform base unit still starts 60 cm wide');
  assert.equal(state.h, plain.h, 'otherwise as a base unit starts here');
  assert.equal(state.d, plain.d);
  assert.equal(added.name, 'B45 Base 45 1');
  assert.equal(furnitureModule(state).key, 'kitchen');
});

test('kitchen-studio · its schedule row on the technical drawings reads "B45 Base 45"', () => {
  const { scene } = addB45();
  const rows = technicalDrawings(testStudio, { pieces: scene.wardrobes.map(c => ({ id: c.id, name: c.name, x: c.x, y: c.y, z: c.z, angle: c.angle, design: c.state })) })
    .flatMap(sheet => sheet.pieces);
  assert.ok(rows.length > 0);
  for (const row of rows) assert.equal(row.name, 'B45 Base 45');
});

test('kitchen-studio · Base 45 takes exactly the fittings a platform base unit takes', () => {
  const { state } = addB45(), base = { ...state, unitType: undefined };
  for (const def of FITTINGS) assert.deepEqual(fittingFit(testStudio, state, def.key), fittingFit(testStudio, base, def.key), def.key);
  assert.deepEqual(addKinds(testStudio, state), addKinds(testStudio, base));
  assert.ok(FITTINGS.some(def => fittingFit(testStudio, state, def.key).ok), 'a base unit takes some fittings');
});

test('kitchen-studio · a saved Base 45 reopens, and still opens with its name after the business retires it', () => {
  const { scene } = addB45();
  const json = createProjectCodec({ studioCtx: studioContext(testCatalog) }).serializeProject(sceneToProject(createProject('saved', 'Saved'), scene));
  const reopened = projectToScene(createProjectCodec({ studioCtx: studioContext(testCatalog) }).deserializeProject(json))!.wardrobes[0]!;
  assert.equal(reopened.state.unitType, OWN_ID);
  assert.equal(reopened.state.w, 45);
  const retired = resolveCatalog({ ...profile, collections: { ...profile.collections,
    'kitchen-units': { ...profile.collections!['kitchen-units'], retired: [OWN_ID] } } }, { business: 'kitchen-studio' });
  assert.ok(retired.ok);
  const later = projectToScene(createProjectCodec({ studioCtx: studioContext(retired.catalog) }).deserializeProject(json))!.wardrobes[0]!;
  assert.equal(later.state.unitType, OWN_ID);
  assert.equal(later.name, 'B45 Base 45 1');
});
