import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { knownItems, platformKnownItems } from '../../src/domain/catalog/known-items';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { KITCHEN_PRESETS, createKitchenDesign, unitAppliance } from '../../src/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS, type KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { hasTrait } from '../../src/domain/wardrobe/fittings';
import { createProject } from '../../src/domain/project/project';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { createKitchenPanel } from '../../src/presentation/editor/kitchen-panel';
import { kitchenSuggestions } from '../../src/presentation/editor/kitchen-suggestions';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';

/** B47: a business's appliances are its offered fittings with the `appliance` trait; a worktop sink or hob is offered only
 * with its fitting, and so is an own unit type based on it. */

const resolved = (profile: object) => {
  const result = resolveCatalog({ schemaVersion: 1, ...profile } as never, { business: 'fixture' });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return result.catalog;
};
/** The Cabinets panel's card names, as drawn. */
const cards = (offer: ReturnType<typeof furnitureOffer>) => {
  const element = { innerHTML: '' };
  createKitchenPanel({ dom: { $: () => element } as never, add: () => true, offer }).render();
  return [...element.innerHTML.matchAll(/<span>([^<]*)<\/span>/g)].map(m => m[1]!);
};
const platformPort = catalogPort(platformCatalog());

/** Offers the Sink and Hob units and an own type based on each, but retires the sink fitting. */
const NO_SINK = {
  collections: {
    fittings: { retired: ['sink'] },
    'kitchen-units': { own: [
      { id: 's80', name: 'Sink S80', code: 'S80', basedOn: 'sink-top' },
      { id: 'h60', name: 'Hob H60', code: 'H60', basedOn: 'hob-top' },
    ] },
  },
};

test('a unit stands for an appliance only when its fixture is a fitting with the appliance trait', () => {
  for (const unit of KITCHEN_UNITS) {
    const fixture = 'fixture' in unit ? unit.fixture : undefined;
    assert.equal(unitAppliance(unit.key), fixture && hasTrait(fixture, 'appliance') ? fixture : undefined, unit.key);
  }
  assert.deepEqual(KITCHEN_UNITS.filter(unit => unitAppliance(unit.key)).map(unit => unit.key), ['sink-top', 'hob-top']);
  assert.equal(unitAppliance('shelf'), undefined, 'the wall shelf is a fixture, not an appliance');
});

test('the platform still offers the Sink and Hob on the worktop, and every preset', () => {
  const offer = furnitureOffer(platformPort);
  assert.ok(offer.offersKitchenPreset('sink-top') && offer.offersKitchenPreset('hob-top'));
  assert.equal(offer.kitchenPresets.length, KITCHEN_PRESETS.length);
});

test('a worktop sink is offered only with the sink fitting: no Sink card, the Hob card stays, and so do their own types', () => {
  const catalog = resolved(NO_SINK), offer = furnitureOffer(catalogPort(catalog));
  assert.ok(!offer.offersFitting('sink') && offer.offersFitting('hob'));
  assert.ok(!offer.offersKitchenPreset('sink-top'), 'no Sink');
  assert.ok(offer.offersKitchenPreset('hob-top'), 'the Hob stays');
  assert.ok(!offer.offersKitchenPreset('b:fixture:s80'), 'an own type based on the Sink follows it');
  assert.ok(offer.offersKitchenPreset('b:fixture:h60'), 'an own type based on the Hob stays');
  const drawn = cards(offer);
  assert.ok(!drawn.includes('Sink') && !drawn.includes('Sink S80'), drawn.join(', '));
  assert.ok(drawn.includes('Hob') && drawn.includes('Hob H60'), drawn.join(', '));
  // Nothing else changes: every other platform preset keeps its card.
  const platform = cards(furnitureOffer(platformPort));
  assert.deepEqual(drawn.filter(name => name !== 'Hob H60'), platform.filter(name => name !== 'Sink'));
});

test('a worktop hob is offered only with the hob fitting', () => {
  const offer = furnitureOffer(catalogPort(resolved({ collections: { fittings: { retired: ['hob'] } } })));
  assert.ok(!offer.offersKitchenPreset('hob-top') && offer.offersKitchenPreset('sink-top'));
});

test('the add command refuses a Sink unit the business does not offer, and a saved sink on the worktop opens and edits', () => {
  const catalog = resolved(NO_SINK), port = catalogPort(catalog);
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  const commands = createSceneCommands(() => scene, { report: message => said.push(message), catalog: port });
  assert.equal(commands.addKitchenUnit('sink-top'), null);
  assert.deepEqual(said, ['Sink is not offered here']);
  assert.ok(commands.addKitchenUnit('hob-top'), 'a Hob is added');

  const platform: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  assert.ok(createSceneCommands(() => platform, { catalog: platformPort }).addKitchenUnit('sink-top'));
  const json = serializeProject(sceneToProject(createProject('saved', 'Saved'), platform), platformKnownItems());
  const opened = projectToScene(deserializeProject(json, knownItems(catalog)))!;
  assert.equal(opened.wardrobes.length, 1);
  assert.equal(opened.wardrobes[0]!.state.unit, 'sink-top', 'it keeps its sink');
  // Duplicating is an edit, not adding a preset (B23).
  assert.ok(createSceneCommands(() => opened, { catalog: port }).addCabinet(true), 'it duplicates');
  assert.equal(opened.wardrobes[1]!.state.unit, 'sink-top');
});

/** Add item's intent line in a unit of `unit`, under a business that retires `retired`. */
const intentOf = (unit: KitchenUnitKey, retired: string[]) => {
  const offer = furnitureOffer(retired.length ? catalogPort(resolved({ collections: { fittings: { retired } } })) : platformPort);
  const state = { ...createEditorState(platformPort), ...createKitchenDesign(unit), sel: 0, item: -1, space: null } as never;
  return kitchenSuggestions(state, createWardrobeGeometry(() => state), offer.offersFitting).intent;
};

test('Add item\'s intent line names the worktop appliances the unit allows and the business offers', () => {
  assert.equal(intentOf('base', []), '<b>Inside the base cabinet.</b> Drawers, doors and shelves, or a sink or hob under the worktop.', 'as today');
  assert.equal(intentOf('base', ['hob']), '<b>Inside the base cabinet.</b> Drawers, doors and shelves, or a sink under the worktop.');
  assert.equal(intentOf('base', ['sink']), '<b>Inside the base cabinet.</b> Drawers, doors and shelves, or a hob under the worktop.');
  assert.equal(intentOf('base', ['sink', 'hob']), '<b>Inside the base cabinet.</b> Drawers, doors and shelves.');
  assert.equal(intentOf('upper', []), '<b>Inside the wall cabinet.</b> Drawers, doors and shelves.', 'a wall unit takes neither');
  assert.equal(intentOf('tall', []), '<b>Inside the tall cabinet.</b> Drawers, doors and shelves.');
});
