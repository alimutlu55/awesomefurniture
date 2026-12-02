import test from 'node:test';
import assert from 'node:assert/strict';
import { newSketch, layoutSketch, sketchBays, sketchInterior, type Sketch } from '../../src/domain/sketch/sketch';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { addBoard, moveBoard, moveRange, removeBoard, resizeFrame, setFill, setFront, spreadEvenly } from '../../src/domain/sketch/sketch-edits';
import { defaultCount, fillRange, sketchProblems, SKETCH_MIN_SPACE } from '../../src/domain/sketch/sketch-rules';
import { readStroke } from '../../src/domain/sketch/sketch-stroke';
import { cabinetDoorLeaves } from '../../src/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import { fitting } from '../../src/domain/wardrobe/fittings';
import { PANEL } from '../../src/domain/wardrobe/catalog.js';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { BACK_FIXINGS, JOINT_SYSTEMS } from '../../src/domain/make/make-construction';
import { alone, goldenWardrobes } from './rule-fixtures';
import { buildFromSpec } from '../../src/application/spec/build-from-spec';
import { projectToScene } from '../../src/application/projects/editor-mapper';
import { designSpecJsonSchema, parseDesignSpec } from '../../src/infrastructure/serialization/design-spec-codec';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';

/** Sketches: a piece drawn from the front becomes a design without guessing, builds, and reads back the same. */

const must = <T>(edit: { ok: true; sketch: T } | { ok: false; message: string }): T => {
  if (!edit.ok) throw new Error(edit.message);
  return edit.sketch;
};

/** A wardrobe drawn as people draw one: two bays, a rail under a top shelf, drawers under shelves, doors except on the drawers. */
const WARDROBE: Sketch = { ...newSketch(110, 220, 60), root: { axis: 'v', at: 53.2,
  a: { axis: 'h', at: 170, a: { fill: 'rail', front: 'door', hinge: 'left' }, b: { fill: 'empty', front: 'door' } },
  b: { axis: 'h', at: 60, a: { fill: 'drawers', count: 3, front: 'open' }, b: { fill: 'shelves', count: 3, front: 'door' } } } };
/** A sideboard: three bays, a nested upright, a pair of doors, open shelves. */
const SIDEBOARD: Sketch = { ...newSketch(180, 75, 45), root: { axis: 'v', at: 58.8,
  a: { fill: 'drawers', count: 3, front: 'open' },
  b: { axis: 'v', at: 117.6, a: { fill: 'shelves', count: 1, front: 'pair' },
    b: { axis: 'h', at: 30, a: { fill: 'empty', front: 'open' }, b: { axis: 'v', at: 145, a: { fill: 'empty', front: 'door', hinge: 'right' }, b: { fill: 'empty', front: 'door' } } } } } };
const FIXTURES: [string, Sketch][] = [['wardrobe', WARDROBE], ['sideboard', SIDEBOARD], ['empty frame', newSketch(80, 90, 45)]];

test('a sketch becomes the carcass it shows: its bays close exactly on the width, its boards are the dividers', () => {
  const { design } = sketchToDesign(WARDROBE);
  assert.equal(design.n, 2);
  const widths = sectionWidths(design);
  assert.deepEqual(widths, [52.3, 52.3]);
  assert.equal(Math.round((widths.reduce((a, b) => a + b, 0) + (design.n + 1) * PANEL) * 10) / 10, 110, 'bays and boards add up to the outer width');
  assert.deepEqual(design.dividers.map(d => [d.i, d.orientation, d.y]), [[0, 'horizontal', 170], [1, 'horizontal', 60]]);
  assert.deepEqual(design.secs[1]!.map(it => it.k), ['drawer', 'drawer', 'drawer', 'shelf', 'shelf', 'shelf']);
  const drawers = design.secs[1]!.filter(it => it.k === 'drawer');
  assert.ok(drawers.every(it => it.h >= fitting('drawer')!.min && it.h <= fitting('drawer')!.max), 'drawers within their own limits');
  assert.equal(design.secs[0]![0]!.k, 'long', 'the tallest rail the space allows');
});

test('each space closes as drawn: one leaf hinged as drawn, a pair, or left open with no door', () => {
  const { design } = sketchToDesign(WARDROBE);
  assert.equal(design.doors, 'hinged');
  assert.deepEqual(design.fronts?.leaves, { '0.0': { leaves: 1, hinge: 'left' }, '0.1': { leaves: 1 }, '1.0': { leaves: 0 }, '1.1': { leaves: 1 } });
  const hung = cabinetDoorLeaves(design, sectionWidths(design));
  assert.deepEqual(hung.map(l => `${l.bay}.${l.row}`), ['0.0', '0.1', '1.1'], 'no leaf on the open drawers');
  assert.equal(hung[0]!.hinge, 'left');
  const side = sketchToDesign(SIDEBOARD).design;
  assert.equal(cabinetDoorLeaves(side, sectionWidths(side)).filter(l => l.bay === 1).length, 2, 'a pair');
  assert.equal(sketchToDesign(newSketch(80, 90, 45)).design.doors, 'none', 'nothing closes: no doors at all');
});

