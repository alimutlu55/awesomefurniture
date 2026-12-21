import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import test from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { parameter, parameterRange, param } from '../../src/domain/construction/parameters';
import { pieceConstruction } from '../../src/domain/construction/piece-construction';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createEditorState } from '../../src/application/projects/editor-state';
import { createKitchenDesign, createKitchenFiller } from '../../src/domain/kitchen/kitchen-design';
import { KITCHEN_UNIT_KEYS } from '../../src/domain/kitchen/kitchen-units';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { DEFAULT_PLINTH_CM, DEFAULT_PLINTH_SETBACK_CM, interiorFloorOf, plinthOf, wardrobePanelThickness } from '../../src/domain/wardrobe/carcass';
import { plinthSetbackOf } from '../../src/domain/wardrobe/plinth-setback';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { cabinetOpenings, cabinetDoorLeaves } from '../../src/domain/wardrobe/door-layout';
import { sectionWidths, shapeProblems } from '../../src/domain/wardrobe/shape/wardrobe-shape';
import { createFromTemplate } from '../../src/domain/wardrobe/shape/shape-templates';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import { drawingFromSketch, recognize } from '../../src/domain/sketch/sketch-recognize';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { ventilationGrille } from '../../src/domain/kitchen/ventilation';
import { placePieces, type DrawingInput } from '../../src/domain/drawings/room-pieces';
import { cuttingList } from '../../src/domain/drawings/cutting-list';
import { constructionDetails } from '../../src/domain/drawings/construction-details';
import { unitDetailViews } from '../../src/domain/drawings/unit-detail';
import { renderCabinetFrame } from '../../src/presentation/viewport/frame-geometry';
import { renderPieceMethods } from '../../src/presentation/viewport/method-models';
import { serializeProject, deserializeProject } from '../../src/infrastructure/serialization/project-codec';
import { sceneToProject, projectToScene } from '../../src/application/projects/editor-mapper';
import { createProject } from '../../src/domain/project/project';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { platformKnownItems } from '../../src/domain/catalog/known-items';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());

/** B11: one plinth height for every floor-standing piece, and a kitchen run's plinth setback, at 100 mm and 150 mm. */
const near = (a: number, b: number, what: string) => assert.ok(Math.abs(a - b) < 1e-6, `${what}: ${a} is not ${b}`);
const withPlinth = (design: EditorDesign, cm: number) => {
  const next = parameter('plinthHeight').assign!(design, cm, PLATFORM_KNOWN);
  assert.ok(next, `a plinth of ${cm} cm`);
  return next;
};
const hinged = (): EditorDesign => ({ ...createInitialDesign(), doors: 'hinged' });
const stateOf = (design: EditorDesign) => ({ ...design, sel: 0, item: -1, divider: -1, space: null, open: false });
const roundTrip = (design: EditorDesign) => {
  const scene = { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: stateOf(design) }] };
  return projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('p', 'Plinth'), scene, PLATFORM_KNOWN), platformKnownItems()), platformKnownItems()), PLATFORM_KNOWN)!.wardrobes[0]!.state;
};

test('plinth · the defaults come from the leg, and every floor-standing piece has a plinth height', () => {
  assert.equal(DEFAULT_PLINTH_CM, 8);
  assert.equal(DEFAULT_PLINTH_SETBACK_CM, 6);
  assert.equal(pieceConstruction(createEditorState(platformPort), PLATFORM_KNOWN).plinthHeight, 8);
  assert.equal(pieceConstruction(createEditorState(platformPort), PLATFORM_KNOWN).plinthSetback, undefined, 'a wardrobe on a plinth frame has no plinth board');
  for (const preset of PIECE_PRESETS) {
    const design = { ...createEditorState(platformPort), ...preset.size, piecePreset: preset.id } as EditorDesign;
    assert.equal(pieceConstruction(design, PLATFORM_KNOWN).plinthHeight, 8, preset.id);
    // B28: a storage piece stands on a plinth frame, which cannot be built below 5 cm (0, no plinth, is its `off`).
    assert.deepEqual(parameterRange(design, 'plinthHeight', PLATFORM_KNOWN), { min: 5, max: 30, limitedBy: { min: 'Plinth frame' } }, preset.id);
  }
  for (const unit of KITCHEN_UNIT_KEYS) {
    const design = createKitchenDesign(unit, PLATFORM_KNOWN), built = pieceConstruction(design, PLATFORM_KNOWN), floor = plinthOf(design) > 0;
    assert.equal(built.plinthHeight !== undefined, floor, `${unit}: plinth height`);
    assert.equal(built.plinthSetback !== undefined, floor, `${unit}: plinth setback`);
    if (floor) assert.equal(built.plinthSetback, 6, unit);
  }
});

