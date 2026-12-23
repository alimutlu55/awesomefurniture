import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { DESIGN_SPEC_VERSION, type DesignSpec } from '../../src/spec/domain/design-spec';
import { createRunFit } from '../../src/layout/application/commands/run-fit';
import { fitRun, type RunFitPiece } from '../../src/layout/domain/kitchen/run-fit';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { runGap, runLength } = createRunFit({ studioCtx: PLATFORM_STUDIO });

const room = (width: number) => ({ width, depth: 300 });
/** The one-wall kitchen on a wall `width` long: at its own length from the wall's left end, or fitted to the wall. */
function kitchen(width: number, fill: boolean): EditorScene {
  const spec: DesignSpec = { specVersion: DESIGN_SPEC_VERSION, room: room(width), sets: [{ set: 'kitchen-straight', against: 1, from: 0, ...(fill ? { fill: true } : {}) }] };
  const built = buildFromSpec(spec, 'ready-made', { offer: PLATFORM_OFFER });
  assert.ok(built && built.ok, 'the kitchen builds');
  const scene = projectToScene(built.project)!;
  scene.activeWardrobe = scene.wardrobes.find(piece => piece.name.startsWith('Drawer unit'))!.id;
  return scene;
}
const widths = (scene: EditorScene) => scene.wardrobes.map(piece => `${piece.name.replace(/ \d+$/, '')} ${piece.state.w}`);
/** Every piece of `a` stands where it does in `b`, to a tenth of a millimetre. */
function samePlaces(a: EditorScene, b: EditorScene) {
  assert.deepEqual(widths(a), widths(b));
  a.wardrobes.forEach((piece, i) => {
    const other = b.wardrobes[i]!;
    assert.ok(Math.hypot(piece.x - other.x, piece.z - other.z, (piece.y || 0) - (other.y || 0)) < .011, `${piece.name}: ${piece.x} ≠ ${other.x}`);
  });
}

test('a kitchen that stops short of its wall is fitted as the app fits it when it is added', () => {
  const short = kitchen(400, false), gap = runGap(short);
  assert.ok(gap, 'the gap is found');
  assert.equal(gap.left, 0);
  assert.ok(Math.abs(gap.right - 14.6) < .11, 'the free room at the wall: ' + gap.right);
  const fitted = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToWall(short);
  assert.ok(fitted.ok, fitted.ok ? '' : fitted.message);
  samePlaces(fitted.scene, kitchen(400, true));
  assert.equal(fitted.resized, 4, 'two drawer units and the wall cabinets over them');
  assert.equal(runGap(fitted.scene), null, 'nothing left to fit');
  samePlaces(short, kitchen(400, false)); // the design shown is untouched until the copy is put in
});

test('a wall cabinet selected fits the kitchen under it', () => {
  const short = kitchen(400, false);
  short.activeWardrobe = short.wardrobes.find(piece => piece.name.startsWith('Wall cabinet'))!.id;
  const fitted = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToWall(short);
  assert.ok(fitted.ok, fitted.ok ? '' : fitted.message);
  samePlaces(fitted.scene, kitchen(400, true));
});

test('a kitchen that reaches its walls offers nothing', () => {
  const full = kitchen(400, true);
  assert.equal(runGap(full), null);
  assert.equal(createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToWall(full).ok, false);
});

const piece = (id: number, from: number, to: number, more: Partial<RunFitPiece> = {}): RunFitPiece => ({ id, from, to, range: [30, 120], fixed: false, row: true, ...more });

test('the cabinets that may change share the length in whole millimetres; the others only move', () => {
  const row = [piece(1, 0, 60, { fixed: true }), piece(2, 60, 120), piece(3, 120, 200, { fixed: true }), piece(4, 200, 260)];
  const fitted = fitRun([...row, piece(5, 60, 120, { row: false }), piece(6, 130, 190, { row: false, fixed: true })], 0, 14.6);
  assert.ok(fitted.ok);
  assert.deepEqual(fitted.pieces.map(p => [p.id, Math.round(p.from * 10) / 10, Math.round(p.to * 10) / 10]),
    [[1, 0, 60], [2, 60, 127.3], [3, 127.3, 207.3], [4, 207.3, 274.6], [5, 60, 127.3], [6, 137.3, 197.3]]);
  assert.equal(fitted.resized, 3);
});

test('room at the left end moves the row to that wall', () => {
  const fitted = fitRun([piece(1, 10, 70), piece(2, 70, 130, { fixed: true })], 10, 0);
  assert.ok(fitted.ok);
  assert.deepEqual(fitted.pieces.map(p => [p.from, p.to]), [[0, 70], [70, 130]]);
});

