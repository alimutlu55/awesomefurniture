import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FRONT_GEOMETRIES, divideRun, fittedStyle, frontGeometry, frontLeafOf, styleFits, type FrontGeometryDef,
  type GeometricStyle } from '../../src/furniture/domain/wardrobe/front-geometries';
import { FRONT_OVERLAYS } from '../../src/furniture/domain/wardrobe/front-styles';
import { checkField } from '../../src/catalogue/domain/construction/field-descriptors';

/** Every geometry walked through every field; the fit thresholds, the overlay rule and the division rule. */

const geometries = FRONT_GEOMETRIES as readonly FrontGeometryDef[];
const shaker: GeometricStyle = { geometry: 'shaker', numbers: { build: 'routed', stileMm: 65, railMm: 65, recessMm: 6, innerProfile: 'square' } };
const profiled: GeometricStyle = { geometry: 'slab', numbers: { edge: 'moulded', profileMm: 10 } };
const rail: GeometricStyle = { geometry: 'grip', numbers: { kind: 'routed', side: 'top', heightMm: 30, depthMm: 20 } };
const slab: GeometricStyle = { geometry: 'slab', numbers: { edge: 'square', profileMm: 10 } };
const leaf = (width: number, height: number, rectangular = true) => ({ width, height, rectangular });

test('front geometries · keys are unique, every field has a label, help and platform limits, field keys end in their unit', () => {
  const keys = geometries.map(g => g.key);
  assert.equal(new Set(keys).size, keys.length);
  for (const g of geometries) {
    assert.match(g.key, /^[a-z-]+$/, `${g.key}: lowercase`);
    assert.ok(g.name, `${g.key}: a name`);
    assert.equal(frontGeometry(g.key), g);
    for (const f of g.numbers) {
      assert.ok(f.label && f.help, `${g.key}.${f.key}: label and help`);
      if (f.kind === 'number') {
        assert.ok(f.min < f.max && f.step > 0, `${g.key}.${f.key}: a range`);
        assert.ok(f.key.endsWith(f.unit === 'mm' ? 'Mm' : f.unit === 'deg' ? 'Deg' : '') || f.unit === 'kg', `${g.key}.${f.key}: ends in its unit`);
      } else assert.ok(f.from.options.length >= 2, `${g.key}.${f.key}: a choice of at least two`);
    }
  }
  assert.equal(frontGeometry('nope'), undefined);
});

test('front geometries · the platform styles\' numbers are within their geometry\'s fields', () => {
  for (const style of [shaker, profiled, rail, slab]) {
    const g = frontGeometry(style.geometry)!;
    assert.deepEqual(Object.keys(style.numbers).sort(), g.numbers.map(f => f.key).sort());
    for (const f of g.numbers) assert.deepEqual(checkField(f, (style.numbers as Record<string, unknown>)[f.key], () => true), [], `${style.geometry}.${f.key}`);
  }
});

test('front geometries · today\'s fit thresholds: a frame needs 2 × stile + 4 cm, a moulding 2 × edge + 2 cm, a grip a straight top', () => {
  // Shaker 65/65: 2 × 6.5 + 4 = 17 cm.
  assert.ok(!styleFits(shaker, leaf(17, 40)) && styleFits(shaker, leaf(17.1, 40)));
  assert.ok(!styleFits(shaker, leaf(40, 17)) && styleFits(shaker, leaf(40, 17.1)));
  assert.ok(styleFits(shaker, leaf(40, 60, false)), 'a frame follows a sloped top');
  // Profiled 10 mm: 2 × 1 + 2 = 4 cm.
  assert.ok(!styleFits(profiled, leaf(4, 40)) && styleFits(profiled, leaf(4.1, 40)));
  assert.ok(!styleFits(profiled, leaf(40, 4)) && styleFits(profiled, leaf(40, 4.1)));
  // Handle rail 30 mm: 3 + 4 = 7 cm high, along a straight top.
  assert.ok(!styleFits(rail, leaf(40, 7)) && styleFits(rail, leaf(40, 7.1)));
  assert.ok(!styleFits(rail, leaf(40, 60, false)), 'no grip along a sloped top');
  assert.ok(styleFits(slab, leaf(1, 1, false)), 'a plain slab fits every leaf');
});

