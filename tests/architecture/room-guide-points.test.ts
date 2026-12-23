import test from 'node:test';
import assert from 'node:assert/strict';
import { roomSmartGuides } from '../../src/room/presentation/room-smart-guides';
import { rectangleStudio } from '../../src/design/domain/studio/studio-templates';
import { addCeiling } from '../../src/room/domain/studio-ceiling';
import { addFixture } from '../../src/layout/domain/studio/fixtures/fixture-edit';
import type { Studio } from '../../src/design/domain/studio/studio';
import type { RoomSelection } from '../../src/view-3d/presentation/studio-renderer';

/**
 * What a size field of the room lines up with while a person changes it: which edges of the chosen part the field moves,
 * and the walls, openings, fixtures, shapes and wardrobes those edges are measured to.
 */

const WALL = 'w1';
/** A 4 × 3 m room. On its back wall: a window and a door, two boxes under the ceiling, two basins, and a wardrobe against
 * it. The wall to the right is taller and thicker. */
function furnished(): Studio {
  const plain = rectangleStudio(400, 300);
  let room: Studio = { ...plain, walls: plain.walls.map(w => w.id === 'w2' ? { ...w, height: 280, thickness: 20 } : w), openings: [
    { id: 'window', wall: WALL, kind: 'window', offset: 106, width: 100, height: 120, sill: 90 },
    { id: 'door', wall: WALL, kind: 'door', offset: 346, width: 80, height: 205, sill: 0 }] };
  room = addCeiling(addCeiling(room, WALL, 'box', 226)!, WALL, 'box', 60)!;
  return addFixture(addFixture(room, WALL, 'basin', 216)!, WALL, 'basin', 60, 'pedestal')!;
}
const WARDROBE = { x: 120, z: 30, angle: 0, w: 100, d: 60, h: 200 };
const round = (v: number) => Math.round(v * 10) / 10, each = (list: readonly number[]) => [...new Set(list.map(round))];

/** A field's guides in short, in centimetres along the wall from the room's left corner, up from the floor, or out from the
 * wall (a shape's depth from its face; a fixture's depth and a wall's thickness from its middle, where they are drawn):
 * the edges it moves, and by label every place they are measured to, in order. */
function lines(part: NonNullable<RoomSelection>, field: string) {
  const guides = roomSmartGuides(furnished(), part, field, [WARDROBE]);
  const along = (p: { x: number; y: number; z: number }) => field === 'depth' && part.kind === 'ceiling' ? p.z : field === 'depth' || field === 'thickness' ? p.z + 6
    : guides[0]!.group === 'x' ? p.x + 200 : p.y;
  const labels = [...new Set(guides.map(g => g.label))];
  return { moves: each(guides.map(g => along(g.current))), meets: Object.fromEntries(labels.map(label => [label, each(guides.filter(g => g.label === label).map(g => along(g.target)))])) };
}
const [window, basin, box, wall] = [{ kind: 'opening', id: 'window' }, { kind: 'fixture', id: 'f1' }, { kind: 'ceiling', id: 'k1' }, { kind: 'wall', id: WALL }] as const;

test('a window: its sides and middle move along the wall, and only the edge its field sets moves up it', () => {
  const across = { moves: [50, 100, 150], meets: { 'Aligned with wall': [0, 396, 198], 'Aligned with neighbour': [300, 340, 380, 396, 466, -70, 0, 175, 265, 9, 99, 270, 370] } };
  for (const field of ['width', 'left', 'right', 'offset']) assert.deepEqual(lines(window, field), across, field);
  const up = { 'Aligned with room level': [0, 260, 130], 'Height aligned': [0, 205, 280, 260, 220, 200] };
  assert.deepEqual(lines(window, 'height'), { moves: [210], meets: up }, 'its top, never the sill that stays');
  assert.deepEqual(lines(window, 'top'), { moves: [210], meets: up });
  assert.deepEqual(lines(window, 'sill'), { moves: [90], meets: up });
});

test('a basin: its sides and middle, its top, and its front beside the other basin\'s', () => {
  assert.deepEqual(lines(basin, 'width'), { moves: [180, 210, 240], meets: { 'Aligned with wall': [0, 396, 198],
    'Aligned with neighbour': [26, 54, 82, 100, 340, 396, 466, -70, 0, 175, 265, 9, 99, 50, 150, 300, 380, 270, 370] } });
  assert.deepEqual(lines(basin, 'height'), { moves: [85], meets: { 'Aligned with room level': [0, 260, 130], 'Height aligned': [85, 0, 90, 210, 205, 280, 260, 220, 200] } });
  assert.deepEqual(lines(basin, 'depth'), { moves: [46], meets: { 'Fronts aligned': [45] } });
});

