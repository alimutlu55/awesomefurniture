import assert from 'node:assert/strict';
import test from 'node:test';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { buildFromSpec, createSpecOffer } from '../../src/application/spec/build-from-spec';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorCabinet, EditorScene } from '../../src/application/projects/editor-scene';
import { createGuestWork } from '../../src/application/account/guest-work';
import { KITCHEN_PRESETS } from '../../src/domain/kitchen/kitchen-design';
import { kitchenInside } from '../../src/domain/kitchen/kitchen-fill';
import { kitchenUnit } from '../../src/domain/kitchen/kitchen-units';
import { worktopThickness } from '../../src/domain/materials/configured-materials';
import { createProject } from '../../src/domain/project/project';
import { interiorFloorOf, wardrobePanelThickness } from '../../src/domain/wardrobe/carcass';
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

const top = (piece: EditorCabinet) => piece.y + piece.state.h + (piece.state.product === 'kitchen' ? worktopThickness(PLATFORM_STUDIO, piece.state) : 0);
/** What stands in a kitchen unit fills it from the floor board to the top board. */
const filled = ({ state }: EditorCabinet) => Math.abs(state.secs[0]!.reduce((sum, item) => sum + item.h, 0) - kitchenInside(state.h, state.unit as never)) < .06;

test('a new base cabinet stands so that its worktop suits the person, and the wall cabinet keeps its clear space over it', () => {
  for (const [person, worktop] of [[150, 85], [160, 91], [170, 97], [180, 103], [190, 110]] as const) {
    const { commands } = editor();
    commands.setPersonHeight(person);
    const base = commands.addKitchenUnit('base', { beside: false })!, upper = commands.addKitchenUnit('upper')!, sink = commands.addKitchenUnit('sink-top', { beside: false })!;
    assert.equal(top(base), worktop, `${person} cm tall`);
    assert.equal(upper.y - top(base), 52, 'the clear space there is with no height given: 142 less 90');
    assert.equal(sink.y, worktop, 'a sink stands on the worktop');
    assert.equal(commands.addKitchenUnit('shelf', { beside: false })!.y, worktop + 52);
  }
});

test('a new unit of any kind stands as near the person\'s height as what it holds fills it, never refused', () => {
  const heights: Record<string, number[]> = {};
  for (const person of [120, 150, 170, 190, 215]) {
    const { commands, said } = editor();
    commands.setPersonHeight(person);
    for (const preset of KITCHEN_PRESETS.filter(p => kitchenUnit(p.unit).heightFor)) {
      const unit = commands.addKitchenUnit(preset.key, { beside: false });
      assert.ok(unit, `${preset.key} for ${person} cm: ${said.join('; ')}`);
      (heights[preset.key] ??= []).push(unit.state.h);
      if (preset.parts.length) assert.ok(filled(unit), `${preset.key} for ${person} cm, ${unit.state.h} high: nothing left open`);
    }
  }
  // 85 cm less the 4 cm worktop is 81: a dishwasher needs a cabinet of 82. 106 is over what one fills: 100.
  assert.deepEqual(heights['base'], [70, 81, 93, 106, 110]);
  assert.deepEqual(heights['filler'], heights['base'], 'a strip is as high as the cabinets it stands with');
  assert.deepEqual(heights['dishwasher'], [82, 82, 93, 100, 100]);
  assert.deepEqual(heights['bar-counter'], [100, 100, 100, 100, 100], 'a cabinet made for a bar keeps its own height');
});

test('tall units keep their height, and a wall cabinet under a low ceiling hangs as high as it allows', () => {
  const { scene, commands } = editor();
  commands.setPersonHeight(190);
  assert.equal(commands.addKitchenUnit('tall', { beside: false })!.state.h, 215);
  scene.studio = { ...scene.studio!, walls: scene.studio!.walls.map(wall => ({ ...wall, height: 220 })) };
  const upper = commands.addKitchenUnit('upper', { beside: false })!;
  assert.ok(upper && upper.y + upper.state.h <= 220 && upper.y >= 142, `${upper?.y}`);
});