test('front geometries · a leaf from its outline', () => {
  assert.deepEqual(frontLeafOf([{ x: 0, y: 10 }, { x: 40, y: 10 }, { x: 40, y: 70 }, { x: 0, y: 70 }]), leaf(40, 60));
  assert.equal(frontLeafOf([{ x: 0, y: 10 }, { x: 40, y: 10 }, { x: 40, y: 60 }, { x: 0, y: 70 }]).rectangular, false, 'a sloped top');
  assert.equal(frontLeafOf([{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 60 }, { x: 20, y: 70 }, { x: 0, y: 60 }]).rectangular, false, 'a peaked top');
});

test('front geometries · a style that does not fit its leaf falls back, to the platform slab by default', () => {
  const styles: Record<string, GeometricStyle> = { slab, profiled: { ...profiled, fallback: 'shaker' }, shaker };
  const lookup = (id: string) => styles[id];
  assert.equal(fittedStyle(shaker, leaf(60, 60), lookup), shaker);
  assert.equal(fittedStyle(shaker, leaf(10, 60), lookup), slab);
  assert.equal(fittedStyle(styles['profiled']!, leaf(3, 60), lookup), shaker, 'its own fallback');
  assert.equal(fittedStyle(shaker, undefined, lookup), shaker, 'no leaf: the style unfitted');
});

test('front geometries · the overlay rule gives today\'s four lists, in FRONT_OVERLAYS order', () => {
  const hung = (style: GeometricStyle) => FRONT_OVERLAYS.filter(o => frontGeometry(style.geometry)!.overlays(o, style.numbers)).map(o => o.key);
  assert.deepEqual(hung(slab), ['full', 'half', 'inset']);
  assert.deepEqual(hung(shaker), ['full', 'inset']);
  assert.deepEqual(hung(profiled), ['full', 'half']);
  assert.deepEqual(hung(rail), ['full', 'half']);
});

test('front geometries · grips, labels and words', () => {
  assert.deepEqual(geometries.filter(g => g.grips).map(g => g.key), ['grip']);
  assert.equal(frontGeometry('shaker')!.label(shaker.numbers), '65/6');
  assert.equal(frontGeometry('shaker')!.label({ ...shaker.numbers, stileMm: 80, railMm: 80, recessMm: 8 }), '80/8');
  assert.equal(frontGeometry('shaker')!.label({ ...shaker.numbers, railMm: 80 }), '65/80/6');
  assert.equal(frontGeometry('slab')!.label(slab.numbers), '', 'a plain slab has no numbers');
  assert.equal(frontGeometry('slab')!.label(profiled.numbers), '10');
  assert.equal(frontGeometry('grip')!.label(rail.numbers), '30/20');
  assert.equal(frontGeometry('grip')!.describe(rail.numbers), 'a 30mm-high, 20mm-deep finger grip routed along the top edge of every front');
});

test('front geometries · one division rule: whole millimetres, the remainder where the style says', () => {
  const run = { widthMm: 30, gapMm: 10, rhythm: 'leaf' } as const;
  // 400 mm: 10 slats take 30·10 + 10·9 = 390, 10 mm left.
  assert.deepEqual(divideRun(400, { ...run, remainder: 'ends' })[0], [5, 35]);
  assert.deepEqual(divideRun(400, { ...run, remainder: 'ends' }).at(-1), [365, 395]);
  assert.deepEqual(divideRun(400, { ...run, remainder: 'start' })[0], [10, 40]);
  const centre = divideRun(400, { ...run, remainder: 'centre' });
  assert.deepEqual([centre[0], centre[4], centre.at(-1)], [[0, 30], [160, 200], [370, 400]]);
  for (const remainder of ['ends', 'centre', 'start'] as const) {
    const parts = divideRun(397, { ...run, remainder });
    assert.equal(parts.length, 10);
    assert.ok(parts.every(([a, b]) => Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b <= 397), `${remainder}: whole mm inside the run`);
  }
  assert.deepEqual(divideRun(401, { ...run, remainder: 'ends' })[0], [6, 36], 'an odd remainder: the extra millimetre at the start');
  assert.deepEqual(divideRun(20, { ...run, remainder: 'ends' }), [], 'too short for one');
  // One rhythm across a row: a leaf starting 415 mm from the piece's left edge continues its neighbour's grid (pitch 40).
  assert.deepEqual(divideRun(200, { ...run, remainder: 'ends', rhythm: 'row', offsetMm: 415 }).slice(0, 2), [[25, 55], [65, 95]]);
});

