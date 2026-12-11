import '../helpers/install-platform';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { newSketch, layoutSketch, type Sketch, type SketchCell } from '../../src/domain/sketch/sketch';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { sketchProblems } from '../../src/domain/sketch/sketch-rules';
import { addFitting, fittingChoices, quickFills, takeOut } from '../../src/domain/sketch/sketch-fittings';
import { railKind } from '../../src/domain/sketch/sketch-rules';
import { spaceMenuMarkup } from '../../src/presentation/sketch/sketch-front-menu';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { drawingFromSketch, recognize } from '../../src/domain/sketch/sketch-recognize';
import { sketchGeometry } from '../../src/domain/sketch/sketch';
import { isRegularShape, sectionWidths } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { alone, goldenWardrobes } from './rule-fixtures';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
const platformPort = catalogPort(platformCatalog());

/** Sketch holds whatever the editor puts in a space: every piece opens as a sketch and comes back with every fitting where
 * it was, and every fitting can be put in a space while drawing. */

const r = (v: number) => Math.round(v * 10) / 10;
const defined = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)));
/** Each bay's fittings as laid out (kind, settings, and where each stands, to the millimetre), its boards, and its doors. */
function laidOut(design: EditorDesign) {
  const rules = sketchGeometry(design);
  const bays = Array.from({ length: design.n }, (_, i) => rules.computeLayout(i).map((p, k) => {
    const { id: _id, x: _x, y: _y, w: _w, ax: _ax, h: _h, ...rest } = design.secs[i]![k]!;
    return JSON.stringify({ ...defined(rest), x0: r(p.x0), x1: r(p.x1), y0: r(p.relY0), y1: r(p.relY1) });
  }).sort());
  const boards = design.dividers.map(({ id: _id, area: _area, ...d }) => JSON.stringify(defined(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'number' ? r(v) : v]))))).sort();
  return { bays, boards, doors: design.doors, leaves: design.fronts?.leaves };
}

/** The piece from the screenshot: two bays, shelves and a shoe rack in the first, nothing in the second. */
function withShoeRack(): EditorDesign {
  const { design } = sketchToDesign({ ...newSketch(200, 230, 60), root: { axis: 'v', at: 96.4, a: { fill: 'empty', front: 'open' }, b: { fill: 'empty', front: 'open' } } }, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  const rules = sketchGeometry(design), w = sectionWidths(design)[0]!;
  design.secs[0]!.push({ ...rules.newItem('shelf', 20), x: 0, w, y: 0 }, { ...rules.newItem('shoe', 24), x: 0, w, y: 20 }, { ...rules.newItem('shelf', 30), x: 0, w, y: 44 });
  return design;
}

test('a space holding a shoe rack (or any fitting) opens as a sketch, and is built back exactly as it was', () => {
  const design = withShoeRack(), read = designToSketch(design, PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok, !read.ok ? read.message : '');
  const first = layoutSketch(read.sketch).cells[0]!.cell;
  assert.equal(first.fill, 'fittings');
  assert.deepEqual(first.items?.map(it => [it.k, it.y, it.h]), [['shelf', 0, 20], ['shoe', 20, 24], ['shelf', 44, 30]]);
  assert.deepEqual(laidOut(sketchToDesign(read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item)).design), laidOut(design));
  const { design: built, leaves } = sketchToDesign(read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item));
  assert.deepEqual(sketchProblems(read.sketch, built, PLATFORM_OFFER.offersFitting, leaves), [], 'nothing to put right');
});

test('every regular golden wardrobe opens as a sketch and comes back with every fitting where it was, and buildable', () => {
  for (const [name, design] of goldenWardrobes()) {
    const read = designToSketch(design, PLATFORM_OFFER.offersFitting);
    if (!isRegularShape(design.shape)) { assert.ok(!read.ok, name); continue; }
    assert.ok(read.ok, name + ': ' + (!read.ok && read.message));
    const { design: back, leaves } = sketchToDesign(read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item));
    assert.deepEqual(laidOut(back), laidOut(design), name);
    assert.deepEqual(sketchProblems(read.sketch, back, PLATFORM_OFFER.offersFitting, leaves), [], name);
    const mp = makePiece(alone(back), 1);
    assert.ok(mp, name);
    assert.deepEqual(verifyPiece(mp).map(d => d.kind + ': ' + d.what), [], name);
  }
});

