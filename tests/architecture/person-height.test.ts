import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { createGuestWork } from '../../src/application/account/guest-work';
import { createProject } from '../../src/domain/project/project';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

/** The height of the person a home is for: one setting of the project, and what follows from it. */

const editor = (scene: EditorScene = startingScene()) => {
  const said: string[] = [], steps: string[] = [];
  const commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: message => said.push(message), checkpoint: () => steps.push(JSON.stringify(scene)) });
  return { scene, commands, said, steps };
};
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const codec = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
const saved = (scene: EditorScene) => codec.deserializeProject(codec.serializeProject(sceneToProject(createProject('home', 'Home'), scene)));

test('the height of the person · one undo step, saved with the project, none until it is given', () => {
  const { scene, commands, steps } = editor();
  commands.addKitchenUnit('base');
  assert.equal('personHeight' in saved(scene), false);
  const before = steps.length;
  assert.equal(commands.setPersonHeight(160), true);
  assert.equal(scene.personHeight, 160);
  assert.equal(steps.length, before + 1);
  assert.equal(commands.setPersonHeight(160), false, 'the same height again changes nothing');
  assert.equal(steps.length, before + 1);
  const opened = projectToScene(saved(scene))!;
  assert.deepEqual([opened.personHeight, opened.maxReach], [160, 174]);
  assert.equal(commands.setPersonHeight(90) && scene.personHeight, 120, 'held at the lowest there is');
});

test('the height of the person · sets the reach that follows; one typed by hand stays until the height changes', () => {
  const { scene, commands } = editor();
  const wardrobe = commands.addCabinet()!, planned = () => wardrobe.state.profile.reach;
  commands.setPersonHeight(180);
  assert.deepEqual([scene.maxReach, planned()], [196, 196]);
  commands.setMaxReach(210);
  assert.deepEqual([scene.maxReach, planned(), scene.personHeight], [210, 210, 180]);
  commands.setPersonHeight(160);
  assert.deepEqual([scene.maxReach, planned()], [174, 174]);
  commands.setPersonHeight(null);
  assert.deepEqual([scene.personHeight, scene.maxReach, planned()], [undefined, undefined, 185], 'as it was with no height');
  // A reach of its own, typed over the one the height gave, is the person's: it stays when the height goes.
  commands.setPersonHeight(160);
  commands.setMaxReach(200);
  commands.setPersonHeight(null);
  assert.deepEqual([scene.maxReach, planned()], [200, 200]);
});

test('the height of the person · is work a guest keeps, and an empty design with one opens with it', () => {
  const { hasDesignWork } = createGuestWork({ studioCtx: PLATFORM_STUDIO }), fresh = createProject('home', 'Home');
  assert.equal(hasDesignWork(fresh), false);
  assert.equal(hasDesignWork({ ...fresh, personHeight: 160 }), true);
  assert.equal(projectToScene({ ...fresh, personHeight: 160 }, 'bedroom')?.personHeight, 160);
});
