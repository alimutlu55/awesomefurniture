import { layoutSketch, sketchGeometry } from '../../src/furniture/domain/sketch/sketch-layout';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { createSketchPicked } from '../../src/ideas/presentation/sketch/sketch-picked';
import type { SketchDesk } from '../../src/ideas/presentation/sketch/sketch-desk';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import { newSketch, type Sketch, type SketchCell } from '../../src/design/domain/sketch/sketch';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { sketchProblems } from '../../src/furniture/domain/sketch/sketch-rules';
import { kitFittings, quickFills, takeOut } from '../../src/furniture/domain/sketch/sketch-fittings';
import { railKind } from '../../src/furniture/domain/sketch/sketch-rules';
import { spaceMenuMarkup } from '../../src/ideas/presentation/sketch/sketch-front-menu';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { drawingFromSketch, recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { isRegularShape, sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { alone, goldenWardrobes } from './rule-fixtures';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
const platformPort = studioContext(platformCatalog());

/** Sketch holds whatever the editor puts in a space: every piece opens as a sketch and comes back with every fitting where
 * it was, and every fitting can be put in a space while drawing. */

const r = (v: number) => Math.round(v * 10) / 10;
const defined = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).sort(([a], [b]) => a.localeCompare(b)));
/** Each bay's fittings as laid out (kind, settings, and where each stands, to the millimetre), its boards, and its doors. */
function laidOut(design: EditorDesign) {
  const rules = sketchGeometry(PLATFORM_STUDIO, design);
  const bays = Array.from({ length: design.n }, (_, i) => rules.computeLayout(i).map((p, k) => {
    const { id: _id, x: _x, y: _y, w: _w, ax: _ax, h: _h, ...rest } = design.secs[i]![k]!;
    return JSON.stringify({ ...defined(rest), x0: r(p.x0), x1: r(p.x1), y0: r(p.relY0), y1: r(p.relY1) });
  }).sort());
  const boards = design.dividers.map(({ id: _id, area: _area, ...d }) => JSON.stringify(defined(Object.fromEntries(Object.entries(d).map(([k, v]) => [k, typeof v === 'number' ? r(v) : v]))))).sort();
  return { bays, boards, doors: design.doors, leaves: design.fronts?.leaves };
}

/** The piece from the screenshot: two bays, shelves and a shoe rack in the first, nothing in the second. */
function withShoeRack(): EditorDesign {
  const { design } = sketchToDesign(PLATFORM_STUDIO, { ...newSketch(200, 230, 60), root: { axis: 'v', at: 96.4, a: { fill: 'empty', front: 'open' }, b: { fill: 'empty', front: 'open' } } }, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  const rules = sketchGeometry(PLATFORM_STUDIO, design), w = sectionWidths(PLATFORM_STUDIO, design)[0]!;
  design.secs[0]!.push({ ...rules.newItem('shelf', 20), x: 0, w, y: 0 }, { ...rules.newItem('shoe', 24), x: 0, w, y: 20 }, { ...rules.newItem('shelf', 30), x: 0, w, y: 44 });
  return design;
}

test('a space holding a shoe rack (or any fitting) opens as a sketch, and is built back exactly as it was', () => {
  const design = withShoeRack(), read = designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok, !read.ok ? read.message : '');
  const first = layoutSketch(read.sketch).cells[0]!.cell;
  assert.equal(first.fill, 'fittings');
  assert.deepEqual(first.items?.map(it => [it.k, it.y, it.h]), [['shelf', 0, 20], ['shoe', 20, 24], ['shelf', 44, 30]]);
  assert.deepEqual(laidOut(sketchToDesign(PLATFORM_STUDIO, read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item)).design), laidOut(design));
  const { design: built, leaves } = sketchToDesign(PLATFORM_STUDIO, read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item));
  assert.deepEqual(sketchProblems(PLATFORM_STUDIO, read.sketch, built, PLATFORM_OFFER.offersFitting, leaves), [], 'nothing to put right');
});

test('every regular golden wardrobe opens as a sketch and comes back with every fitting where it was, and buildable', () => {
  for (const [name, design] of goldenWardrobes()) {
    const read = designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting);
    if (!isRegularShape(design.shape)) { assert.ok(!read.ok, name); continue; }
    assert.ok(read.ok, name + ': ' + (!read.ok && read.message));
    const { design: back, leaves } = sketchToDesign(PLATFORM_STUDIO, read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item));
    assert.deepEqual(laidOut(back), laidOut(design), name);
    assert.deepEqual(sketchProblems(PLATFORM_STUDIO, read.sketch, back, PLATFORM_OFFER.offersFitting, leaves), [], name);
    const mp = makePiece(PLATFORM_STUDIO, alone(back), 1);
    assert.ok(mp, name);
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), [], name);
  }
});

