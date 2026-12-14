import '../helpers/install-platform';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEditorModel } from '../../src/application/projects/editor-model';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { rectangleStudio } from '../../src/domain/studio/studio-templates';
import { addRoomBeside } from '../../src/domain/studio/studio-rooms';
import { viewedSpot } from '../../src/domain/studio/viewed-wall';
import { insideFloor, planRooms, roomAround } from '../../src/domain/studio/room-polygons';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import type { Studio } from '../../src/domain/studio/studio';

const platform = catalogPort(platformCatalog());

/** A flat as a person drew it (a saved design): a hall across the top, a bedroom below on the left, two small rooms
 * below on the right. The dividing walls take furniture on one side only, the side they were drawn facing. */
const corners: [string, number, number][] = [['a', -314, -503], ['b', 314, -503], ['c', 314, 300], ['d', 314, 503], ['e', 142, 503],
  ['f', 2, 503], ['g', -314, 503], ['h', -314, -70], ['i', 2, -70], ['j', 2, 300], ['k', 142, 300], ['l', 142, 117], ['m', 218, 117], ['n', 218, 300]];
const walls: [string, string, string, number][] = [['w1', 'a', 'b', 24], ['w2', 'b', 'c', 24], ['w3', 'c', 'd', 24], ['w4', 'd', 'e', 24],
  ['w5', 'e', 'f', 24], ['w6', 'f', 'g', 24], ['w7', 'g', 'h', 22], ['w8', 'h', 'a', 22], ['w9', 'i', 'h', 22], ['w10', 'i', 'j', 20],
  ['w11', 'j', 'f', 20], ['w12', 'j', 'k', 12], ['w13', 'k', 'n', 12], ['w14', 'n', 'c', 12], ['w15', 'k', 'l', 12], ['w16', 'l', 'm', 10],
  ['w17', 'e', 'k', 12]];
const flat: Studio = { template: 'custom', openings: [],
  corners: corners.map(([id, x, z]) => ({ id, x, z })),
  walls: walls.map(([id, a, b, thickness]) => ({ id, a, b, thickness, height: 260 })) };
const bedroom = { x: -156, z: 216 }, hall = { x: -100, z: -300 };

function fixture(studio: Studio) {
  const model = createEditorModel(platform, { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1, studio });
  const commands = createSceneCommands(() => model.scene, { catalog: platform, report: () => {} });
  return { model, commands };
}
/** Whether the wall faces into the room holding `point`. */
const wallOf = (studio: Studio, wall: string | undefined, point: { x: number; z: number }) => wall !== undefined && !!roomAround(studio, point)?.walls.includes(wall);
/** Whether `at` stands on the floor of the room holding `expected`. */
const inRoom = (studio: Studio, at: { x: number; z: number }, expected: { x: number; z: number }) => insideFloor(roomAround(studio, expected)!.floor, at.x, at.z);

test('each enclosed room of a flat knows the walls that face into it', () => {
  const rooms = planRooms(flat);
  assert.equal(rooms.length, 4);
  assert.deepEqual([...roomAround(flat, bedroom)!.walls].sort(), ['w10', 'w11', 'w6', 'w7']);
  assert.ok(roomAround(flat, hall)!.walls.includes('w1') && roomAround(flat, hall)!.walls.includes('w9'));
});

test('standing in the bedroom and looking over its dividing wall, the wall in view is one of the bedroom\'s', () => {
  // The hall's side of w9 faces away, so the view lowers it and looks on to the hall's far wall (w1).
  const spot = viewedSpot(flat, { x: -156, z: 400 }, { x: 0, z: -1 }, bedroom);
  assert.ok(wallOf(flat, spot?.wall, bedroom), `got ${spot?.wall}`);
});

test('orbiting from outside, the wall in view belongs to the room the camera is focused on', () => {
  const from = { x: -156, z: 1400 }, toward = (p: { x: number; z: number }) => ({ x: p.x - from.x, z: p.z - from.z });
  const onBedroom = viewedSpot(flat, from, toward(bedroom), bedroom);
  assert.ok(wallOf(flat, onBedroom?.wall, bedroom), `bedroom: got ${onBedroom?.wall}`);
  const onHall = viewedSpot(flat, from, toward(hall), hall);
  assert.equal(onHall?.wall, 'w1', 'the hall: its far wall, straight ahead');
});

test('two rooms side by side: the wall in view is in the focused room, not the nearer one', () => {
  const pair = addRoomBeside(rectangleStudio(300, 300), rectangleStudio(300, 300), () => null).studio!;
  const [left, right] = planRooms(pair).sort((p, q) => Math.min(...p.floor.map(c => c.x)) - Math.min(...q.floor.map(c => c.x)));
  const centre = (room: typeof left) => ({ x: room!.floor.reduce((s, c) => s + c.x, 0) / room!.floor.length, z: room!.floor.reduce((s, c) => s + c.z, 0) / room!.floor.length });
  const from = { x: 1500, z: 150 }, focus = centre(left);
  const spot = viewedSpot(pair, from, { x: focus.x - from.x, z: focus.z - from.z }, focus);
  assert.ok(spot && left!.walls.includes(spot.wall), `got ${spot?.wall}, the right room's ${right!.walls.join(',')}`);
});

test('a single room is read exactly as before', () => {
  const room = rectangleStudio(300, 400);
  assert.deepEqual(viewedSpot(room, { x: 0, z: 2000 }, { x: 0, z: -1 }, { x: 0, z: 200 }), viewedSpot(room, { x: 0, z: 2000 }, { x: 0, z: -1 }));
});

test('a wardrobe added from Add furniture while looking at the bedroom stands in the bedroom', () => {
  const view = viewedSpot(flat, { x: -156, z: 1400 }, { x: 0, z: -1 }, bedroom)!;
  // Its short wall (w11) is too narrow, so Add furniture looks for room elsewhere: still in the bedroom.
  for (const placementWall of [view.wall, 'w11']) {
    const f = fixture(flat), added = f.commands.addPiece({ family: 'cabinet', id: 'wardrobe' }, { wallId: placementWall });
    assert.ok(added, placementWall);
    const piece = f.model.scene.wardrobes.at(-1)!;
    assert.ok(inRoom(flat, piece, bedroom), `${placementWall}: stood at ${piece.x}, ${piece.z}`);
  }
});

test('a storage piece, a kitchen unit and a bed added with the bedroom in view stand in the bedroom', () => {
  for (const kind of [{ family: 'cabinet', id: 'tv-unit' }, { family: 'cabinet', id: 'kitchen' }, { family: 'furnishing', id: 'bed' }] as const) {
    const f = fixture(flat), added = f.commands.addPiece(kind, { wallId: 'w11' });
    assert.ok(added, kind.id);
    const at = kind.family === 'cabinet' ? f.model.scene.wardrobes.at(-1)! : f.model.scene.studio!.furnishings!.at(-1)!;
    assert.ok(inRoom(flat, at, bedroom), `${kind.id}: stood at ${at.x}, ${at.z}`);
  }
});
