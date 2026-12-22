// A design saved with a setting that nothing builds any more opens as it was saved, without it.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { createProject } from '../../src/domain/project/project';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';

const { parseProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
/** A saved chest of drawers built with a grooved back, as the file holds it. */
function savedChest() {
  const scene = startingScene(), { state } = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: () => {} }).addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!;
  state.construction = { joints: 'confirmat', back: 'grooved' };
  return JSON.parse(JSON.stringify(createEditorMapper({ studioCtx: PLATFORM_STUDIO }).sceneToProject(createProject('p', 'Chest'), scene)));
}

test('who a piece is used by and how tall the person is are left out of a design saved with them', () => {
  const saved = savedChest(), plain = parseProject(saved), older = structuredClone(saved);
  older.personHeight = 160;
  older.wardrobes[0].usedBy = { key: 'child', height: 120 };
  assert.deepEqual(parseProject(older), plain);
});

test('a piece saved with a thicker tape on its edges opens with the rest of how it is built', () => {
  const saved = savedChest(), plain = parseProject(saved);
  assert.equal(plain.wardrobes[0]!.construction?.back, 'grooved');
  const taped = structuredClone(saved);
  taped.wardrobes[0].construction.edgeTapeMm = 2;
  assert.deepEqual(parseProject(taped), plain);
});
