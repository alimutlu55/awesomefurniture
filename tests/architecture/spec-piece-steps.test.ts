import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { specOffer } from '../../src/spec/application/spec-offer';
import { plannedByApp } from '../../src/spec/application/spec-piece-layout';
import { whichRoomPiece } from '../../src/spec/application/spec-room-piece-checks';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import type { DesignSpec, SpecEdit, SpecProblem, SpecRoom, SpecStorage, SpecWardrobe } from '../../src/spec/domain/design-spec';
import { completeProfile } from '../helpers/complete-profile';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { PLATFORM_OFFER } from './platform-offer';

/**
 * A piece and a room piece of a spec are built in steps, and what is wrong is said in the order of those steps. Each row
 * has two things wrong at once, one for each of two neighbouring steps: the first is said and the piece stops there, or,
 * where the build goes on (sizes and wall, methods, strips, steps, opening stops), both are said, in that order.
 */
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const offerOf = (changes: object) => {
  const result = resolveCatalog(completeProfile(changes) as never, { business: 'test' });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return specOffer(result.catalog);
};
/** Regular wardrobes with slab fronts, bars, no sliding doors, a 3 mm reveal, and two storage pieces. */
const NARROW = offerOf({
  collections: { 'wardrobe-shapes': { allow: ['regular'] }, 'sliding-systems': { allow: [] }, handles: { allow: ['bar'] }, 'front-styles': { allow: ['slab'] }, 'piece-presets': { allow: ['chest', 'bookcase'] } },
  parameters: { frontReveal: { min: 3, max: 3, defaults: { wardrobe: 3, kitchen: 3 } } },
});
const KITCHENS = offerOf({ collections: { 'furniture-kinds': { allow: ['kitchen'] }, 'wardrobe-shapes': { allow: ['regular'] } } });

type Offer = ReturnType<typeof specOffer>;
const ROOM = { width: 400, depth: 340, height: 255 };
const build = (spec: object, options: { offer?: Offer; sketch?: boolean; onto?: ReturnType<typeof projectToScene> } = {}) => {
  const { offer = PLATFORM_OFFER, onto, ...rest } = options;
  return buildFromSpec({ specVersion: 1, ...spec } as DesignSpec, 'steps', { offer, ...rest, ...(onto ? { onto } : {}) });
};
const problemsOf = (built: ReturnType<typeof buildFromSpec>): readonly SpecProblem[] => built.ok ? [] : built.problems;
const said = (...lines: readonly (readonly [path: string, message: string])[]) => lines.map(([path, message]) => ({ path, message }));

const AT_WALL = { against: 1, from: 0, width: 200, height: 220, depth: 60 };
const wardrobe = (extra: Partial<SpecWardrobe>) => ({ room: ROOM, wardrobes: [{ ...AT_WALL, ...extra }] });
const storage = (extra: Partial<SpecStorage>) => ({ room: ROOM, storage: [{ piece: 'chest', against: 1, from: 0, ...extra }] });
/** Boards that cannot stand: an upright further along than the piece is wide. */
const BAD_LAYOUT = { axis: 'v', at: 900, a: { fill: 'rail', front: 'open' }, b: { fill: 'shelves', front: 'open' } } as const;
const BAD_CORNERS = { r: 90, topLeft: true };
const WIDE_AT_390 = 'Free on wall 1 at its height: from 0 to 400.';
const UNKNOWN_STYLE = 'Unknown front style "nope": use slab, shaker, profiled, rail, rounded, slim, fluted, slatted, arched.';
const CORNER_LEG = 'Choose 15.3–60 cm here: anything else cannot be built.';

