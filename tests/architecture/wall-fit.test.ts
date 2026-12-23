// The one rule for fitting a piece between walls and up to the ceiling (furniture/domain/wardrobe/wall-fit.ts): whole millimetres,
// the carcass and its filler strips together as wide as the space.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitAcross, fitUnder, type AcrossFit, type FitSide, type FitStrip } from '../../src/furniture/domain/wardrobe/wall-fit';

const RANGE = { kind: 'range', min: 30, max: 150, step: 1 } as const;
const strip = (over: Partial<FitStrip> = {}): FitStrip => ({ width: 50, kept: false, least: 0, offered: RANGE, ...over });
const wall = (space: number, over: Partial<FitStrip> = {}): FitSide => ({ space, off: 0, strip: strip(over) });
const piece = (space: number): FitSide => ({ space, off: 0 });
const SIZES = { min: 200, max: 6000 };
/** The fit, checked to add up to the space it stands in. */
function across(width: number, left: FitSide, right: FitSide, sizes = SIZES): AcrossFit {
  const fit = fitAcross({ width, ...sizes }, left, right);
  assert.ok(!('refused' in fit), JSON.stringify(fit));
  assert.equal(fit.left + fit.width + fit.right, Math.floor(left.space + width + right.space + 1e-6));
  return fit;
}

test('fit across · between two walls the carcass leaves the usual strip at each, however wide it was', () => {
  for (const width of [1800, 2140, 2200]) for (const left of [0, 13, 2200 - width]) {
    if (left > 2200 - width) continue;
    assert.deepEqual(across(width, wall(left), wall(2200 - width - left)), { width: 2100, left: 50, right: 50, strips: { left: 50, right: 50 }, second: false });
  }
  // A space that is no whole number of millimetres wide: never more than there is.
  assert.equal(across(1800, wall(200.4), wall(200.5)).width, 2100);
});

test('fit across · beside a neighbour there is no strip: the carcass goes up to it', () => {
  assert.deepEqual(across(1000, wall(100), piece(300)), { width: 1350, left: 50, right: 0, strips: { left: 50 }, second: false });
  assert.deepEqual(across(1000, piece(100), piece(300)), { width: 1400, left: 0, right: 0, strips: {}, second: false });
});

test('fit across · a side strip leaves the handle of a door hung at that end its room, within the widths offered', () => {
  assert.deepEqual(across(2200, wall(0, { least: 62 }), wall(0, { least: 41 })).strips, { left: 62, right: 50 });
  assert.deepEqual(across(2200, wall(0, { least: 180 }), wall(0)).strips, { left: 150, right: 50 });
  const list = { kind: 'list', values: [40, 70] } as const;
  assert.deepEqual(across(2200, wall(0, { width: 40, offered: list }), wall(0, { width: 40, least: 45, offered: list })).strips, { left: 40, right: 70 });
});

test('fit across · a strip the person gave a width keeps it; a side that takes none keeps only what it must stand off', () => {
  assert.deepEqual(across(2000, wall(80, { width: 80, kept: true, least: 100 }), wall(120)), { width: 2070, left: 80, right: 50, strips: { left: 80, right: 50 }, second: false });
  assert.deepEqual(across(2000, { space: 200, off: 5 }, { space: 0, off: 5 }), { width: 2190, left: 5, right: 5, strips: {}, second: false });
});

test('fit across · wider than the widest piece: wider strips close a little, and past them the widest piece stands in the middle without strips', () => {
  const sizes = { min: 200, max: 2400 };
  assert.deepEqual(across(1000, wall(700), wall(863), sizes), { width: 2400, left: 82, right: 81, strips: { left: 82, right: 81 }, second: false });
  assert.deepEqual(across(1000, wall(80, { width: 80, kept: true }), wall(1500), sizes), { width: 2400, left: 80, right: 100, strips: { left: 80, right: 100 }, second: false });
  assert.deepEqual(across(1000, wall(700), wall(1700), sizes), { width: 2400, left: 500, right: 500, strips: {}, second: true });
  assert.deepEqual(across(1000, piece(700), wall(1700), sizes), { width: 2400, left: 500, right: 500, strips: {}, second: true });
  // A strip already on it holds it at that wall.
  assert.deepEqual(across(1000, wall(2350), wall(50, { kept: true }), sizes), { width: 2400, left: 950, right: 50, strips: { right: 50 }, second: true });
});

test('fit across · too narrow for the least width and its strips is refused with both numbers', () => {
  const fit = fitAcross({ width: 250, ...SIZES }, wall(0), wall(20));
  assert.ok('refused' in fit);
  assert.match(fit.refused, /27 cm.*30 cm/);
});

test('fit under · the tallest carcass that can be stood up, and a strip for the rest', () => {
  const under = (ceiling: number, depth: number, over: Partial<FitStrip> = {}, max = 3000) => fitUnder({ depth, min: 300, max }, ceiling, { width: 50, kept: false, offered: RANGE, ...over });
  assert.deepEqual(under(2500, 600), { height: 2416, strip: 84 });
  // A shallow piece could go higher than a strip is narrow: the narrowest strip there is.
  assert.deepEqual(under(2500, 200), { height: 2470, strip: 30 });
  assert.deepEqual(under(2500, 200, { offered: { kind: 'list', values: [40, 60] } }), { height: 2460, strip: 40 });
  // A strip the person gave a width keeps it, as long as the piece can then be stood up.
  assert.deepEqual(under(2500, 600, { width: 100, kept: true }), { height: 2400, strip: 100 });
  assert.deepEqual(under(2500, 600, { width: 40, kept: true }), { height: 2416, strip: 84 });
});

test('fit under · a ceiling out of a strip’s reach over the tallest piece, or too low for the lowest, is refused', () => {
  const fit = (ceiling: number, sizes: { min: number; max: number }) => fitUnder({ depth: 600, ...sizes }, ceiling, { width: 50, kept: false, offered: RANGE });
  assert.match((fit(3200, { min: 300, max: 3000 }) as { refused: string }).refused, /300 cm/);
  assert.match((fit(700, { min: 1000, max: 3000 }) as { refused: string }).refused, /100 cm/);
});
