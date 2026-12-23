import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { closedKitchen } from '../helpers/closed-kitchen';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { frontsProblems, leafKey, resolveFronts } from '../../src/furniture/domain/wardrobe/front-styles';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createProject } from '../../src/design/domain/project/project';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { piecefronts } from '../../src/furniture/domain/drawings/fronts';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { hardwareList } from '../../src/build/domain/drawings/hardware-list';
import { makePlacedPiece } from '../../src/build/domain/make-parts';
import { resolveHinge } from '../../src/furniture/domain/wardrobe/hinges';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

/** A chosen door leaf's tools (P1-05b): which side it hangs on and how many leaves its opening has, each one undo step,
 * saved with the design. */

const hinged = (): EditorDesign => ({ ...createEditorState(platform), w: 50, doors: 'hinged' });
const leaves = (state: EditorDesign) => cabinetDoorLeaves(PLATFORM_STUDIO, state, createWardrobeGeometry(PLATFORM_STUDIO, () => state).widths()).map(l => [leafKey(l.bay, l.row, l.leaf), l.hinge]);
const scene = (state: EditorDesign): EditorScene => ({ wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 });
const save = (s: EditorScene) => createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), s));

test('a leaf hangs on its other side, one undo step, saved and loaded', () => {
  const state = hinged();
  let steps = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { steps++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  const [[key, side]] = leaves(state) as [[string, string]];
  assert.equal(leaves(state).length, 1, 'a 50 cm wardrobe has one leaf');
  assert.ok(commands.flipLeafHinge(key));
  assert.equal(steps, 1);
  assert.deepEqual(leaves(state), [[key, side === 'left' ? 'right' : 'left']]);
  assert.ok(commands.flipLeafHinge(key));
  assert.deepEqual(leaves(state), [[key, side]], 'and back');
  assert.equal(commands.flipLeafHinge('9.0.0'), false, 'a leaf that is not there');
  commands.flipLeafHinge(key);
  const loaded = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(save(scene(state))))!.wardrobes[0]!.state;
  assert.deepEqual(leaves(loaded), leaves(state));
  assert.deepEqual(frontsProblems(platformStudio(), state.fronts!, undefined), []);
});

test('an opening splits into two leaves and back into one; the gone leaf\'s settings go with it', () => {
  const state = hinged();
  let steps = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { steps++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.ok(commands.setOpeningLeaves('0.0.0', 2));
  assert.equal(steps, 1);
  assert.deepEqual(leaves(state).map(([k]) => k), ['0.0.0', '0.0.1']);
  assert.equal(commands.flipLeafHinge('0.0.1'), false, 'a 2-door pair leaf cannot hinge on its unsupported centre edge');
  assert.ok(commands.setLeafDecor('0.0.1', 'agc-glass-mirox-silver-mnge'));
  assert.equal(state.fronts?.leaves?.['0.0.1']?.decor, 'agc-glass-mirox-silver-mnge');
  assert.equal(commands.setOpeningLeaves('0.0.1', 2), false, 'already two: nothing to do, no undo step');
  assert.equal(commands.setOpeningLeaves('0.0.0', 3), false, 'no more than MAX_LEAVES');
  steps = 0;
  assert.ok(commands.setOpeningLeaves('0.0.1', 1));
  assert.equal(steps, 1);
  assert.deepEqual(leaves(state).map(([k]) => k), ['0.0.0']);
  assert.ok(!('0.0.1' in (state.fronts?.leaves ?? {})), 'the second leaf\'s settings are not kept');
  assert.deepEqual(frontsProblems(platformStudio(), state.fronts!, undefined), []);
});

test('no doors, no leaf to change', () => {
  const state = { ...hinged(), doors: 'none' } as EditorDesign;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(commands.flipLeafHinge('0.0.0'), false);
  assert.equal(commands.setOpeningLeaves('0.0.0', 2), false);
  assert.equal(state.fronts, undefined);
});

test('the cabinet\'s door style, gap and overlay: one undo step each, an overlay the style cannot hang falls back to its own', () => {
  const state = { ...createEditorState(platform), doors: 'hinged' } as EditorDesign;
  let steps = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { steps++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.ok(commands.setFrontOverlay('half'));
  assert.equal(resolveFronts(PLATFORM_STUDIO, state).overlay, 'half');
  assert.ok(commands.setFrontStyle('shaker'));
  assert.deepEqual([resolveFronts(PLATFORM_STUDIO, state).style, resolveFronts(PLATFORM_STUDIO, state).overlay], ['shaker', 'full'], 'Shaker is not hung half overlay');
  assert.equal(commands.setFrontOverlay('half'), false, 'nor can it be set so');
  assert.ok(commands.setFrontReveal(4));
  assert.equal(resolveFronts(PLATFORM_STUDIO, state).reveal, 4);
  assert.equal(commands.setFrontReveal(5 as never), false);
  assert.equal(commands.setFrontStyle('nope' as never), false);
  assert.equal(commands.setFrontStyle('shaker'), false, 'no change, no undo step');
  assert.equal(steps, 3);
  assert.deepEqual(frontsProblems(platformStudio(), state.fronts!, undefined), []);
  const loaded = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(save(scene(state))))!.wardrobes[0]!.state;
  assert.deepEqual(resolveFronts(PLATFORM_STUDIO, loaded), resolveFronts(PLATFORM_STUDIO, state), 'saved and loaded');
});

/** C3: a kitchen unit's doors are doors, chosen and edited as a wardrobe's: each door command works on one, one undo step
 * each, and a fridge's door (a front its fitting hangs) is a leaf too, whose leaves are its fitting's. */
const kitchen = (unit: KitchenUnitKey, preset: string): EditorDesign => ({ ...createEditorState(platform), ...closedKitchen(unit, PLATFORM_STUDIO, preset) } as EditorDesign);
const kitchenCommands = (state: EditorDesign) => {
  const out = { steps: 0, said: [] as string[] };
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state),
    { checkpoint: () => { out.steps++; }, report: (m: string) => { out.said.push(m); } }, { fittings: undefined, items: platform, limits: platform.limits });
  return { commands, out };
};
const doorsOf = (state: EditorDesign) => cabinetDoorLeaves(PLATFORM_STUDIO, state, createWardrobeGeometry(PLATFORM_STUDIO, () => state).widths()).map(l => `${leafKey(l.bay, l.row, l.leaf)} ${l.hinge}`);

