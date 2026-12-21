import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import assert from 'node:assert/strict';
import { checkSpec } from '../../src/app/agent-api';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { createProject } from '../../src/domain/project/project';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createKitchenPanel } from '../../src/presentation/editor/kitchen-panel';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { createDesignCommands } from '../../src/application/commands/design-commands';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/domain/kitchen/kitchen-units';
import { MODS } from '../../src/domain/wardrobe/catalog.js';
import { createKitchenSuggestions } from '../../src/presentation/editor/kitchen-suggestions';
import { createItemTypeChoices } from '../../src/presentation/editor/item-type-choices';
const platformPort = catalogPort(platformCatalog());

/** B23 with kitchen-studio installed: it offers four kitchen presets, so the Cabinets panel draws four cards and
 * addKitchenUnit refuses the others, while a saved kitchen holding one still opens and edits (own file: it installs a
 * catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8');
const testCatalog = catalogFromSource({ business: 'kitchen-studio', profile: deserializeBusinessProfile(text) });
const testKnown = studioContext(testCatalog);
const { kitchenSuggestions } = createKitchenSuggestions({ studioCtx: testKnown });
const { offersItemType } = createItemTypeChoices({ studioCtx: testKnown });
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: testKnown });
const catalog = catalogPort(testCatalog), offer = furnitureOffer(catalog);

/** The panel as drawn: each section heading followed by its cards' names. */
const panel = (panelOffer: typeof offer) => {
  const element = { innerHTML: '' };
  createKitchenPanel({ studioCtx: testKnown, dom: { $: () => element } as never, add: () => true, offer: panelOffer }).render();
  return [...element.innerHTML.matchAll(/<p class="kitchen-group">([^<]*)<\/p>|<span>([^<]*)<\/span>/g)].map(m => m[1] ? `# ${m[1]}` : m[2]!);
};
const kitchen = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { report: message => said.push(message), studioCtx: catalog }) };
};

test('kitchen-studio · the Cabinets panel: four preset cards and its own unit type\'s, in three sections, each with its empty carcass', () => {
  assert.deepEqual(panel(offer), [
    '# Base cabinets', 'Base cabinet', 'Drawer unit', 'Base 45', 'Empty carcass', '# Wall cabinets', 'Wall cabinet', 'Empty carcass',
    '# Tall cabinets', 'Tall cabinet', 'Empty carcass',
  ]);
  // On the platform every preset has its card, and each section of cabinets its empty carcass (C5).
  const cards = panel(furnitureOffer(platformPort)).filter(line => !line.startsWith('# '));
  assert.equal(cards.filter(line => line !== 'Empty carcass').length, KITCHEN_PRESETS.length);
});

test('kitchen-studio · addKitchenUnit refuses the oven tower with a message and adds nothing', () => {
  const { scene, said, commands } = kitchen();
  assert.equal(commands.addKitchenUnit('oven-tower'), null);
  assert.equal(scene.wardrobes.length, 0);
  assert.deepEqual(said, ['Oven tower is not offered here']);
  for (const key of ['base', 'drawers', 'upper', 'tall']) assert.ok(commands.addKitchenUnit(key), key);
  assert.equal(scene.wardrobes.length, 4);
});

test('kitchen-studio · a saved kitchen with an oven tower opens and edits', () => {
  const platform: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  assert.ok(createSceneCommands(() => platform, { studioCtx: catalogPort(platformCatalog()) }).addKitchenUnit('oven-tower'));
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('saved', 'Saved'), platform));
  const scene = projectToScene(createProjectCodec({ studioCtx: studioContext(testCatalog) }).deserializeProject(json))!;
  const tower = scene.wardrobes[0]!.state as EditorState;
  assert.equal(tower.unit, 'tall');
  assert.ok(tower.secs[0]!.some(it => it.k === 'oven'), 'it keeps its oven');
  // It edits: its height and its duplicate (duplicating is not adding a preset).
  const commands = createSceneCommands(() => scene, { studioCtx: catalog });
  assert.ok(commands.setCabinetSize('h', 210, true), 'it takes a new height');
  assert.ok(commands.addCabinet(true), 'it duplicates');
  assert.equal(scene.wardrobes.length, 2);
  assert.ok(scene.wardrobes[1]!.state.secs[0]!.some(it => it.k === 'oven'), 'the copy keeps the oven');
});

test('kitchen-studio · the agent API refuses any wardrobe', () => {
  const { result } = checkSpec(testCatalog, { specVersion: 1, wardrobes: [{ width: 200 }] });
  assert.deepEqual(result.ok ? [] : result.problems, [{ path: 'wardrobes[0]', message: 'Wardrobes are not offered here.' }]);
});

