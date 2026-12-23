import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorModel } from '../../src/ideas/application/projects/session-start';
import { createProject } from '../../src/design/domain/project/project';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { planInstallationLayout } from '../../src/layout/domain/kitchen/installation-layout';
import { handleless } from '../helpers/handleless';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

const unit = (id: number, x: number, z = 0, angle = 0, preset = 'base') => ({ id, name: 'Cabinet ' + id, x, y: 0, z, angle,
  state: { ...createEditorState(platform), ...createKitchenDesign(PLATFORM_STUDIO, 'base', preset) }, chosen: nothingChosen() });
const sceneOf = (wardrobes: ReturnType<typeof unit>[], activeWardrobe = 1): EditorScene => ({ wardrobes, activeWardrobe, nextWardrobeId: 10 });
const poses = (scene: EditorScene) => scene.wardrobes.map(p => [p.id, p.x, p.y, p.z, p.angle]);
const corner = () => {
  const blind = unit(1, 0, 0, 0, 'corner'); blind.state.w = 102;
  // Push-to-open fronts: with handles standing out of them a corner needs more than its 40 mm (cornerLeast).
  return sceneOf([blind, unit(2, 22, 49.8, 270, 'cargo'), unit(3, 22, 94.8, 270)].map(p => ({ ...p, state: handleless(p.state) })), 2);
};

test('construction size fields reject missing stock clearance instead of shifting another cabinet/run', () => {
  const model = createEditorModel(platform, corner()), initial = model.snapshot(), before = poses(model.scene); let checkpoints = 0;
  const commands = createSceneCommands(() => model.scene, { studioCtx: platformPort, checkpoint: () => { checkpoints++; } });
  assert.equal(commands.setKitchenConstruction('cornerStrip', 7), false);
  assert.equal(model.snapshot(), initial); assert.equal(checkpoints, 0);
  model.select(1);
  assert.equal(commands.setKitchenConstruction('frontThickness', 1.9), true, 'thicker overlap shortens the return strip inside its allocation');
  assert.deepEqual(poses(model.scene), before); assert.equal(checkpoints, 1);
  model.select(2);
  assert.equal(commands.setKitchenConstruction('cornerStrip', 3.5), true);
  assert.deepEqual(poses(model.scene), before); assert.equal(checkpoints, 2);
});

test('width, depth and height resizing affect only the selected cabinet', () => {
  for (const [axis, value] of [['w', 61], ['d', 59], ['h', 87]] as const) {
    const model = createEditorModel(platform, sceneOf([unit(1, 0), unit(2, 180)])), before = structuredClone(model.scene.wardrobes[1]);
    assert.equal(createSceneCommands(() => model.scene, { studioCtx: platformPort }).setCabinetSize(axis, value), true);
    assert.deepEqual(model.scene.wardrobes[1], before, axis + ' must not modify the other cabinet');
  }
});

test('a cabinet constrained on both sides cannot grow by moving either neighbour', () => {
  const model = createEditorModel(platform, sceneOf([unit(1, -60), unit(2, 0), unit(3, 60)], 2)), before = model.snapshot();
  assert.equal(createSceneCommands(() => model.scene, { studioCtx: platformPort }).setCabinetSize('w', 60.1), false);
  assert.equal(model.snapshot(), before);
  assert.equal(createSceneCommands(() => model.scene, { studioCtx: platformPort }).setCabinetSize('w', 59.9), true);
  assert.equal(model.scene.wardrobes[0]!.x, -60); assert.equal(model.scene.wardrobes[2]!.x, 60);
});

test('opening or rendering a saved layout never relocates cabinets to repair installation gaps', () => {
  const source = corner(); source.wardrobes[1]!.z = 46.5; source.wardrobes[2]!.z = 91.5;
  const before = poses(source), model = createEditorModel(platform, source);
  assert.deepEqual(poses(model.scene), before);
  const project = sceneToProject(createProject('fixed-positions', 'Fixed positions'), model.scene);
  const reopened = projectToScene(project)!;
  assert.deepEqual(poses(reopened), before);
  assert.deepEqual(poses(createEditorModel(platform, reopened).scene), before);
});

test('the installation planner preserves furniture positions unless repositioning was explicitly requested', () => {
  const source = corner(); source.wardrobes[1]!.z = 46.5;
  const planned = planInstallationLayout(PLATFORM_STUDIO, source.wardrobes);
  assert.deepEqual(poses({ ...source, wardrobes: planned.boxes }), poses(source));
});
