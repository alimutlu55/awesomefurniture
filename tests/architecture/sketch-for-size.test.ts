import test from 'node:test';
import assert from 'node:assert/strict';
import { sketchForSize } from '../../src/domain/sketch/sketch-for-size';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import { sketchProblems, SKETCH_FRAME } from '../../src/domain/sketch/sketch-rules';
import { drawingFromSketch, recognize } from '../../src/domain/sketch/sketch-recognize';
import { layoutSketch, sketchBays } from '../../src/domain/sketch/sketch';

/** The wardrobe designer page draws a piece for whatever size is typed: it must be buildable at every size, and look
 * like a wardrobe where it can be one. */

const problemsOf = (size: { w: number; h: number; d: number }) => {
  const sketch = sketchForSize(size), { design, leaves } = sketchToDesign(sketch);
  return { sketch, problems: sketchProblems(sketch, design, leaves) };
};

test('a piece drawn for any size the page takes is buildable, and reads back from its drawing', () => {
  const [w0, w1] = SKETCH_FRAME.w, [h0, h1] = SKETCH_FRAME.h, [d0, d1] = SKETCH_FRAME.d;
  for (const w of [w0, 35, 60, 90, 121, 150, 180, 240, 333, 450, w1]) for (const h of [h0, 75, 120, 149, 150, 190, 230, 260, h1]) for (const d of [d0, 30, 45, 60, d1]) {
    const { sketch, problems } = problemsOf({ w, h, d });
    assert.deepEqual(problems, [], `${w} × ${h} × ${d}`);
    assert.deepEqual(recognize(drawingFromSketch(sketch)).sketch?.root, sketch.root, `${w} × ${h} × ${d} reads back`);
  }
});

test('a 240 cm wardrobe is four bays behind doors: hanging, drawers under shelves, hanging, shelves, with boxes on top', () => {
  const sketch = sketchForSize({ w: 240, h: 240, d: 60 }), cells = layoutSketch(sketch).cells.map(c => c.cell);
  assert.equal(sketchBays(sketch).length, 4);
  assert.equal(cells.filter(c => c.fill === 'rail').length, 2);
  assert.equal(cells.filter(c => c.fill === 'drawers').length, 1);
  assert.ok(cells.filter(c => c.fill !== 'drawers').every(c => c.front !== 'open'), 'behind doors');
  // Low: drawers and shelves, no rail.
  const low = layoutSketch(sketchForSize({ w: 160, h: 90, d: 45 })).cells.map(c => c.cell.fill);
  assert.ok(low.includes('drawers') && !low.includes('rail'), low.join());
});