test('plinth · a wardrobe ranges over the heights it can be made in', () => {
  // B28: the plinth frame's lowest height is 5 cm (0, no plinth, stays buildable as the parameter's `off`).
  const frame = { min: 'Plinth frame' };
  assert.deepEqual(parameterRange({ ...createEditorState(platformPort), h: 220 }, 'plinthHeight', PLATFORM_KNOWN), { min: 5, max: 30, limitedBy: frame });
  assert.deepEqual(parameterRange({ ...createEditorState(platformPort), h: 295 }, 'plinthHeight', PLATFORM_KNOWN), { min: 5, max: 13, limitedBy: frame });
  assert.deepEqual(parameterRange({ ...createEditorState(platformPort), h: 300 }, 'plinthHeight', PLATFORM_KNOWN), { min: 5, max: 8, limitedBy: frame });
  assert.equal(parameter('plinthHeight').assign!({ ...createEditorState(platformPort), h: 295 }, 20, PLATFORM_KNOWN), null, 'past 300 cm');
  assert.equal(parameter('plinthHeight').assign!(createKitchenDesign('upper', PLATFORM_KNOWN), 10, PLATFORM_KNOWN), null, 'a wall unit has no plinth');
  assert.equal(parameter('plinthSetback').assign!(createEditorState(platformPort), 8, PLATFORM_KNOWN), null, 'a wardrobe on a plinth frame has no plinth board');
  assert.equal(parameterRange(createKitchenDesign('base', PLATFORM_KNOWN), 'plinthSetback', PLATFORM_KNOWN).max, 15);
  assert.equal(parameterRange({ ...createKitchenDesign('base', PLATFORM_KNOWN), d: 20 }, 'plinthSetback', PLATFORM_KNOWN).max, 10, 'never past half a shallow unit');
});

for (const cm of [10, 15]) test(`plinth · a wardrobe on a ${cm * 10} mm plinth builds, draws, sets out and saves`, () => {
  const before = hinged(), design = withPlinth(before, cm), stock = wardrobePanelThickness(design, PLATFORM_KNOWN);
  near(design.h - before.h, cm - 8, 'the carcass keeps its height');
  near(interiorFloorOf(design, PLATFORM_KNOWN), cm + stock, 'interior floor');
  const boards = cabinetBoards(design, PLATFORM_KNOWN);
  near(boards.find(b => b.name === 'Base')!.y0, cm, 'the base board sits on the plinth');
  for (const rail of boards.filter(b => b.stock === 'plinth')) near(rail.y1 - rail.y0, cm, rail.name + ' height');
  const widths = sectionWidths(design, PLATFORM_KNOWN);
  for (const area of cabinetOpenings(design, widths, PLATFORM_KNOWN)) assert.ok(area.y0 > cm && area.y0 < cm + 1, `door starts at ${area.y0}, above the plinth`);
  for (const leaf of cabinetDoorLeaves(design, widths, PLATFORM_KNOWN)) assert.ok(leaf.y0 > cm, 'leaf above the plinth');
  const read = designToSketch(design, PLATFORM_OFFER.offersFitting, PLATFORM_KNOWN);
  assert.ok(read.ok);
  const back = sketchToDesign(read.sketch, PLATFORM_OFFER.offersFitting, design, platformPort.offered('materials').map(entry => entry.item), PLATFORM_KNOWN).design;
  assert.equal(back.h, design.h);
  assert.equal(back.plinthHeight, cm);
  assert.deepEqual(back.secs, design.secs, 'the sketch rebuilds the same fittings');
  assert.deepEqual(back.dividers, design.dividers);
  const drawn = recognize(drawingFromSketch(read.sketch, { x: 0 }, stock, cm));
  assert.deepEqual(drawn.sketch?.root, read.sketch.root, 'the sheet reads the drawing back on the same plinth');
  const mp = makePiece({ pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }, 1, PLATFORM_KNOWN);
  assert.ok(mp);
  assert.deepEqual(verifyPiece(mp, PLATFORM_KNOWN).map(d => d.kind + ': ' + d.what), []);
  assert.equal(roundTrip(design).plinthHeight, cm, 'save and reload');
});

