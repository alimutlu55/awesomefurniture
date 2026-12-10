import assert from 'node:assert/strict';
import { checkSpec } from '../../src/app/agent-api';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { catalogPort, defaultCatalogPort } from '../../src/domain/catalog/catalog-port';
import { knownItems, platformKnownItems } from '../../src/domain/catalog/known-items';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { createProject } from '../../src/domain/project/project';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { createKitchenPanel } from '../../src/presentation/editor/kitchen-panel';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const installedPort = () => catalogPort(activeCatalog());

/** B23 with kitchen-studio installed: it offers four kitchen presets, so the Cabinets panel draws four cards and
 * addKitchenUnit refuses the others, while a saved kitchen holding one still opens and edits (own file: it installs a
 * catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8');
installCatalog({ business: 'kitchen-studio', profile: deserializeBusinessProfile(text) });
const catalog = catalogPort(activeCatalog()), offer = furnitureOffer(catalog);

/** The panel as drawn: each section heading followed by its cards' names. */
const panel = (panelOffer: typeof offer) => {
  const element = { innerHTML: '' };
  createKitchenPanel({ dom: { $: () => element } as never, add: () => true, offer: panelOffer }).render();
  return [...element.innerHTML.matchAll(/<p class="kitchen-group">([^<]*)<\/p>|<span>([^<]*)<\/span>/g)].map(m => m[1] ? `# ${m[1]}` : m[2]!);
};
const kitchen = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const said: string[] = [];
  return { scene, said, commands: createSceneCommands(() => scene, { report: message => said.push(message), catalog }) };
};

test('kitchen-studio · the Cabinets panel: four preset cards and its own unit type\'s, in three sections', () => {
  assert.deepEqual(panel(offer), [
    '# Base cabinets', 'Base cabinet', 'Drawer unit', 'Base 45', '# Wall cabinets', 'Wall cabinet', '# Tall cabinets', 'Tall cabinet',
  ]);
  // On the platform every preset has its card.
  assert.equal(panel(furnitureOffer(defaultCatalogPort())).filter(line => !line.startsWith('# ')).length, KITCHEN_PRESETS.length);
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
  assert.ok(createSceneCommands(() => platform, { catalog: catalogPort(platformCatalog()) }).addKitchenUnit('oven-tower'));
  const json = serializeProject(sceneToProject(createProject('saved', 'Saved'), platform), platformKnownItems());
  const scene = projectToScene(deserializeProject(json, knownItems(activeCatalog())))!;
  const tower = scene.wardrobes[0]!.state as EditorState;
  assert.equal(tower.unit, 'tall');
  assert.ok(tower.secs[0]!.some(it => it.k === 'oven'), 'it keeps its oven');
  // It edits: its height and its duplicate (duplicating is not adding a preset).
  const commands = createSceneCommands(() => scene, { catalog });
  assert.ok(commands.setCabinetSize('h', 210, true), 'it takes a new height');
  assert.ok(commands.addCabinet(true), 'it duplicates');
  assert.equal(scene.wardrobes.length, 2);
  assert.ok(scene.wardrobes[1]!.state.secs[0]!.some(it => it.k === 'oven'), 'the copy keeps the oven');
});

test('kitchen-studio · the agent API refuses any wardrobe', () => {
  const { result } = checkSpec({ specVersion: 1, wardrobes: [{ width: 200 }] });
  assert.deepEqual(result.ok ? [] : result.problems, [{ path: 'wardrobes[0]', message: 'Wardrobes are not offered here.' }]);
});
