import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import test from 'node:test';
import assert from 'node:assert/strict';
import { addPanel, markSpace, movePanel, readDrag, removePanel, setPanelGap, stretchPanel, type SketchDrawing } from '../../src/ideas/domain/sketch/sketch-panels';
import { recognize, tidyFrame } from '../../src/ideas/domain/sketch/sketch-recognize';
import { SKETCH_CATALOG, sketchTemplate, templateDrawing, type SketchTemplate } from '../../src/ideas/domain/sketch/sketch-catalog';
import { resizeFrame } from '../../src/furniture/domain/sketch/sketch-edits';
import { drawingFromSketch } from '../../src/ideas/domain/sketch/sketch-recognize';
import type { Sketch } from '../../src/design/domain/sketch/sketch';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { piecePreset, presetChoice } from '../../src/furniture/domain/piece-presets';
import { furnitureKind } from '../../src/design/domain/furniture/furniture-traits';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const platformPort = studioContext(platformCatalog());

/** B75: a drawing remembers the storage preset it is a piece of, through every edit, until a wardrobe template is dropped
 * or the last board goes. */

const chest = sketchTemplate('chest')!;
const fittingsOf = (state: EditorDesign) => state.secs.slice(0, state.n).flat().map(item => item.k);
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

/** A room with the Sketch commands on its active piece, building a sketch as Draw your own does (sketch-wiring's finish):
 * checked, a piece added at the sketch's size and of its preset, then the sketch put into it. */
function sketchRoom() {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: platformPort });
  const active = () => scene.wardrobes.find(w => w.id === scene.activeWardrobe)!;
  const sketches = createSketchCommands({ studioCtx: platformPort, active, checkpoint: () => {} });
  const build = (sketch: Sketch) => {
    assert.deepEqual(sketches.check(sketch).problems, []);
    const piece = commands.addCabinet(false, 'regular', undefined, { w: sketch.w, h: sketch.h, d: sketch.d, ...presetChoice(PLATFORM_STUDIO, sketch.preset) });
    assert.ok(piece, 'it fits the room');
    assert.deepEqual(sketches.apply(piece, sketch).problems, []);
    return piece;
  };
  return { scene, commands, sketches, build };
}
/** A template as dropped on the sheet, read back. */
const dropped = (template: SketchTemplate) => recognize(templateDrawing(template)).sketch!;

test('the chest template builds a chest of drawers: 80 × 90 × 45, four drawers, no doors, named after its preset', () => {
  const { build } = sketchRoom(), piece = build(dropped(chest));
  assert.equal(piece.state.piecePreset, 'chest');
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, { w: 80, h: 90, d: 45 });
  assert.deepEqual(fittingsOf(piece.state), ['drawer', 'drawer', 'drawer', 'drawer']);
  assert.equal(piece.state.doors, 'none');
  assert.equal(piece.name, `Chest of drawers ${piece.id}`);
});

test('every storage template builds a piece of its own preset, named after it; a wardrobe template a wardrobe', () => {
  const { build } = sketchRoom();
  for (const template of SKETCH_CATALOG) {
    const piece = build(dropped(template));
    assert.equal(piece.state.piecePreset, template.preset, template.id);
    if (!template.preset) { assert.match(piece.name, /^Wardrobe /, template.id); continue; }
    const preset = piecePreset(PLATFORM_STUDIO, template.preset)!;
    assert.equal(piece.name, `${preset.name} ${piece.id}`, template.id);
    assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, preset.size, template.id);
  }
});

test('a chest widened to 90 cm on the sheet builds a chest 90 cm wide: the asked size wins over the stamped one', () => {
  const resized = resizeFrame(dropped(chest), { w: 90 });
  assert.ok(!('message' in resized));
  const drawn = recognize(drawingFromSketch(resized.sketch)).sketch!;
  assert.equal(drawn.preset, 'chest');
  const piece = sketchRoom().build(drawn);
  assert.equal(piece.state.piecePreset, 'chest');
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, { w: 90, h: 90, d: 45 });
  assert.equal(fittingsOf(piece.state).length, 4);
});

test('a piece added from a preset with no asked size still starts at the preset\'s size', () => {
  const { commands } = sketchRoom(), piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'sideboard'))!;
  assert.deepEqual({ w: piece.state.w, h: piece.state.h, d: piece.state.d }, piecePreset(PLATFORM_STUDIO, 'sideboard')!.size);
});

test('redraw keeps the piece it redraws: a wardrobe with the chest template dropped on its sheet stays a wardrobe', () => {
  const { commands, sketches } = sketchRoom(), wardrobe = commands.addCabinet()!;
  const name = wardrobe.name, kind = furnitureKind(wardrobe.state);
  const sketch = dropped(chest);
  assert.equal(sketch.preset, 'chest');
  assert.deepEqual(sketches.redraw(sketch), []);
  assert.equal(wardrobe.state.piecePreset, undefined);
  assert.equal(wardrobe.name, name);
  assert.equal(furnitureKind(wardrobe.state), kind);
  assert.equal(wardrobe.state.w, 80, 'redrawn to the sketch\'s size');
});

