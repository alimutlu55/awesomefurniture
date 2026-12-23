// A bay's open spaces are its free room cut into the largest open rectangles (open-rooms.ts): a space reaches from the
// boards and fittings that bound it, however the boards and fittings beside it line up. The wardrobe rules' spaces
// (Add item, the space measured on the piece) and the interior's openings both read it.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openRooms, type OpenRect } from '../../src/furniture/domain/geometry/open-rooms';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { interiorOf, openingAt } from '../../src/furniture/domain/interior/interior';
import { editorOn } from './fitting-heights-probe';
import { chooseInside } from '../../src/editing/application/projects/editor-scene';

const area = (q: OpenRect) => (q.x1 - q.x0) * (q.y1 - q.y0);
const overlaps = (a: OpenRect, b: OpenRect) => a.x0 < b.x1 - 1e-9 && b.x0 < a.x1 - 1e-9 && a.y0 < b.y1 - 1e-9 && b.y0 < a.y1 - 1e-9;
const r1 = (v: number) => Math.round(v * 10) / 10;

test('open rooms cover the free room exactly, never overlap, and do not depend on the order of the obstacles', () => {
  const bounds = { x0: 0, x1: 100, y0: 0, y1: 200 };
  const obstacles = [{ x0: 0, x1: 40, y0: 0, y1: 80 }, { x0: 0, x1: 38, y0: 80, y1: 170 }, { x0: 41.5, x1: 100, y0: 30, y1: 31.8 }, { x0: 0, x1: 100, y0: 170, y1: 171.8 }];
  const rooms = openRooms(bounds, obstacles);
  const free = area(bounds) - obstacles.reduce((s, q) => s + area(q), 0);
  assert.ok(Math.abs(rooms.reduce((s, q) => s + area(q), 0) - free) < 1e-6, 'the rooms add up to the free room');
  rooms.forEach((a, n) => rooms.slice(n + 1).forEach(b => assert.ok(!overlaps(a, b), `${JSON.stringify(a)} overlaps ${JSON.stringify(b)}`)));
  rooms.forEach(q => obstacles.forEach(o => assert.ok(!overlaps(q, o), 'no room runs into an obstacle')));
  assert.deepEqual(openRooms(bounds, [...obstacles].reverse()), rooms);
  // The column right of the stack reaches from the board under it to the board over it, though the stack's two parts
  // end at different places (40 and 38) and the low board stops short of the stack (41.5).
  assert.deepEqual(rooms[0], { x0: 40, x1: 100, y0: 31.8, y1: 170 });
});

test('open rooms: an empty rectangle is one room; a full one has none; edges are exact', () => {
  assert.deepEqual(openRooms({ x0: 0, x1: 60, y0: 10, y1: 90 }, []), [{ x0: 0, x1: 60, y0: 10, y1: 90 }]);
  assert.deepEqual(openRooms({ x0: 0, x1: 60, y0: 0, y1: 90 }, [{ x0: -5, x1: 70, y0: -1, y1: 95 }]), []);
  // A shelf board 1.8 thick at 33.3: the rooms meet it at its faces, unrounded.
  assert.deepEqual(openRooms({ x0: 0, x1: 60, y0: 0, y1: 90 }, [{ x0: 0, x1: 60, y0: 33.3, y1: 35.1 }]),
    [{ x0: 0, x1: 60, y0: 35.1, y1: 90 }, { x0: 0, x1: 60, y0: 0, y1: 33.3 }]);
});

/** The bay from a phone report: on the left a stack of loose boards with a short hang above it, on the right a low
 * board over two cubbies, shelves across the top. The stack's upright and the hang's edge do not line up. */
function reportedBay() {
  const base = createInitialDesign();
  const state: any = { ...structuredClone(base), w: 135, n: 1, wt: [1, 1, 1, 1, 1, 1], secs: base.secs.map(() => []) };
  const bw = editorOn(state).rules.widths()[0];
  state.dividers = [
    { i: 0, orientation: 'vertical', x: 45, y0: 0, y1: 80 },
    { i: 0, orientation: 'horizontal', x0: 0, x1: 44.1, y: 80 },
    { i: 0, orientation: 'horizontal', x0: 0, x1: 44.1, y: 27 },
    { i: 0, orientation: 'horizontal', x0: 0, x1: 44.1, y: 54 },
    { i: 0, orientation: 'horizontal', x0: 45.9, x1: bw, y: 40 },
    { i: 0, orientation: 'vertical', x: 88, y0: 0, y1: 40 },
    { i: 0, orientation: 'horizontal', x0: 0, x1: bw, y: 175 },
    { i: 0, orientation: 'horizontal', x0: 0, x1: bw, y: 200 },
  ];
  state.secs[0] = [{ k: 'short', h: 90, purpose: 'short', x: 0, w: 44, y: 81.8 }];
  return state;
}

test('a space beside a stack reaches from the board under it to the shelf over it, and takes a long hang (phone report)', () => {
  const state = reportedBay(), { rules, commands, reports, piece } = editorOn(state), floor = rules.interiorFloor();
  // Tapped in the upper right, beside the short hang.
  const tapped = (y: number) => ({ i: 0, x: 90, y: floor + y }), space = rules.sectionSpaceMeasurements(0, tapped(130));
  assert.deepEqual([r1(space.x0), r1(space.x1), r1(space.y0 - floor), r1(space.y1 - floor)], [45.9, 131.4, 40.9, 174.1]);
  assert.equal(r1(space.h), 133.2);
  // Tapped lower down in the same column: the same space.
  assert.deepEqual(rules.sectionSpaceMeasurements(0, tapped(60)), space);
  chooseInside(piece, { space: tapped(130) });
  commands.addMod('long');
  assert.deepEqual(reports, []);
  const added = state.secs[0].at(-1);
  assert.equal(added.k, 'long');
  assert.ok(added.h >= 100 && added.h <= 133.2 + .01, `long hang ${added.h} cm in the 133.2 cm space`);
  // The interior reads the same room.
  const bay = interiorOf(PLATFORM_STUDIO, reportedBay())[0]!, opening = openingAt(bay, 90, floor + 130)!;
  assert.deepEqual([r1(opening.x0), r1(opening.x1), r1(opening.y0 - floor), r1(opening.y1 - floor)], [45.9, 131.4, 40.9, 174.1]);
});