test('a base unit\'s door: hinge side, 2 doors, take off and put on, each one undo step; nothing covers its inside when it is off', () => {
  const state = kitchen('base', 'base'), { commands, out } = kitchenCommands(state);
  const [first] = doorsOf(state), [key, side] = first!.split(' ') as [string, string];
  assert.ok(commands.flipLeafHinge(key));
  assert.deepEqual(doorsOf(state), [`${key} ${side === 'left' ? 'right' : 'left'}`]);
  assert.ok(commands.setOpeningLeaves(key, 2));
  assert.deepEqual(doorsOf(state).map(d => d.split(' ')[0]), ['0.0.0', '0.0.1']);
  assert.ok(commands.setOpeningLeaves('0.0.0', 0), 'Take door off');
  assert.equal(state.doors, 'none');
  assert.equal(piecefronts(PLATFORM_STUDIO, state).fronts.filter(f => f.type === 'hinged').length, 0);
  assert.equal(piecefronts(PLATFORM_STUDIO, state).covered, false, 'its inside shows');
  assert.equal(commands.putDoorOn('0.0'), '0.0.0');
  assert.deepEqual(doorsOf(state).map(d => d.split(' ')[0]), ['0.0.0']);
  assert.equal(out.steps, 4);
});

test('a tall kitchen unit: its doors laid out, separated, joined, and drawn over two openings as one door', () => {
  const state = kitchen('tall', 'tall'), ws = createWardrobeGeometry(PLATFORM_STUDIO, () => state).widths(), { commands, out } = kitchenCommands(state);
  state.dividers = [{ i: 0, orientation: 'horizontal', x0: 0, x1: ws[0]!, y: 100 }];
  assert.deepEqual(doorsOf(state).map(d => d.split(' ')[0]), ['0.0.0', '0.1.0'], 'a fixed shelf: two openings, a door each');
  assert.equal(commands.layOutDoors('none'), '');
  assert.equal(doorsOf(state).length, 0);
  assert.equal(commands.doorAcross('0.0', '0.1'), '0.0.0', 'a drag over both openings hangs one door over both');
  assert.equal(doorsOf(state).length, 1);
  assert.equal(commands.separateDoors('0.0.0'), '0.0.0');
  assert.deepEqual(doorsOf(state).map(d => d.split(' ')[0]), ['0.0.0', '0.1.0']);
  assert.equal(commands.joinDoor('0.0.0', 'up'), '0.0.0');
  assert.equal(doorsOf(state).length, 1);
  assert.equal(out.steps, 4);
  assert.deepEqual(out.said, []);
});

