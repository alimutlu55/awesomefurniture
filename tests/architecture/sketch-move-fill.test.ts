import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { newSketch, type Sketch } from '../../src/domain/sketch/sketch';
import { markSpace, T, type SketchDrawing } from '../../src/domain/sketch/sketch-panels';
import { drawingFromSketch, recognize, tidyFrame } from '../../src/domain/sketch/sketch-recognize';
import { itemIndexAt, moveCellFill, repositionCellFill } from '../../src/domain/sketch/sketch-move-fill';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import { PLATFORM_OFFER } from './platform-offer';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';

const catalog = catalogPort(platformCatalog());
const materials = catalog.offered('materials').map(entry => entry.item);
const commands = createSketchCommands({ catalog, active: () => { throw new Error('unused'); }, checkpoint: () => {} });

test('dragging a selected space fill moves or swaps hanging rails, drawers, and shelves between spaces', () => {
  const sketch: Sketch = {
    ...newSketch(160, 220, 60),
    root: {
      axis: 'v', at: 78.2,
      a: { fill: 'rail', front: 'open' },
      b: { axis: 'h', at: 70, a: { fill: 'drawers', count: 3, front: 'open' }, b: { fill: 'shelves', count: 3, front: 'open' } },
    },
  };
  const d = drawingFromSketch(sketch), cells = recognize(d).cells;
  const leftBay = cells.find(c => c.path === 'a')!;
  const upperRight = cells.find(c => c.path === 'bb')!;
  const lowerRight = cells.find(c => c.path === 'ba')!;
  // Drag hanging rail from left bay into upper-right space (swapping with its shelves).
  const swapped = moveCellFill(d, leftBay, upperRight, s => commands.check(s));
  assert.ok(swapped.ok, !swapped.ok ? swapped.message : '');
  const afterSwap = recognize(swapped.drawing);
  assert.equal(afterSwap.cells.find(c => c.path === 'bb')!.cell.fill, 'rail');
  assert.equal(afterSwap.cells.find(c => c.path === 'a')!.cell.fill, 'shelves');
  // Dragging hanging rail into a low 70 cm drawer space is refused cleanly with the height reason.
  const tooLow = moveCellFill(d, leftBay, lowerRight, s => commands.check(s));
  assert.ok(!tooLow.ok && /rail needs/.test(tooLow.message), JSON.stringify(tooLow));
});

test('dragging a hanging rail or kept fitting vertically inside its own space repositions it', () => {
  const base = drawingFromSketch(newSketch(200, 240, 60));
  const box = recognize(base).box!, inL = box.x0 + T, inB = recognize(base).cells[0]!.rect.y0;
  let d: SketchDrawing = tidyFrame({
    ...base,
    panels: [
      ...base.panels,
      { id: 'h1', axis: 'h', at: inB + 60, from: inL, to: inL + 82 },
      { id: 'v1', axis: 'v', at: inL + 82 + T / 2, from: inB, to: inB + 60 + T / 2 },
    ],
  });
  const upper = recognize(d).cells.find(c => c.rect.y0 > inB + 50)!;
  d = markSpace(d, upper.rect, { fill: 'rail' });
  const seen = recognize(d), cell = seen.cells.find(c => c.path === upper.path)!;
  const { design } = sketchToDesign(seen.sketch!, PLATFORM_OFFER.offersFitting, undefined, materials);
  // Drag the hanging rail down by 35 cm inside the upper space.
  const lowered = repositionCellFill(d, cell, design, PLATFORM_OFFER.offersFitting, 0, -35, -1);
  assert.notEqual(lowered, d);
  const loweredCell = recognize(lowered).cells.find(c => c.path === upper.path)!;
  assert.equal(loweredCell.cell.fill, 'fittings');
  assert.equal(loweredCell.cell.items?.length, 1);
  assert.ok(loweredCell.cell.items![0]!.h < upper.room.y1 - upper.room.y0 - 20, 'rail lowered inside the space');
  // Dragging a kept shoe rack up inside its space moves its y coordinate cleanly.
  const withShoe = markSpace(d, upper.rect, { fill: 'fittings', items: [{ k: 'shoe', h: 24, y: 0 }] });
  const shoeCell = recognize(withShoe).cells.find(c => c.path === upper.path)!;
  const idx = itemIndexAt(shoeCell, { x: (shoeCell.room.x0 + shoeCell.room.x1) / 2, y: shoeCell.room.y0 + 12 });
  assert.equal(idx, 0);
  const raised = repositionCellFill(withShoe, shoeCell, design, PLATFORM_OFFER.offersFitting, 0, 40, idx);
  assert.equal(recognize(raised).cells.find(c => c.path === upper.path)!.cell.items![0]!.y, 40);
});
