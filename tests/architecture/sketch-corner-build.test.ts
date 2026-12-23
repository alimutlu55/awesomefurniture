import { fillRoom, interiorRect } from '../../src/furniture/domain/sketch/sketch-layout';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { cornerProblem } from '../../src/furniture/domain/geometry/wardrobe-rules/corner-fit';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { newSketch, type Sketch, type SketchCell, type SketchNode } from '../../src/design/domain/sketch/sketch';
import { drawingFromSketch, recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { alone } from './rule-fixtures';

/**
 * A piece sketched with rounded corners is built as it can be made:
 * what a space holds stands under the curve, never through it, and every hinge, plate and handle is on board.
 */
const commands = createSketchCommands({ active: () => { throw new Error('no piece'); }, checkpoint() {}, studioCtx: studioContext(platformCatalog()) } as never);
const cell = (fill: SketchCell['fill'], front: SketchCell['front'], more: Partial<SketchCell> = {}): SketchCell => ({ fill, front, ...more });
const piece = (w: number, h: number, root: SketchNode, corners: Sketch['corners'], d = 60): Sketch => ({ ...newSketch(w, h, d), root, corners });
const inside = (pts: readonly { x: number; y: number }[], x: number, y: number) => {
  let c = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]!, b = pts[j]!;
    if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

test('drawers under a rounded corner stand below the curve, each with its box and runners', () => {
  const drawn = piece(79, 71, { axis: 'v', at: 55, a: cell('drawers', 'open', { count: 2 }), b: cell('empty', 'door', { hinge: 'right' }) }, { r: 20, curve: 'parabola', topLeft: true, topRight: true });
  const { design, problems } = commands.check(drawn);
  assert.deepEqual(problems, []);
  // The side ends where the corner starts to curve, 20 cm under the top: no drawer reaches over that line.
  // Its room ends where the corner starts to curve (the side's top end, 20 cm under the top): no drawer reaches over it.
  const room = fillRoom(drawn, { ...interiorRect(drawn), x1: 53.1 });
  assert.equal(design.secs[0]!.length, 2);
  assert.ok(room.y1 < interiorRect(drawn).y1 && Math.max(...design.secs[0]!.map(it => it.y! + it.h)) <= room.y1 + 1e-6, 'the drawers end under the curve');
  const made = makePiece(PLATFORM_STUDIO, alone(design), 1)!;
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made).map(d => d.what), []);
  assert.equal(made.boards.filter(b => b.name === 'Box back').length, 2, 'every drawer has its box');
  assert.equal(made.fittings.filter(f => f.kind === 'runner').length, 2, 'and its runners');
});

test('a drawing keeps as many drawers and shelves as fit under the curve, and gets them back with a square corner', () => {
  const square = piece(79, 71, cell('drawers', 'open', { count: 3 }), undefined), drawing = drawingFromSketch(square);
  assert.equal(recognize(drawing).cells[0]!.cell.count, 3);
  const curved = recognize({ ...drawing, corners: { r: 20, curve: 'parabola', topLeft: true } }), seen = curved.cells[0]!;
  assert.equal(seen.cell.count, 2, 'three drawers do not fit the 41 cm under the curve: two do');
  assert.ok(seen.room.y1 < seen.rect.y1 && seen.room.y0 === seen.rect.y0, 'its room ends where the corner starts to curve');
  assert.deepEqual(commands.check(curved.sketch!).problems, []);
  // A space clear of the corners keeps its whole height.
  const far = { x0: 30, x1: 45, y0: 0, y1: 59.4 };
  assert.equal(fillRoom({ w: 79, h: 71, corners: { r: 20, topLeft: true, topRight: true } }, far), far);
});