const PIECES: readonly { name: string; spec: object; offer?: Offer; sketch?: boolean; says: readonly SpecProblem[] }[] = [
  // What it is: its preset, its kind, its shape, each before the next and before its sizes.
  { name: 'an unknown preset, and a size', spec: storage({ piece: 'nope', height: 5 }), offer: NARROW,
    says: said(['storage[0].piece', 'There is no storage piece "nope": use "chest" (Chest of drawers), "bookcase" (Bookcase).']) },
  { name: 'a preset that is known and not offered, and a size', spec: storage({ piece: 'sideboard', height: 5 }), offer: NARROW,
    says: said(['storage[0].piece', 'There is no storage piece "sideboard": use "chest" (Chest of drawers), "bookcase" (Bookcase).']) },
  { name: 'a kind that is not offered, and a shape', spec: wardrobe({ shape: 'attic' }), offer: KITCHENS, says: said(['wardrobes[0]', 'Wardrobes are not offered here.']) },
  { name: 'a shape that is not offered, and a size', spec: wardrobe({ shape: 'attic', width: 5 }), offer: NARROW, says: said(['wardrobes[0].shape', 'The Attic shape is not offered here.']) },
  // Its sizes, wall, place and side are said together.
  { name: 'three sizes, the wall and the place', spec: wardrobe({ width: 5, height: 900, depth: 2, against: 9, place: { x: 0, z: 0 } }), says: said(
    ['wardrobes[0].width', "A wardrobe's width must be 20–600 cm."], ['wardrobes[0].height', "A wardrobe's height must be 40–300 cm."], ['wardrobes[0].depth', "A wardrobe's depth must be 15–90 cm."],
    ['wardrobes[0].against', 'The room has no wall 9; its walls are 1, 2, 3, 4.'], ['wardrobes[0].place', 'A piece stands either against a wall or at a place: give one.']) },
  { name: 'a size, a place that fills, and a side of no wall', spec: { room: ROOM, wardrobes: [{ width: 5, place: { x: 0, z: 0 }, fill: true, side: 'back' }] }, says: said(
    ['wardrobes[0].width', "A wardrobe's width must be 20–600 cm."], ['wardrobes[0].place', 'A piece stands either against a wall or at a place: give one.'],
    ['wardrobes[0].side', '"side" is a face of the wall it stands against: give "against" with it.']) },
  { name: 'a size of a storage piece, and a wall without a room', spec: { storage: [{ piece: 'chest', height: 5, against: 1 }] }, says: said(
    ['storage[0].height', "A chest of drawers's height must be 60–300 cm."], ['storage[0].against', 'A wardrobe against a wall needs a room: add one under "room".']) },
  // Then it is added where there is room for it, and each step from here on ends it.
  { name: 'a size, and no room at its place on the wall', spec: wardrobe({ from: 390, depth: 2 }), says: said(['wardrobes[0].depth', "A wardrobe's depth must be 15–90 cm."]) },
  { name: 'no room on the wall, and shelves it does not have', spec: storage({ from: 390, keeps: 'books' }),
    says: said(['storage[0].from', `The chest of drawers does not fit there on wall 1: Chest of drawers does not fit on the selected wall. ${WIDE_AT_390}`]) },
  { name: 'no room on the wall, and its layout', spec: wardrobe({ from: 390, layout: BAD_LAYOUT }),
    says: said(['wardrobes[0].from', `The wardrobe does not fit there on wall 1: Wardrobe does not fit on the selected wall. ${WIDE_AT_390}`]) },
  { name: 'shelves it does not have, and a height to hang at', spec: storage({ keeps: 'books', bottom: 40 }), says: said(['storage[0].keeps', 'This chest of drawers opens with no shelves: leave out "keeps".']) },
  { name: 'a height to hang at, and its place', spec: { room: ROOM, storage: [{ piece: 'chest', bottom: 40, place: { x: 200, z: 100 } }] },
    says: said(['storage[0].bottom', 'The chest of drawers stands on the floor: only a piece that hangs on its wall is hung at a height.']) },
  { name: 'its place, and its layout', spec: { room: ROOM, wardrobes: [{ width: 200, height: 220, place: { x: 200, z: 100 }, layout: BAD_LAYOUT }] },
    says: said(['wardrobes[0].place', 'The wardrobe does not fit there: The wardrobe runs into a wall. Move it into the room.']) },
  // What goes in it: drawn, or planned by Auto design.
  { name: 'no sketch here, and a shape no layout is drawn in', spec: wardrobe({ shape: 'sloped', layout: BAD_LAYOUT }), sketch: false, says: said(['wardrobes[0].layout', 'Sketch is not available here.']) },
  { name: 'a shape no layout is drawn in, and the layout', spec: wardrobe({ shape: 'sloped', layout: BAD_LAYOUT }),
    says: said(['wardrobes[0].layout', 'A drawn layout needs a regular wardrobe: leave out "shape", or the ceiling over it.']) },
  { name: 'its layout, and its handle', spec: wardrobe({ layout: BAD_LAYOUT, handle: { kind: 'nope' } }), says: said(['wardrobes[0].layout.b', 'Two boards overlap here: move one of them.']) },
  { name: 'nothing Auto design can plan, and its handle', spec: { room: ROOM, wardrobes: [{ against: 1, width: 40, height: 40, depth: 30, for: { long: 5 }, handle: { kind: 'nope' } }] },
    says: said(['wardrobes[0].for', 'Auto design found no layout for this wardrobe. Make it larger or ask for less.']) },
  // Its fronts: what the business does not offer, then what is wrong with them.
  { name: 'no sliding doors here, and its handle', spec: wardrobe({ fronts: { sliding: {} }, handle: { kind: 'knob' } }), offer: NARROW, says: said(['wardrobes[0].fronts.sliding', 'Sliding doors are not offered here.']) },
  { name: 'every item that is not offered, and the reveal', offer: NARROW, spec: wardrobe({ doors: 'hinged', handle: { kind: 'knob' }, fronts: { reveal: 2, style: 'shaker', leaves: { '0.0': { style: 'shaker' } } } }),
    says: said(['wardrobes[0].handle.kind', 'Knob is not offered here: use bar.'], ['wardrobes[0].fronts.style', 'Shaker is not offered here: use slab.'], ['wardrobes[0].fronts.leaves.0.0.style', 'Shaker is not offered here: use slab.']) },
  { name: 'the reveal, and its corners', spec: wardrobe({ doors: 'hinged', fronts: { reveal: 2 }, corners: BAD_CORNERS }), offer: NARROW, says: said(['wardrobes[0].fronts.reveal', 'Front reveal is 3–3 mm here.']) },
  { name: 'a handle and a finish that are not offered, and fronts that are wrong', spec: wardrobe({ handle: { kind: 'nope', finish: 'pink' }, fronts: { style: 'nope' } }), says: said(
    ['wardrobes[0].handle.kind', 'nope is not offered here: use bar, knob, edge, recessed, profile, full, bridge, bow, tbar.'],
    ['wardrobes[0].handle.finish', 'pink is not offered here: use matte_black, brushed_brass, anodized_champagne, handleless_tip_on, satin_nickel, dark_bronze.']) },
  { name: 'fronts that are wrong twice, and its corners', spec: wardrobe({ fronts: { style: 'nope', leaves: { '9.0': {} } }, corners: BAD_CORNERS }), says: said(['wardrobes[0].fronts', UNKNOWN_STYLE]) },
  // How it is finished: its corners end it, everything after them is said.
  { name: 'its corners, and its methods', spec: wardrobe({ corners: BAD_CORNERS, methods: { carcass: 'nope' } }), says: said(['wardrobes[0].corners', CORNER_LEG]) },
  { name: 'its methods, strips, steps and opening stops',
    spec: wardrobe({ from: 20, methods: { carcass: 'nope', nope: 'x' }, strips: { left: 90 }, steps: [{ do: 'bays', count: 99 }, { do: 'bays' }], openingStops: ['9.9.9'] }),
    says: said(['wardrobes[0].methods.carcass', 'Carcass: no method nope'], ['wardrobes[0].methods.nope', 'nope is not a way of building a person chooses'],
    ['wardrobes[0].strips.left', 'No wall is close enough beside this piece for a filler strip.'], ['wardrobes[0].steps[0].count', 'How many bays: a number from 1 to 6.'], ['wardrobes[0].openingStops', 'No hinged leaf at 9.9.9.']) },
  { name: 'a strip of a wardrobe that fills its wall, before and after it is fitted, and its opening stops', spec: { room: ROOM, wardrobes: [{ against: 1, strips: { left: 90 }, openingStops: ['9.9.9'] }] }, says: said(
    ['wardrobes[0].strips.left', 'No wall is close enough beside this piece for a filler strip.'], ['wardrobes[0].strips.left', 'Choose 30–150 mm here: anything else cannot be built.'],
    ['wardrobes[0].openingStops', 'No hinged leaf at 9.9.9.']) },
  // One piece that stops does not stop the next, and what was added of it stays in its way.
  { name: 'two wardrobes and a storage piece',
    spec: { room: ROOM, wardrobes: [{ ...AT_WALL, corners: BAD_CORNERS }, { ...AT_WALL, from: 210, width: 180, fronts: { style: 'nope' } }], storage: [{ piece: 'chest', side: 'back' }] },
    says: said(['wardrobes[0].corners', CORNER_LEG], ['wardrobes[1].fronts', UNKNOWN_STYLE], ['storage[0].side', '"side" is a face of the wall it stands against: give "against" with it.']) },
  { name: 'a wardrobe that stopped, and one in its place', spec: { room: ROOM, wardrobes: [{ ...AT_WALL, corners: BAD_CORNERS }, AT_WALL] }, says: said(['wardrobes[0].corners', CORNER_LEG],
    ['wardrobes[1].from', 'The wardrobe does not fit there on wall 1: The wardrobe of this change is in the way, from 0 to 200 on wall 1. Free on wall 1 at its height: from 200 to 400.']) },
];
for (const { name, spec, says, ...options } of PIECES) test(`a piece · ${name}`, () => assert.deepEqual(problemsOf(build(spec, options)), says));