test('plinth · the 3D frame of a shaped wardrobe stands on its own plinth', () => {
  const start = createFromTemplate('sloped', { known: PLATFORM_KNOWN, w: 200, h: 230, maxN: 6 });
  const design = withPlinth({ ...hinged(), shape: start.shape, n: start.n, wt: start.wt }, 15), stock = wardrobePanelThickness(design, PLATFORM_KNOWN);
  assert.deepEqual(shapeProblems(design.shape!, design.w, stock, plinthOf(design)), []);
  const boxes: { h: number; y: number }[] = [];
  const material = {} as never;
  const box = (_w: number, h: number, _d: number, _x: number, y: number) => { boxes.push({ h, y }); return {} as never; };
  renderCabinetFrame(design, box, () => ({}) as never, { panel: material, back: material }, PLATFORM_KNOWN);
  // B28: the plinth frame is the base method's model, drawn after the frame.
  renderPieceMethods(design, { add: () => undefined } as never, { box, prism: () => ({}) as never, materials: { plinth: material, hardware: material } }, PLATFORM_KNOWN);
  assert.ok(boxes.some(b => Math.abs(b.y - (15 + stock / 2)) < 1e-6), 'base board on the 150 mm plinth');
  assert.ok(boxes.some(b => Math.abs(b.h - 15) < 1e-6 && Math.abs(b.y - 7.5) < 1e-6), 'plinth box 150 mm tall');
});

for (const cm of [10, 15]) test(`plinth · a kitchen run on a ${cm * 10} mm plinth set back 80 mm`, () => {
  const unit = (id: number, x: number, setback = 8, plinth = cm) => {
    const design = withPlinth({ ...createKitchenDesign('base', PLATFORM_KNOWN), plinthSetback: setback }, plinth);
    return { id, name: 'K' + id, x, y: 0, z: 0, angle: 0, state: design, design };
  };
  const units = [unit(1, 0), unit(2, 60)], design = units[0]!.design;
  near(design.h, 86 + cm - 8, 'the worktop rises with the plinth');
  const spans = kitchenSpans(units, PLATFORM_KNOWN), plinth = spans.filter(s => s.kind === 'plinth');
  assert.deepEqual(plinth.map(s => s.units), [[1, 2]]);
  near(plinth[0]!.height, cm, 'plinth height');
  near(plinth[0]!.depth, design.d - 8, 'set back 80 mm');
  near(spans.find(s => s.kind === 'worktop')!.y, 86 + cm - 8, 'worktop');
  const input: DrawingInput = { pieces: units.map(({ state: _state, ...u }) => u) };
  const placed = placePieces(input, PLATFORM_KNOWN);
  const row = cuttingList(placed, PLATFORM_KNOWN).flatMap(t => t.rows).find(r => r.includes('Plinth'))!;
  assert.ok(row.includes(String(cm * 10)) && row.includes('set back 80 from the fronts'), row.join(' | '));
  assert.deepEqual(constructionDetails(placed, PLATFORM_KNOWN).flat().map(v => v.title).filter(t => t.startsWith('D2')), [`D2 Plinth ${cm * 10} · 18mm board · set back 80`]);
  const fridge = { ...design, ventilationWidth: 40, ventilationHeight: 6 };
  near(ventilationGrille(fridge)!.z, design.d - 8, 'grille in the plinth');
  const section = unitDetailViews(placed[0]!, PLATFORM_KNOWN, placed).find(v => v.title === 'Section A–A')!.items;
  assert.ok(section.some(i => i.kind === 'line' && i.closed && i.fill === 'hatch' && Math.abs(i.points[1]!.x - (design.d - 8) * 10) < 1e-6
    && Math.abs(i.points[2]!.y - cm * 10) < 1e-6), 'unit section plinth at d - 8');
  for (const p of placed) assert.deepEqual(verifyPiece(makePiece(input, p.id as number, PLATFORM_KNOWN)!, PLATFORM_KNOWN).map(d => d.what), [], p.mark);
  // Different plinths never share one board.
  assert.equal(kitchenSpans([unit(1, 0), unit(2, 60, 6)], PLATFORM_KNOWN).filter(s => s.kind === 'plinth').length, 2, 'different setbacks');
  assert.equal(kitchenSpans([unit(1, 0), unit(2, 60, 8, 12)], PLATFORM_KNOWN).filter(s => s.kind === 'plinth').length, 2, 'different heights');
  assert.equal(createKitchenFiller(design, PLATFORM_KNOWN).plinthSetback, 8, 'a filler continues the plinth');
  const reloaded = roundTrip(design);
  assert.equal(reloaded.plinthSetback, 8);
  assert.equal(plinthSetbackOf(reloaded), 8);
  assert.equal(param(reloaded, 'plinthHeight', PLATFORM_KNOWN), cm);
});

