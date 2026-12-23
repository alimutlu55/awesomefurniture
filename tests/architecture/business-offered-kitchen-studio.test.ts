import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { checkSpec } from '../../src/assistants/app/agent-api';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { createProject } from '../../src/design/domain/project/project';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createKitchenPanel } from '../../src/furniture/presentation/kitchen-panel';
import { KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { MODS } from '../../src/furniture/domain/wardrobe/catalog.js';
import { createKitchenSuggestions } from '../../src/furniture/presentation/kitchen-suggestions';
import { createItemTypeChoices } from '../../src/furniture/presentation/item-type-choices';
import { pieceOf, worked } from '../helpers/worked';
const platformPort = studioContext(platformCatalog());

/** B23 with kitchen-studio installed: it offers four kitchen presets, so the Cabinets panel draws four cards and
 * addKitchenUnit refuses the others, while a saved kitchen holding one still opens and edits (own file: it installs a
 * catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8');
const testCatalog = catalogFromSource({ business: 'kitchen-studio', profile: deserializeBusinessProfile(text) });
const testStudio = studioContext(testCatalog);
const { kitchenSuggestions } = createKitchenSuggestions({ studioCtx: testStudio });
const { offersItemType } = createItemTypeChoices({ studioCtx: testStudio });
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: testStudio });
const catalog = studioContext(testCatalog), offer = furnitureOffer(catalog);

/** The panel as drawn: each section heading followed by its cards' names. */
const panel = (panelOffer: typeof offer) => {
  const element = { innerHTML: '' };
  createKitchenPanel({ studioCtx: testStudio, dom: { $: () => element } as never, add: () => true, offer: panelOffer }).render();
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
  assert.ok(createSceneCommands(() => platform, { studioCtx: studioContext(platformCatalog()) }).addKitchenUnit('oven-tower'));
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('saved', 'Saved'), platform));
  const scene = projectToScene(createProjectCodec({ studioCtx: studioContext(testCatalog) }).deserializeProject(json))!;
  const tower = scene.wardrobes[0]!.state as EditorDesign;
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
  const { result } = checkSpec(testStudio, { specVersion: 1, wardrobes: [{ width: 200 }] });
  assert.deepEqual(result.ok ? [] : result.problems, [{ path: 'wardrobes[0]', message: 'Wardrobes are not offered here.' }]);
});

/** B47: kitchen-studio retires the microwave and the dishwasher. */
const RETIRED = ['microwave', 'dishwasher'];
const options = { fittings: offer.fittingLimit, items: catalog, limits: catalog.limits };
const addItemKinds = (state: EditorDesign) => kitchenSuggestions(state as never, nothingChosen(), createWardrobeGeometry(testStudio, () => state), offer.offersFitting).list.map(card => card.k);
const typeMenu = (state: EditorDesign, item: number) => Object.keys(MODS).filter(k => k !== 'void' && offersItemType(pieceOf(state, { item }), k, offer.offersFitting));
const unitOf = (unit: KitchenUnitKey): EditorDesign => ({ ...createEditorState(catalog), ...createKitchenDesign(testStudio, unit) } as EditorDesign);

test('kitchen-studio · a saved kitchen with a microwave wall unit and a dishwasher opens with both, and edits', () => {
  const platform: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const platformCommands = createSceneCommands(() => platform, { studioCtx: platformPort });
  assert.ok(platformCommands.addKitchenUnit('microwave') && platformCommands.addKitchenUnit('dishwasher'));
  const json = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('saved', 'Saved'), platform));
  const scene = projectToScene(createProjectCodec({ studioCtx: studioContext(testCatalog) }).deserializeProject(json))!;
  const [wall, base] = scene.wardrobes.map(cabinet => cabinet.state as EditorDesign) as [EditorDesign, EditorDesign];
  assert.equal(wall.unit, 'upper');
  assert.ok(wall.secs[0]!.some(it => it.k === 'microwave'), 'the wall unit keeps its microwave');
  assert.equal(base.unit, 'base');
  assert.ok(base.secs[0]!.some(it => it.k === 'dishwasher'), 'the base unit keeps its dishwasher');
  // Each fitting's type menu still shows its own kind.
  for (const [state, kind] of [[wall, 'microwave'], [base, 'dishwasher']] as const) {
    const item = state.secs[0]!.findIndex(it => it.k === kind);
    assert.ok(typeMenu(state, item).includes(kind), `${kind} keeps its own type`);
    assert.notEqual(createDesignCommands(testStudio, worked(() => state), {}, options).editItem(0, item, { kind }), false, `${kind} keeps its kind on an edit`);
  }
  // It duplicates: the copy keeps them (duplicating is an edit, B23).
  scene.activeWardrobe = scene.wardrobes[0]!.id;
  assert.ok(createSceneCommands(() => scene, { studioCtx: catalog }).addCabinet(true));
  assert.ok(scene.wardrobes[2]!.state.secs[0]!.some(it => it.k === 'microwave'), 'the copy keeps the microwave');
});

test('kitchen-studio · Add item and the type menu leave out the microwave and the dishwasher; adding one is refused', () => {
  const wall = unitOf('upper'), base = unitOf('base');
  // Add fitting offers no appliance in any unit, here or on the platform (an appliance is the unit, chosen as its preset).
  const platformKinds = (state: EditorDesign) => kitchenSuggestions(state as never, nothingChosen(), createWardrobeGeometry(testStudio, () => state), furnitureOffer(platformPort).offersFitting).list.map(card => card.k);
  for (const kinds of [addItemKinds(wall), addItemKinds(base), platformKinds(wall), platformKinds(base)])
    assert.ok(!kinds.some(k => RETIRED.includes(k)) && kinds.includes('shelf'), kinds.join(', '));
  for (const [state, kind] of [[wall, 'microwave'], [base, 'dishwasher']] as const) {
    const said: string[] = [], commands = createDesignCommands(testStudio, worked(() => state), { report: message => said.push(message) }, options);
    commands.addMod('drawer');
    assert.equal(state.secs[0]!.length, 1, 'a drawer is added');
    // On the platform the drawer's type menu offers it; kitchen-studio's leaves it out.
    const platformMenu = Object.keys(MODS).filter(k => k !== 'void' && offersItemType(pieceOf(state, { item: 0 }), k, furnitureOffer(platformPort).offersFitting));
    assert.ok(platformMenu.includes(kind), `the platform's type menu: ${platformMenu.join(', ')}`);
    assert.ok(!typeMenu(state, 0).some(k => RETIRED.includes(k)), `the ${state.unit} drawer's type menu: ${typeMenu(state, 0).join(', ')}`);
    assert.equal(commands.editItem(0, 0, { kind: kind as never }), false, `a drawer cannot become a ${kind}`);
    const before = JSON.stringify(state.secs);
    said.length = 0;
    commands.addMod(kind as never);
    assert.equal(JSON.stringify(state.secs), before, `no ${kind} is added`);
    assert.deepEqual(said, [MODS[kind].n + ' is not offered here']);
  }
});
