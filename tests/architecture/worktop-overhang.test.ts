import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { param, parameter } from '../../src/domain/construction/parameters';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { WORKTOP } from '../../src/domain/kitchen/kitchen-units';
import { worktopOverhangOf } from '../../src/domain/kitchen/worktop-values';
import { worktopTopAt } from '../../src/domain/kitchen/worktop-solids';
import { worktopThickness } from '../../src/domain/materials/configured-materials';
import { createProject } from '../../src/domain/project/project';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';

/** B52 in the public app: the worktop overhang is 2 cm wherever no unit saves one, units with different overhangs are two
 * worktops, a saved overhang survives save and load, and a sink stands on the worktop under it. */
const stateOf = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false });
const withOverhang = (design: EditorDesign, mm: number) => {
  const next = parameter('worktopOverhang').assign!(design, mm);
  assert.ok(next, `an overhang of ${mm} mm`);
  return next;
};
const side = (...designs: EditorDesign[]) => {
  let x = 0;
  return designs.map((design, i) => {
    const at = x + design.w / 2; x += design.w;
    return { id: i + 1, name: 'K' + (i + 1), x: at, y: 0, z: design.d / 2, angle: 0, state: stateOf(design) };
  });
};
const worktops = (designs: EditorDesign[]) => kitchenSpans(side(...designs)).filter(s => s.kind === 'worktop')
  .map(s => [s.units, s.length, s.depth]);

test('worktop overhang · public: 2 cm everywhere, a drawer and a base unit under one worktop 120 × 60 at 86', () => {
  const drawers = createKitchenDesign('base', 'drawers'), base = createKitchenDesign('base');
  assert.equal(drawers.construction?.worktopOverhangMm, undefined);
  assert.equal(worktopOverhangOf(drawers), WORKTOP.overhang);
  assert.equal(param(drawers, 'worktopOverhang'), 20);
  const spans = kitchenSpans(side(drawers, base));
  assert.deepEqual(spans.map(s => [s.kind, s.length, s.depth, s.y, s.height]), [['worktop', 120, 60, 86, 4], ['plinth', 120, 52, 0, 8]]);
  assert.equal(worktopThickness({}), WORKTOP.thickness, 'a unit with no worktop decor reads the registry thickness');
});

test('worktop overhang · units with different overhangs are two worktops; equal ones are one', () => {
  const plain = createKitchenDesign('base'), stone = withOverhang(createKitchenDesign('base'), 30);
  assert.deepEqual(worktops([plain, stone]), [[[1], 60, 60], [[2], 60, 61]]);
  assert.deepEqual(worktops([stone, stone]), [[[1, 2], 120, 61]]);
  assert.equal(parameter('worktopOverhang').assign!(createKitchenDesign('sink-top'), 30), null, 'a sink has no worktop of its own');
  assert.equal(parameter('worktopOverhang').assign!(createKitchenDesign('upper'), 30), null, 'nor a wall unit');
});

test('worktop overhang · a saved overhang survives save and load; a project with none reads 2 cm', () => {
  const roundTrip = (design: EditorDesign) => {
    const scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state: stateOf(design) }] };
    return projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('p', 'Worktop'), scene))))!.wardrobes[0]!.state;
  };
  const saved = roundTrip(withOverhang(createKitchenDesign('base'), 25));
  assert.equal(saved.construction?.worktopOverhangMm, 25);
  assert.equal(worktopOverhangOf(saved), 2.5);
  const old = roundTrip(createKitchenDesign('base'));
  assert.equal(old.construction?.worktopOverhangMm, undefined);
  assert.equal(worktopOverhangOf(old), 2);
});

test('worktop overhang · public: a sink added over a drawer unit stands on its worktop at 90', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene);
  const drawers = commands.addKitchenUnit('drawers')!;
  const sink = commands.addKitchenUnit('sink-top')!;
  assert.deepEqual([sink.x, sink.y], [drawers.x, 90]);
  assert.equal(worktopTopAt(scene.wardrobes, sink), 90);
  assert.equal(worktopTopAt(scene.wardrobes, { x: 200, z: sink.z }), undefined, 'no worktop beside the run');
});