/** B47: kitchen-studio retires the microwave and the dishwasher. */
const RETIRED = ['microwave', 'dishwasher'];
const options = { fittings: offer.fittingLimit, items: catalog, limits: catalog.limits };
const addItemKinds = (state: EditorState) => kitchenSuggestions(state as never, createWardrobeGeometry(testKnown, () => state), offer.offersFitting).list.map(card => card.k);
const typeMenu = (state: EditorState) => Object.keys(MODS).filter(k => k !== 'void' && offersItemType(state, k, offer.offersFitting));
const unitOf = (unit: KitchenUnitKey): EditorState => ({ ...createEditorState(catalog), ...createKitchenDesign(testKnown, unit), sel: 0, item: -1, space: null } as EditorState);

test('kitchen-studio · a saved kitchen with a microwave wall unit and a dishwasher opens with both, and edits', () => {
  const platform: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const platformCommands = createSceneCommands(() => platform, { studioCtx: platformPort });
  assert.ok(platformCommands.addKitchenUnit('microwave') && platformCommands.addKitchenUnit('dishwasher'));
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('saved', 'Saved'), platform));
  const scene = projectToScene(createProjectCodec({ studioCtx: studioContext(testCatalog) }).deserializeProject(json))!;
  const [wall, base] = scene.wardrobes.map(cabinet => cabinet.state as EditorState) as [EditorState, EditorState];
  assert.equal(wall.unit, 'upper');
  assert.ok(wall.secs[0]!.some(it => it.k === 'microwave'), 'the wall unit keeps its microwave');
  assert.equal(base.unit, 'base');
  assert.ok(base.secs[0]!.some(it => it.k === 'dishwasher'), 'the base unit keeps its dishwasher');
  // Each fitting's type menu still shows its own kind.
  for (const [state, kind] of [[wall, 'microwave'], [base, 'dishwasher']] as const) {
    state.sel = 0;
    state.item = state.secs[0]!.findIndex(it => it.k === kind);
    assert.ok(typeMenu(state).includes(kind), `${kind} keeps its own type`);
    assert.notEqual(createDesignCommands(testKnown, () => state, {}, options).editItem(0, state.item, { kind }), false, `${kind} keeps its kind on an edit`);
  }
  // It duplicates: the copy keeps them (duplicating is an edit, B23).
  scene.activeWardrobe = scene.wardrobes[0]!.id;
  assert.ok(createSceneCommands(() => scene, { studioCtx: catalog }).addCabinet(true));
  assert.ok(scene.wardrobes[2]!.state.secs[0]!.some(it => it.k === 'microwave'), 'the copy keeps the microwave');
});

test('kitchen-studio · Add item and the type menu leave out the microwave and the dishwasher; adding one is refused', () => {
  const wall = unitOf('upper'), base = unitOf('base');
  // Add fitting offers no appliance in any unit, here or on the platform (an appliance is the unit, chosen as its preset).
  const platformKinds = (state: EditorState) => kitchenSuggestions(state as never, createWardrobeGeometry(testKnown, () => state), furnitureOffer(platformPort).offersFitting).list.map(card => card.k);
  for (const kinds of [addItemKinds(wall), addItemKinds(base), platformKinds(wall), platformKinds(base)])
    assert.ok(!kinds.some(k => RETIRED.includes(k)) && kinds.includes('shelf'), kinds.join(', '));
  for (const [state, kind] of [[wall, 'microwave'], [base, 'dishwasher']] as const) {
    const said: string[] = [], commands = createDesignCommands(testKnown, () => state, { report: message => said.push(message) }, options);
    commands.addMod('drawer');
    assert.equal(state.secs[0]!.length, 1, 'a drawer is added');
    state.item = 0;
    // On the platform the drawer's type menu offers it; kitchen-studio's leaves it out.
    const platformMenu = Object.keys(MODS).filter(k => k !== 'void' && offersItemType(state, k, furnitureOffer(platformPort).offersFitting));
    assert.ok(platformMenu.includes(kind), `the platform's type menu: ${platformMenu.join(', ')}`);
    assert.ok(!typeMenu(state).some(k => RETIRED.includes(k)), `the ${state.unit} drawer's type menu: ${typeMenu(state).join(', ')}`);
    assert.equal(commands.editItem(0, 0, { kind: kind as never }), false, `a drawer cannot become a ${kind}`);
    state.item = -1;
    const before = JSON.stringify(state.secs);
    said.length = 0;
    commands.addMod(kind as never);
    assert.equal(JSON.stringify(state.secs), before, `no ${kind} is added`);
    assert.deepEqual(said, [MODS[kind].n + ' is not offered here']);
  }
});