test('every piece a sketch builds with rounded corners can be made, with its hardware on board', () => {
  const cells = [cell('drawers', 'open', { count: 3 }), cell('drawers', 'open', { count: 2 }), cell('shelves', 'open', { count: 2 }), cell('shelves', 'door', { hinge: 'left', count: 2 }),
    cell('empty', 'door', { hinge: 'right' }), cell('empty', 'door', { hinge: 'left' }), cell('rail', 'pair'), cell('shelves', 'pair', { count: 3 })];
  let built = 0;
  for (const [w, h, d] of [[79, 71, 60], [120, 200, 60]] as const) for (const frac of [.5]) for (const r of [16, 28]) for (const which of ['topLeft', 'topRight', 'both'])
    for (const a of cells) for (const b of cells) {
      const corners = { r, curve: 'parabola', ...(which === 'both' ? { topLeft: true, topRight: true } : { [which]: true }) };
      const tag = `${w}×${h}×${d}, upright at ${frac}, corner ${r} cm ${which}, ${a.fill}/${a.front}${a.hinge ?? ''} | ${b.fill}/${b.front}${b.hinge ?? ''}`;
      const result = commands.check(piece(w, h, { axis: 'v', at: Math.round(w * frac), a, b }, corners, d));
      // A sketch right in itself (its counts fit its rooms) is never refused for what it holds under a corner.
      assert.ok(!result.problems.length || result.problems.some(p => !/reaches into the corner/.test(p.message)), `${tag}: nothing a sketch sets out reaches into a corner`);
      if (result.problems.length) continue;
      built++;
      const made = makePiece(PLATFORM_STUDIO, alone(result.design), 1)!;
      assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made).map(defect => defect.what), [], tag);
      for (const hole of made.holes) {
        const board = made.boards[hole.board]!;
        if (hole.kind === 'handle' && board.outline) assert.ok([-1, 1].every(dx => inside(board.outline!, hole.at[0] + dx, hole.at[1])), `${tag}: a handle screw is on its door, clear of the curved edge`);
      }
      for (const f of made.fittings) {
        if (f.kind !== 'hinge' && f.kind !== 'handle' && f.kind !== 'plate') continue;
        const board = made.boards[f.boards[0]!]!, [x, y] = f.at;
        const outline = board.outline ?? [{ x: board.x0, y: board.y0 }, { x: board.x1, y: board.y0 }, { x: board.x1, y: board.y1 }, { x: board.x0, y: board.y1 }];
        if (f.kind === 'hinge' || f.kind === 'handle') assert.ok(inside(outline, x, y), `${tag}: a ${f.kind} is on its ${board.name.toLowerCase()}`);
        if (f.kind === 'plate') assert.ok(y > board.y0 + 1 && y < board.y1 - 1, `${tag}: a hinge plate is on its ${board.name.toLowerCase()}`);
      }
    }
  assert.ok(built > 150, `${built} pieces built`);
});

test('a formed corner is marked out along its curve whatever its size beside the depth', () => {
  for (const d of [35, 45, 60]) for (const r of [16, 24, 28, 36]) {
    const { design, problems } = commands.check(piece(100, 200, cell('empty', 'open'), { r, curve: 'parabola', topRight: true }, d));
    assert.deepEqual(problems, []);
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(design), 1)!).map(defect => defect.what), [], `${r} cm corner, ${d} cm deep`);
  }
});

test('a drawer cut by a corner is refused on every other route: it would have no box', () => {
  const drawn = piece(79, 71, { axis: 'v', at: 55, a: cell('fittings', 'open', { items: [{ k: 'drawer', h: 19.8, y: 0 }, { k: 'drawer', h: 19.8, y: 19.8 }, { k: 'drawer', h: 19.8, y: 39.6 }] }), b: cell('empty', 'open') }, undefined);
  const { design } = sketchToDesign(PLATFORM_STUDIO, drawn, () => true, undefined, []);
  assert.equal(cornerProblem(PLATFORM_STUDIO, design, { r: 20, curve: 'parabola', topRight: true }), null, 'a corner over the empty bay is fine');
  assert.match(cornerProblem(PLATFORM_STUDIO, design, { r: 20, curve: 'parabola', topLeft: true }) ?? '', /A drawer reaches into the corner/);
});
