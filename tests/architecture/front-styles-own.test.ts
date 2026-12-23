import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { FRONT_STYLES_COLLECTION } from '../../src/furniture/domain/wardrobe/front-collections';
import { FRONT_GEOMETRIES } from '../../src/furniture/domain/wardrobe/front-geometries';
import { fallbackStyles } from '../../src/furniture/domain/wardrobe/front-style-items';
import { completeProfile } from '../helpers/complete-profile';

/** B20: a business's own front style, checked like own hardware: a geometry and its numbers within their limits. */

const SHAKER_80 = { id: 'shaker-80', name: 'Shaker 80/8', code: 'SH-80', supplier: 'Joinery shop', geometry: 'shaker',
  build: 'routed', stileMm: 80, railMm: 80, recessMm: 8, innerProfile: 'square', decors: ['natural_veneer', 'unicolor_matte'] };
const resolve = (...own: Record<string, unknown>[]) => resolveCatalog(completeProfile({ collections: { 'front-styles': { own } } }) as never, { business: 'acme' });
const problems = (...own: Record<string, unknown>[]) => { const r = resolve(...own); return r.ok ? [] : r.problems.map(p => `${p.path}: ${p.message}`); };

test('own front style · a Shaker 80/8 resolves under its full id, with its geometry\'s numbers', () => {
  const result = resolve(SHAKER_80);
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  const style = studioContext(result.catalog).get('front-styles', 'b:acme:shaker-80')?.item;
  assert.deepEqual(style && { ...style }, { key: 'b:acme:shaker-80', name: 'Shaker 80/8', geometry: 'shaker', code: 'SH-80', supplier: 'Joinery shop',
    numbers: { build: 'routed', stileMm: 80, railMm: 80, recessMm: 8, innerProfile: 'square' }, decors: ['natural_veneer', 'unicolor_matte'] });
});

test('own front style · a number outside its geometry\'s limits is refused, naming the field and the limit', () => {
  assert.deepEqual(problems({ ...SHAKER_80, stileMm: 200 }), ['collections.front-styles.own[0].stileMm: must be between 20 and 150']);
  assert.deepEqual(problems({ ...SHAKER_80, recessMm: 1 }), ['collections.front-styles.own[0].recessMm: must be between 2 and 12']);
});

test('own front style · a field of another geometry is refused, and its own are required', () => {
  assert.deepEqual(problems({ ...SHAKER_80, heightMm: 30 }), ['collections.front-styles.own[0].heightMm: is not a field of a shaker geometry']);
  const { stileMm: _, ...noStile } = SHAKER_80;
  assert.deepEqual(problems(noStile), ['collections.front-styles.own[0].stileMm: is required']);
  assert.deepEqual(problems({ ...SHAKER_80, geometry: 'bubble' }).slice(0, 1), [`collections.front-styles.own[0].geometry: must be one of: ${FRONT_GEOMETRIES.map(g => g.key).join(', ')}`]);
});

test('own front style · its overlays narrow its geometry\'s, its fallback fits every leaf', () => {
  assert.deepEqual(problems({ ...SHAKER_80, overlays: ['half'] }), ['collections.front-styles.own[0].overlays: name an overlay a shaker front hangs with']);
  assert.ok(resolve({ ...SHAKER_80, overlays: ['inset'] }).ok);
  assert.deepEqual(fallbackStyles().map(s => s.key), ['slab'], 'today only the plain slab fits every leaf');
  assert.deepEqual(problems({ ...SHAKER_80, fallback: 'profiled' }), ['collections.front-styles.own[0].fallback: must be one of: slab']);
  assert.ok(resolve({ ...SHAKER_80, fallback: 'slab' }).ok);
});

test('own front style · every geometry\'s numbers are own-item fields, shown only for their geometry', () => {
  const fields = FRONT_STYLES_COLLECTION.ownItem!.fields;
  for (const g of FRONT_GEOMETRIES) for (const n of g.numbers) {
    const field = fields.find(f => f.key === n.key);
    assert.ok(field?.when?.key === 'geometry' && field.when.values.includes(g.key), `${g.key}.${n.key}`);
  }
});
