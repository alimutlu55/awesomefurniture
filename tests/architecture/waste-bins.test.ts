// Waste bins on a pull-out frame, bought whole in fixed sizes: which set goes in which cabinet, that each stands shut, opens
// and shuts again, what it weighs full, what Make buys, and what the person can choose.
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fittingFit } from '../../src/furniture/domain/fitting-fit';
import { hardware } from '../../src/catalogue/domain/hardware/hardware-registry';
import { createKitchenDesign, kitchenInside } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenUnit } from '../../src/design/domain/kitchen/kitchen-units';
import { makePiece, type MakePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { piecesContents } from '../../src/furniture/domain/strength/contents';
import { fitDefects } from '../../src/build/domain/fit/fit-proof';
import { pieceSolids } from '../../src/build/domain/fit/piece-solids';
import { setIn } from '../../src/furniture/domain/wardrobe/fitting-sets';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { alone } from './rule-fixtures';

/** The makers' figures, written again here by hand: the cabinet, its inside width, and the litres of its tall and low sets. */
const MADE = [
  { cabinet: 40, inside: [36.2, 36.8], tall: '45 l (38 + 7)', low: '20 l (10 + 10)' },
  { cabinet: 45, inside: [41.2, 41.8], tall: '76 l (38 + 38)', low: '38 l (21 + 17)' },
  { cabinet: 50, inside: [46.2, 46.8], tall: '76 l (38 + 38)', low: '45 l (28 + 17)' },
  { cabinet: 60, inside: [56.2, 56.8], tall: '90.5 l (38 + 38 + 12 + 2.5)', low: '54 l (28 + 13 + 13)' },
] as const;
const SIDES = 2 * 1.8;

/** A base unit `w` wide with waste bins as its whole front. */
function unit(w: number, size: { h?: number; d?: number; low?: boolean } = {}): EditorDesign {
  const design = { ...createKitchenDesign(PLATFORM_STUDIO, 'base', 'bins'), w, ...(size.d ? { d: size.d } : {}), ...(size.h ? { h: size.h } : {}) };
  const inside = kitchenInside(design.h, 'base');
  return { ...design, secs: [[{ ...design.secs[0]![0]!, h: inside, ...(size.low ? { set: 'low' as const } : {}) }], [], [], [], [], []] };
}
const make = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, alone(design), 1)!;
const bought = (mp: MakePiece) => mp.buy.filter(b => b.kind === 'wasteBins');

test('waste bins · at every width a base unit can have, a set goes in exactly where the makers sell one', () => {
  const [least, most] = kitchenUnit('base').sizes.w;
  let taken = 0;
  for (let mm = Math.round(least * 10); mm <= Math.round(most * 10); mm++) {
    const w = mm / 10, inside = w - SIDES, row = MADE.find(m => inside >= m.inside[0] - 1e-6 && inside <= m.inside[1] + 1e-6);
    const design = unit(w), fit = fittingFit(PLATFORM_STUDIO, design, 'bins'), item = design.secs[0]![0]!;
    assert.equal(fit.ok, !!row, `${w} cm`);
    const tall = setIn(PLATFORM_STUDIO, design, item, inside, item.h), low = setIn(PLATFORM_STUDIO, design, { ...item, set: 'low' }, inside, item.h);
    if (!row) { assert.deepEqual([tall, low], [undefined, undefined], `${w} cm: no set`); assert.match(fit.ok ? '' : fit.reason, /^(Needs|Made up to)/); continue; }
    taken++;
    assert.ok(tall!.sizeLabel.endsWith(row.tall) && low!.sizeLabel.endsWith(row.low), `${w} cm: ${tall!.sizeLabel}, ${low!.sizeLabel}`);
  }
  assert.equal(taken, 4 * 7, 'each set over the 6 mm its fixings take up');
});

test('waste bins · every set stands shut, opens and shuts again, at every width it is made for', () => {
  const bad: string[] = [];
  for (const { cabinet, inside } of MADE) for (let mm = Math.round((inside[0] + SIDES) * 10); mm <= Math.round((inside[1] + SIDES) * 10); mm++) for (const low of [false, true]) {
    const mp = make(unit(mm / 10, { low }));
    assert.equal(bought(mp).length, 1, `${cabinet}: one set bought`);
    const front = mp.boards.findIndex(b => b.stock === 'front');
    assert.equal(mp.motions[front]?.kind, 'slide', `${mm / 10} cm: its front comes out`);
    for (const d of verifyPiece(PLATFORM_STUDIO, mp)) bad.push(`${mm / 10} cm${low ? ' low' : ''}: ${d.kind}: ${d.what}`);
  }
  assert.deepEqual([...new Set(bad)], []);
});

