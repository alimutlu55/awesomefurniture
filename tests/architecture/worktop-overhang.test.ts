import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createEditorMapper } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { param, parameter } from '../../src/domain/construction/parameters';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { pieceOf, roomOf } from '../../src/domain/pieces/pieces';
import { WORKTOP } from '../../src/domain/kitchen/kitchen-units';
import { worktopOverhangOf } from '../../src/domain/kitchen/worktop-values';
import { worktopTopAt } from '../../src/domain/kitchen/worktop-solids';
import { worktopThickness } from '../../src/domain/materials/configured-materials';
import { createProject } from '../../src/domain/project/project';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_KNOWN });
const platform = catalogPort(platformCatalog());

/** B52 in the public app: the worktop overhang is 2 cm wherever no unit saves one, units with different overhangs are two
 * worktops, a saved overhang survives save and load, and a sink stands on the worktop under it. */
const stateOf = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false });
const withOverhang = (design: EditorDesign, mm: number) => {
  const next = parameter('worktopOverhang').assign!(PLATFORM_KNOWN, design, mm);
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
const worktops = (designs: EditorDesign[]) => kitchenSpans(PLATFORM_KNOWN, side(...designs)).filter(s => s.kind === 'worktop')
  .map(s => [s.units, s.length, s.depth]);

test('worktop overhang · public: 2 cm everywhere, a drawer and a base unit under one worktop 120 × 60 at 86', () => {
  const drawers = createKitchenDesign(PLATFORM_KNOWN, 'base', 'drawers'), base = createKitchenDesign(PLATFORM_KNOWN, 'base');
  assert.equal(drawers.construction?.worktopOverhangMm, undefined);
  assert.equal(worktopOverhangOf(drawers), WORKTOP.overhang);
  assert.equal(param(PLATFORM_KNOWN, drawers, 'worktopOverhang'), 20);
  const spans = kitchenSpans(PLATFORM_KNOWN, side(drawers, base));
  assert.deepEqual(spans.map(s => [s.kind, s.length, s.depth, s.y, s.height]), [['worktop', 120, 60, 86, 4], ['plinth', 120, 52, 0, 8]]);
  assert.equal(worktopThickness(PLATFORM_KNOWN, {}), WORKTOP.thickness, 'a unit with no worktop decor reads the registry thickness');
});

test('worktop overhang · units with different overhangs are two worktops; equal ones are one', () => {
  const plain = createKitchenDesign(PLATFORM_KNOWN, 'base'), stone = withOverhang(createKitchenDesign(PLATFORM_KNOWN, 'base'), 30);
  assert.deepEqual(worktops([plain, stone]), [[[1], 60, 60], [[2], 60, 61]]);
  assert.deepEqual(worktops([stone, stone]), [[[1, 2], 120, 61]]);
  assert.equal(parameter('worktopOverhang').assign!(PLATFORM_KNOWN, createKitchenDesign(PLATFORM_KNOWN, 'sink-top'), 30), null, 'a sink has no worktop of its own');
  assert.equal(parameter('worktopOverhang').assign!(PLATFORM_KNOWN, createKitchenDesign(PLATFORM_KNOWN, 'upper'), 30), null, 'nor a wall unit');
});

test('worktop overhang · a saved overhang survives save and load; a project with none reads 2 cm', () => {
  const roundTrip = (design: EditorDesign) => {
    const scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state: stateOf(design) }] };
    return projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'Worktop'), scene))))!.wardrobes[0]!.state;
  };
  const saved = roundTrip(withOverhang(createKitchenDesign(PLATFORM_KNOWN, 'base'), 25));
  assert.equal(saved.construction?.worktopOverhangMm, 25);
  assert.equal(worktopOverhangOf(saved), 2.5);
  const old = roundTrip(createKitchenDesign(PLATFORM_KNOWN, 'base'));
  assert.equal(old.construction?.worktopOverhangMm, undefined);
  assert.equal(worktopOverhangOf(old), 2);
});