test('the drawing keeps the fittings: drawn out and read again, the space is the same', () => {
  const read = designToSketch(withShoeRack(), PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok);
  const seen = recognize(drawingFromSketch(read.sketch));
  assert.deepEqual(seen.sketch?.root, read.sketch.root);
});

test('any fitting the piece takes goes into a space, on top of what it holds; one that does not fit says why', () => {
  const sketch: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'h', at: 60, a: { fill: 'shelves', count: 1, front: 'open' }, b: { fill: 'empty', front: 'open' } } };
  const { design } = sketchToDesign(sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), [low, high] = layoutSketch(sketch).cells, size = (c: typeof low) => ({ w: c!.rect.x1 - c!.rect.x0, h: c!.rect.y1 - c!.rect.y0 });
  const choices = fittingChoices(design, PLATFORM_OFFER.offersFitting).map(c => c.kind);
  assert.ok(choices.includes('shoe') && choices.includes('basket') && choices.includes('pants'), choices.join());
  assert.ok(!choices.some(k => ['shelf', 'drawer', 'short', 'long'].includes(k)), 'the quick fills are not offered twice: ' + choices.join());
  let cell: SketchCell = high!.cell;
  for (const kind of ['shoe', 'basket', 'shoe'] as const) {
    const added = addFitting(design, cell, size(high), kind, PLATFORM_OFFER.offersFitting);
    assert.ok('cell' in added, 'message' in added ? added.message : '');
    cell = added.cell;
  }
  assert.deepEqual(cell.items?.map(it => [it.k, it.y]), [['shoe', 0], ['basket', 24], ['shoe', 56]]);
  const next: Sketch = { ...sketch, root: { ...sketch.root, b: cell } as Sketch['root'] }, built = sketchToDesign(next, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.deepEqual(sketchProblems(next, built.design, PLATFORM_OFFER.offersFitting, built.leaves), []);
  assert.deepEqual(built.design.secs[0]!.map(it => it.k), ['shelf', 'shoe', 'basket', 'shoe']);
  // Shelves spread over the low space fill it: nothing more goes in, and it says what to do.
  const full = addFitting(design, low!.cell, size(low), 'shoe', PLATFORM_OFFER.offersFitting);
  assert.ok('message' in full && /nothing is free here: choose Empty or take a fitting out/.test(full.message));
  const narrow = addFitting(design, high!.cell, { w: 30, h: 100 }, 'pants', PLATFORM_OFFER.offersFitting);
  assert.ok('message' in narrow && /45 cm of width/.test(narrow.message));
  // Taken out one by one: empty once none is left.
  assert.deepEqual(takeOut(cell, 'i1').items?.map(it => it.k), ['shoe', 'shoe']);
  assert.deepEqual(takeOut({ ...cell, items: cell.items!.slice(0, 1) }, 'i0'), { fill: 'empty', items: undefined, boards: undefined });
});

test('a fitting fills the height left when it can be that tall, and otherwise takes its usual height', () => {
  const { design } = sketchToDesign(newSketch(200, 230, 60), PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), empty: SketchCell = { fill: 'empty', front: 'open' };
  const put = (h: number, kind: 'drawer' | 'shoe') => { const r = addFitting(design, empty, { w: 196.4, h }, kind, PLATFORM_OFFER.offersFitting); assert.ok('cell' in r); return r.cell.items![0]!.h; };
  assert.equal(put(29.9, 'drawer'), 29.9, 'a 29.9 cm space holds one 29.9 cm drawer, no gap above it');
  assert.equal(put(18, 'drawer'), 18);
  assert.equal(put(100, 'drawer'), 22, 'a tall space: the usual height, room for more');
  assert.equal(put(30, 'shoe'), 30);
  assert.equal(put(60, 'shoe'), 24);
});

