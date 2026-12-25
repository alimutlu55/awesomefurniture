import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { studioBounds } from '../../src/design/domain/studio/studio';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arrayCount, arrayPoses, besidePose, kitchenRuns, kitchenSpans, type UnitPose } from '../../src/furniture/domain/kitchen/kitchen-runs';
import { createKitchenCover, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { WORKTOP, isCoverUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { hasTrait } from '../../src/design/domain/wardrobe/fittings';
import { createStudio, rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { boundedRoomPolygons } from '../../src/room/domain/room-polygons';
import { containsPoint } from '../../src/basics/domain/geometry/profile-clearance';
import { pieceOf, roomOf } from '../../src/layout/domain/pieces/pieces';
import { nothingChosen, type EditorCabinet, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());
const platform = studioContext(platformCatalog());

const unit = (id: number, unitKey: KitchenUnitKey, x: number, z = 0, angle = 0, w = 60, preset?: string): EditorCabinet => {
  const design = createKitchenDesign(PLATFORM_STUDIO, unitKey, preset === 'sink' ? undefined : preset);
  // A base cabinet that holds a sink fitting (a sink on its own is a fixture unit: see kitchen.test.ts).
  if (preset === 'sink') design.secs[0] = [{ k: 'sink', h: 74.4 }];
  return { id, name: 'U' + id, x, y: unitKey === 'upper' ? 142 : 0, z, angle, state: { ...design, w }, chosen: nothingChosen() };
};
const scene = (...wardrobes: EditorCabinet[]): EditorScene => ({ wardrobes, activeWardrobe: wardrobes[0]?.id ?? 0, nextWardrobeId: Math.max(0, ...wardrobes.map(w => w.id)) + 1 });
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} ≠ ${b}`);

test('runs · touching base units share one worktop and plinth; a gap splits them', () => {
  const units = [unit(1, 'base', 0), unit(2, 'base', 60), unit(3, 'base', 120), unit(4, 'base', 300)];
  const runs = kitchenRuns(PLATFORM_STUDIO, units);
  assert.deepEqual(runs.map(r => r.map(c => c.id)), [[1, 2, 3], [4]]);
  const tops = kitchenSpans(PLATFORM_STUDIO, units).filter(s => s.kind === 'worktop');
  assert.equal(tops.length, 2);
  near(tops[0]!.length, 180, 'one worktop over three 60 cm units');
  near(tops[0]!.x, 60, 'centred over the run');
  near(tops[0]!.y, 86, 'on top of the units');
  near(tops[0]!.depth, 58 + WORKTOP.overhang, 'overhangs the fronts');
  near(tops[0]!.z, -29 + (58 + WORKTOP.overhang) / 2, 'flush with the backs');
  const plinths = kitchenSpans(PLATFORM_STUDIO, units).filter(s => s.kind === 'plinth');
  assert.deepEqual(plinths.map(p => p.units), [[1, 2, 3], [4]]);
});

test('runs · tall units interrupt the worktop but share the plinth; wall units have neither', () => {
  const units = [unit(1, 'base', 0), unit(2, 'tall', 60), unit(3, 'base', 120), unit(4, 'upper', 0, -11.5)];
  const spans = kitchenSpans(PLATFORM_STUDIO, units);
  assert.deepEqual(spans.filter(s => s.kind === 'worktop').map(s => s.units), [[1], [3]]);
  assert.deepEqual(spans.filter(s => s.kind === 'plinth').map(s => s.units), [[1, 2, 3]]);
});

test('runs · work at any angle, and units at different heights do not share a worktop', () => {
  const pose = besidePose(unit(1, 'base', 100, 50, 90), 60, 58, 1);
  const turned = [unit(1, 'base', 100, 50, 90), { ...unit(2, 'base', 0), ...pose }];
  assert.deepEqual(kitchenRuns(PLATFORM_STUDIO, turned).map(r => r.map(c => c.id)), [[1, 2]]);
  near(kitchenSpans(PLATFORM_STUDIO, turned).find(s => s.kind === 'worktop')!.length, 120, 'turned run');
  const tall = { ...unit(2, 'base', 60), state: { ...unit(2, 'base', 60).state, h: 90 } };
  assert.equal(kitchenSpans(PLATFORM_STUDIO, [unit(1, 'base', 0), tall]).filter(s => s.kind === 'worktop').length, 2);
});

test('array poses line copies up end to end, and the pull distance sets how many', () => {
  const anchor = unit(1, 'base', 0, 0, 30, 80) as UnitPose;
  const poses = arrayPoses(PLATFORM_STUDIO, anchor, 3, 1), runs = kitchenRuns(PLATFORM_STUDIO, [anchor, ...poses.map((p, n) => ({ ...anchor, ...p, id: n + 2 }))]);
  assert.deepEqual(runs.map(r => r.length), [4]);
  assert.equal(arrayCount(0, 60), 0);
  assert.equal(arrayCount(20, 60), 0);
  assert.equal(arrayCount(30, 60), 1);
  assert.equal(arrayCount(100, 60), 2);
  assert.equal(arrayCount(10000, 60), 12);
});

test('adding units: beside the selected one, wall units above it, one undo step each', () => {
  const s = scene(unit(1, 'base', 0, 0, 0, 60, 'sink'));
  let checkpoints = 0;
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, checkpoint: () => checkpoints++ });
  const second = commands.addKitchenUnit('drawers')!;
  assert.equal(second.state.unit, 'base');
  near(second.x, 60, 'right beside it'); near(second.z, 0, 'backs in line');
  assert.equal(s.activeWardrobe, second.id, 'the new unit is selected');
  const wall = commands.addKitchenUnit('upper')!;
  near(wall.y, 142, 'hangs above the worktop'); near(wall.x, 60, 'over the selected unit');
  near(wall.z, -29 + 35 / 2, 'back against the same wall');
  const another = commands.addKitchenUnit('upper')!;
  near(Math.abs(another.x - wall.x), 60, 'next wall unit lines up with the first');
  assert.equal(checkpoints, 3);
  assert.equal(kitchenSpans(PLATFORM_STUDIO, s.wardrobes).filter(x => x.kind === 'worktop').length, 1, 'the base units share one worktop');
});

test('duplicate and pull-to-array preserve the selected cabinet including its appliance', () => {
  const s = scene(unit(1, 'base', 0, 0, 0, 80, 'oven-under'));
  s.wardrobes[0]!.state.fin = 'Walnut';
  let checkpoints = 0;
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, checkpoint: () => checkpoints++ });
  assert.equal(commands.arrayKitchenUnit(3, 1), 3);
  assert.equal(checkpoints, 1, 'one undo step for the whole pull');
  assert.equal(s.wardrobes.length, 4);
  for (const copy of s.wardrobes.slice(1)) {
    assert.equal(copy.state.w, 80); assert.equal(copy.state.fin, 'Walnut');
    assert.deepEqual(copy.state.secs, s.wardrobes[0]!.state.secs, 'the oven and its fittings are copied');
  }
  assert.ok(s.wardrobes[0]!.state.secs[0]!.some(it => it.k === 'oven'), 'the original keeps its oven');
  assert.deepEqual(kitchenSpans(PLATFORM_STUDIO, s.wardrobes).filter(x => x.kind === 'worktop').map(x => x.length), [320], 'the worktop runs over all four');
  assert.equal(commands.arrayKitchenUnit(1, 1), 1, 'pulling the same side again continues after the copies');
  assert.equal(commands.arrayKitchenUnit(1, -1), 1, 'and the other side starts before the run');
  assert.deepEqual(s.wardrobes.map(c => c.x).sort((a, b) => a - b), [-80, 0, 80, 160, 240, 320]);
  const copy = commands.addCabinet(true)!;
  assert.equal(copy.state.unit, 'base');
  assert.deepEqual(copy.state.secs, s.wardrobes[0]!.state.secs);
  assert.equal(commands.arrayKitchenUnit(0, 1), 0);
});

test('copies stop at a wall of the room and at other furniture', () => {
  const s: EditorScene = { ...scene(), studio: rectangleStudio(300, 250, 260) };
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, initialDesign: preset => createEditorState(platform, preset) });
  const first = commands.addKitchenUnit('base')!;
  assert.ok(first, 'a lone unit stands against a free wall');
  const count = commands.arrayKitchenUnit(40, 1) + commands.arrayKitchenUnit(40, -1);
  assert.ok(count > 0 && count < 40, 'stops at the ends of the wall');
  const blocked = { ...unit(9, 'base', 0), x: 600 };
  const free = scene(unit(1, 'base', 0), blocked);
  const second = createSceneCommands(() => free, { studioCtx: platformPort }).arrayKitchenUnit(40, 1);
  assert.equal(second, 9, 'stops before the unit 600 cm away');
  const open = scene(unit(1, 'base', 0));
  assert.equal(createSceneCommands(() => open, { studioCtx: platformPort }).arrayKitchenUnit(40, 1), 12, 'one pull lays at most twelve units, as the gesture does');
  assert.equal(createSceneCommands(() => open, { studioCtx: platformPort }).arrayKitchenUnit(2.5, 1), 0, 'a count of units is a whole number');
});

test('the Storage panel counts the whole kitchen along the wall and says what it still lacks', async () => {
  const { kitchenStorage } = await import('../../src/furniture/domain/kitchen/kitchen-storage');
  const units = [unit(1, 'base', 0, 0, 0, 60, 'sink'), unit(2, 'base', 60, 0, 0, 60, 'drawers'), unit(3, 'tall', 120, 0, 0, 60, 'fridge'), unit(4, 'upper', 0, -11.5, 0, 60, 'upper'), unit(9, 'base', 0, 400)];
  // Fronts has hung doors on the sink unit and the empty wall cabinet (a unit starts open).
  units[0]!.state.doors = 'hinged'; units[3]!.state.doors = 'hinged';
  const s = kitchenStorage(PLATFORM_STUDIO, units, units[1]!);
  assert.equal(s.drawers, 3);
  assert.equal(s.doors, 2, "the doors hung: the sink unit's and the wall cabinet's; the fridge housing's front is the appliance's");
  assert.deepEqual(s.appliances, ['Sink and tap', 'Integrated fridge']);
  assert.equal(s.worktop, 120, 'the worktop stops at the tall unit');
  assert.deepEqual(s.units, { base: 2, upper: 1, tall: 1, filler: 0, 'end-panel': 0, 'sink-top': 0, 'hob-top': 0, shelf: 0 }, 'a unit on another wall is another kitchen');
  assert.deepEqual(s.notes, ['No hob yet: add one from Sinks and appliances, then place it on the worktop.', '1 cabinet is still empty: select a space and use Add item.']);
});

test('Reset empties a kitchen cabinet while keeping its kind and current dimensions', () => {
  const s = scene(unit(1, 'upper', 0, -11.5, 0, 90, 'upper'));
  Object.assign(s.wardrobes[0]!.state, { h: 55, d: 40 });
  s.wardrobes[0]!.state.secs[0] = [{ k: 'flap', h: 30 }];
  let checkpoints = 0;
  assert.equal(createSceneCommands(() => s, { studioCtx: platformPort, checkpoint: () => checkpoints++ }).resetCabinet(), true);
  const state = s.wardrobes[0]!.state;
  // A plain wall cabinet again: empty and open, as a new one starts.
  assert.deepEqual([state.product, state.unit, state.w, state.h, state.d, state.secs[0]!.map(it => it.k), state.doors], ['kitchen', 'upper', 90, 55, 40, [], 'none']);
  assert.equal(checkpoints, 1);
});

test('Reset keeps a narrow kitchen cover and its installed dimensions', () => {
  const cover = unit(1, 'base', 0);
  Object.assign(cover.state, createKitchenCover(PLATFORM_STUDIO, cover.state, 8));
  const s = scene(cover);
  assert.equal(createSceneCommands(() => s, { studioCtx: platformPort }).resetCabinet(), true);
  assert.equal(cover.state.w, 8);
  assert.equal(isCoverUnit(cover.state), true);
});

test('a cabinet\'s own Add stands the new unit beside it, whatever wall is in view', async () => {
  const { standsAgainst } = await import('../../src/room/domain/studio/studio-placement');
  const room = rectangleStudio(400, 300, 260), s: EditorScene = { ...scene(), studio: room };
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, initialDesign: preset => createEditorState(platform, preset) });
  const first = room.walls[0]!, second = room.walls[2]!;
  const a = commands.addKitchenUnit('base', { beside: false })!;
  a.x = 0; a.z = a.state.d / 2; // pressed to the first wall
  assert.ok(standsAgainst(room, first.id, a, a.state));
  s.activeWardrobe = a.id;
  const d = commands.addKitchenUnit('base', { placementWall: second.id, beside: true })!;
  assert.ok(standsAgainst(room, first.id, d, d.state), 'beside it, on its wall');
  near(Math.abs(d.x - a.x), 60, 'right beside it');
});

test('a cabinet from Add furniture goes on the wall, joins the row, then goes on to the other walls; the middle is last', async () => {
  const { standsAgainst } = await import('../../src/room/domain/studio/studio-placement');
  const room = rectangleStudio(400, 300, 260), bounds = studioBounds(room)!, s: EditorScene = { ...scene(), studio: room };
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, initialDesign: preset => createEditorState(platform, preset) });
  const back = room.walls[0]!.id, add = (key: string) => commands.addKitchenUnit(key, { placementWall: back, placementAlong: 200, beside: 'row' })!;
  const wallOf = (c: EditorCabinet) => room.walls.find(w => standsAgainst(room, w.id, c, c.state))?.id;
  const first = add('base');
  assert.equal(wallOf(first), back, 'the first one stands on the wall in view');
  const drawers = add('drawers');
  assert.equal(wallOf(drawers), back); near(Math.abs(drawers.x - first.x), (first.state.w + drawers.state.w) / 2, 'right beside the first');
  // A piece that is no kitchen unit is chosen: the row is joined all the same.
  s.wardrobes.push({ ...unit(50, 'base', 0, 200), state: createEditorState(platform, 'reach') } as never); s.activeWardrobe = 50; s.nextWardrobeId = 51;
  const wall = add('upper');
  assert.equal(wallOf(wall), back, 'a wall cabinet hangs on the same wall'); near(wall.y, 142, 'at its own height, over the row');
  s.wardrobes = s.wardrobes.filter(c => c.id !== 50);
  const tall = add('tall');
  near(tall.y, 0, 'a tall one stands on the floor'); assert.equal(wallOf(tall), back, 'in the row');
  const walls: (string | undefined)[] = [];
  for (let n = 0; n < 30 && (!n || walls.at(-1)); n++) walls.push(wallOf(add('base')));
  assert.ok(new Set(walls.filter(Boolean)).size > 1, 'the row is full: it goes on to another wall');
  assert.equal(walls.at(-1), undefined, 'no wall has a place');
  const last = s.wardrobes.at(-1)!;
  near(last.x, Math.round((bounds.x0 + bounds.x1) / 2), 'the middle of the room'); near(last.z, Math.round((bounds.z0 + bounds.z1) / 2), 'across too');
});

test('a unit added with no row asked for goes straight into the middle of the room, with no search for a place', () => {
  const room = rectangleStudio(400, 300, 260), s: EditorScene = { ...scene(unit(1, 'base', 0, 0, 0, 60, 'sink')), studio: room };
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, initialDesign: preset => createEditorState(platform, preset) });
  const bounds = studioBounds(room)!;
  const added = commands.addKitchenUnit('upper', { placementWall: room.walls[0]!.id, placementAlong: 50, beside: false })!;
  near(added.x, Math.round((bounds.x0 + bounds.x1) / 2), 'the middle of the room'); near(added.z, Math.round((bounds.z0 + bounds.z1) / 2), 'across too');
  near(added.y, 142, 'a wall unit still hangs at its height');
  assert.equal(s.activeWardrobe, added.id, 'the new unit is selected');
});

test('Add furniture puts a unit inside an L-shaped room, as near its middle as the walls allow', () => {
  // The middle of an L-shaped room's bounds lies outside it, in the corner the L leaves out.
  const L = createStudio('l-shaped'), at: Record<string, [number, number]> = { c1: [-256, -6], c2: [256, -6], c3: [256, 94], c4: [-156, 94], c5: [-156, 444], c6: [-256, 444] };
  const room = { ...L, openings: [], corners: L.corners.map(c => ({ ...c, x: at[c.id]![0], z: at[c.id]![1] })) }, floor = boundedRoomPolygons(room)[0]!.map(p => ({ x: p.x, y: p.z })), s: EditorScene = { ...scene(), studio: room };
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, initialDesign: preset => createEditorState(platform, preset) });
  const bounds = studioBounds(room)!, middle = { x: (bounds.x0 + bounds.x1) / 2, z: (bounds.z0 + bounds.z1) / 2 };
  assert.ok(!containsPoint(floor, { x: middle.x, y: middle.z }), 'the bounds\' middle is outside the room');
  for (const unitKey of ['base', 'upper', 'tall', 'laundry-dryer']) {
    const added = commands.addKitchenUnit(unitKey, { beside: false })!;
    assert.ok(containsPoint(floor, { x: added.x, y: added.z }), `${unitKey}: its middle is in the room`);
    assert.equal(pieceOf(PLATFORM_STUDIO, added).obstruction(roomOf(PLATFORM_STUDIO, room))?.what === 'wall', false, `${unitKey}: it runs into no wall`);
  }
});

test('dragging a unit to a neighbour: a front almost in line does not stop it closing the gap', () => {
  // The second unit stands 3 cm from the first and 0.4 cm out of line: both snaps apply, not just the smaller one.
  const s = scene(unit(1, 'base', 0), { ...unit(2, 'base', 63), z: 0.4 });
  const commands = createSceneCommands(() => s, { studioCtx: platformPort });
  const pose = commands.alignSnap(s.wardrobes[1]!, 6);
  near(pose.x, 60, 'touching the first unit'); near(pose.z, 0, 'and its front in line');
  // Pressed to a wall (depth = false) the unit keeps the wall's line and only closes the gap.
  const wall = commands.alignSnap(s.wardrobes[1]!, 6, false);
  near(wall.x, 60, 'touching'); near(wall.z, 0.4, 'depth left to the wall');
});

test('a gap between two kitchen units is filled by widening the unit between them, whatever the split', () => {
  // 2.4 cm to the unit on one side and 2.6 cm to the one on the other: neither a centred nor a one-sided growth fits.
  const s = scene({ ...unit(1, 'base', 62.4), id: 1 }, unit(2, 'base', 0), unit(3, 'base', 125));
  s.activeWardrobe = 1;
  let checkpoints = 0;
  const commands = createSceneCommands(() => s, { studioCtx: platformPort, checkpoint: () => checkpoints++ });
  near(commands.fillableSpace(), 5, 'the room beside it');
  assert.equal(commands.fillSpace(), true);
  const middle = s.wardrobes[0]!;
  near(middle.state.w, 65, 'as wide as the room');
  near(middle.x, 62.5, 'between its neighbours');
  assert.equal(checkpoints, 1, 'one undo step');
  assert.equal(kitchenRuns(PLATFORM_STUDIO, s.wardrobes).length, 1, 'the three units are one run again');
  assert.equal(commands.fillSpace(), false, 'nothing left to fill');
  assert.equal(createSceneCommands(() => scene(unit(1, 'base', 0)), { studioCtx: platformPort }).fillableSpace(), 0, 'a lone unit has no gap beside it');
});

test('a unit put against a neighbour stays there however far out the view is zoomed', () => {
  // Touching the unit on its left, 4 cm from the one on its right: the snap tolerance grows as the view zooms out
  // (it is a number of screen pixels), and touching the right one would have pulled it away from the left.
  const s = scene(unit(1, 'base', -60), unit(2, 'base', 0), unit(3, 'base', 64));
  s.activeWardrobe = 2;
  const commands = createSceneCommands(() => s, { studioCtx: platformPort });
  for (const tolerance of [0.5, 1, 3, 6, 15]) {
    const pose = commands.alignSnap(s.wardrobes[1]!, tolerance);
    near(pose.x, 0, `x at tolerance ${tolerance}`);
  }
  // Still snaps to touch a neighbour when it is not touching anything.
  const free = scene(unit(1, 'base', 0), unit(2, 'base', 63));
  near(createSceneCommands(() => free, { studioCtx: platformPort }).alignSnap(free.wardrobes[1]!, 6).x, 60, 'closes a free gap');
});


test('side copies preserve exact contact at fractional positions and rotated walls', () => {
  for (const angle of [0, 15, 30, 45, 90, 135]) for (const side of [-1, 1] as const) {
    const original = { ...unit(1, 'upper', .12345678, -55.123456789, angle), y: 142.123456789 };
    original.state.h = 117.4;
    const s = scene(original), commands = createSceneCommands(() => s, { studioCtx: platformPort });
    assert.equal(commands.arrayKitchenUnit(1, side), 1, `one copy at angle ${angle}, side ${side}`);
    const copy = s.wardrobes[1]!, expected = besidePose(original, original.state.w, original.state.d, side);
    near(copy.x, expected.x, 'exact side position'); near(copy.z, expected.z, 'same back line');
    assert.equal(copy.y, original.y, 'height is preserved without rounding');
    assert.equal(commands.arrayKitchenUnit(2, side), 2, 'the same side can continue extending the run');
  }
});

test('extending a run with + fits a narrower cabinet (>= 30 cm), a filler cover (< 30 cm), or a corner cover in a dead corner pocket', async () => {
  const { isCoverUnit } = await import('../../src/design/domain/kitchen/kitchen-units');
  // 1. A 45 cm gap before another cabinet: fits a 45 cm cabinet.
  const s1 = scene(unit(1, 'base', 0, 0, 0, 60, 'base'), unit(2, 'base', 105, 0, 0, 60));
  const cmd1 = createSceneCommands(() => s1, { studioCtx: platformPort });
  const fitted = cmd1.extendKitchenRun(1)!;
  assert.ok(fitted, 'fits a narrower cabinet into the 45 cm gap');
  near(fitted.state.w, 45, '45 cm wide');
  assert.equal(isCoverUnit(fitted.state), false, 'a 45 cm unit is a working cabinet, not a cover');
  assert.ok(fitted.state.secs[0]!.every(it => !hasTrait(it.k, 'appliance')), 'the fitted storage cabinet keeps its contents');
  assert.deepEqual(kitchenSpans(PLATFORM_STUDIO, s1.wardrobes).filter(x => x.kind === 'worktop').map(x => x.length), [165], 'one continuous worktop over all three');

  // 2. An 18 cm gap where a proper cabinet (< 30 cm) cannot fit: places an 18 cm filler cover.
  const s2 = scene(unit(1, 'base', 0, 0, 0, 60), unit(2, 'base', 78, 0, 0, 60));
  const cmd2 = createSceneCommands(() => s2, { studioCtx: platformPort });
  const filler = cmd2.extendKitchenRun(1)!;
  assert.ok(filler, 'fits a cover into the 18 cm gap');
  near(filler.state.w, 18, '18 cm wide');
  assert.equal(isCoverUnit(filler.state), true, 'uses a flush cover unit when < 30 cm is left');
  assert.deepEqual(kitchenSpans(PLATFORM_STUDIO, s2.wardrobes).filter(x => x.kind === 'worktop').map(x => x.length), [138], 'continuous worktop bridges across the cover');

  // 3. A 58 x 58 cm dead corner pocket blocked in front by a perpendicular kitchen cabinet (d = 58 cm): places a 58 cm corner cover.
  // The return reserves its required 50 mm corner strip before the 60 cm module: room for the bar handles (cornerLeast).
  // Unit 1 stands at x: -30..30, z: -29..29 facing +z (angle 0).
  // Perpendicular Unit 2 (d = 58 cm) stands at x: 30..88, z: 35.8..95.8 facing -x (angle -90), right in front of the corner pocket (x: 30..88, z: -29..29).
  // Reserve 50 mm beyond the neighbouring 18 mm finished front, not just the carcass.
  const s3 = scene(unit(1, 'base', 0, 0, 0, 60), unit(2, 'base', 59, 65.8, -90, 60));
  const cmd3 = createSceneCommands(() => s3, { studioCtx: platformPort });
  const cornerCover = cmd3.extendKitchenRun(1)!;
  assert.ok(cornerCover, 'places a unit into the corner pocket');
  near(cornerCover.state.w, 58, 'fills the 58 cm corner pocket behind the perpendicular run');
  assert.equal(isCoverUnit(cornerCover.state), true, 'places an empty corner cover because the perpendicular run stands in front of it');
  assert.deepEqual(kitchenSpans(PLATFORM_STUDIO, s3.wardrobes).filter(x => x.kind === 'worktop' && x.units.includes(1)).map(x => x.length), [118], 'worktop continues into the corner');

  // 4. Ceiling-height wall cabinets (h = 117.4 cm at y = 143 cm in a 260 cm room, or with a slight height offset from a neighbour) still extend on the free side.
  const u1 = { ...unit(1, 'upper', 0, -100, 0, 60), y: 143 }; u1.state.h = 117.4;
  const u2 = { ...unit(2, 'upper', 60, -100, 0, 60), y: 142 }; u2.state.h = 117.4;
  const s4: EditorScene = { ...scene(u1, u2), studio: rectangleStudio(400, 300, 260), activeWardrobe: 2 };
  const cmd4 = createSceneCommands(() => s4, { studioCtx: platformPort });
  const addedLeft = cmd4.extendKitchenRun(-1)!;
  assert.ok(addedLeft, 'extends the wall cabinet run to the left even at ceiling clearance height and across a 1 cm y offset');
  near(addedLeft.x, -60, 'placed to the left of the leftmost wall unit in the run');
  near(addedLeft.state.w, 60, 'full 60 cm copy fits in the 170 cm clear space to the left wall');
});