test('the drawing keeps the fittings: drawn out and read again, the space is the same', () => {
  const read = designToSketch(PLATFORM_STUDIO, withShoeRack(), PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok);
  const seen = recognize(drawingFromSketch(read.sketch));
  assert.deepEqual(seen.sketch?.root, read.sketch.root);
});

test('a fitting a space keeps is taken out by itself: empty once none is left', () => {
  const cell: SketchCell = { fill: 'fittings', front: 'open', items: [{ k: 'shoe', h: 24, y: 0 }, { k: 'basket', h: 32, y: 24 }, { k: 'shoe', h: 24, y: 56 }] };
  assert.deepEqual(takeOut(cell, 'i1').items?.map(it => it.k), ['shoe', 'shoe']);
  assert.deepEqual(takeOut({ ...cell, items: cell.items!.slice(0, 1) }, 'i0'), { fill: 'empty', items: undefined, boards: undefined });
});

test('fittings kept in a space made too low by a moved board say so', () => {
  const tall: SketchCell = { fill: 'fittings', front: 'open', items: [{ k: 'shoe', h: 24, y: 0 }, { k: 'basket', h: 32, y: 24 }] };
  const sketch: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'h', at: 40, a: tall, b: { fill: 'empty', front: 'open' } } };
  const built = sketchToDesign(PLATFORM_STUDIO, sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.ok(sketchProblems(PLATFORM_STUDIO, sketch, built.design, PLATFORM_OFFER.offersFitting, built.leaves).some(p => p.path === 'a' && /needs 56 cm of height and the space has/.test(p.message)));
});

test('boards that stand in a space without splitting it whole are kept as they are, and built back the same', () => {
  const design = withShoeRack();
  // An upright under a shelf, stopping short of the top, and a board across part of the bay: as the editor makes them.
  design.dividers.push({ i: 1, orientation: 'vertical', x: 40, y0: 0, y1: 120 }, { i: 1, orientation: 'horizontal', y: 120.9, x0: 0, x1: 39.1 });
  const read = designToSketch(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting);
  assert.ok(read.ok, !read.ok ? read.message : '');
  const second = layoutSketch(read.sketch).cells[1]!.cell;
  assert.equal(second.fill, 'fittings');
  assert.equal(second.boards?.length, 2);
  assert.deepEqual(laidOut(sketchToDesign(PLATFORM_STUDIO, read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item)).design), laidOut(design));
  const seen = recognize(drawingFromSketch(read.sketch));
  assert.deepEqual(seen.problems, [], 'nothing to put right in the drawing');
  assert.deepEqual(seen.sketch?.root, read.sketch.root);
  // Taken out, the space is empty; too low for them after a board moved, it says so.
  assert.deepEqual(takeOut(takeOut(second, 'b0') as SketchCell, 'b0'), { fill: 'empty', items: undefined, boards: undefined });
  const low: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'h', at: 60, a: second, b: { fill: 'empty', front: 'open' } } }, built = sketchToDesign(PLATFORM_STUDIO, low, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item));
  assert.ok(sketchProblems(PLATFORM_STUDIO, low, built.design, PLATFORM_OFFER.offersFitting, built.leaves).some(p => p.path === 'a' && /needs 121.8 cm of height and the space has/.test(p.message)));
});

// ----- B23: what a business offers ----------------------------------------------------------------------------------

const portWithout = (...retired: string[]) => {
  const result = resolveCatalog(completeProfile({ collections: { fittings: { retired } } }) as never, { business: 'test' });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return studioContext(result.catalog);
};
const offerWithout = (...retired: string[]) => furnitureOffer(portWithout(...retired));

test('a business without shelves: the space menu has no Shelves fill and no Shelf is dragged in; a space that has them keeps them', () => {
  const offer = offerWithout('shelf');
  const sketch: Sketch = { ...newSketch(100, 220, 60), root: { axis: 'h', at: 60, a: { fill: 'shelves', count: 1, front: 'open' }, b: { fill: 'empty', front: 'open' } } };
  const { design } = sketchToDesign(PLATFORM_STUDIO, sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), [low, high] = layoutSketch(sketch).cells;
  const fills = quickFills(PLATFORM_STUDIO, design, high!.rect, offer.offersFitting);
  assert.deepEqual(fills, { shelves: false, drawers: true, rail: true });
  assert.deepEqual(quickFills(PLATFORM_STUDIO, design, high!.rect, PLATFORM_OFFER.offersFitting), { shelves: true, drawers: true, rail: true }, 'the platform offers every fill');
  const menu = spaceMenuMarkup(high!.cell, high!.rect, undefined, fills, 1);
  assert.ok(!menu.includes('data-fill="shelves"'), menu);
  assert.equal(kitFittings(PLATFORM_STUDIO, design, offer.offersFitting).shelf, false);
  assert.equal(kitFittings(PLATFORM_STUDIO, design, PLATFORM_OFFER.offersFitting).shelf, true);
  assert.ok(menu.includes('data-fill="drawers"') && menu.includes('data-fill="rail"'));
  // A space that already holds shelves (sketching an existing piece) keeps its Shelves tile.
  assert.ok(spaceMenuMarkup(low!.cell, low!.rect, undefined, fills, 1).includes('data-fill="shelves"'));
  // On the platform every quick fill is offered, as before B23.
  assert.equal(spaceMenuMarkup(high!.cell, high!.rect, undefined, quickFills(PLATFORM_STUDIO, design, high!.rect, PLATFORM_OFFER.offersFitting), 1),
    spaceMenuMarkup(high!.cell, high!.rect, undefined, { shelves: true, drawers: true, rail: true }, 1));
});