test('a unit that joins a run takes the run\'s worktop; one put into the middle of the room, the person\'s', () => {
  const { commands } = editor();
  const first = commands.addKitchenUnit('base')!;
  commands.setPersonHeight(160);
  assert.equal(first.state.h, 86, 'what is there does not move by itself');
  assert.equal(commands.addKitchenUnit('drawers')!.state.h, 86);
  assert.equal(commands.addKitchenUnit('upper')!.y, 142);
  assert.equal(commands.addKitchenUnit('base', { beside: false })!.state.h, 87);
});

test('a new desk, bench and window seat are as high as suits the person, laid out for that height', () => {
  // Two rows of drawers under a seat thick enough to hold people need 43 cm: the lowest a bench is made.
  for (const [person, desk, seat] of [[150, 66, 43], [160, 71, 43], [170, 75, 45], [180, 79, 48], [190, 84, 50]] as const) {
    const { commands } = editor();
    commands.setPersonHeight(person);
    const made = (preset: string) => commands.addCabinet(false, 'regular', undefined, { preset })!.state;
    const table = made('desk');
    assert.equal(table.h, desk);
    // Its drawers fill the height either side of the knees: no open strip over them.
    const inside = desk - interiorFloorOf(PLATFORM_STUDIO, table) - wardrobePanelThickness(PLATFORM_STUDIO, table);
    for (const bay of [0, 2]) assert.ok(Math.abs(table.secs[bay]!.reduce((sum, item) => sum + item.h, 0) - inside) < .2, `${person}: bay ${bay}`);
    assert.deepEqual([made('storage-bench').h, made('window-seat').h], [seat, seat]);
    assert.equal(made('storage-bench').secs[0]!.length, 2);
    assert.equal(made('chest').h, 90, 'a chest follows no height of the person');
  }
});

test('a size asked for wins over the person\'s', () => {
  const { commands } = editor();
  commands.setPersonHeight(190);
  assert.equal(commands.addCabinet(false, 'regular', undefined, { preset: 'desk', h: 72 })!.state.h, 72);
});

const offer = createSpecOffer(PLATFORM_STUDIO);
const withSet = (set: string, person?: number) => {
  const { scene, commands } = editor({ wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 });
  if (person !== undefined) commands.setPersonHeight(person);
  const built = buildFromSpec({ specVersion: 1, sets: [{ set }] }, 'home', { offer, onto: scene });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  return projectToScene(built.project)!;
};

test('a ready-made kitchen comes at the person\'s height as one kitchen: one worktop, what hangs moved with it, tall units as they are', () => {
  const usual = withSet('kitchen-l'), names = (scene: EditorScene) => scene.wardrobes.map(({ state }) => state.unit);
  for (const person of [150, 190]) {
    const scene = withSet('kitchen-l', person);
    assert.deepEqual(names(scene), names(usual));
    const tops = new Set(scene.wardrobes.filter(({ state }) => kitchenUnit(state.unit).heightFor).map(top));
    assert.equal(tops.size, 1, `${person} cm: one worktop, ${[...tops]}`);
    const [worktop] = tops, moved = Math.round((worktop! - 90) * 10) / 10;
    assert.ok(person === 150 ? worktop! < 90 && worktop! >= 85 : worktop! > 97 && worktop! <= 110, `${worktop}`);
    scene.wardrobes.forEach((piece, k) => {
      const was = usual.wardrobes[k]!;
      if (kitchenUnit(piece.state.unit).heightFor) return;
      assert.ok(Math.abs(piece.y - was.y - (was.y ? moved : 0)) < .05, `${piece.name}: ${was.y} to ${piece.y}`);
      assert.equal(piece.state.h, was.state.h, piece.name);
    });
  }
});

test('a set that does not build at the heights that suit the person comes as it is with none given', () => {
  // Auto design finds no layout for this one's coats under a reach of 163 cm.
  const usual = withSet('hallway-coats-shoes'), scene = withSet('hallway-coats-shoes', 150);
  assert.deepEqual(scene.wardrobes.map(({ state }) => [state.h, state.secs]), usual.wardrobes.map(({ state }) => [state.h, state.secs]));
  assert.deepEqual([scene.personHeight, scene.maxReach, scene.wardrobes[0]!.state.profile.reach], [150, 163, 163], 'the project keeps its person');
});