test('a template shape is checked against the piece\'s own plinth, not the default one', () => {
  const size = { w: 200, h: 40, maxN: 4, thickness: 1.8 };
  const low = createFromTemplate('under-stairs', { known: PLATFORM_KNOWN, ...size, plinth: DEFAULT_PLINTH_CM });
  assert.equal(low.shape.top.length, 3, 'a sloped top stands over the default plinth');
  assert.deepEqual(shapeProblems(low.shape, size.w, size.thickness, DEFAULT_PLINTH_CM), []);
  // A 30 cm plinth leaves under 15 cm clear under the lowest point, so the template stays a flat top.
  const raised = createFromTemplate('under-stairs', { known: PLATFORM_KNOWN, ...size, plinth: 30 });
  assert.deepEqual(raised.shape.top, [{ x: 0, y: 40 }, { x: 200, y: 40 }]);
});

test('plinth · a shaped top rises by the same rounded amount as the piece', () => {
  const start = createFromTemplate('sloped', { known: PLATFORM_KNOWN, w: 200, h: 230, maxN: 6 });
  const shaped = { ...hinged(), shape: start.shape, n: start.n, wt: start.wt, h: 230 };
  // 10.004 cm is 2.004 above the 8 cm default; the height is kept to 0.01 cm, and the top must follow it exactly.
  const next = parameter('plinthHeight').assign!(shaped, 10.004, PLATFORM_KNOWN)!;
  assert.equal(next.h, 232);
  assert.equal(Math.max(...next.shape!.top.map(p => p.y)), next.h, 'the highest point of the top is the height');
  assert.deepEqual(next.shape!.top.map((p, i) => p.y - shaped.shape!.top[i]!.y), next.shape!.top.map(() => 2));
});

test('plinth · a wardrobe builds at every plinth height its rails have room for', () => {
  // The rail's end pilots and the bearer's face screws share a short rail: a whole 32 mm step can jump over the gap
  // between them (12 cm used to fail), so the set-out looks in finer steps. Under 5 cm a rail is too short (B28).
  for (let cm = 5; cm <= 30; cm += .5) {
    const design = withPlinth(hinged(), cm);
    assert.deepEqual(verifyPiece(makePiece({ pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] }, 1, PLATFORM_KNOWN)!, PLATFORM_KNOWN).map(d => d.kind + ': ' + d.what), [], `plinth ${cm} cm`);
  }
});
