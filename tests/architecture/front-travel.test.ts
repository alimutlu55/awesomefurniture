import { inTheWay } from '../../src/layout/domain/drawings/obstacles';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createFrontMotionState } from '../../src/view-3d/presentation/front-motion-state';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { makeFrontTravel } from '../../src/build/domain/make-front-travel';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { Group } from 'three';
import { createFrontAnimation, registerFront } from '../../src/view-3d/presentation/front-animation';
import { makePiece } from '../../src/build/domain/make-parts';
import { frontSolids, type MovingFront, solveFrontTravel } from '../../src/build/domain/wardrobe/front-travel';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platform = studioContext(platformCatalog());

const design = { ...createEditorState(platform), w: 60, h: 180, d: 60, n: 1, doors: 'none' as const,
  secs: [[{ k: 'drawer' as const, h: 20 }], [], [], [], [], []] };
const cabinet = { id: 1, name: 'Drawer cabinet', x: 0, y: 0, z: 0, angle: 0, design };
const neighbor = { ...cabinet, id: 2, z: 70, design: { ...design, secs: [[], [], [], [], [], []] } };

test('Make stops a drawer before the cabinet across the aisle', () => {
  const input = { pieces: [cabinet, neighbor] }, piece = makePiece(PLATFORM_STUDIO, input, cabinet.id)!;
  const index = piece.boards.findIndex(b => b.name === 'Drawer front');
  const motion = piece.motions[index];
  assert.ok(motion?.kind === 'slide');
  const frontZ = piece.boards[index]!.z1 - design.d / 2;
  const neighborZ = neighbor.z - neighbor.design.d / 2;
  const path = makeFrontTravel(piece, inTheWay(PLATFORM_STUDIO, 'front', undefined, placePieces(PLATFORM_STUDIO, input)));
  const travel = path(1)[index]!;
  assert.ok(travel > 0 && travel < 1);
  assert.ok(Math.abs(frontZ + motion.by * travel - neighborZ) < .1, 'the drawer stops at the neighboring cabinet');
  assert.equal(path(0)[index], 0);
  assert.ok(piece.drawers[0]!.sides.every(side => path(1)[side] === travel), 'the whole box stops with the front');
});

test('a wardrobe opens its door before extending the drawer behind it', () => {
  const hinged = { ...cabinet, design: { ...design, doors: 'hinged' as const } };
  const piece = makePiece(PLATFORM_STUDIO, { pieces: [hinged] }, hinged.id)!;
  const drawer = piece.boards.findIndex(b => b.name === 'Drawer front'), door = piece.boards.findIndex(b => b.name === 'Door');
  const path = makeFrontTravel(piece, []);
  assert.ok(path(.25)[door]! > 0);
  assert.equal(path(.25)[drawer], 0);
  assert.equal(path(.5)[door], 1, 'the door finishes at the stage boundary');
  assert.equal(path(.5)[drawer], 0, 'the drawer is still shut at the stage boundary');
  assert.ok(path(.75)[drawer]! > 0 && path(.75)[drawer]! < 1, 'the drawer has its own visible travel');
  assert.equal(path(1)[door], 1);
  assert.equal(path(1)[drawer], 1);
  for (let t = 0; t <= 1; t += .05) {
    if (path(t)[drawer]! > 0) assert.equal(path(t)[door], 1);
  }
});

test('a swing stops at an obstacle along its arc even when the final angle would clear it', () => {
  const part: MovingFront = {
    motion: { kind: 'swing', dir: 1, angle: Math.PI / 2, pivot: [0, 0] },
    boxes: [{ x0: 0, x1: 50, y0: 2, y1: 40, z0: 0, z1: 2 }],
    pose: { x: 0, y: 0, z: 0, angle: 90 }, owner: 1,
  };
  const blocker = { x0: 20, x1: 25, y0: 15, y1: 30, z0: 20, z1: 25 };
  const [solid] = frontSolids([blocker], { x: 0, y: 0, z: 0, angle: 90 });
  const path = solveFrontTravel([part], [solid!], [], [1]);
  assert.ok(path(1)[0]! > 0 && path(1)[0]! < .5);
  assert.equal(solveFrontTravel([part], [{ ...solid!, bottom: 41, top: 50 }], [], [1])(1)[0], 1,
    'an obstacle above its height does not limit the swing');
});