test('a fitting put into a space keeps inside the piece\'s heights (B50 bug)', () => {
  const { design } = sketchToDesign(newSketch(200, 230, 60), PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), empty: SketchCell = { fill: 'empty', front: 'open' };
  const put = (d: EditorDesign, w: number, h: number) => { const r = addFitting(d, empty, { w, h }, 'drawer', PLATFORM_OFFER.offersFitting); assert.ok('cell' in r); return r.cell.items![0]!.h; };
  const narrow = (min: number, max: number): EditorDesign => ({ ...design, construction: { ...design.construction, fittingHeightsMm: { drawer: { min, max } } } } as EditorDesign);
  assert.equal(put(design, 60, 40), 22);
  assert.equal(put(design, 60, 25), 25);
  assert.equal(put(narrow(150, 200), 60, 40), 20, 'a 60 × 40 space');
  assert.equal(put(narrow(150, 200), 60, 25), 20, 'a 60 × 25 space');
  assert.equal(put(narrow(150, 200), 60, 18), 18, 'a space lower than the highest is filled');
  assert.equal(put(narrow(240, 280), 60, 40), 24);
  assert.equal(put(narrow(240, 280), 60, 26), 26);
  const low = addFitting(narrow(240, 280), empty, { w: 60, h: 22 }, 'drawer', PLATFORM_OFFER.offersFitting);
  assert.ok('message' in low && /needs 24 cm of height/.test(low.message));
});

test('fittings kept in a space made too low by a moved board say so', () => {
  const tall: SketchCell = { fill: 'fittings', front: 'open', items: [{ k: 'shoe', h: 24, y: 0 }, { k: 'basket', h: 32, y: 24 }] };
  const sketch: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'h', at: 40, a: tall, b: { fill: 'empty', front: 'open' } } };
  const built = sketchToDesign(sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.ok(sketchProblems(sketch, built.design, PLATFORM_OFFER.offersFitting, built.leaves).some(p => p.path === 'a' && /needs 56 cm of height and the space has/.test(p.message)));
});

test('boards that stand in a space without splitting it whole are kept as they are, and built back the same', () => {
  const design = withShoeRack();
  // An upright under a shelf, stopping short of the top, and a board across part of the bay: as the editor makes them.
  design.dividers.push({ i: 1, orientation: 'vertical', x: 40, y0: 0, y1: 120 }, { i: 1, orientation: 'horizontal', y: 120.9, x0: 0, x1: 39.1 });
  const read = designToSketch(design, PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok, !read.ok ? read.message : '');
  const second = layoutSketch(read.sketch).cells[1]!.cell;
  assert.equal(second.fill, 'fittings');
  assert.equal(second.boards?.length, 2);
  assert.deepEqual(laidOut(sketchToDesign(read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item)).design), laidOut(design));
  const seen = recognize(drawingFromSketch(read.sketch));
  assert.deepEqual(seen.problems, [], 'nothing to put right in the drawing');
  assert.deepEqual(seen.sketch?.root, read.sketch.root);
  // Taken out, the space is empty; too low for them after a board moved, it says so.
  assert.deepEqual(takeOut(takeOut(second, 'b0') as SketchCell, 'b0'), { fill: 'empty', items: undefined, boards: undefined });
  const low: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'h', at: 60, a: second, b: { fill: 'empty', front: 'open' } } }, built = sketchToDesign(low, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.ok(sketchProblems(low, built.design, PLATFORM_OFFER.offersFitting, built.leaves).some(p => p.path === 'a' && /needs 121.8 cm of height and the space has/.test(p.message)));
});

// ----- B23: what a business offers ----------------------------------------------------------------------------------

const portWithout = (...retired: string[]) => {
  const result = resolveCatalog(completeProfile({ collections: { fittings: { retired } } }) as never, { business: 'test' });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return catalogPort(result.catalog);
};
const offerWithout = (...retired: string[]) => furnitureOffer(portWithout(...retired));

