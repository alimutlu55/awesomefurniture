import { thinAxis, tiltOf } from '../../src/furniture/domain/boards/board-measures';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { constructionCases } from './construction-cases';
import { cabinetBoards, type Board } from '../../src/furniture/domain/boards/cabinet-boards';
import {
  contourTightest, faceOutline, perimeter, polygonArea, roundedRectangle, routedOnCnc, withContour,
} from '../../src/furniture/domain/drawings/board-shape';
import { findJoints } from '../../src/build/domain/make-joints';
import { cornerLength } from '../../src/basics/domain/geometry/corners';

/** Layer 2 of rounded corners (D2): a board's contour and form, and the one face outline every reader asks. */

const close = (a: number, b: number, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const box = (b: Board) => ({ x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1 });

test('every board of every construction case with nothing rounded: its face is its rectangle, or its front outline', () => {
  for (const [name, design] of constructionCases) for (const b of cabinetBoards(PLATFORM_STUDIO, design)) {
    const thin = thinAxis(b), face = faceOutline(b, thin);
    assert.equal(routedOnCnc(b), false, name);
    if (b.outline && thin === 'z') { assert.deepEqual(face.points, b.outline, name); continue; }
    const [a, c] = face.axes, e = box(b);
    assert.deepEqual(face.points, [
      { x: e[`${a}0`], y: e[`${c}0`] }, { x: e[`${a}1`], y: e[`${c}0`] }, { x: e[`${a}1`], y: e[`${c}1`] }, { x: e[`${a}0`], y: e[`${c}1`] },
    ], `${name}: ${b.name}`);
  }
});

test('a rectangle with four parabola corners: closed, inside its box, its tape its outline, its tightest radius r / √2', () => {
  const corners = (['00', '10', '11', '01'] as const).map(at => ({ at, r: 5, curve: 'parabola' }));
  const points = roundedRectangle(0, 60, 0, 40, corners);
  for (const p of points) assert.ok(p.x >= -1e-9 && p.x <= 60 + 1e-9 && p.y >= -1e-9 && p.y <= 40 + 1e-9);
  // The straight edges, less the legs, and four corners.
  close(perimeter(points), 2 * (60 + 40) - 8 * 5 + 4 * cornerLength({ r: 5, curve: 'parabola' }), 2e-2);
  assert.ok(polygonArea(points) < 60 * 40 && polygonArea(points) > 60 * 40 - 4 * 25);
  close(contourTightest({ corners }), 5 / Math.SQRT2);
  assert.equal(contourTightest({ corners: [] }), Infinity);
});

test('a door given a contour takes it as its front outline; a shelf keeps its box and is still joined', () => {
  const door: Board = { name: 'Door', stock: 'door', x0: 0, x1: 50, y0: 10, y1: 200, z0: 60, z1: 61.8, cut: { length: 190, width: 50, thickness: 1.8 }, edges: 'L2 W2' };
  const rounded = withContour(door, { corners: [{ at: '11', r: 6, curve: 'arc' }] }, 'z');
  assert.ok(routedOnCnc(rounded));
  assert.deepEqual(faceOutline(rounded, 'z').points, rounded.outline);
  assert.equal(thinAxis(rounded), 'z');
  assert.equal(tiltOf(rounded), 0);
  const side: Board = { name: 'Side', stock: 'carcass', x0: 0, x1: 1.8, y0: 0, y1: 100, z0: 0, z1: 40, cut: { length: 100, width: 40, thickness: 1.8 }, edges: 'L1' };
  const shelf: Board = { name: 'Shelf', stock: 'carcass', x0: 1.8, x1: 60, y0: 50, y1: 51.8, z0: 0, z1: 40, cut: { length: 58.2, width: 40, thickness: 1.8 }, edges: 'L1' };
  const roundShelf = withContour(shelf, { corners: [{ at: '01', r: 4, curve: 'arc' }] }, 'y');
  assert.equal(roundShelf.outline, undefined, 'a shelf has no front outline');
  assert.equal(findJoints([side, roundShelf]).length, findJoints([side, shelf]).length);
});

test('a formed board lies with the top, is never tilted and is joined face to edge to nothing', () => {
  const formed: Board = { name: 'Corner', stock: 'carcass', x0: 0, x1: 8, y0: 192, y1: 200, z0: 0, z1: 60, edges: 'L1',
    cut: { length: 11.15, width: 60, thickness: 1.8 }, outline: [{ x: 0, y: 192 }, { x: 8, y: 200 }, { x: 8, y: 198.2 }, { x: 1.8, y: 192 }],
    form: { corner: 'topLeft', r: 8, curve: 'arc', line: [], developed: 11.15, innerBend: 6.2 } };
  const side: Board = { name: 'Side', stock: 'carcass', x0: 0, x1: 1.8, y0: 0, y1: 192, z0: 0, z1: 60, cut: { length: 192, width: 60, thickness: 1.8 }, edges: 'L1' };
  assert.equal(thinAxis(formed), 'y');
  assert.equal(tiltOf(formed), 0);
  assert.deepEqual(findJoints([side, formed]), []);
});