test('waste bins · the proof refuses a frame in a width none is made for: nothing holds its runners', () => {
  for (const w of [30, 38, 43, 48, 55, 58, 62, 80]) assert.ok(fitDefects(PLATFORM_STUDIO, make(unit(w))).length, `${w} cm`);
});

test('waste bins · shut, nothing comes past the front; open, the bins stand clear of the cabinet', () => {
  for (const { cabinet } of MADE) for (const low of [false, true]) {
    const design = unit(cabinet, { low }), solids = pieceSolids(PLATFORM_STUDIO, make(design)), bins = solids.filter(s => s.name === 'Bin');
    assert.ok(bins.length >= 2, `${cabinet}: separate bins`);
    assert.ok(solids.filter(s => ['Bin', 'Bin frame', 'Bin frame runner', 'Bin lid', 'Lid over the bins'].includes(s.name)).every(s => s.z1 <= design.d + 1e-6), `${cabinet}: behind the front`);
    for (const bin of bins) assert.ok(bin.motion?.kind === 'slide' && bin.z0 + bin.motion.by >= design.d - 2, `${cabinet}: out of the cabinet`);
  }
});

test('waste bins · the depth and the height decide between the tall set and the low one', () => {
  const at = (size: { h?: number; d?: number }) => { const design = unit(60, size), item = design.secs[0]![0]!; return setIn(PLATFORM_STUDIO, design, item, 60 - SIDES, item.h)?.set.heightMm; };
  assert.equal(at({}), 545, 'the usual base unit: the tall one');
  assert.equal(at({ d: 50 }), 370, '50 cm deep: the low one');
  assert.equal(at({ h: 60 }), 370, 'too low for the tall one');
  assert.equal(at({ d: 45 }), undefined, 'too shallow for either');
  assert.deepEqual(fittingFit(PLATFORM_STUDIO, unit(60, { d: 45 }), 'bins'), { ok: false, reason: 'Needs 45.6 cm of depth' });
});

test('waste bins · why they do not go in: too narrow, between two sets, too wide, too shallow', () => {
  const why = (w: number, d?: number) => { const fit = fittingFit(PLATFORM_STUDIO, unit(w, d ? { d } : {}), 'bins'); return fit.ok ? '' : fit.reason; };
  assert.equal(why(30), 'Needs 36.2 cm of width');
  assert.equal(why(55), 'Needs a width up to 46.8 cm, or from 56.2 cm');
  assert.equal(why(80), 'Made up to 56.8 cm wide');
  assert.match(why(60, 40), /^Needs 4\d(\.\d)? cm of depth$/);
});

test('waste bins · one table: the fitting\'s limits are the narrowest, widest, shallowest and lowest of its sets', () => {
  const sets = hardware('wasteBins')!.variants!.map(v => v.set!);
  assert.equal(sets.length, 8);
  for (const { cabinet, inside } of MADE) {
    const mine = sets.filter(s => s.cabinetMm === cabinet * 10);
    assert.deepEqual(mine.map(s => s.heightMm).sort(), [370, 545], `${cabinet}: a tall and a low one`);
    for (const s of mine) assert.deepEqual([s.insideMm.min, s.insideMm.max], inside.map(v => Math.round(v * 10)));
  }
});

test('waste bins · full, they weigh their litres of kitchen waste, under what the frame is rated for; Make buys the set by its size and price', () => {
  // EPA: food waste 463 lb a cubic yard, 0.275 kg a litre. The frame: 110 lb, 49.8 kg.
  const rated = hardware('wasteBins')!.rules.ratedLoadKg!;
  assert.equal(rated, 49.8);
  for (const { cabinet, tall, low } of MADE) for (const set of [tall, low]) {
    const design = unit(cabinet, { low: set === low }), litres = Number(/^(\d+(?:\.\d+)?) l/.exec(set)![1]);
    const kept = piecesContents(PLATFORM_STUDIO, design, []).find(c => c.carried.kind === 'pullout')!;
    assert.deepEqual(kept.carried, { kind: 'pullout', hardware: 'wasteBins' });
    assert.ok(Math.abs(kept.kg - litres * .275) < .01, `${cabinet} cm, ${set}: ${kept.kg} kg`);
    assert.ok(kept.kg < rated);
    const [line] = bought(make(design));
    assert.ok(line!.size!.endsWith(set), line!.size);
    assert.equal(line!.qty, 1);
  }
});
