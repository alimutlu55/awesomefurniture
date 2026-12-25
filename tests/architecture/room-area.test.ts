import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Studio } from '../../src/design/domain/studio/studio';
import { detectRooms } from '../../src/room/domain/studio-plan';
import { wallFace } from '../../src/design/domain/studio/studio';
import { createStudio, rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { renderRooms } from '../../src/room/presentation/studio-2d-canvas';

/** Screenshot reproduction: a small room partitioned off the top-right of a larger room.
 * Coordinates are centimetres on wall centre lines; a room's area is the floor inside its walls' faces. */
function partitionedRoom(): Studio {
  const positions = [[0, 0], [457.1, 0], [632.7, 0], [632.7, 166], [632.7, 370.4], [0, 370.4], [457.1, 166]];
  const corners = positions.map(([x, z], i) => ({ id: `c${i}`, x: x!, z: z! }));
  const edges = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [1, 6], [6, 3]];
  return { template: 'custom', corners, openings: [], walls: edges.map(([a, b], i) => ({
    id: `w${i}`, a: `c${a}`, b: `c${b}`, height: 260, thickness: 12,
  })) };
}

const areas = (studio: Studio) => detectRooms(studio).map(r => r.areaM2).sort((a, b) => a - b);

test('a room 400 by 350 cm inside its walls is 14.0 m², whatever the thickness of its walls', () => {
  const room = rectangleStudio(400, 350);
  assert.deepEqual(room.walls.map(w => Math.round(wallFace(room, w)!.length)), [400, 350, 400, 350], 'the lengths the plan shows');
  assert.deepEqual(areas(room), [14]);
  // Two walls 20 cm thick take 4 cm more from each direction: 396 by 346.
  assert.deepEqual(areas({ ...room, walls: room.walls.map((w, i) => i < 2 ? { ...w, thickness: 20 } : w) }), [13.7]);
});

test('an L-shaped room is the sum of its two parts, measured inside its walls', () => {
  const room = createStudio('l-shaped');
  assert.deepEqual(room.walls.map(w => Math.round(wallFace(room, w)!.length)), [500, 238, 200, 200, 300, 438]);
  assert.deepEqual(areas(room), [17.9], '5.00 × 2.38 + 3.00 × 2.00');
});

test('a wall that ends inside the room takes its own floor and no more', () => {
  const room = rectangleStudio(400, 350), [a, b] = [room.corners[0]!, room.corners[1]!], middle = { id: 'm', x: (a.x + b.x) / 2, z: a.z };
  const end = { id: 'e', x: middle.x, z: a.z + 206 }, back = room.walls[0]!;
  const walls = [{ ...back, id: 'left', b: 'm' }, { ...back, id: 'right', a: 'm' }, ...room.walls.slice(1)];
  const split = { ...room, corners: [...room.corners, middle, end], walls };
  assert.deepEqual(areas(split), [14], 'a corner in the middle of a wall changes nothing');
  assert.deepEqual(areas({ ...split, walls: [...walls, { ...back, id: 'stub', a: 'm', b: 'e', thickness: 50 }] }), [13], '2.00 × 0.50 less');
});

test('screenshot regression: two enclosed rooms, without a third room for their combined perimeter', () => {
  const room = partitionedRoom(), before = JSON.stringify(room), detected = detectRooms(room);
  assert.deepEqual(detected.map(r => r.areaM2).sort((a, b) => a - b), [2.5, 19.3]);
  assert.equal((renderRooms(room).match(/sp2d-room-fill/g) ?? []).length, 2, 'one floor fill per enclosed room');
  assert.equal(JSON.stringify(room), before, 'room detection is read-only');
});

test('room detection is independent of wall directions and input order', () => {
  const room = partitionedRoom();
  const reversed = { ...room, corners: [...room.corners].reverse(), walls: [...room.walls].reverse()
    .map((w, i) => i % 2 ? { ...w, a: w.b, b: w.a } : w) };
  assert.deepEqual(detectRooms(reversed).map(r => r.areaM2).sort((a, b) => a - b), [2.5, 19.3]);
});

test('an open partition and disconnected walls do not create extra rooms', () => {
  const room = partitionedRoom();
  assert.equal(detectRooms({ ...room, walls: room.walls.filter(w => w.id !== 'w7') }).length, 1);
  assert.deepEqual(detectRooms({ ...room, walls: room.walls.slice(0, 5) }), []);
});

test('simple rectangles, triangles and disconnected enclosed rooms each appear once', () => {
  const room = rectangleStudio(400, 350), other = rectangleStudio(200, 200);
  assert.equal(detectRooms(room).length, 1);
  const together: Studio = { ...room,
    corners: [...room.corners, ...other.corners.map(c => ({ ...c, id: `other-${c.id}`, x: c.x + 1000 }))],
    walls: [...room.walls, ...other.walls.map(w => ({ ...w, id: `other-${w.id}`, a: `other-${w.a}`, b: `other-${w.b}` }))],
  };
  assert.equal(detectRooms(together).length, 2);
  const triangle: Studio = { template: 'custom', openings: [],
    corners: [{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 400, z: 0 }, { id: 'c', x: 0, z: 300 }],
    walls: [['a', 'b'], ['b', 'c'], ['c', 'a']].map(([a, b], i) => ({ id: `w${i}`, a: a!, b: b!, height: 260, thickness: 12 })),
  };
  assert.deepEqual(detectRooms(triangle).map(r => r.areaM2), [5.3]);
});

test('a sloped partition produces two triangular rooms instead of a third outer rectangle', () => {
  const room = rectangleStudio(400, 300);
  const partition = { ...room.walls[0]!, id: 'diagonal', a: room.corners[0]!.id, b: room.corners[2]!.id };
  const rooms = detectRooms({ ...room, walls: [...room.walls, partition] });
  assert.equal(rooms.length, 2);
  assert.ok(rooms.every(r => r.polygon.length === 3));
  assert.equal(rooms[0]!.areaM2, rooms[1]!.areaM2);
});

test('many shared partitions return only individual cells, without enumerating composite room loops', () => {
  const count = 6, corners = [], walls = [];
  for (let z = 0; z <= count; z++) for (let x = 0; x <= count; x++) {
    const id = `${x},${z}`;
    corners.push({ id, x: x * 300, z: z * 300 });
    for (const [nx, nz] of [[x + 1, z], [x, z + 1]] as const) {
      if (nx > count || nz > count) continue;
      walls.push({ id: `w${walls.length}`, a: id, b: `${nx},${nz}`, height: 260, thickness: 12 });
    }
  }
  const rooms = detectRooms({ template: 'custom', corners, walls, openings: [] });
  assert.equal(rooms.length, count * count);
  assert.ok(rooms.every(r => r.areaM2 === 8.3));
  assert.equal(new Set(rooms.map(r => `${r.centroid.x},${r.centroid.z}`)).size, count * count);
});
