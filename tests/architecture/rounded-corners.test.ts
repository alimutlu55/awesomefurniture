import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { certifyFamily } from '../../src/setup/domain/construction/method-certify';
import { pieceMethods, withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { type CornerChange, createCornerChanges } from '../../src/furniture/application/commands/corner-commands';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { pieceDxf } from '../../src/build/domain/part-dxf';
import { partRoute } from '../../src/build/domain/contour-parts';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { unitDetailViews } from '../../src/documents/domain/unit-detail';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/furniture/domain/sketch/sketch-design';
import { resizeFrame } from '../../src/furniture/domain/sketch/sketch-edits';
import { drawingFromSketch, recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { CARCASS_CORNERS } from '../../src/design/domain/wardrobe/shape/piece-corners';
import { CORNER_CURVES } from '../../src/basics/domain/geometry/corners';
import { walkMethodFamily } from './method-walk';
import { alone } from './rule-fixtures';
import { METHOD_MODELS } from '../../src/view-3d/presentation/method-models';
const { cornerChange, cornerOffer } = createCornerChanges({ studioCtx: PLATFORM_STUDIO });

const port = studioContext(platformCatalog());
const all = { topLeft: true, topRight: true, bottomLeft: true, bottomRight: true } as const;
const top = { topLeft: true, topRight: true } as const;
const rounded = (design: EditorDesign, change: CornerChange) => {
  const result = cornerChange(design, change);
  assert.ok('design' in result, 'refusal' in result ? result.refusal : '');
  return result.design;
};
const onLegs = () => withMethod(createInitialDesign(), 'base', 'legs');

test('corners · a piece with nothing rounded is unchanged, and squaring a piece takes the corners and the method off', () => {
  const plain = createInitialDesign();
  assert.equal(JSON.stringify(cabinetBoards(PLATFORM_STUDIO, plain)), JSON.stringify(cabinetBoards(PLATFORM_STUDIO, { ...plain, corners: undefined })));
  assert.equal(plain.construction?.methods?.['corner'], undefined, 'no corner method stamped on a new piece');
  assert.equal(pieceMethods(plain)['corner'], 'butt', 'a new piece reads the square default');
  const round = rounded(plain, { ...top, curve: 'arc', r: 20 });
  const square = rounded(round, { topLeft: undefined, topRight: undefined });
  assert.equal(square.corners, undefined);
  assert.equal(square.construction?.methods?.['corner'], undefined);
  assert.equal(JSON.stringify(cabinetBoards(PLATFORM_STUDIO, square)), JSON.stringify(cabinetBoards(PLATFORM_STUDIO, plain)), 'square again is the piece as before');
});

test('corners · each curve rounds the top, with formed boards made, drawn and called out', () => {
  for (const curve of CORNER_CURVES) {
    const design = rounded(createInitialDesign(), { ...top, curve: curve.key, r: 20 });
    const formed = cabinetBoards(PLATFORM_STUDIO, design).filter(b => b.form);
    assert.equal(formed.length, 2, `${curve.key}: two formed boards`);
    const made = makePiece(PLATFORM_STUDIO, alone(design), 1)!;
    assert.deepEqual(verifyPiece(PLATFORM_STUDIO, made).map(d => d.what), [], `${curve.key}: built without a defect`);
    const files = pieceDxf(PLATFORM_STUDIO, made, 'p', () => 1);
    assert.ok(files.length && files.every(f => f.entities.length > 0), `${curve.key}: every part has a DXF with entities`);
    const [placed] = placePieces(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Wardrobe', x: 0, z: 0, angle: 0, y: 0, design }] });
    const views = unitDetailViews(PLATFORM_STUDIO, placed!);
    assert.ok(JSON.stringify(views).includes(curve.key === 'arc' ? 'round' : 'parabola'), `${curve.key}: the drawings call the corner out`);
  }
});

test('corners · bottom corners: refused on a plinth frame with the reason, built on legs', () => {
  const plinth = cornerChange(createInitialDesign(), { ...all, curve: 'arc', r: 20 });
  assert.ok('refusal' in plinth && /plinth|legs/i.test(plinth.refusal), 'a plinth frame keeps the bottom corners square, said');
  const design = rounded(onLegs(), { ...all, curve: 'arc', r: 20 });
  const formed = cabinetBoards(PLATFORM_STUDIO, design).filter(b => b.form);
  assert.equal(formed.length, 4, 'four formed boards on legs');
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(design), 1)!).map(d => d.what), [], 'built without a defect');
  const offer = cornerOffer(createInitialDesign());
  assert.equal(offer.blocked.topLeft, null);
  assert.match(offer.blocked.bottomLeft ?? '', /legs/);
});

