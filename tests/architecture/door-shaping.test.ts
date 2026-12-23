import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoorLeaves, cabinetDoors } from '../../src/furniture/domain/wardrobe/door-layout';
import { joinableSides } from '../../src/furniture/domain/wardrobe/door-shaping';
import { frontsProblems, leafKey, savedFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createProject } from '../../src/design/domain/project/project';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { alone } from './rule-fixtures';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

/** Doors shaped by the person (door-groups.ts, door-shaping.ts): a door over several spaces, separated again, taken
 * off and put back, on a piece like the one reported: two bays of four spaces, three fixed shelves in each. */

const widths = (s: EditorDesign) => createWardrobeGeometry(PLATFORM_STUDIO, () => s).widths();
function grid(doors: EditorDesign['doors'] = 'hinged'): EditorDesign {
  const s: EditorDesign = { ...createEditorState(platform), w: 100, h: 140, d: 40, n: 2, doors };
  const ws = widths(s);
  s.dividers = [0, 1].flatMap(i => [30, 62, 94].map(y => ({ i, orientation: 'horizontal' as const, x0: 0, x1: ws[i]!, y })));
  return s;
}
/** Each door as its spaces: "bay.row+bay.row…: leaves". */
const doors = (s: EditorDesign) => cabinetDoors(PLATFORM_STUDIO, s, widths(s)).filter(d => d.of > 0)
  .map(d => d.openings.map(o => leafKey(o.bay, o.row)).join('+') + ': ' + d.of);
const scene = (state: EditorDesign): EditorScene => ({ wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
const reload = (s: EditorDesign) => projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), scene(s)))))!.wardrobes[0]!.state;

test('a piece saved with doors keeps one door per space: nothing it had changes', () => {
  assert.deepEqual(doors(grid()), ['0.0: 1', '0.1: 1', '0.2: 1', '0.3: 1', '1.0: 1', '1.1: 1', '1.2: 1', '1.3: 1']);
});