test('only offered fittings are dragged in, and Hanging only when an offered rail fits', () => {
  const sketch: Sketch = { ...newSketch(100, 220, 60), root: { fill: 'empty', front: 'open' } };
  const { design } = sketchToDesign(PLATFORM_STUDIO, sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)), [space] = layoutSketch(sketch).cells;
  const kit = (offers: typeof PLATFORM_OFFER.offersFitting) => kitFittings(PLATFORM_STUDIO, design, offers).kinds.map(c => c.kind as string), kinds = kit(offerWithout('pants', 'basket').offersFitting), all = kit(PLATFORM_OFFER.offersFitting);
  assert.ok(['drawer', 'short', 'long', 'shoe', 'basket', 'pants'].every(k => all.includes(k)) && !all.includes('shelf'), all.join());
  assert.ok(!kinds.includes('pants') && !kinds.includes('basket') && kinds.includes('shoe'), kinds.join());
  assert.equal(quickFills(PLATFORM_STUDIO, design, space!.rect, offerWithout('short', 'long').offersFitting).rail, false);
  assert.equal(railKind(PLATFORM_STUDIO, design, space!.rect, offerWithout('long').offersFitting), 'short', 'the tallest offered rail');
  assert.equal(railKind(PLATFORM_STUDIO, design, space!.rect, PLATFORM_OFFER.offersFitting), 'long');
});

test('Sketch builds a Hanging space with an offered rail, and reads a rail it would not build again as kept fittings', () => {
  const noLong = offerWithout('long').offersFitting;
  const sketch: Sketch = { ...newSketch(100, 240, 60), root: { fill: 'rail', front: 'open' } };
  const commands = createSketchCommands({ studioCtx: portWithout('long'), active: () => { throw new Error('no piece'); }, checkpoint: () => {} });
  const { design, problems } = commands.check(sketch);
  assert.deepEqual(problems, []);
  assert.deepEqual(design.secs[0]!.map(it => it.k), ['short'], 'no long hang under an offer without it');
  // A saved piece with a long rail, read under that offer, keeps it as a fitting rather than a Hanging fill (which would
  // build a short rail): redrawing it changes nothing it holds.
  const saved = sketchToDesign(PLATFORM_STUDIO, sketch, PLATFORM_OFFER.offersFitting, undefined, platformPort.offered('materials').map(entry => entry.item)).design;
  assert.deepEqual(saved.secs[0]!.map(it => it.k), ['long']);
  const read = designToSketch(PLATFORM_STUDIO, saved, noLong);
  assert.ok(read.ok && 'fill' in read.sketch.root && read.sketch.root.fill === 'fittings', JSON.stringify(read));
  assert.deepEqual(sketchToDesign(PLATFORM_STUDIO, read.sketch, noLong, saved, platformPort.offered('materials').map(entry => entry.item)).design.secs[0]!.map(it => it.k), ['long']);
});

test('Sketch offers only door choices that build on the selected space', () => {
  const offers = PLATFORM_OFFER.offersFitting, materials = platformPort.offered('materials').map(entry => entry.item);
  function options(w: number, h: number, root: SketchCell = { fill: 'empty', front: 'open' }) {
    const drawing = drawingFromSketch({ ...newSketch(w, h, 60), root });
    const read: SketchDesk['read'] = (next = drawing) => {
      const seen = recognize(next), { design, leaves } = sketchToDesign(PLATFORM_STUDIO, seen.sketch!, offers, undefined, materials);
      return { seen, design, problems: sketchProblems(PLATFORM_STUDIO, seen.sketch!, design, offers, leaves), piece: null };
    };
    const desk = { drawing: () => drawing, read, picked: () => ({ cell: read().seen.cells[0]!.path }) } as SketchDesk;
    const html = createSketchPicked({ studioCtx: PLATFORM_STUDIO, desk, offers }).markup()!;
    return Array.from(html.matchAll(/data-front="(\w+)"/g), match => match[1]);
  }
  assert.deepEqual(options(55, 180), ['open', 'door', 'door', 'pair']);
  assert.deepEqual(options(95, 180), ['open', 'pair']);
  assert.deepEqual(options(150, 180), ['open']);
  assert.deepEqual(options(55, 270), ['open']);
  assert.deepEqual(options(55, 80, { fill: 'drawers', count: 3, front: 'open' }), ['open']);
});
