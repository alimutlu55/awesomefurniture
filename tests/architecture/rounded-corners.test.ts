import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { METHODS } from '../../src/domain/construction/methods';
import { certifyFamily } from '../../src/domain/construction/method-certify';
import { pieceMethods, withMethod } from '../../src/domain/construction/piece-methods';
import { cornerChange, cornerOffer } from '../../src/application/commands/corner-commands';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { pieceDxf } from '../../src/domain/make/part-dxf';
import { partRoute } from '../../src/domain/make/contour-parts';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import { unitDetailViews } from '../../src/domain/drawings/unit-detail';
import { placePieces } from '../../src/domain/drawings/room-pieces';
import { designToSketch } from '../../src/domain/sketch/sketch-read';
import { sketchToDesign } from '../../src/domain/sketch/sketch-design';
import { resizeFrame } from '../../src/domain/sketch/sketch-edits';
import { drawingFromSketch, recognize } from '../../src/domain/sketch/sketch-recognize';
import { CARCASS_CORNERS } from '../../src/domain/wardrobe/shape/piece-corners';
import { CORNER_CURVES } from '../../src/domain/wardrobe/shape/corners';
import { walkMethodFamily } from './method-walk';
import { alone } from './rule-fixtures';
import { METHOD_MODELS } from '../../src/presentation/viewport/method-models';

const port = catalogPort(platformCatalog());
const all = { topLeft: true, topRight: true, bottomLeft: true, bottomRight: true } as const;
const top = { topLeft: true, topRight: true } as const;
const rounded = (design: EditorDesign, change: Parameters<typeof cornerChange>[1]) => {
  const result = cornerChange(design, change, port, PLATFORM_KNOWN);
  assert.ok('design' in result, 'refusal' in result ? result.refusal : '');
  return result.design;
};
const onLegs = () => withMethod(createInitialDesign(), 'base', 'legs');

test('corners · a piece with nothing rounded is unchanged, and squaring a piece takes the corners and the method off', () => {
  const plain = createInitialDesign();
  assert.equal(JSON.stringify(cabinetBoards(plain, PLATFORM_KNOWN)), JSON.stringify(cabinetBoards({ ...plain, corners: undefined }, PLATFORM_KNOWN)));
  assert.equal(plain.construction?.methods?.['corner'], undefined, 'no corner method stamped on a new piece');
  assert.equal(pieceMethods(plain)['corner'], 'butt', 'a new piece reads the square default');
  const round = rounded(plain, { ...top, curve: 'arc', r: 20 });
  const square = rounded(round, { topLeft: undefined, topRight: undefined });
  assert.equal(square.corners, undefined);
  assert.equal(square.construction?.methods?.['corner'], undefined);
  assert.equal(JSON.stringify(cabinetBoards(square, PLATFORM_KNOWN)), JSON.stringify(cabinetBoards(plain, PLATFORM_KNOWN)), 'square again is the piece as before');
});

test('corners · each curve rounds the top, with formed boards made, drawn and called out', () => {
  for (const curve of CORNER_CURVES) {
    const design = rounded(createInitialDesign(), { ...top, curve: curve.key, r: 20 });
    const formed = cabinetBoards(design, PLATFORM_KNOWN).filter(b => b.form);
    assert.equal(formed.length, 2, `${curve.key}: two formed boards`);
    const made = makePiece(alone(design), 1, PLATFORM_KNOWN)!;
    assert.deepEqual(verifyPiece(made, PLATFORM_KNOWN).map(d => d.what), [], `${curve.key}: built without a defect`);
    const files = pieceDxf(made, 'p', () => 1, PLATFORM_KNOWN);
    assert.ok(files.length && files.every(f => f.entities.length > 0), `${curve.key}: every part has a DXF with entities`);
    const [placed] = placePieces({ pieces: [{ id: 1, name: 'Wardrobe', x: 0, z: 0, angle: 0, y: 0, design }] }, PLATFORM_KNOWN);
    const views = unitDetailViews(placed!, PLATFORM_KNOWN);
    assert.ok(JSON.stringify(views).includes(curve.key === 'arc' ? 'round' : 'parabola'), `${curve.key}: the drawings call the corner out`);
  }
});