/** A room with a basin and a toilet on wall 1 and a desk in the middle, for what is changed in one. */
function furnished() {
  const built = build({ room: { ...ROOM, fixtures: [{ kind: 'basin', wall: 1, at: 60 }, { kind: 'toilet', wall: 1, at: 300 }], furnishings: [{ kind: 'desk', place: { x: 0, z: 200 } }] } });
  assert.ok(built.ok, JSON.stringify(problemsOf(built)));
  return projectToScene(built.project);
}
type RoomPieces = Pick<SpecRoom, 'fixtures' | 'furnishings'>;
const inRoom = (room: RoomPieces, there: boolean) => there ? build({ room }, { onto: furnished() }) : build({ room: { ...ROOM, ...room } });
const FIXTURE_KINDS = 'use "toilet" (Toilet), "basin" (Basin), "mirror" (Mirror), "coat-hooks" (Coat hooks).';
const CERAMICS = 'There is no ceramic finish "nope": use "gloss-white", "matt-white", "stone", "matt-black".';
const RUNS_INTO_WALL = 'The desk and chair runs into a wall. Move it into the room.';
const CORNER_PLACE = { x: 190, z: 20, turn: 45 };

const ROOM_PIECES: readonly { name: string; room: RoomPieces; there?: boolean; says: readonly SpecProblem[] }[] = [
  // Which one it is, then the rules of where it goes.
  { name: 'one the room has not, and its kind', there: true, room: { fixtures: [{ change: 7, kind: 'nope' }] }, says: said(['room.fixtures[0].change', 'The room has no fixture 7; it has 1 to 2, as the report lists them.']) },
  { name: 'one of none, and its kind', room: { furnishings: [{ change: 1, kind: 'nope' }] }, says: said(['room.furnishings[0].change', 'The room has no furnishing to change.']) },
  { name: 'an unknown kind, and its place', room: { fixtures: [{ kind: 'nope', place: { x: 0, z: 0 } }] }, says: said(['room.fixtures[0].kind', `There is no fixture "nope": ${FIXTURE_KINDS}`]) },
  { name: 'another kind, and another wall', there: true, room: { fixtures: [{ change: 1, kind: 'toilet', wall: 2 }] }, says: said(['room.fixtures[0].kind', 'One already in the room keeps its kind: take it out and add the other.']) },
  { name: 'another wall, and a place', there: true, room: { fixtures: [{ change: 1, wall: 2, place: { x: 0, z: 0 } }] },
    says: said(['room.fixtures[0].wall', 'A fixture moves along its own wall ("at"): to put it on another wall, take it out and add one there.']) },
  { name: 'a wall for a furnishing that is there, and a place', there: true, room: { furnishings: [{ change: 1, wall: 9, place: { x: 0, z: 0 } }] },
    says: said(['room.furnishings[0].wall', 'A furnishing already in the room is moved with "place": its middle on the floor (x, z) and its turn.']) },
  { name: 'along a wall for a furnishing that is there, and its type', there: true, room: { furnishings: [{ change: 1, at: 9, type: 'nope' }] },
    says: said(['room.furnishings[0].at', 'A furnishing already in the room is moved with "place": its middle on the floor (x, z) and its turn.']) },
  { name: 'a place for a fixture, and no wall', room: { fixtures: [{ kind: 'basin', place: { x: 0, z: 0 } }] }, says: said(['room.fixtures[0].place', 'A fixture is fitted to a wall: give "wall" and "at".']) },
  { name: 'a place beside a wall, and a wall the room has not', room: { furnishings: [{ kind: 'desk', wall: 9, place: { x: 0, z: 0 } }] }, says: said(['room.furnishings[0].place', 'A furnishing goes by a wall or at a place: give one.']) },
  { name: 'one taken out, with another wall', there: true, room: { fixtures: [{ change: 1, remove: true, wall: 2 }] },
    says: said(['room.fixtures[0].wall', 'A fixture moves along its own wall ("at"): to put it on another wall, take it out and add one there.']) },
  { name: 'no wall, and its type', room: { fixtures: [{ kind: 'basin', type: 'nope' }] }, says: said(['room.fixtures[0].wall', 'A basin is fitted to a wall: give "wall".']) },
  { name: 'a wall the room has not, and its type', room: { fixtures: [{ kind: 'basin', wall: 9, type: 'nope' }] }, says: said(['room.fixtures[0].wall', 'The room has no wall 9; its walls are 1, 2, 3, 4.']) },
  // Then it is there, and how it is fitted, sized, turned, placed and finished ends it one by one.
  { name: 'its type, and its setup', room: { fixtures: [{ kind: 'toilet', wall: 1, type: 'nope', setup: 'nope' }] }, says: said(['room.fixtures[0].type', 'A toilet comes as "wall-hung", "back-to-wall", "close-coupled".']) },
  { name: 'its setup, and its width', room: { fixtures: [{ kind: 'toilet', wall: 1, setup: 'nope', width: 900 }] },
    says: said(['room.fixtures[0].setup', 'A toilet is fitted as "visible", "back-to-wall", "wall-hung", "wall-hung-full", "wall-hung-in-wall".']) },
  { name: 'a setup of a kind with none, and its place', room: { furnishings: [{ kind: 'desk', setup: 'nope', place: CORNER_PLACE }] }, says: said(['room.furnishings[0].setup', 'A desk and chair has no setups: choose its "type".']) },
  { name: 'a width it cannot be at its place, and its finish', room: { furnishings: [{ kind: 'desk', place: { x: 0, z: 200 }, width: 900, finish: { nope: 'x' } }] },
    says: said(['room.furnishings[0].place', "The desk and chair's width must be 70–200 cm."]) },
  { name: 'its place, and its finish', room: { furnishings: [{ kind: 'desk', place: CORNER_PLACE, finish: { nope: 'x' } }] }, says: said(['room.furnishings[0].place', RUNS_INTO_WALL]) },
  { name: 'its width, its depth, and its turn', room: { fixtures: [{ kind: 'basin', wall: 1, width: 900, depth: 900, turn: 90 }] }, says: said(['room.fixtures[0].width', "The basin's width must be 35–120 cm."]) },
  { name: 'its turn, and its finish', room: { fixtures: [{ kind: 'basin', wall: 1, turn: 90, finish: { nope: 'x' } }] },
    says: said(['room.fixtures[0].turn', 'A fixture stays square to its wall: only a furnishing is turned.']) },
  { name: 'where a fixture that is there is moved to, and its finish', there: true, room: { fixtures: [{ change: 1, at: 300, finish: { nope: 'x' } }] },
    says: said(['room.fixtures[0].at', 'The toilet and the basin overlap. Move one of them along the wall.']) },
  { name: 'where a furnishing that is there is moved to, and its finish', there: true, room: { furnishings: [{ change: 1, place: { x: 190, z: 0 }, finish: { nope: 'x' } }] }, says: said(['room.furnishings[0].place', RUNS_INTO_WALL]) },
  { name: 'two finishes, and a place on the wall that is taken',
    room: { fixtures: [{ kind: 'basin', wall: 1, at: 200 }, { kind: 'basin', wall: 1, at: 200, finish: { ceramic: 'nope', nope: 'x' } }] }, says: said(['room.fixtures[1].finish.ceramic', CERAMICS]) },
  { name: 'a finish group it has not', room: { fixtures: [{ kind: 'basin', wall: 1, finish: { nope: 'x' } }] }, says: said(['room.fixtures[0].finish.nope', 'A basin\'s finishes are "ceramic", "metal", "front".']) },
  { name: 'a place on the wall that is taken, said once it is finished', room: { fixtures: [{ kind: 'basin', wall: 1, at: 200 }, { kind: 'basin', wall: 1, at: 200, finish: { ceramic: 'stone' } }] },
    says: said(['room.fixtures[1].at', 'There is no room for the basin there: the nearest free place is at 140 cm.']) },
  { name: 'two fixtures, each with one thing wrong', room: { fixtures: [{ kind: 'basin', wall: 1, type: 'nope' }, { kind: 'nope' }] }, says: said(
    ['room.fixtures[0].type', 'A basin comes as "wall-hung", "pedestal", "vanity", "countertop".'], ['room.fixtures[1].kind', `There is no fixture "nope": ${FIXTURE_KINDS}`]) },
];
for (const { name, room, there = false, says } of ROOM_PIECES) test(`a room piece · ${name}`, () => assert.deepEqual(problemsOf(inRoom(room, there)), says));

