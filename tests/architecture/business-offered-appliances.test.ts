import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { KITCHEN_PRESETS, createKitchenDesign, unitAppliance } from '../../src/furniture/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS, type KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { FITTINGS, fitting, hasTrait, type FittingDef } from '../../src/design/domain/wardrobe/fittings';
import { fittingLimitOf, fittingOffered } from '../../src/furniture/domain/wardrobe/fitting-offer';
import { FITTINGS_COLLECTION } from '../../src/furniture/domain/wardrobe/front-collections';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { defineCollection } from '../../src/catalogue/domain/collection-registry';
import { kitchenPresetOffered } from '../../src/furniture/domain/kitchen/kitchen-preset-offer';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createKitchenPanel } from '../../src/furniture/presentation/kitchen-panel';
import { createKitchenSuggestions } from '../../src/furniture/presentation/kitchen-suggestions';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { completeProfile } from '../helpers/complete-profile';
const { kitchenSuggestions } = createKitchenSuggestions({ studioCtx: PLATFORM_STUDIO });
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** B47: a business's appliances are its offered fittings with the `appliance` trait; a worktop sink or hob is offered only
 * with its fitting, and so is an own unit type based on it. */

const resolved = (profile: object) => {
  const result = resolveCatalog(completeProfile({ ...profile }) as never, { business: 'fixture' });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return result.catalog;
};
/** The Cabinets panel's card names, as drawn. */
const cards = (offer: ReturnType<typeof furnitureOffer>) => {
  const element = { innerHTML: '' };
  createKitchenPanel({ studioCtx: PLATFORM_STUDIO, dom: { $: () => element } as never, add: () => true, offer }).render();
  return [...element.innerHTML.matchAll(/<span>([^<]*)<\/span>/g)].map(m => m[1]!);
};
const platformPort = studioContext(platformCatalog());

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
  const catalog = resolved(NO_SINK), offer = furnitureOffer(studioContext(catalog));
  assert.ok(!offer.offersFitting('sink') && offer.offersFitting('hob'));
  assert.ok(!offer.offersKitchenPreset('sink-top'), 'no Sink');
  assert.ok(offer.offersKitchenPreset('hob-top'), 'the Hob stays');
  assert.ok(!offer.offersKitchenPreset('b:fixture:s80'), 'an own type based on the Sink follows it');
  assert.ok(offer.offersKitchenPreset('b:fixture:h60'), 'an own type based on the Hob stays');
  const drawn = cards(offer);
  assert.ok(!drawn.includes('Sink') && !drawn.includes('Sink S80'), drawn.join(', '));
  assert.ok(drawn.includes('Hob') && drawn.includes('Hob H60'), drawn.join(', '));
  assert.ok(!offer.offersKitchenPreset('laundry-sink') && !drawn.includes('Laundry sink'), 'the laundry\'s sink unit follows it too (B80)');
  // Nothing else changes: every other platform preset keeps its card.
  const platform = cards(furnitureOffer(platformPort));
  assert.deepEqual(drawn.filter(name => name !== 'Hob H60'), platform.filter(name => name !== 'Sink' && name !== 'Laundry sink'));
});

test('a worktop hob is offered only with the hob fitting', () => {
  const offer = furnitureOffer(studioContext(resolved({ collections: { fittings: { retired: ['hob'] } } })));
  assert.ok(!offer.offersKitchenPreset('hob-top') && offer.offersKitchenPreset('sink-top'));
});

test('the add command refuses a Sink unit the business does not offer, and a saved sink on the worktop opens and edits', () => {
  const catalog = resolved(NO_SINK), port = studioContext(catalog);
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  const commands = createSceneCommands(() => scene, { report: message => said.push(message), studioCtx: port });
  assert.equal(commands.addKitchenUnit('sink-top'), null);
  assert.deepEqual(said, ['Sink is not offered here']);
  assert.ok(commands.addKitchenUnit('hob-top'), 'a Hob is added');

  const platform: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  assert.ok(createSceneCommands(() => platform, { studioCtx: platformPort }).addKitchenUnit('sink-top'));
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('saved', 'Saved'), platform));
  const opened = projectToScene(createProjectCodec({ studioCtx: studioContext(catalog) }).deserializeProject(json))!;
  assert.deepEqual(opened.wardrobes.map(w => w.state.unit), ['base', 'sink-top'], 'it keeps its sink, on the cabinet that came with it');
  // Duplicating is an edit, not adding a preset (B23).
  opened.activeWardrobe = opened.wardrobes[1]!.id;
  assert.ok(createSceneCommands(() => opened, { studioCtx: port }).addCabinet(true), 'it duplicates');
  assert.equal(opened.wardrobes.at(-1)!.state.unit, 'sink-top');
});

