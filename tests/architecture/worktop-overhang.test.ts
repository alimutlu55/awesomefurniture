import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { param, parameter } from '../../src/furniture/domain/construction/parameters';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenSpans } from '../../src/furniture/domain/kitchen/kitchen-runs';
import { WORKTOP } from '../../src/design/domain/kitchen/kitchen-units';
import { worktopOverhangOf } from '../../src/furniture/domain/kitchen/worktop-values';
import { createWorktopSettling } from '../../src/layout/application/projects/worktop-settling';
import { hasBoardRound, worktopStand, worktopsOf } from '../../src/layout/domain/kitchen/on-worktop';
import { worktopThickness } from '../../src/catalogue/domain/materials/configured-materials';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

/** B52 in the public app: the worktop overhang is 2 cm wherever no unit saves one, units with different overhangs are two
 * worktops, a saved overhang survives save and load, and a sink stands on the worktop under it. */
const stateOf = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false });
const withOverhang = (design: EditorDesign, mm: number) => {
  const next = parameter('worktopOverhang').assign!(design, mm, PLATFORM_STUDIO);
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
const worktops = (designs: EditorDesign[]) => kitchenSpans(PLATFORM_STUDIO, side(...designs)).filter(s => s.kind === 'worktop')
  .map(s => [s.units, s.length, s.depth]);

test('worktop overhang · public: 2 cm everywhere, a drawer and a base unit under one worktop 120 × 60 at 86', () => {
  const drawers = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.equal(drawers.construction?.worktopOverhangMm, undefined);
  assert.equal(worktopOverhangOf(drawers), WORKTOP.overhang);
  assert.equal(param(PLATFORM_STUDIO, drawers, 'worktopOverhang'), 20);
  const spans = kitchenSpans(PLATFORM_STUDIO, side(drawers, base));
  assert.deepEqual(spans.map(s => [s.kind, s.length, s.depth, s.y, s.height]), [['worktop', 120, 60, 86, 4], ['plinth', 120, 52, 0, 8]]);
  assert.equal(worktopThickness(PLATFORM_STUDIO, {}), WORKTOP.thickness, 'a unit with no worktop decor reads the registry thickness');
});

test('worktop overhang · units with different overhangs are two worktops; equal ones are one', () => {
  const plain = createKitchenDesign(PLATFORM_STUDIO, 'base'), stone = withOverhang(createKitchenDesign(PLATFORM_STUDIO, 'base'), 30);
  assert.deepEqual(worktops([plain, stone]), [[[1], 60, 60], [[2], 60, 61]]);
  assert.deepEqual(worktops([stone, stone]), [[[1, 2], 120, 61]]);
  assert.equal(parameter('worktopOverhang').assign!(createKitchenDesign(PLATFORM_STUDIO, 'sink-top'), 30, PLATFORM_STUDIO), null, 'a sink has no worktop of its own');
  assert.equal(parameter('worktopOverhang').assign!(createKitchenDesign(PLATFORM_STUDIO, 'upper'), 30, PLATFORM_STUDIO), null, 'nor a wall unit');
});

test('worktop overhang · a saved overhang survives save and load; a project with none reads 2 cm', () => {
  const roundTrip = (design: EditorDesign) => {
    const scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state: stateOf(design) }] };
    return projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'Worktop'), scene))))!.wardrobes[0]!.state;
  };
  const saved = roundTrip(withOverhang(createKitchenDesign(PLATFORM_STUDIO, 'base'), 25));
  assert.equal(saved.construction?.worktopOverhangMm, 25);
  assert.equal(worktopOverhangOf(saved), 2.5);
  const old = roundTrip(createKitchenDesign(PLATFORM_STUDIO, 'base'));
  assert.equal(old.construction?.worktopOverhangMm, undefined);
  assert.equal(worktopOverhangOf(old), 2);
});

/** How a sink stands on the worktops of a scene (kitchen/on-worktop.ts). */
const stand = (scene: EditorScene, sink: EditorScene['wardrobes'][number]) => worktopStand(worktopsOf(PLATFORM_STUDIO, scene.wardrobes), sink);

test('worktop overhang · public: a sink added over a wide drawer unit stands on its worktop at 90', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: platform });
  const drawers = commands.addKitchenUnit('drawers')!;
  assert.ok(commands.setCabinetSize('w', 100));
  const sink = commands.addKitchenUnit('sink-top')!;
  assert.deepEqual([sink.x, sink.y], [drawers.x, 90]);
  assert.ok(hasBoardRound(stand(scene, sink)));
  assert.equal(stand(scene, { ...sink, x: 200 }).top, null, 'no worktop beside the run');
});

test('worktop overhang · public: a sink moved onto a worktop at another height stands on it, one move each way', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: platform });
  const drawers = commands.addKitchenUnit('drawers')!;
  assert.ok(commands.setCabinetSize('w', 90));
  const base = commands.addKitchenUnit('base')!;
  assert.ok(commands.setCabinetSize('w', 90));
  scene.activeWardrobe = drawers.id;
  assert.ok(commands.setKitchenConstruction('plinthHeight', 12));
  assert.deepEqual(kitchenSpans(PLATFORM_STUDIO, scene.wardrobes).filter(s => s.kind === 'worktop').map(s => s.y + s.height), [94, 90]);
  const sink = commands.addKitchenUnit('sink-top')!;
  assert.deepEqual([sink.x, sink.y], [base.x, 90], 'over the cabinet with room for its bowl, not over the drawers');
  assert.ok(commands.commitCabinetMove(sink, { x: drawers.x, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [drawers.x, 94], 'up onto the higher one');
  assert.ok(commands.commitCabinetMove(sink, { x: base.x, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [base.x, 90], 'down onto the lower worktop');
  // Between the two it is let into one of them, never across the step.
  assert.ok(commands.commitCabinetMove(sink, { x: (drawers.x + base.x) / 2 - 1, z: sink.z, angle: sink.angle }));
  assert.deepEqual([sink.x, sink.y], [drawers.x + 2, 94], 'on the higher one, up to its end');
});

test('worktop overhang · public: a plinth or worktop-thickness change carries the sink on it, and so does a height resize', () => {
  const sinkOn = (change: (commands: ReturnType<typeof createSceneCommands>) => boolean) => {
    const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
    const commands = createSceneCommands(() => scene, { studioCtx: platform });
    const drawers = commands.addKitchenUnit('drawers')!;
    assert.ok(commands.setCabinetSize('w', 100));
    const sink = commands.addKitchenUnit('sink-top')!;
    scene.activeWardrobe = drawers.id;
    const before = structuredClone(scene), done = change(commands);
    createWorktopSettling({ studioCtx: platform }).settleOnWorktops(before, scene);
    return { done, sink: sink.y, top: kitchenSpans(PLATFORM_STUDIO, scene.wardrobes).find(s => s.kind === 'worktop')! };
  };
  const top = (s: { y: number; height: number }) => s.y + s.height;
  const plinth = sinkOn(commands => commands.setKitchenConstruction('plinthHeight', 12));
  assert.deepEqual([plinth.done, plinth.sink, top(plinth.top)], [true, 94, 94]);
  const thicker = sinkOn(commands => commands.setKitchenConstruction('worktopThickness', 6));
  assert.deepEqual([thicker.done, thicker.sink, top(thicker.top)], [true, 92, 92]);
  const lower = sinkOn(commands => commands.setCabinetSize('h', 80));
  assert.deepEqual([lower.done, lower.sink, top(lower.top)], [true, 84, 84]);
});