test('a piece changed until it reaches the ceiling hears which of its new sizes, or its height on the wall, does', () => {
  const built = build({ room: { width: 300, depth: 110, height: 230 }, ceilings: [{ wall: 3, shape: 'slope' }], storage: [{ piece: 'wall-shelves', against: 1, from: 60 }] });
  assert.ok(built.ok, JSON.stringify(problemsOf(built)));
  const refused = (change: Partial<SpecEdit>) => problemsOf(build({ edit: [{ piece: 1, against: 3, ...change }] }, { onto: projectToScene(built.project) }));
  const why = 'The ceiling is in the way: the room is 230 cm high.';
  assert.deepEqual(refused({ depth: 60 }), said(['edit[0].depth', `It cannot be 60 cm in depth there. ${why}`]));
  assert.deepEqual(refused({ depth: 60, width: 120 }), said(['edit[0].depth', `It cannot be 60 cm in depth there. ${why}`]), '120 cm wide it is under the ceiling');
  assert.deepEqual(refused({ depth: 60, height: 60 }), said(['edit[0].depth', `It cannot be 60 cm in depth there. ${why}`]), 'it is 60 cm high already');
  assert.deepEqual(refused({ bottom: 150 }), said(['edit[0].bottom', `It cannot be 150 cm off the floor there. ${why}`]));
});