test('a length the cabinets cannot make is refused with the lengths they can', () => {
  const fitted = fitRun([piece(1, 0, 60, { range: [45, 80] }), piece(2, 60, 120, { fixed: true })], 0, 50);
  assert.deepEqual(fitted, { ok: false, least: 105, most: 140 });
});

test('a cabinet at its widest passes its share on to the others', () => {
  const fitted = fitRun([piece(1, 0, 60, { range: [45, 65] }), piece(2, 60, 120)], 0, 30);
  assert.ok(fitted.ok);
  assert.deepEqual(fitted.pieces.map(p => [p.from, p.to]), [[0, 65], [65, 150]]);
});

test('a gap a whole cabinet fits in gets a cabinet, with a wall cabinet over it; the rest is shared', () => {
  const short = kitchen(460, false), before = short.wardrobes.length;
  const fitted = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToWall(short);
  assert.ok(fitted.ok, fitted.ok ? '' : fitted.message);
  assert.equal(fitted.added, 2);
  assert.equal(fitted.scene.wardrobes.length, before + 2);
  assert.equal(runGap(fitted.scene), null, 'the kitchen reaches the wall');
  // The cabinet added is a copy of the drawer unit at that end, as the run's + adds it (named by its unit type).
  assert.deepEqual(widths(fitted.scene).filter(line => /Drawer unit|Wall cabinet|Base cabinet/.test(line)).sort(),
    ['Drawer unit 64.9', 'Drawer unit 64.9', 'Base cabinet 64.8', 'Base cabinet 80', 'Wall cabinet 64.9', 'Wall cabinet 64.9', 'Wall cabinet 64.8', 'Wall cabinet 80', 'Wall cabinet 60'].sort());
  const ends = fitted.scene.wardrobes.filter(unit => unit.id !== 1 && unit.state.endPanelSides?.includes(1)).map(unit => unit.id); // 1: the fridge housing's own
  assert.deepEqual(ends, fitted.scene.wardrobes.slice(-2).map(unit => unit.id), 'the end panels stand at the new end');
  assert.equal(fitted.scene.activeWardrobe, short.activeWardrobe, 'what was selected stays selected');
});

test('the kitchen as one item: its length counts its end panels, and one typed length is shared by its cabinets', () => {
  const short = kitchen(400, false), now = runLength(short)!;
  assert.ok(Math.abs(now.length - 385.4) < .11 && now.wall === 400, `it says ${now.length} on a ${now.wall} wall`);
  const longer = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToLength(short, 395);
  assert.ok(longer.ok, longer.ok ? '' : longer.message);
  assert.deepEqual(runLength(longer.scene), { length: 395, wall: 400 });
  assert.equal(longer.added, 0, 'a typed length adds no cabinet');
  assert.equal(longer.scene.wardrobes.length, short.wardrobes.length);
  assert.ok(Math.abs(runGap(longer.scene)!.right - 5) < .11, 'it grew towards the wall it had room to');
  // Shorter again: it gives back at the same end, and the fridge and the oven keep their widths throughout.
  const back = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToLength(longer.scene, 385.4);
  assert.ok(back.ok, back.ok ? '' : back.message);
  samePlaces(back.scene, short);
});

test('a typed length the wall or the cabinets cannot make is refused with what they can', () => {
  const short = kitchen(400, false);
  const past = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToLength(short, 420);
  assert.ok(!past.ok && /The wall has room for 400 cm/.test(past.message), JSON.stringify(past));
  const tiny = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToLength(short, 150);
  assert.ok(!tiny.ok && /can make a kitchen from [\d.]+ to [\d.]+ cm long/.test(tiny.message), JSON.stringify(tiny));
  const same = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fitRunToLength(short, 385.4);
  assert.ok(!same.ok && same.message === 'The kitchen is already that long.');
});

test('Fit to wall is offered only where it would work, and found once for each state of the kitchen', () => {
  const short = kitchen(400, false), gap = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fittableGap(short);
  assert.ok(gap && Math.abs(gap.right - 14.6) < .11);
  assert.equal(createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fittableGap(short)!.key, gap.key, 'the same kitchen, the same answer');
  assert.equal(createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }).fittableGap(kitchen(400, true)), null, 'a kitchen at its walls is offered nothing');
});

test('Fit to wall is not offered any more once what is in the cabinets keeps them at their width', () => {
  const { fittableGap, fitRunToWall } = createRunFit({ studioCtx: PLATFORM_OFFER.studioCtx }), scene = kitchen(400, false);
  assert.ok(fittableGap(scene));
  for (const { state } of scene.wardrobes) state.secs = [[{ k: 'oven', h: 60, y: 10 }], [], [], [], [], []];
  assert.equal(fitRunToWall(scene).ok, false, 'an oven is made to a width');
  assert.equal(fittableGap(scene), null);
});
