import test from 'node:test';
import assert from 'node:assert/strict';
import { addPanel, markSpace, movePanel, readDrag, removePanel, setPanelGap, stretchPanel, type SketchDrawing } from '../../src/domain/sketch/sketch-panels';
import { recognize, tidyFrame } from '../../src/domain/sketch/sketch-recognize';
import { SKETCH_CATALOG, sketchTemplate, templateDrawing } from '../../src/domain/sketch/sketch-catalog';

/** B75: a drawing remembers the storage preset it is a piece of, through every edit, until a wardrobe template is dropped
 * or the last board goes. */

const chest = sketchTemplate('chest')!;
const presetOf = (d: SketchDrawing) => recognize(d).sketch?.preset;

test('a dropped storage template is a piece of its preset; a wardrobe template is not', () => {
  for (const template of SKETCH_CATALOG) {
    const d = templateDrawing(template);
    assert.equal(d.preset, template.preset, template.id);
    assert.equal(presetOf(d), template.preset, template.id);
  }
  // The catalogue's own sketches stay as they were: the preset is the template's, laid on the drawing as it is dropped.
  assert.ok(SKETCH_CATALOG.every(t => !('preset' in t.sketch)));
});

test('the chest keeps its preset as a board is added, moved, stretched, gapped and removed, and a space marked', () => {
  let d = templateDrawing(chest);
  const drag = readDrag(d, { x: 40, y: 20 }, { x: 40, y: 85 }, 2);
  assert.equal(drag.kind, 'panel');
  const added = addPanel(d, drag as never);
  assert.ok(added.ok);
  d = tidyFrame(added.drawing);
  assert.equal(presetOf(d), 'chest', 'added');
  const board = d.panels.at(-1)!;
  d = tidyFrame(movePanel(d, board.id, board.at + 5, 2).drawing);
  assert.equal(presetOf(d), 'chest', 'moved');
  d = tidyFrame(stretchPanel(d, board.id, 'to', board.to - 10, 2).drawing);
  assert.equal(d.preset, 'chest', 'stretched');
  d = tidyFrame(setPanelGap(d, board.id, 'before', 30));
  assert.equal(d.preset, 'chest', 'gapped');
  d = tidyFrame(removePanel(d, board.id));
  assert.equal(presetOf(d), 'chest', 'removed');
  const space = recognize(d).cells[0]!;
  d = tidyFrame(markSpace(d, space.rect, { fill: 'shelves', count: 2, front: 'pair' }));
  assert.equal(presetOf(d), 'chest', 'marked');
});

test('removing every board clears the preset; dropping a wardrobe template clears it', () => {
  let d = templateDrawing(chest);
  for (const panel of d.panels) {
    assert.equal(d.preset, 'chest');
    d = removePanel(d, panel.id);
  }
  assert.equal(d.panels.length, 0);
  assert.ok(!('preset' in d), 'blank paper is a wardrobe again');
  const wardrobe = templateDrawing(sketchTemplate('wardrobe-2')!, templateDrawing(chest).boardThickness);
  assert.ok(!('preset' in wardrobe));
  assert.equal(presetOf(wardrobe), undefined);
});