test('a sketch reads back from its design unchanged, and a design a sketch cannot draw says why', () => {
  for (const [name, sketch] of FIXTURES) {
    const read = designToSketch(sketchToDesign(sketch).design);
    assert.ok(read.ok, name + ': ' + (!read.ok && read.message));
    assert.deepEqual(read.sketch, sketch, name);
  }
  for (const [name, design] of goldenWardrobes()) {
    const read = designToSketch(design);
    if (!read.ok) assert.match(read.message, /sketch cannot draw|cannot be redrawn/, name);
  }
});

test('a sketch keeps the rest of the piece it redraws: materials, front style, glass doors', () => {
  const { design: before } = sketchToDesign(WARDROBE);
  const styled: EditorDesign = { ...before, doors: 'glass', fronts: { style: 'shaker', leaves: { '0.0': { leaves: 2 } } } };
  const { design } = sketchToDesign(WARDROBE, styled);
  assert.equal(design.doors, 'glass');
  assert.equal(design.fronts?.style, 'shaker');
  assert.deepEqual(design.materials, before.materials);
  assert.equal(design.fronts?.leaves?.['0.0']?.leaves, 1, 'the openings follow the sketch, not the old ones');
});

for (const [name, sketch] of FIXTURES) test(`buildable as set out: the ${name} sketch, in every joint system`, () => {
  const { design } = sketchToDesign(sketch);
  for (const joints of JOINT_SYSTEMS) for (const back of BACK_FIXINGS) {
    const mp = makePiece(alone({ ...design, construction: { joints, back } }), 1);
    assert.ok(mp, `${joints}, ${back}`);
    assert.deepEqual(verifyPiece(mp).map(d => d.kind + ': ' + d.what), [], `${joints}, ${back}`);
  }
});

test('boards land on whole millimetres, never leave a space too small to take a shelf, and move within reach', () => {
  const { W, H } = sketchInterior(newSketch(100, 200, 60));
  let s = must(addBoard(newSketch(100, 200, 60), 3, 100, 'v'));
  const first = s.root as { at: number };
  assert.equal(first.at, SKETCH_MIN_SPACE.w + PANEL / 2, 'held a least space from the side');
  s = must(addBoard(s, 60, 100.04, 'h'));
  assert.equal(layoutSketch(s).boards[1]!.split.at, 100, 'whole millimetres');
  assert.ok(!addBoard(must(addBoard(newSketch(60, 200, 60), 30, 100, 'v')), 10, 100, 'v').ok, 'a space too narrow for another upright says so');
  const range = moveRange(s, 'b')!;
  assert.deepEqual(range, [SKETCH_MIN_SPACE.h + PANEL / 2, H - SKETCH_MIN_SPACE.h - PANEL / 2]);
  assert.equal((must(moveBoard(s, 'b', 9999)) .root as { b: { at: number } }).b.at, range[1]);
  assert.ok(layoutSketch(s).cells.every(c => c.rect.x1 <= W && c.rect.y1 <= H));
});

test('taking a board out keeps the larger side, and spaces keep what they hold as boards come and go', () => {
  let s = must(setFill(newSketch(120, 200, 60), '', 'drawers'));
  assert.equal((s.root as { count: number }).count, defaultCount('drawers', sketchInterior(s).H), 'drawers near their usual height');
  assert.ok(fillRange('drawers', sketchInterior(s).H)![0] > 1, 'a tall space cannot be one drawer');
  s = must(addBoard(must(setFill(newSketch(120, 200, 60), '', 'empty')), 60, 50, 'h'));
  s = must(setFill(s, 'a', 'drawers', 2));
  s = must(addBoard(s, 30, 120, 'v'));
  assert.equal(layoutSketch(s).cells.length, 3);
  const kept = must(removeBoard(s, ''));
  assert.equal(layoutSketch(kept).cells.length, 2, 'the board low down goes with what stood under it; the upright above stays');
  assert.deepEqual(must(setFront(s, 'a', 'door', 'right')).root, { ...s.root, a: { fill: 'drawers', count: 2, front: 'door', hinge: 'right' } });
});