test('a room piece without a room is refused once its kind is known', () => {
  assert.deepEqual(whichRoomPiece('furnishing', { kind: 'desk' }, 'here', [], undefined), { refused: { path: 'here', message: 'A desk and chair needs a room: add one under "room".' } });
  assert.deepEqual(whichRoomPiece('fixture', { kind: 'nope' }, 'here', [], undefined), { refused: { path: 'here.kind', message: `There is no fixture "nope": ${FIXTURE_KINDS}` } });
});

const studioOf = (built: ReturnType<typeof buildFromSpec>) => {
  assert.ok(built.ok, JSON.stringify(problemsOf(built)));
  return projectToScene(built.project)!.studio!;
};
test('a fixture is taken out whatever else is given of it, its type unread', () => {
  const studio = studioOf(inRoom({ fixtures: [{ change: 1, remove: true, type: 'nope' }] }, true));
  assert.deepEqual(studio.fixtures?.map(f => f.kind), ['toilet']);
});
test('fixtures keep the numbers the report gave them, whatever the change takes out before', () => {
  const studio = studioOf(inRoom({ fixtures: [{ change: 1, remove: true }, { change: 2, at: 100 }] }, true));
  assert.deepEqual(studio.fixtures?.map(f => [f.kind, Math.round(f.offset)]), [['toilet', 106]]);
});
test('a furnishing at a place is as it was set down there: a turn beside the place is not kept', () => {
  const angles = (piece: object, there = false) => studioOf(inRoom({ furnishings: [piece] }, there)).furnishings!.map(f => f.angle);
  assert.deepEqual(angles({ kind: 'desk', place: { x: 0, z: 200 }, turn: 90 }), [0]);
  assert.deepEqual(angles({ kind: 'desk', place: { x: 0, z: 200, turn: 45 }, turn: 90 }), [45]);
  assert.deepEqual(angles({ change: 1, turn: 90 }, true), [90], 'without a place it is turned where it stands');
});

test('a drawn layout’s doors follow its spaces: "hinged" hangs none, "glass" glazes the ones it has', () => {
  const doors = (front: 'open' | 'door', asked: 'hinged' | 'glass') => {
    const built = build(wardrobe({ width: 60, layout: { fill: 'shelves', count: 4, front }, doors: asked }));
    assert.ok(built.ok, JSON.stringify(problemsOf(built)));
    return projectToScene(built.project)!.wardrobes[0]!.state.doors;
  };
  assert.deepEqual([doors('open', 'hinged'), doors('open', 'glass'), doors('door', 'hinged'), doors('door', 'glass')], ['none', 'none', 'hinged', 'glass']);
});
test('the app plans a piece that says what it should hold, or asks for it, and never a drawn one', () => {
  const holds = { for: { shirts: 5 } }, layout = { fill: 'shelves', front: 'open' } as const;
  const planned = ([{}, holds, { ...holds, autoDesign: false }, { autoDesign: true }, { ...holds, layout }, { autoDesign: true, layout }] as SpecWardrobe[]).map(w => plannedByApp({ w }));
  assert.deepEqual(planned, [false, true, false, true, false, false]);
});