test('corners · a leg the workshop cannot bend is refused with its range', () => {
  const small = cornerChange(createInitialDesign(), { ...top, curve: 'arc', r: 3 });
  assert.ok('refusal' in small && /cm/.test(small.refusal), 'a leg below the bend is refused, its range said');
});

test('corners · the method family certifies over rounded and square pieces', () => {
  const designs = [createInitialDesign(), ...CORNER_CURVES.flatMap(c => [rounded(createInitialDesign(), { ...top, curve: c.key, r: 20 }), rounded(onLegs(), { ...all, curve: c.key, r: 20 })])];
  const found = certifyFamily(PLATFORM_STUDIO, METHODS, 'corner', designs);
  for (const [method, defects] of Object.entries(found)) assert.deepEqual(defects.map(d => d.what), [], method);
});

test('corners · walked through every consumer for every method', () => {
  walkMethodFamily(METHODS, 'corner', METHOD_MODELS);
});

test('corners · rounded and ready for manufacture, with routed parts named', () => {
  const design = rounded(createInitialDesign(), { ...top, curve: 'arc', r: 20 });
  const checked = validateForManufacture(PLATFORM_STUDIO, alone(design) as never) as { findings?: readonly { severity: string; message: string }[] };
  assert.deepEqual((checked.findings ?? []).filter(f => f.severity === 'critical').map(f => f.message), []);
  const fronted = { ...createInitialDesign(), w: 120, doors: 'solid', fronts: { style: 'rounded' } } as unknown as EditorDesign;
  const doors = cabinetBoards(PLATFORM_STUDIO, fronted).filter(b => b.stock === 'door');
  assert.ok(doors.length && doors.every(b => b.contour && partRoute(b) === 'cnc'), 'rounded fronts are routed on the CNC');
});

test('corners · Sketch keeps them by frame corner through read, recognize, resize and build', () => {
  const design = rounded(onLegs(), { ...all, curve: 'parabola', r: 20 });
  const read = designToSketch(PLATFORM_STUDIO, design, () => true);
  assert.ok(read.ok);
  assert.deepEqual(read.sketch.corners, design.corners, 'read from the piece');
  const drawing = drawingFromSketch(read.sketch, { x: 0 }, 1.8, 0);
  assert.deepEqual(drawing.corners, design.corners, 'kept on the drawing');
  assert.deepEqual(recognize(drawing).sketch?.corners, design.corners, 'kept by recognition');
  const resized = resizeFrame(read.sketch, { w: read.sketch.w + 20 });
  assert.ok('sketch' in resized);
  assert.deepEqual(resized.sketch.corners, design.corners, 'kept by a new size');
  const built = sketchToDesign(PLATFORM_STUDIO, read.sketch, () => true, design, []).design;
  for (const at of CARCASS_CORNERS) assert.equal(built.corners?.[at], design.corners?.[at], at);
  const square = sketchToDesign(PLATFORM_STUDIO, { ...read.sketch, corners: undefined }, () => true, design, []).design;
  assert.equal(square.corners, undefined, 'a square sketch builds a square piece');
});

test('corners · a workshop\'s defaults for its method reach a piece rounded later, and its starting size', () => {
  const stamp = { ...port.stamp, parameters: { ...port.stamp.parameters, get: (key: string) => {
    const real = port.stamp.parameters.get(key as never);
    const own: Record<string, number> = { kerfWidth: 4, cornerRadius: 25 };
    return key in own ? { ...real, parameter: real.parameter, defaultFor: () => own[key], limitFor: real.limitFor } : real;
  } } } as typeof port.stamp;
  const workshop = { ...port, stamp };
  const { cornerChange, cornerOffer } = createCornerChanges({ studioCtx: workshop });
  const result = cornerChange(createInitialDesign(), { ...top, curve: 'arc' });
  assert.ok('design' in result, 'refusal' in result ? result.refusal : '');
  assert.equal(result.design.corners?.r, 25, 'the business\'s starting size');
  assert.equal(result.design.construction?.kerfWidthMm, 4, 'the business\'s blade');
  assert.equal(cornerOffer(createInitialDesign()).start, 25);
});