test('a box under the ceiling: each corner of its underside, its outer edge, and how far it comes into the room', () => {
  const up = { 'Aligned with room level': [0, 260, 130], 'Height aligned': [0, 280, 260, 220, 90, 210, 205, 200] };
  for (const field of ['p0', 'p1', 'outer']) assert.deepEqual(lines(box, field), { moves: [220], meets: up }, field);
  assert.deepEqual(lines(box, 'depth'), { moves: [60], meets: { 'Aligned with shape': [60], 'Aligned with wall': [300, 312], 'Aligned with wardrobe': [60] } });
});

test('a wall: its length to the other walls\' lengths, its height to their heights, its thickness to theirs', () => {
  assert.deepEqual(lines(wall, 'length'), { moves: [396], meets: { 'Aligned with wall': [0, 396, 198],
    'Aligned with neighbour': [396, 466, -70, 0, 175, 265, 9, 99, 50, 150, 300, 380, 270, 370] } });
  assert.deepEqual(lines(wall, 'height'), { moves: [260], meets: { 'Aligned with room level': [0, 280, 140], 'Height aligned': [0, 280, 260, 220, 90, 210, 205, 200] } });
  assert.deepEqual(lines(wall, 'thickness'), { moves: [12], meets: { 'Same wall thickness': [20, 12] } });
});

test('each corner of a stepped shape is measured by itself, and a raised outer edge where it ends', () => {
  const stepped = addCeiling(rectangleStudio(400, 300), WALL, 'stairs')!, [stairs] = stepped.ceilings!;
  const heights = (room: Studio, field: string) => each(roomSmartGuides(room, { kind: 'ceiling', id: stairs!.id }, field).map(g => g.current.y));
  assert.deepEqual(stairs!.profile.map(p => p.y), [260, 100]);
  assert.deepEqual([heights(stepped, 'p0'), heights(stepped, 'p1')], [[260], [100]]);
  const raised = { ...stepped, ceilings: [{ ...stairs!, edgeRise: 12 }] };
  assert.equal(heights(raised, 'outer')[0]! - heights(stepped, 'outer')[0]!, 12);
});

test('the list of guides is in order: the wall\'s start, end and middle, then each neighbour, every one to the part\'s left, middle and right', () => {
  const room = { ...rectangleStudio(400, 300), openings: [{ id: 'window', wall: WALL, kind: 'window', offset: 106, width: 100, height: 120, sill: 90 }] } as Studio;
  const guides = roomSmartGuides(room, window, 'left');
  assert.deepEqual(guides.slice(0, 9).map(g => [g.id, g.label, round(g.delta)]), [
    ['room:x:0:0', 'Aligned with wall', 50], ['room:x:0:1', 'Aligned with wall', 100], ['room:x:0:2', 'Aligned with wall', 150],
    ['room:x:1:0', 'Aligned with wall', -350], ['room:x:1:1', 'Aligned with wall', -300], ['room:x:1:2', 'Aligned with wall', -250],
    ['room:x:2:0', 'Aligned with wall', -150], ['room:x:2:1', 'Aligned with wall', -100], ['room:x:2:2', 'Aligned with wall', -50]]);
  assert.deepEqual([...new Set(guides.slice(9).map(g => g.label))], ['Aligned with neighbour']);
  const { a, b, current, target } = guides[0]!;
  assert.deepEqual([a, b, current, target].map(p => [p.x, p.y, p.z].map(round)), [[-200, 85, 1], [-200, 215, 1], [-150, 150, 1], [-200, 150, 1]], 'a line past the window on both sides, just in front of the wall');
});

test('nothing chosen, a part that is gone and a piece of furniture have no guides', () => {
  const room = furnished();
  assert.deepEqual(roomSmartGuides(room, null, 'width'), []);
  for (const kind of ['wall', 'opening', 'ceiling', 'fixture'] as const) assert.deepEqual(roomSmartGuides(room, { kind, id: 'gone' }, 'width'), [], kind);
  assert.deepEqual(roomSmartGuides({ ...room, furnishings: [{ id: 'u1', kind: 'bed', type: 'double', x: 0, z: 200, angle: 0, width: 160, depth: 200, height: 45 }] }, { kind: 'furnishing', id: 'u1' }, 'width'), []);
  assert.deepEqual(roomSmartGuides({ ...room, corners: room.corners.slice(1) }, wall, 'height'), [], 'a wall whose corner is gone');
});