test('a door joins the one above, below and beside it, over fixed shelves and the partition, one undo step each', () => {
  const s = grid();
  let steps = 0;
  const c = createDesignCommands(PLATFORM_STUDIO, worked(() => s), { checkpoint: () => { steps++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.deepEqual(joinableSides(PLATFORM_STUDIO, s, widths(s), '0.0.0'), ['up', 'right'], 'the bottom-left door: nothing below or to its left');
  assert.equal(c.joinDoor('0.0.0', 'up'), '0.0.0');
  assert.equal(steps, 1);
  assert.equal(c.joinDoor('0.2.0', 'down'), '0.0.0', 'joined from above: the door is named by its lowest space');
  assert.equal(c.joinDoor('0.3.0', 'down'), '0.0.0');
  assert.deepEqual(doors(s).slice(0, 1), ['0.0+0.1+0.2+0.3: 1'], 'one tall door over the whole bay');
  assert.deepEqual(joinableSides(PLATFORM_STUDIO, s, widths(s), '0.0.0'), [], 'the bay beside is four doors, not one as tall');
  steps = 0;
  assert.equal(c.joinDoor('0.0.0', 'right'), null, 'refused');
  assert.equal(steps, 0, 'a refused join is no undo step');
  for (const row of [0, 1, 2]) c.joinDoor(leafKey(1, row, 0), 'up');
  assert.deepEqual(doors(s), ['0.0+0.1+0.2+0.3: 1', '1.0+1.1+1.2+1.3: 1'], 'two tall doors');
  assert.equal(c.joinDoor('1.0.0', 'left'), '0.0.0');
  assert.deepEqual(doors(s), ['0.0+0.1+0.2+0.3+1.0+1.1+1.2+1.3: 2'], 'one door across both bays: two leaves, none wider than a hinge carries');
  const [a, b] = cabinetDoorLeaves(PLATFORM_STUDIO, s, widths(s));
  assert.deepEqual([a!.hinge, b!.hinge], ['left', 'right'], 'the pair hinges outward');
  assert.deepEqual(frontsProblems(platformStudio(), savedFronts(PLATFORM_STUDIO, s.fronts, s)!, undefined), []);
  assert.deepEqual(doors(reload(s)), doors(s), 'saved and loaded');
});

test('a door keeps its look when joined; separated, each space gets its own door in that look', () => {
  const s = grid(), c = createDesignCommands(PLATFORM_STUDIO, worked(() => s), {}, { fittings: undefined, items: platform, limits: platform.limits });
  c.flipLeafHinge('0.1.0');
  s.fronts = { ...s.fronts, leaves: { ...s.fronts!.leaves, '0.1': { ...s.fronts!.leaves!['0.1'], hingeKind: 'wide' } } };
  assert.equal(c.joinDoor('0.1.0', 'down'), '0.0.0');
  const [joined] = cabinetDoorLeaves(PLATFORM_STUDIO, s, widths(s));
  assert.deepEqual([joined!.hinge, joined!.hingeKind, joined!.y0 < 40, joined!.y1 > 60], ['right', 'wide', true, true]);
  assert.equal(c.separateDoors('0.0.0'), '0.0.0');
  assert.deepEqual(doors(s).slice(0, 2), ['0.0: 1', '0.1: 1']);
  assert.deepEqual(cabinetDoorLeaves(PLATFORM_STUDIO, s, widths(s)).slice(0, 2).map(l => l.hingeKind), ['wide', 'wide']);
  assert.equal(c.separateDoors('0.0.0'), null, 'one space: nothing to separate');
});

test('a door is taken off and put back; with none left the piece has no doors, and one put on adds only that one', () => {
  const s = grid(), c = createDesignCommands(PLATFORM_STUDIO, worked(() => s), {}, { fittings: undefined, items: platform, limits: platform.limits });
  assert.ok(c.setOpeningLeaves('0.2.0', 0), 'No door, from the Doors menu');
  assert.deepEqual(doors(s).length, 7);
  for (const d of cabinetDoors(PLATFORM_STUDIO, s, widths(s)).filter(d => d.of > 0)) c.takeDoorOff(leafKey(d.bay, d.row, 0));
  assert.equal(s.doors, 'none', 'no door left: the piece has none');
  assert.equal(c.putDoorOn('1.3'), '1.3.0');
  assert.equal(s.doors, 'hinged');
  assert.deepEqual(doors(s), ['1.3: 1'], 'only the door put on');
  assert.equal(c.putDoorOn('1.3'), null, 'a space with a door gets no second one');
  assert.deepEqual(doors(reload(s)), ['1.3: 1'], 'saved and loaded');
});

test('a piece without doors gets one door where it is put, and the rest stay open', () => {
  const s = grid('none'), c = createDesignCommands(PLATFORM_STUDIO, worked(() => s), {}, { fittings: undefined, items: platform, limits: platform.limits });
  assert.deepEqual(doors(s), []);
  assert.equal(c.putDoorOn('0.0'), '0.0.0');
  assert.equal(c.putDoorOn('0.1'), '0.1.0');
  assert.deepEqual(doors(s), ['0.0: 1', '0.1: 1']);
  assert.equal(c.joinDoor('0.0.0', 'up'), '0.0.0');
  assert.equal(c.joinDoor('0.0.0', 'up'), '0.0.0', 'and stretched over the open space above it');
  assert.deepEqual(doors(s), ['0.0+0.1+0.2: 1']);
  assert.equal(s.fronts?.openByDefault, true);
  assert.deepEqual(frontsProblems(platformStudio(), savedFronts(PLATFORM_STUDIO, s.fronts, s)!, undefined), []);
});

test('a piece put on doors from the panel gets one over each bay, its shelves behind it', () => {
  const s = grid('none'), c = createDesignCommands(PLATFORM_STUDIO, worked(() => s), {}, { fittings: undefined, items: platform, limits: platform.limits });
  c.putDoorOn('0.0');
  c.takeDoorOff('0.0.0');
  assert.equal(s.doors, 'none');
  c.setDoors('hinged');
  assert.deepEqual(doors(s), ['0.0+0.1+0.2+0.3: 1', '1.0+1.1+1.2+1.3: 1']);
});

test('joins too big to hang are refused with the reason', () => {
  const s: EditorDesign = { ...createEditorState(platform), w: 260, h: 230, d: 60, n: 2, doors: 'hinged' };
  const reported: string[] = [], c = createDesignCommands(PLATFORM_STUDIO, worked(() => s), { report: (m: string) => reported.push(m) } as never, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(c.joinDoor('0.0.0', 'right'), null);
  assert.match(reported.join(' '), /leaves of at most 60 cm/);
});

test('joined doors are buildable as set out, in every joint system', () => {
  const s = grid(), c = createDesignCommands(PLATFORM_STUDIO, worked(() => s), {}, { fittings: undefined, items: platform, limits: platform.limits });
  for (const row of [0, 1, 2]) { c.joinDoor(leafKey(0, row, 0), 'up'); }
  c.joinDoor('1.1.0', 'up');
  for (const joints of JOINT_SYSTEMS) {
    const mp = makePiece(PLATFORM_STUDIO, alone({ ...s, construction: { joints, back: joints === 'cam' ? 'grooved' : 'nailed' } }), 1)!;
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), [], joints);
  }
});

test('fronts with a join or open spaces are checked like any other', () => {
  assert.deepEqual(frontsProblems(platformStudio(), { openByDefault: true, leaves: { '0.0': { leaves: 1, join: ['up', 'right'] } } }, undefined), []);
  assert.equal(frontsProblems(platformStudio(), { leaves: { '0.0.1': { join: ['up'] } } }, undefined).length, 1, 'a join on one leaf');
  assert.equal(frontsProblems(platformStudio(), { leaves: { '0.0': { join: ['down' as never] } } }, undefined).length, 1, 'down is the neighbour\'s up');
});
