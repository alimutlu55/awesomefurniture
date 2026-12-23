import { sketchBays } from '../../src/furniture/domain/sketch/sketch-layout';
import { BACK_FIXINGS } from '../../src/catalogue/domain/construction/back-methods';
import { JOINT_SYSTEMS } from '../../src/catalogue/domain/construction/joint-methods';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { newSketch, type Sketch } from '../../src/design/domain/sketch/sketch';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { resizeFrame } from '../../src/furniture/domain/sketch/sketch-edits';
import { sketchProblems } from '../../src/furniture/domain/sketch/sketch-rules';
import { cabinetDoorLeaves } from '../../src/furniture/domain/wardrobe/door-layout';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { fitting } from '../../src/design/domain/wardrobe/fittings';
import { PANEL } from '../fixtures/platform-carcass';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { alone, goldenWardrobes } from './rule-fixtures';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createDesignSpecJsonSchema, createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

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
  const { design } = sketchToDesign(PLATFORM_STUDIO, WARDROBE, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.equal(design.n, 2);
  const widths = sectionWidths(PLATFORM_STUDIO, design);
  assert.deepEqual(widths, [52.3, 52.3]);
  assert.equal(Math.round((widths.reduce((a, b) => a + b, 0) + (design.n + 1) * PANEL) * 10) / 10, 110, 'bays and boards add up to the outer width');
  assert.deepEqual(design.dividers.map(d => [d.i, d.orientation, d.y]), [[0, 'horizontal', 170], [1, 'horizontal', 60]]);
  assert.deepEqual(design.secs[1]!.map(it => it.k), ['drawer', 'drawer', 'drawer', 'shelf', 'shelf', 'shelf']);
  const drawers = design.secs[1]!.filter(it => it.k === 'drawer');
  assert.ok(drawers.every(it => it.h >= fitting('drawer')!.min && it.h <= fitting('drawer')!.max), 'drawers within their own limits');
  assert.equal(design.secs[0]![0]!.k, 'long', 'the tallest rail the space allows');
});

test('each space closes as drawn: one leaf hinged as drawn, a pair, or left open with no door', () => {
  const { design } = sketchToDesign(PLATFORM_STUDIO, WARDROBE, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.equal(design.doors, 'hinged');
  assert.deepEqual(design.fronts?.leaves, { '0.0': { leaves: 1, hinge: 'left' }, '0.1': { leaves: 1 }, '1.0': { leaves: 0 }, '1.1': { leaves: 1 } });
  const hung = cabinetDoorLeaves(PLATFORM_STUDIO, design, sectionWidths(PLATFORM_STUDIO, design));
  assert.deepEqual(hung.map(l => `${l.bay}.${l.row}`), ['0.0', '0.1', '1.1'], 'no leaf on the open drawers');
  assert.equal(hung[0]!.hinge, 'left');
  const side = sketchToDesign(PLATFORM_STUDIO, SIDEBOARD, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)).design;
  assert.equal(cabinetDoorLeaves(PLATFORM_STUDIO, side, sectionWidths(PLATFORM_STUDIO, side)).filter(l => l.bay === 1).length, 2, 'a pair');
  assert.equal(sketchToDesign(PLATFORM_STUDIO, newSketch(80, 90, 45), PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)).design.doors, 'none', 'nothing closes: no doors at all');
});

test('a sketch reads back from its design unchanged, and a design a sketch cannot draw says why', () => {
  for (const [name, sketch] of FIXTURES) {
    const read = designToSketch(PLATFORM_STUDIO, sketchToDesign(PLATFORM_STUDIO, sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)).design, PLATFORM_OFFER.offersFitting);
    assert.ok(read.ok, name + ': ' + (!read.ok && read.message));
    assert.deepEqual(read.sketch, sketch, name);
  }
  for (const [name, design] of goldenWardrobes()) {
    const read = designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting);
    if (!read.ok) assert.match(read.message, /sketch cannot draw|cannot be redrawn/, name);
  }
});

test('a sketch keeps the rest of the piece it redraws: materials, front style, glass doors', () => {
  const { design: before } = sketchToDesign(PLATFORM_STUDIO, WARDROBE, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  const styled: EditorDesign = { ...before, doors: 'glass', fronts: { style: 'shaker', leaves: { '0.0': { leaves: 2 } } } };
  const { design } = sketchToDesign(PLATFORM_STUDIO, WARDROBE, PLATFORM_OFFER.offersFitting, styled, platformPort.offered('materials').map(entry => entry.item));
  assert.equal(design.doors, 'glass');
  assert.equal(design.fronts?.style, 'shaker');
  assert.deepEqual(design.materials, before.materials);
  assert.equal(design.fronts?.leaves?.['0.0']?.leaves, 1, 'the openings follow the sketch, not the old ones');
});

for (const [name, sketch] of FIXTURES) test(`buildable as set out: the ${name} sketch, in every joint system`, () => {
  const { design } = sketchToDesign(PLATFORM_STUDIO, sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  for (const joints of JOINT_SYSTEMS) for (const back of BACK_FIXINGS) {
    const mp = makePiece(PLATFORM_STUDIO, alone({ ...design, construction: { joints, back } }), 1);
    assert.ok(mp, `${joints}, ${back}`);
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), [], `${joints}, ${back}`);
  }
});