test('worktop overhang · public: a sink added over a drawer unit stands on its worktop at 90', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: platform });
  const drawers = commands.addKitchenUnit('drawers')!;
  const sink = commands.addKitchenUnit('sink-top')!;
  assert.deepEqual([sink.x, sink.y], [drawers.x, 90]);
  assert.equal(worktopTopAt(PLATFORM_KNOWN, scene.wardrobes, sink), 90);
  assert.equal(worktopTopAt(PLATFORM_KNOWN, scene.wardrobes, { x: 200, z: sink.z }), undefined, 'no worktop beside the run');
});

test('worktop overhang · public: a sink moved onto a worktop at another height stands on it, one move each way', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: platform });
  const drawers = commands.addKitchenUnit('drawers')!;
  const base = commands.addKitchenUnit('base')!;
  scene.activeWardrobe = drawers.id;
  assert.ok(commands.setKitchenConstruction('plinthHeight', 12));
  assert.deepEqual([drawers.x, base.x], [0, 60]);
  assert.deepEqual(kitchenSpans(PLATFORM_KNOWN, scene.wardrobes).filter(s => s.kind === 'worktop').map(s => s.y + s.height), [94, 90]);
  const sink = commands.addKitchenUnit('sink-top')!;
  assert.deepEqual([sink.x, sink.y], [0, 94]);
  // The 80 cm sink clears the drawer unit's worktop (x -30 to 30) from x 70 on.
  assert.ok(commands.commitCabinetMove(sink, { x: 70, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [70, 90], 'down onto the lower worktop');
  assert.ok(commands.commitCabinetMove(sink, { x: 0, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [0, 94], 'up onto the higher one');
  // Centred over the base unit at x 60 it still reaches 10 cm over the higher worktop: 90 there would run into it, so it
  // rests on the higher one.
  const pose = pieceOf(PLATFORM_KNOWN, sink).move(roomOf(PLATFORM_KNOWN, undefined, scene.wardrobes), { x: 60, z: sink.z, angle: sink.angle }).value!;
  assert.deepEqual([pose.x, pose.y], [60, 94]);
  assert.equal(worktopTopAt(PLATFORM_KNOWN, scene.wardrobes, pose), 90, 'the worktop under its centre is the lower one');
  assert.ok(pose.x - sink.state.w / 2 < drawers.x + drawers.state.w / 2, 'but its left edge is over the higher one');
});

test('worktop overhang · public: a plinth or worktop-thickness change carries the sink on it; a height resize does not', () => {
  const sinkOn = (change: (commands: ReturnType<typeof createSceneCommands>) => boolean) => {
    const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
    const commands = createSceneCommands(() => scene, { studioCtx: platform });
    const drawers = commands.addKitchenUnit('drawers')!, sink = commands.addKitchenUnit('sink-top')!;
    scene.activeWardrobe = drawers.id;
    const done = change(commands);
    return { done, sink: sink.y, top: kitchenSpans(PLATFORM_KNOWN, scene.wardrobes).find(s => s.kind === 'worktop')!, scene };
  };
  const top = (s: { y: number; height: number }) => s.y + s.height;
  const plinth = sinkOn(commands => commands.setKitchenConstruction('plinthHeight', 12));
  assert.deepEqual([plinth.done, plinth.sink, top(plinth.top)], [true, 94, 94]);
  const thicker = sinkOn(commands => commands.setKitchenConstruction('worktopThickness', 6));
  assert.deepEqual([thicker.done, thicker.sink, top(thicker.top)], [true, 92, 92]);
  // The known limit: a lower unit leaves the sink where it was, above its worktop, until it is moved.
  const lower = sinkOn(commands => commands.setCabinetSize('h', 80));
  assert.deepEqual([lower.done, lower.sink, top(lower.top)], [true, 90, 84]);
  assert.equal(worktopTopAt(PLATFORM_KNOWN, lower.scene.wardrobes, { x: 0, z: lower.top.z }), 84);
});
