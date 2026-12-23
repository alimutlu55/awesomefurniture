// A design saved with a setting that nothing builds any more opens as it was saved, without it.
import { startingScene } from '../../src/editing/application/projects/editor-scene';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { presetChoice } from '../../src/furniture/domain/piece-presets';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';

const { parseProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO });
/** A saved room with a chest of drawers built with a grooved back and a kitchen unit of drawers, as the file holds it. */
function saved() {
  const scene = startingScene(), commands = createSceneCommands(() => scene, { studioCtx: PLATFORM_STUDIO, report: assert.fail });
  commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'chest'))!.state.construction = { joints: 'confirmat', back: 'grooved' };
  commands.addKitchenUnit('drawers');
  return JSON.parse(JSON.stringify(createEditorMapper({ studioCtx: PLATFORM_STUDIO }).sceneToProject(createProject('p', 'Drawers'), scene)));
}

test('who a piece is used by and how tall the person is are left out of a design saved with them', () => {
  const plain = saved(), older = saved();
  older.personHeight = 160;
  older.wardrobes[0].usedBy = { key: 'child', height: 120 };
  assert.deepEqual(parseProject(older), parseProject(plain));
});

test('what a piece said stands on its top, and its sides cut round the skirting board, are left out', () => {
  const plain = saved(), older = saved();
  older.wardrobes[0].onTop = 'aquarium-60';
  older.wardrobes[0].skirtingCut = { height: 80, thickness: 15 };
  older.wardrobes[0].construction.methods = { skirting: 'cut-round' };
  assert.deepEqual(parseProject(older), parseProject(plain));
});

test('a wall measured at three heights is a wall of its length, and the strips beside it are cut as usual', () => {
  const plain = saved(), older = saved();
  older.studio.walls[0].widths = [360, 360.5, 361];
  older.wardrobes[0].stripsWider = { left: .4, right: .6 };
  assert.deepEqual(parseProject(older), parseProject(plain));
});

test('a piece saved with a thicker tape on its edges opens with the rest of how it is built', () => {
  const plain = saved(), taped = saved();
  taped.wardrobes[0].construction.edgeTapeMm = 2;
  assert.equal(parseProject(taped).wardrobes[0]!.construction?.back, 'grooved');
  assert.deepEqual(parseProject(taped), parseProject(plain));
});

test('a drawer saved with an insert opens as the drawer it is', () => {
  const plain = saved(), fitted = saved();
  let drawers = 0;
  for (const piece of fitted.wardrobes) for (const section of piece.sections) for (const item of section.items) {
    if (item.editorItem?.k !== 'drawer') continue;
    item.editorItem.insert = ['cutlery', 'spices', 'jewellery', 'socks'][drawers++ % 4];
  }
  assert.ok(drawers >= 4);
  assert.deepEqual(parseProject(fitted), parseProject(plain));
});

test('a piece saved with cable holes and a grommet of its own opens without them', () => {
  const plain = saved(), holed = saved();
  holed.wardrobes[0].sections[0].cableHoles = ['top', 'back'];
  holed.wardrobes[0].construction.hardware = { cableGrommet: 'cable-grommet-80' };
  assert.deepEqual(parseProject(holed), parseProject(plain));
});
