import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { automaticInstallationParts } from '../../src/layout/domain/kitchen/automatic-installation';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

const unit = (id: number, x = 0) => ({ id, name: 'Cabinet', x, y: 0, z: 0, angle: 0,
  state: { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'base') }, chosen: nothingChosen() });
const modelOf = (wardrobes = [unit(1)]) => createEditorModel(platform, { wardrobes, activeWardrobe: 1, nextWardrobeId: 10 } satisfies EditorScene);
const positions = (s: EditorScene) => s.wardrobes.map(p => [p.id, p.x, p.y, p.z, p.angle]);

test('left and right panels default to zero and create no zero-sized stock; enabling and disabling updates real boards without moving furniture', () => {
  const model = modelOf(), command = createSceneCommands(() => model.scene, { studioCtx: platformPort }), before = positions(model.scene);
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).length, 0, 'left and right panels default to 0');
  assert.equal(command.setKitchenConstruction('leftPanelThickness', 1.8), true);
  assert.equal(model.activeCabinet().state.leftPanelThickness, 1.8);
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).length, 1);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 1.8), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 1.8);
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).length, 2);
  assert.equal(command.setKitchenConstruction('leftPanelThickness', 0), true);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 0), true);
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).length, 0);
  const input = { pieces: model.scene.wardrobes.map(p => ({ ...p, design: p.state })) };
  assert.equal(placePieces(PLATFORM_STUDIO, input).filter(p => p.id < 0).length, 0);
  assert.deepEqual(validateForManufacture(PLATFORM_STUDIO, input).findings.filter(f => f.severity === 'critical'), []);
  assert.deepEqual(positions(model.scene), before);
});

test('left and right panel thicknesses (including zero) survive validated save and reopen', () => {
  const model = modelOf(), command = createSceneCommands(() => model.scene, { studioCtx: platformPort });
  command.setKitchenConstruction('leftPanelThickness', 1.8);
  command.setKitchenConstruction('rightPanelThickness', 0);
  const project = sceneToProject(createProject('left-pane', 'Left pane'), model.scene);
  const reopened = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(project)))!;
  assert.equal(reopened.wardrobes[0]!.state.leftPanelThickness, 1.8);
  assert.equal(reopened.wardrobes[0]!.state.rightPanelThickness, 0);
  assert.deepEqual(automaticInstallationParts(PLATFORM_STUDIO, reopened.wardrobes).map(p => [p.ownerId, p.side, p.state.w]), [[1, -1, 1.8]]);
});

test('disabling one cabinet does not move it or erase the neighbouring cabinet separator', () => {
  const a = unit(1), b = unit(2, 61.8); a.state.rightPanelThickness = 1.8; b.state.leftPanelThickness = 1.8;
  const model = modelOf([a, b]), before = positions(model.scene), neighbour = structuredClone(model.scene.wardrobes[1]);
  assert.equal(createSceneCommands(() => model.scene, { studioCtx: platformPort }).setKitchenConstruction('rightPanelThickness', 0), true);
  assert.deepEqual(positions(model.scene), before); assert.deepEqual(model.scene.wardrobes[1], neighbour);
  assert.ok(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).every(p => p.ownerId === 2));
});

test('an explicitly requested new pane still uses actual stock when automatic panes are disabled', () => {
  const model = modelOf(); const command = createSceneCommands(() => model.scene, { studioCtx: platformPort });
  const pane = command.addKitchenUnit('end-panel', { beside: true })!;
  assert.ok(pane); assert.equal(pane.state.w, 1.8);
});

test('an elevated wall cabinet above room ceiling height can resize and zero its right panel', () => {
  const upper = { id: 1, name: 'Wall cabinet', x: 0, y: 221.2, z: -11.5, angle: 0,
    state: { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'upper'), w: 61, h: 117.4, d: 35, endPanelSides: [1] as (-1 | 1)[] }, chosen: nothingChosen() };
  const tall = { id: 2, name: 'Tall cabinet', x: 62.3, y: 0, z: 0, angle: 0,
    state: { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'tall'), w: 60, h: 270, d: 58, endPanelSides: [-1] as (-1 | 1)[] }, chosen: nothingChosen() };
  const model = createEditorModel(platform, { studio: createStudio('bedroom'), wardrobes: [upper, tall], activeWardrobe: 1, nextWardrobeId: 3 });
  const command = createSceneCommands(() => model.scene, { studioCtx: platformPort });
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 0), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 0);
  assert.equal(automaticInstallationParts(PLATFORM_STUDIO, model.scene.wardrobes).length, 0);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 1.2), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 1.2);
  assert.equal(command.setKitchenConstruction('rightPanelThickness', 0), true);
  assert.equal(model.activeCabinet().state.rightPanelThickness, 0);
});
