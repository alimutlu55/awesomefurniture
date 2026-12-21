import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createEditorModel } from '../../src/application/projects/editor-model';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { automaticInstallationParts } from '../../src/domain/kitchen/automatic-installation';
import { sceneToProject, projectToScene } from '../../src/application/projects/editor-mapper';
import { createProject } from '../../src/domain/project/project';
import { serializeProject, deserializeProject } from '../../src/infrastructure/serialization/project-codec';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import { createStudio } from '../../src/domain/studio/studio-templates';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());
const platform = catalogPort(platformCatalog());

const unit = (id: number, x = 0) => ({ id, name: 'Cabinet', x, y: 0, z: 0, angle: 0,
  state: { ...createEditorState(platform), ...createKitchenDesign('base', PLATFORM_KNOWN) } });
const modelOf = (wardrobes = [unit(1)]) => createEditorModel(platform, { wardrobes, activeWardrobe: 1, nextWardrobeId: 10 } satisfies EditorScene);
const positions = (s: EditorScene) => s.wardrobes.map(p => [p.id, p.x, p.y, p.z, p.angle]);

test('left and right panels default to zero and create no zero-sized stock; enabling and disabling updates real boards without moving furniture', () => {
  const model = modelOf(), command = createSceneCommands(() => model.scene, { catalog: platformPort }), before = positions(model.scene);
  assert.equal(automaticInstallationParts(model.scene.wardrobes, PLATFORM_KNOWN).length, 0, 'left and right panels default to 0');
  assert.equal(command.setKitchenConstruction('leftPanelThickness', 1.8), true);
  assert.equal(model.activeCabinet().state.leftPanelThickness, 1.8);
  assert.equal(automaticInstallationParts(model.scene.wardrobes, PLATFORM_KNOWN).length, 1);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 1.8), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 1.8);
  assert.equal(automaticInstallationParts(model.scene.wardrobes, PLATFORM_KNOWN).length, 2);
  assert.equal(command.setKitchenConstruction('leftPanelThickness', 0), true);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 0), true);
  assert.equal(automaticInstallationParts(model.scene.wardrobes, PLATFORM_KNOWN).length, 0);
  const input = { pieces: model.scene.wardrobes.map(p => ({ ...p, design: p.state })) };
  assert.equal(placePieces(input, PLATFORM_KNOWN).filter(p => p.id < 0).length, 0);
  assert.deepEqual(validateForManufacture(input, PLATFORM_KNOWN).findings.filter(f => f.severity === 'critical'), []);
  assert.deepEqual(positions(model.scene), before);
});

test('left and right panel thicknesses (including zero) survive validated save and reopen', () => {
  const model = modelOf(), command = createSceneCommands(() => model.scene, { catalog: platformPort });
  command.setKitchenConstruction('leftPanelThickness', 1.8);
  command.setKitchenConstruction('rightPanelThickness', 0);
  const project = sceneToProject(createProject('left-pane', 'Left pane'), model.scene, PLATFORM_KNOWN);
  const reopened = projectToScene(deserializeProject(serializeProject(project, platformKnownItems()), platformKnownItems()), PLATFORM_KNOWN)!;
  assert.equal(reopened.wardrobes[0]!.state.leftPanelThickness, 1.8);
  assert.equal(reopened.wardrobes[0]!.state.rightPanelThickness, 0);
  assert.deepEqual(automaticInstallationParts(reopened.wardrobes, PLATFORM_KNOWN).map(p => [p.ownerId, p.side, p.state.w]), [[1, -1, 1.8]]);
});

test('disabling one cabinet does not move it or erase the neighbouring cabinet separator', () => {
  const a = unit(1), b = unit(2, 61.8); a.state.rightPanelThickness = 1.8; b.state.leftPanelThickness = 1.8;
  const model = modelOf([a, b]), before = positions(model.scene), neighbour = structuredClone(model.scene.wardrobes[1]);
  assert.equal(createSceneCommands(() => model.scene, { catalog: platformPort }).setKitchenConstruction('rightPanelThickness', 0), true);
  assert.deepEqual(positions(model.scene), before); assert.deepEqual(model.scene.wardrobes[1], neighbour);
  assert.ok(automaticInstallationParts(model.scene.wardrobes, PLATFORM_KNOWN).every(p => p.ownerId === 2));
});

test('an explicitly requested new pane still uses actual stock when automatic panes are disabled', () => {
  const model = modelOf(); const command = createSceneCommands(() => model.scene, { catalog: platformPort });
  const pane = command.addKitchenUnit('end-panel', { beside: true })!;
  assert.ok(pane); assert.equal(pane.state.w, 1.8);
});

test('an elevated wall cabinet above room ceiling height can resize and zero its right panel', () => {
  const upper = { id: 1, name: 'Wall cabinet', x: 0, y: 221.2, z: -11.5, angle: 0,
    state: { ...createEditorState(platform), ...createKitchenDesign('upper', PLATFORM_KNOWN), w: 61, h: 117.4, d: 35, endPanelSides: [1] as (-1 | 1)[] } };
  const tall = { id: 2, name: 'Tall cabinet', x: 62.3, y: 0, z: 0, angle: 0,
    state: { ...createEditorState(platform), ...createKitchenDesign('tall', PLATFORM_KNOWN), w: 60, h: 270, d: 58, endPanelSides: [-1] as (-1 | 1)[] } };
  const model = createEditorModel(platform, { studio: createStudio('bedroom'), wardrobes: [upper, tall], activeWardrobe: 1, nextWardrobeId: 3 });
  const command = createSceneCommands(() => model.scene, { catalog: platformPort });
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 0), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 0);
  assert.equal(automaticInstallationParts(model.scene.wardrobes, PLATFORM_KNOWN).length, 0);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 1.2), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 1.2);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 0), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 0);
});