test('front geometries · a field key two geometries share is the same field in each (an own style has one field per key)', () => {
  const seen = new Map<string, string>();
  for (const g of geometries) for (const f of g.numbers) {
    const json = JSON.stringify(f), earlier = seen.get(f.key);
    if (earlier !== undefined) assert.equal(json, earlier, `${g.key}.${f.key} differs from another geometry's ${f.key}: rename one`);
    else seen.set(f.key, json);
  }
});

test('front geometries · a run measured in centimetres is divided in whole millimetres (397.5 mm, a row from 415.4 mm)', () => {
  const run = { widthMm: 30, gapMm: 10, rhythm: 'leaf' } as const;
  for (const remainder of ['ends', 'centre', 'start'] as const) {
    const parts = divideRun(397.5, { ...run, remainder });
    assert.ok(parts.every(([a, b]) => Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b <= 398), `${remainder}: whole mm inside the 398 mm run`);
    // Ten slats and nine gaps take 390 mm: the 8 mm left over, wherever it goes, and none lost or gained.
    const [first, last] = [parts[0]!, parts.at(-1)!], used = parts.reduce((s, [a, b]) => s + b - a, 0) + 9 * 10;
    assert.equal(first[0] + used + (398 - last[1]), 398, `${remainder}: adds back up to the run`);
  }
  assert.deepEqual(divideRun(397.5, { ...run, remainder: 'start' })[0], [8, 38]);
  const row = divideRun(200, { ...run, remainder: 'ends', rhythm: 'row', offsetMm: 415.4 });
  assert.ok(row.every(([a, b]) => Number.isInteger(a) && Number.isInteger(b)), 'a fractional offset: whole mm');
  assert.deepEqual(row[0], [25, 55]);
});

test('front geometries · the picture prompt\'s words follow the choices that change a front\'s look', () => {
  assert.equal(frontGeometry('grip')!.describe({ ...rail.numbers, kind: 'j-pull' }), 'a 30mm-high aluminium J-pull profile fitted along the top edge of every front');
  assert.match(frontGeometry('slab')!.describe({ ...slab.numbers, edge: 'r2' }), /2mm rounded face edge/);
  assert.match(frontGeometry('slab')!.describe({ ...slab.numbers, edge: 'chamfer' }), /chamfered face edge/);
  assert.equal(frontGeometry('slab')!.describe(slab.numbers), 'flat, unframed door and drawer fronts');
});

test('front geometries · a five-piece Shaker shows its joints only at the frame\'s four inner corners, under a peaked top too', async () => {
  const { styleLines } = await import('../../src/view-3d/presentation/front-style-geometry');
  const style = { key: 'five', name: 'Five', geometry: 'shaker', numbers: { ...shaker.numbers, build: 'five-piece' }, decors: [] };
  const peaked = [{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 80 }, { x: 30, y: 100 }, { x: 0, y: 80 }];
  const runs = styleLines(peaked, style).runs;
  assert.equal(runs.length, 4, 'four joints');
  assert.ok(runs.every(([p]) => Math.abs(p!.x - 6.5) < 1e-6 || Math.abs(p!.x - 53.5) < 1e-6), 'on the stiles\' inner edges, not at the apex');
});