test('corners · bottom corners: refused on a plinth frame with the reason, built on legs', () => {
  const plinth = cornerChange(createInitialDesign(), { ...all, curve: 'arc', r: 20 }, port, PLATFORM_KNOWN);
  assert.ok('refusal' in plinth && /plinth|legs/i.test(plinth.refusal), 'a plinth frame keeps the bottom corners square, said');
  const design = rounded(onLegs(), { ...all, curve: 'arc', r: 20 });
  const formed = cabinetBoards(design, PLATFORM_KNOWN).filter(b => b.form);
  assert.equal(formed.length, 4, 'four formed boards on legs');
  assert.deepEqual(verifyPiece(makePiece(alone(design), 1, PLATFORM_KNOWN)!, PLATFORM_KNOWN).map(d => d.what), [], 'built without a defect');
  const offer = cornerOffer(port, createInitialDesign(), PLATFORM_KNOWN);
  assert.equal(offer.blocked.topLeft, null);
  assert.match(offer.blocked.bottomLeft ?? '', /legs/);
});

test('corners · a leg the workshop cannot bend is refused with its range', () => {
  const small = cornerChange(createInitialDesign(), { ...top, curve: 'arc', r: 3 }, port, PLATFORM_KNOWN);
  assert.ok('refusal' in small && /cm/.test(small.refusal), 'a leg below the bend is refused, its range said');
});

test('corners · the method family certifies over rounded and square pieces', () => {
  const designs = [createInitialDesign(), ...CORNER_CURVES.flatMap(c => [rounded(createInitialDesign(), { ...top, curve: c.key, r: 20 }), rounded(onLegs(), { ...all, curve: c.key, r: 20 })])];
  const found = certifyFamily(METHODS, 'corner', designs, PLATFORM_KNOWN);
  for (const [method, defects] of Object.entries(found)) assert.deepEqual(defects.map(d => d.what), [], method);
});

test('corners · walked through every consumer for every method', () => {
  walkMethodFamily(METHODS, 'corner', METHOD_MODELS);
});

test('corners · rounded and ready for manufacture, with routed parts named', () => {
  const design = rounded(createInitialDesign(), { ...top, curve: 'arc', r: 20 });
  const checked = validateForManufacture(alone(design) as never, PLATFORM_KNOWN) as { findings?: readonly { severity: string; message: string }[] };
  assert.deepEqual((checked.findings ?? []).filter(f => f.severity === 'critical').map(f => f.message), []);
  const fronted = { ...createInitialDesign(), w: 120, doors: 'solid', fronts: { style: 'rounded' } } as unknown as EditorDesign;
  const doors = cabinetBoards(fronted, PLATFORM_KNOWN).filter(b => b.stock === 'door');
  assert.ok(doors.length && doors.every(b => b.contour && partRoute(b) === 'cnc'), 'rounded fronts are routed on the CNC');
});

test('corners · Sketch keeps them by frame corner through read, recognize, resize and build', () => {
  const design = rounded(onLegs(), { ...all, curve: 'parabola', r: 20 });
  const read = designToSketch(design, () => true, PLATFORM_KNOWN);
  assert.ok(read.ok);
  assert.deepEqual(read.sketch.corners, design.corners, 'read from the piece');
  const drawing = drawingFromSketch(read.sketch, { x: 0 }, 1.8, 0);
  assert.deepEqual(drawing.corners, design.corners, 'kept on the drawing');
  assert.deepEqual(recognize(drawing).sketch?.corners, design.corners, 'kept by recognition');
  const resized = resizeFrame(read.sketch, { w: read.sketch.w + 20 });
  assert.ok('sketch' in resized);
  assert.deepEqual(resized.sketch.corners, design.corners, 'kept by a new size');
  const built = sketchToDesign(read.sketch, () => true, design, [], PLATFORM_KNOWN).design;
  for (const at of CARCASS_CORNERS) assert.equal(built.corners?.[at], design.corners?.[at], at);
  const square = sketchToDesign({ ...read.sketch, corners: undefined }, () => true, design, [], PLATFORM_KNOWN).design;
  assert.equal(square.corners, undefined, 'a square sketch builds a square piece');
});

test('corners · a workshop\'s defaults for its method reach a piece rounded later, and its starting size', () => {
  const stamp = { ...port.stamp, parameters: { ...port.stamp.parameters, get: (key: string) => {
    const real = port.stamp.parameters.get(key as never);
    const own: Record<string, number> = { kerfWidth: 4, cornerRadius: 25 };
    return key in own ? { ...real, parameter: real.parameter, defaultFor: () => own[key], limitFor: real.limitFor } : real;
  } } } as typeof port.stamp;
  const workshop = { ...port, stamp };
  const result = cornerChange(createInitialDesign(), { ...top, curve: 'arc' }, workshop, PLATFORM_KNOWN);
  assert.ok('design' in result, 'refusal' in result ? result.refusal : '');
  assert.equal(result.design.corners?.r, 25, 'the business\'s starting size');
  assert.equal(result.design.construction?.kerfWidthMm, 4, 'the business\'s blade');
  assert.equal(cornerOffer(workshop, createInitialDesign(), PLATFORM_KNOWN).start, 25);
});