test('a drawer stops at its own door when a room obstacle limits the swing', () => {
  const hinged = { ...cabinet, design: { ...design, doors: 'hinged' as const } };
  const piece = makePiece(PLATFORM_STUDIO, { pieces: [hinged] }, hinged.id)!;
  const drawer = piece.boards.findIndex(b => b.name === 'Drawer front'), door = piece.boards.findIndex(b => b.name === 'Door');
  const [blocker] = frontSolids([{ x0: 20, x1: 25, y0: 100, y1: 140, z0: 36, z1: 41 }], cabinet);
  const end = makeFrontTravel(piece, [{ ...blocker!, of: { family: 'wall', id: 'w1' }, name: 'wall', group: 'w1', owners: [] }])(1);
  assert.ok(end[door]! > 0 && end[door]! < .15, 'the door only opens partway');
  assert.ok(end[drawer]! > 0 && end[drawer]! < .15, 'the drawer stops at the door below the wall obstruction');
});

test('a drawer carries its click target and highlight to its solved position', () => {
  const parent = new Group(), pivot = new Group(), hit = new Group(), highlight = new Group();
  parent.add(pivot, hit, highlight);
  hit.userData.o = highlight;
  const item = design.secs[0]![0]!;
  const pose = { poseKey: '', pieces: [cabinet] };
  registerFront(pivot, parent, { kind: 'slide', by: 20 }, [{ x0: -20, x1: 20, y0: 80, y1: 90, z0: 28, z1: 30 }], hit);
  Object.assign(pivot.userData, { item, state: design, wardrobe: cabinet.id });
  const fronts = createFrontMotionState(), animate = createFrontAnimation(PLATFORM_STUDIO, fronts), pivots = [pivot];
  animate(pivots, pose, 1);
  const key = fronts.itemKey(cabinet.id, item);
  fronts.start([key], 1);
  animate(pivots, pose, 1);
  assert.equal(pivot.position.z, 20);
  assert.equal(hit.position.z, 20);
  assert.equal(highlight.position.z, 20);
  fronts.start([key], 0);
  animate(pivots, pose, 1);
  assert.equal(hit.position.z, 0);
  assert.equal(highlight.position.z, 0);
});

test('whatever opens closes again, even where its parts overlap when shut', () => {
  const pose = { x: 0, y: 0, z: 0, angle: 0 };
  const side = { x0: 30, x1: 32, y0: 0, y1: 80, z0: -30, z1: 30 };
  const basket: MovingFront = { motion: { kind: 'slide', by: 60 }, pose, owner: 1,
    boxes: [{ x0: 10, x1: 30.45, y0: 10, y1: 60, z0: -25, z1: 31 }] };
  const door: MovingFront = { motion: { kind: 'swing', dir: 1, angle: Math.PI / 2, pivot: [0, 0] }, pose, owner: 1,
    boxes: [{ x0: 0, x1: 50, y0: 2, y1: 40, z0: 0, z1: 2 }] };
  const plate = { x0: 1, x1: 4, y0: 10, y1: 20, z0: -4, z1: .6 };
  for (const [part, board] of [[basket, side], [door, plate]] as const) {
    const fixed = frontSolids([board], pose);
    const opened = solveFrontTravel([part], fixed, [], [1])(1)[0]!;
    assert.ok(opened > .02, part.motion.kind + ' opens: ' + opened);
    assert.equal(solveFrontTravel([part], fixed, [], [0], [opened])(1)[0], 0, part.motion.kind + ' closes from ' + opened);
  }
  // Two fronts that overlap each other shut: opened together, they close together.
  const other: MovingFront = { ...basket, boxes: [{ x0: 30.2, x1: 50, y0: 10, y1: 60, z0: -25, z1: 31 }] };
  const both = solveFrontTravel([basket, other], [], [], [1, 1])(1);
  assert.deepEqual([...solveFrontTravel([basket, other], [], [], [0, 0], both)(1)], [0, 0]);
});

test('closing still stops at something in the way that was not there when shut', () => {
  const pose = { x: 0, y: 0, z: 0, angle: 0 };
  const basket: MovingFront = { motion: { kind: 'slide', by: 40 }, pose, owner: 1,
    boxes: [{ x0: 10, x1: 30, y0: 10, y1: 60, z0: -25, z1: 31 }] };
  const [chair] = frontSolids([{ x0: 12, x1: 20, y0: 0, y1: 60, z0: 5, z1: 10 }], pose);
  const closed = solveFrontTravel([{ ...basket, boxes: [{ x0: 10, x1: 30, y0: 10, y1: 60, z0: -25, z1: -24 }] }], [chair!], [], [0], [1])(1)[0]!;
  assert.ok(closed > .7, 'stops at the obstruction instead of passing through it: ' + closed);
});