/** Add item's intent line in a unit of `unit`, under a business that retires `retired`. */
const intentOf = (unit: KitchenUnitKey, retired: string[]) => {
  const offer = furnitureOffer(retired.length ? studioContext(resolved({ collections: { fittings: { retired } } })) : platformPort);
  const state = { ...createEditorState(platformPort), ...createKitchenDesign(PLATFORM_STUDIO, unit) } as never;
  return kitchenSuggestions(state, nothingChosen(), createWardrobeGeometry(PLATFORM_STUDIO, () => state), offer.offersFitting).intent;
};

test('Add item\'s intent line names no worktop appliance: a sink or hob is set in the worktop as its own unit, never added inside', () => {
  // Add fitting offers no appliance (fitting-fit.ts goesInside), whatever the business offers: the line is the same for each.
  for (const retired of [[], ['hob'], ['sink'], ['sink', 'hob']])
    assert.equal(intentOf('base', retired), '<b>Inside the base cabinet.</b> Drawers, doors and shelves.', retired.join() || 'as today');
  assert.equal(intentOf('upper', []), '<b>Inside the wall cabinet.</b> Drawers, doors and shelves.', 'a wall unit takes neither');
  assert.equal(intentOf('tall', []), '<b>Inside the tall cabinet.</b> Drawers, doors and shelves.');
});

/** A test-only appliance: a fitting definition with the `appliance` trait that `FITTINGS` does not hold, carried by the
 * `fittings` collection through `resolveCatalog`'s `registries` option. */
const TOASTER: FittingDef = { ...fitting('microwave')!, key: 'toaster' as never, name: 'Built-in toaster', code: 'Q', traits: ['front', 'appliance'] };
const WITH_TOASTER = COLLECTIONS.map(c => c.key === 'fittings' ? defineCollection({ ...FITTINGS_COLLECTION, items: () => [...FITTINGS, TOASTER] }) : c);
const withToaster = (fittings: object) => {
  const result = resolveCatalog(completeProfile({ collections: { fittings } }, { collections: WITH_TOASTER }) as never, { business: 'fixture', registries: { collections: WITH_TOASTER } });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return { catalog: result.catalog, offer: furnitureOffer(studioContext(result.catalog)) };
};
/** A kitchen preset whose new unit holds the toaster. */
const TOASTER_UNIT = { key: 'toaster-unit', unit: 'upper', name: 'Toaster wall unit', parts: [['toaster', 1]] } as never;
const presetOffered = (offer: ReturnType<typeof furnitureOffer>) =>
  kitchenPresetOffered(TOASTER_UNIT, { presets: () => true, units: () => true, fittings: offer.offersFitting, appliance: unitAppliance });
const appliances = (offer: ReturnType<typeof furnitureOffer>) => offer.fittings.filter(entry => entry.item.traits.includes('appliance')).map(entry => entry.id);

test('a test-only appliance is offered, retired and counted by the preset rule with no other code', () => {
  // Offered beside the platform's appliances, in a business that narrows its fittings (here: no microwave).
  const offered = withToaster({ retired: ['microwave'] });
  assert.deepEqual(appliances(offered.offer), ['sink', 'hob', 'oven', 'fridge', 'wine', 'dishwasher', 'washer', 'dryer', 'hood', 'toaster']);
  assert.ok(offered.offer.offersFitting('toaster') && offered.offer.fittingLimit!.includes('toaster' as never));
  assert.ok(presetOffered(offered.offer), 'a preset holding it is offered');
  // Retired: not offered, not in a preset, but still known, so a saved design holding one opens.
  const retired = withToaster({ retired: ['toaster'] });
  assert.ok(!appliances(retired.offer).includes('toaster') && !retired.offer.offersFitting('toaster'));
  assert.ok(!presetOffered(retired.offer), 'a preset holding it is not');
  assert.ok(studioContext(retired.catalog).has('fittings', 'toaster'), 'known');
  // Allowed alone among the appliances: the pure rule answers the same from the offered and known entries.
  const alone = withToaster({ allow: [...FITTINGS.filter(f => !hasTrait(f.key, 'appliance')).map(f => f.key), 'toaster'] });
  assert.deepEqual(appliances(alone.offer), ['toaster']);
  const port = studioContext(alone.catalog), limit = fittingLimitOf(port.offered('fittings'), port.all('fittings'));
  assert.deepEqual(limit, alone.offer.fittingLimit);
  for (const kind of ['toaster', 'microwave', 'oven', 'drawer']) assert.equal(alone.offer.offersFitting(kind), fittingOffered(limit, kind), kind);
  assert.ok(presetOffered(alone.offer));
});

test('a business that narrows nothing offers the test-only appliance too: the offer reads its own entries', () => {
  const all = withToaster({});
  assert.equal(all.offer.fittingLimit, undefined, 'nothing narrowed');
  assert.ok(appliances(all.offer).includes('toaster'), 'listed among the offered entries');
  assert.ok(all.offer.offersFitting('toaster'), 'and offered');
  assert.ok(presetOffered(all.offer), 'a preset holding it is offered');
  assert.ok(all.offer.offersFitting('void') && !all.offer.offersFitting('no-such-fitting'));
});