test('a business without shelves: the space menu has no Shelves fill and no Shelf choice; a space that has them keeps them', () => {
  const offer = offerWithout('shelf');
  const sketch: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'h', at: 60, a: { fill: 'shelves', count: 1, front: 'open' }, b: { fill: 'empty', front: 'open' } } };
  const { design } = sketchToDesign(sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), [low, high] = layoutSketch(sketch).cells;
  const fills = quickFills(design, high!.rect, offer.offersFitting);
  assert.deepEqual(fills, { shelves: false, drawers: true, rail: true });
  assert.deepEqual(quickFills(design, high!.rect, PLATFORM_OFFER.offersFitting), { shelves: true, drawers: true, rail: true }, 'the platform offers every fill');
  const menu = spaceMenuMarkup(high!.cell, high!.rect, undefined, fittingChoices(design, offer.offersFitting), true, fills);
  assert.ok(!menu.includes('data-fill="shelves"') && !menu.includes('data-fitting="shelf"') && !/>Shelf</.test(menu), menu);
  assert.ok(menu.includes('data-fill="drawers"') && menu.includes('data-fill="rail"'));
  // A space that already holds shelves (sketching an existing piece) keeps its Shelves tile.
  assert.ok(spaceMenuMarkup(low!.cell, low!.rect, undefined, [], false, fills).includes('data-fill="shelves"'));
  // On the platform every quick fill is offered, as before B23.
  assert.equal(spaceMenuMarkup(high!.cell, high!.rect, undefined, fittingChoices(design, PLATFORM_OFFER.offersFitting), true, quickFills(design, high!.rect, PLATFORM_OFFER.offersFitting)),
    spaceMenuMarkup(high!.cell, high!.rect, undefined, fittingChoices(design, PLATFORM_OFFER.offersFitting), true, { shelves: true, drawers: true, rail: true }));
});

test('More offers only offered fittings, and Hanging only when an offered rail fits', () => {
  const sketch: Sketch = { ...newSketch(100, 220, 60), root: { fill: 'empty', front: 'open' } };
  const { design } = sketchToDesign(sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), [space] = layoutSketch(sketch).cells;
  const kinds = fittingChoices(design, offerWithout('pants', 'basket').offersFitting).map(c => c.kind);
  assert.ok(!kinds.includes('pants') && !kinds.includes('basket') && kinds.includes('shoe'), kinds.join());
  assert.equal(quickFills(design, space!.rect, offerWithout('short', 'long').offersFitting).rail, false);
  assert.equal(railKind(design, space!.rect, offerWithout('long').offersFitting), 'short', 'the tallest offered rail');
  assert.equal(railKind(design, space!.rect, PLATFORM_OFFER.offersFitting), 'long');
});

test('Sketch builds a Hanging space with an offered rail, and reads a rail it would not build again as kept fittings', () => {
  const noLong = offerWithout('long').offersFitting;
  const sketch: Sketch = { ...newSketch(100, 240, 60), root: { fill: 'rail', front: 'open' } };
  const commands = createSketchCommands({ catalog: portWithout('long'), active: () => { throw new Error('no piece'); }, checkpoint: () => {} });
  const { design, problems } = commands.check(sketch);
  assert.deepEqual(problems, []);
  assert.deepEqual(design.secs[0]!.map(it => it.k), ['short'], 'no long hang under an offer without it');
  // A saved piece with a long rail, read under that offer, keeps it as a fitting rather than a Hanging fill (which would
  // build a short rail): redrawing it changes nothing it holds.
  const saved = sketchToDesign(sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)).design;
  assert.deepEqual(saved.secs[0]!.map(it => it.k), ['long']);
  const read = designToSketch(saved, noLong);
  assert.ok(read.ok && 'fill' in read.sketch.root && read.sketch.root.fill === 'fittings', JSON.stringify(read));
  assert.deepEqual(sketchToDesign(read.sketch, noLong, saved, platformPort.offered('materials').map(entry => entry.item)).design.secs[0]!.map(it => it.k), ['long']);
});