test('the frame resizes with its boards in proportion; a narrow space is allowed, and only what it holds is judged', () => {
  const s = must(resizeFrame(WARDROBE, { w: 200 }));
  assert.equal(sketchBays(s).length, 2);
  assert.ok(Math.abs((s.root as { at: number }).at - 53.2 * (200 - 2 * PANEL) / (110 - 2 * PANEL)) < .06);
  const narrow = must(resizeFrame(WARDROBE, { w: 50 }));
  assert.equal(sketchBays(narrow).length, 2, 'two bays of 22 cm: a real cabinet can have them');
  const { design, leaves } = sketchToDesign(PLATFORM_STUDIO, narrow, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.ok(sketchProblems(PLATFORM_STUDIO, narrow, design, PLATFORM_OFFER.offersFitting, leaves).some(p => /rail/.test(p.message)), 'the rail in a 22 cm bay is what does not fit');
  assert.ok(!resizeFrame(WARDROBE, { w: 5000 }).ok);
  // Empty spaces of any size: 22, 10, 5 cm, nothing to put right.
  for (const gap of [22, 10, 5]) {
    const empty: Sketch = { ...newSketch(96, 150, 60), root: { axis: 'v', at: 96 - 3.6 - gap - PANEL / 2, a: { fill: 'empty', front: 'open' }, b: { fill: 'empty', front: 'open' } } };
    const built = sketchToDesign(PLATFORM_STUDIO, empty, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
    assert.deepEqual(sketchProblems(PLATFORM_STUDIO, empty, built.design, PLATFORM_OFFER.offersFitting, built.leaves), [], `${gap} cm`);
  }
});

test('a sketch that cannot be built says what to put right, space by space', () => {
  const s: Sketch = { ...newSketch(150, 220, 60), root: { axis: 'h', at: 40,
    a: { fill: 'drawers', count: 9, front: 'door' }, b: { fill: 'rail', front: 'pair' } } };
  const { design, leaves } = sketchToDesign(PLATFORM_STUDIO, s, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), problems = sketchProblems(PLATFORM_STUDIO, s, design, PLATFORM_OFFER.offersFitting, leaves);
  assert.ok(problems.some(p => p.path === 'a' && /drawers fit this space, not 9/.test(p.message)), JSON.stringify(problems));
  assert.ok(problems.some(p => p.path === 'a' && /door leaf is at most/.test(p.message)), 'a 146 cm single leaf');
  const drawn = sketchToDesign(PLATFORM_STUDIO, WARDROBE, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.deepEqual(sketchProblems(PLATFORM_STUDIO, WARDROBE, drawn.design, PLATFORM_OFFER.offersFitting, drawn.leaves), [], 'the wardrobe as drawn builds: every single leaf within the limit');
  const low: Sketch = { ...newSketch(100, 100, 60), root: { fill: 'rail', front: 'open' } };
  assert.match(sketchProblems(PLATFORM_STUDIO, low, sketchToDesign(PLATFORM_STUDIO, low, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)).design, PLATFORM_OFFER.offersFitting)[0]!.message, /rail needs/);
  let many = newSketch(600, 200, 60);
  // Ten full-height uprights: eleven bays.
  let root: Sketch['root'] = { fill: 'empty', front: 'open' };
  for (let x = 580; x >= 40; x -= 60) root = { axis: 'v', at: x, a: { fill: 'empty', front: 'open' }, b: root };
  many = { ...many, root };
  assert.ok(sketchProblems(PLATFORM_STUDIO, many, sketchToDesign(PLATFORM_STUDIO, many, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)).design, PLATFORM_OFFER.offersFitting).some(p => /At most 6 bays/.test(p.message)));
});

test('a design spec can carry the front as drawn: built by the same code, problems at their place in the spec', () => {
  const spec = createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 110, height: 220, depth: 60, layout: WARDROBE.root, fronts: { style: 'shaker' } }] });
  const built = buildFromSpec(spec, 'drawn', { offer: PLATFORM_OFFER });
  assert.ok(built.ok, JSON.stringify(!built.ok && built.problems));
  const design = projectToScene(built.project)!.wardrobes[0]!.state;
  assert.deepEqual(designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting).ok && (designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting) as { sketch: Sketch }).sketch, WARDROBE, 'it reads back as the sketch it was given');
  assert.equal(design.fronts?.style, 'shaker', 'the fronts keep their style; the openings follow the drawing');
  const bad = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 150, height: 220, depth: 60,
    layout: { axis: 'h', at: 40, a: { fill: 'drawers', count: 9, front: 'open' }, b: { fill: 'empty', front: 'open' } } }] }), 'bad', { offer: PLATFORM_OFFER });
  assert.ok(!bad.ok && bad.problems.some(p => p.path === 'wardrobes[0].layout.a' && /drawers fit/.test(p.message)), JSON.stringify(!bad.ok && bad.problems));
  assert.throws(() => createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ layout: { fill: 'boxes', front: 'open' } }] }));
  assert.match(JSON.stringify(createDesignSpecJsonSchema(platformStudio())), /A board across a space/);
});