test('a fridge housing\'s door is a leaf: Hinge side flips its doors as one, one undo step; its leaves are its fridge\'s', () => {
  const state = kitchen('tall', 'fridge'), { commands, out } = kitchenCommands(state);
  const hinges = () => piecefronts(PLATFORM_STUDIO, state).fronts.filter(f => f.type === 'hinged').map(f => `${f.leaf} ${f.hinge}`);
  const before = hinges(), key = piecefronts(PLATFORM_STUDIO, state).fronts.find(f => f.type === 'hinged')!.leaf!;
  assert.ok(commands.flipLeafHinge(key));
  assert.equal(out.steps, 1);
  assert.deepEqual(hinges(), before.map(h => h.replace(/left|right/, s => s === 'left' ? 'right' : 'left')), 'the fridge and freezer doors together');
  assert.equal(commands.setOpeningLeaves(key, 2), false);
  assert.equal(commands.takeDoorOff(key), null);
  assert.deepEqual(out.said, ['It comes with its fridge', 'It comes with its fridge']);
  assert.equal(out.steps, 1);
});

test('the cutting list, the hardware list and Make follow a kitchen door\'s change: its leaves, hinges by resolveHinge, a fitting door\'s own handle', () => {
  const built = (state: EditorDesign) => {
    const pieces = placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, design: state }] }), made = makePlacedPiece(PLATFORM_STUDIO, pieces[0]!, pieces)!;
    return { made, list: hardwareList(PLATFORM_STUDIO, pieces).flatMap(t => t.rows.map(r => r.join(' | '))) };
  };
  const base = kitchen('base', 'base'), { commands } = kitchenCommands(base);
  assert.ok(commands.setOpeningLeaves('0.0.0', 2));
  const { made } = built(base), doors = made.boards.flatMap((b, i) => b.stock === 'door' ? [i] : []);
  assert.equal(doors.length, 2, 'two doors cut');
  for (const [n, i] of doors.entries()) {
    const front = piecefronts(PLATFORM_STUDIO, base).fronts.filter(f => f.type === 'hinged')[n]!, kind = resolveHinge(PLATFORM_STUDIO, front, base, false);
    const hinges = made.fittings.filter(f => f.kind === 'hinge' && f.boards[0] === i);
    assert.ok(hinges.length >= 2 && hinges.every(h => h.item === kind.key), `door ${n}: ${hinges.length} × ${kind.key}`);
  }
  const fridge = kitchen('tall', 'fridge'), key = piecefronts(PLATFORM_STUDIO, fridge).fronts.find(f => f.type === 'hinged')!.leaf!;
  assert.ok(kitchenCommands(fridge).commands.setLeafHandle(key, { kind: 'knob' }));
  const after = built(fridge);
  assert.ok(after.made.fittings.some(f => f.kind === 'handle' && f.item === 'knob'), 'Make drills the knob');
  assert.ok(after.list.some(row => row.startsWith('Handle | Knob')), 'the hardware list lists it');
});

test('Fronts: a column closed on its own is one undo step; the type chosen again fills the rest and keeps what hangs', () => {
  const state: EditorDesign = { ...createEditorState(platform), w: 160, n: 2, doors: 'none', secs: [[], [], [], [], [], []], dividers: [] };
  let steps = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { steps++; } }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(commands.setColumnDoors('1.0', 'pair'), '1.0.0');
  assert.deepEqual([steps, leaves(state).map(([k]) => k)], [1, ['1.0.0', '1.0.1']]);
  assert.equal(commands.putAllDoors(), '0.0.0');
  assert.deepEqual([steps, leaves(state).map(([k]) => k)], [2, ['0.0.0', '0.0.1', '1.0.0', '1.0.1']]);
  assert.equal(commands.putAllDoors(), null, 'nothing left to close: no undo step');
  assert.equal(steps, 2);
});

test('one door where it would be wider than a door may be is refused with its width, and nothing changes', () => {
  const state: EditorDesign = { ...createEditorState(platform), w: 90, n: 1, doors: 'hinged' }, said: string[] = [];
  let steps = 0;
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), { checkpoint: () => { steps++; }, report: m => { said.push(m); } }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(commands.setOpeningLeaves('0.0.0', 1), false);
  assert.deepEqual(said, ['One door here would be 90 cm wide. 60 at most.']);
  assert.deepEqual([steps, leaves(state).length], [0, 2]);
});

test('a divider placed in an opening too wide is one command of the design', () => {
  const state: EditorDesign = { ...createEditorState(platform), w: 200, n: 1, doors: 'none', secs: [[], [], [], [], [], []], dividers: [] };
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => state), {}, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(commands.boardPreview('0.0', 'divider', 100)?.sides[0].leaves, 2);
  assert.ok(commands.placeBoard('0.0', 'divider', 100));
  assert.equal(state.dividers.length, 1);
});