test('the frame resizes with its boards in proportion, and refuses a size that crushes a space', () => {
  const s = must(resizeFrame(WARDROBE, { w: 200 }));
  assert.equal(sketchBays(s).length, 2);
  assert.ok(Math.abs((s.root as { at: number }).at - 53.2 * (200 - 2 * PANEL) / (110 - 2 * PANEL)) < .06);
  assert.ok(resizeFrame(WARDROBE, { w: 60 }).ok, 'two bays of 27 cm still take a shelf');
  assert.ok(!resizeFrame(WARDROBE, { w: 50 }).ok, 'two bays of 22 cm do not');
  assert.ok(!resizeFrame(WARDROBE, { w: 5000 }).ok);
  const even = must(spreadEvenly(SIDEBOARD, ''));
  const widths = sketchBays(even).map(b => Math.round((b.x1 - b.x0) * 10) / 10);
  assert.ok(Math.max(...widths) - Math.min(...widths) <= .1, widths.join(', '));
});

test('a stroke is read for what it means: a tap, a wobbly line, a box, a scribble', () => {
  assert.equal(readStroke([{ x: 10, y: 10 }, { x: 10.3, y: 10.2 }], 1)?.kind, 'tap');
  const line = readStroke([{ x: 50, y: 10 }, { x: 52, y: 60 }, { x: 49, y: 120 }, { x: 51, y: 180 }], 1);
  assert.deepEqual(line && line.kind === 'line' && [line.axis, line.at], ['v', 50.5]);
  const flat = readStroke([{ x: 5, y: 80 }, { x: 60, y: 83 }, { x: 110, y: 79 }], 1);
  assert.deepEqual(flat && flat.kind === 'line' && [flat.axis, flat.at], ['h', 80]);
  assert.equal(readStroke([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 200 }, { x: 0, y: 200 }, { x: 2, y: 3 }], 1)?.kind, 'box');
  const rub = [0, 1, 2, 3, 4, 5].flatMap(k => [{ x: 10, y: 50 + k }, { x: 40, y: 51 + k }]);
  assert.equal(readStroke(rub, 1)?.kind, 'scribble');
});

test('a sketch that cannot be built says what to put right, space by space', () => {
  const s: Sketch = { ...newSketch(150, 220, 60), root: { axis: 'h', at: 40,
    a: { fill: 'drawers', count: 9, front: 'door' }, b: { fill: 'rail', front: 'pair' } } };
  const { design, leaves } = sketchToDesign(s), problems = sketchProblems(s, design, leaves);
  assert.ok(problems.some(p => p.path === 'a' && /drawers fit this space, not 9/.test(p.message)), JSON.stringify(problems));
  assert.ok(problems.some(p => p.path === 'a' && /door leaf is at most/.test(p.message)), 'a 146 cm single leaf');
  const drawn = sketchToDesign(WARDROBE);
  assert.deepEqual(sketchProblems(WARDROBE, drawn.design, drawn.leaves), [], 'the wardrobe as drawn builds: every single leaf within the limit');
  const low: Sketch = { ...newSketch(100, 100, 60), root: { fill: 'rail', front: 'open' } };
  assert.match(sketchProblems(low, sketchToDesign(low).design)[0]!.message, /rail needs/);
  let many = newSketch(600, 200, 60);
  for (let x = 40; x < 590; x += 60) many = must(addBoard(many, x + 1, 100, 'v'));
  assert.ok(sketchProblems(many, sketchToDesign(many).design).some(p => /At most 6 bays/.test(p.message)));
});

test('a design spec can carry the front as drawn: built by the same code, problems at their place in the spec', () => {
  const spec = parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 110, height: 220, depth: 60, layout: WARDROBE.root, fronts: { style: 'shaker' } }] });
  const built = buildFromSpec(spec, 'drawn');
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const design = projectToScene(built.project)!.wardrobes[0]!.state;
  assert.deepEqual(designToSketch(design).ok && (designToSketch(design) as { sketch: Sketch }).sketch, WARDROBE, 'it reads back as the sketch it was given');
  assert.equal(design.fronts?.style, 'shaker', 'the fronts keep their style; the openings follow the drawing');
  const bad = buildFromSpec(parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 150, height: 220, depth: 60,
    layout: { axis: 'h', at: 40, a: { fill: 'drawers', count: 9, front: 'open' }, b: { fill: 'empty', front: 'open' } } }] }), 'bad');
  assert.ok(!bad.ok && bad.problems.some(p => p.path === 'wardrobes[0].layout.a' && /drawers fit/.test(p.message)), JSON.stringify(!bad.ok && bad.problems));
  assert.throws(() => parseDesignSpec({ specVersion: 1, wardrobes: [{ layout: { fill: 'boxes', front: 'open' } }] }));
  assert.match(JSON.stringify(designSpecJsonSchema()), /A board across a space/);
});
