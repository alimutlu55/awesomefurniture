import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveCollection, type CollectionChoice } from '../../src/setup/domain/resolve-collection';
import { MATERIALS } from '../../src/catalogue/domain/materials/material-collections';
import { stocksOf } from '../../src/catalogue/domain/materials/material-stocks';
import { isPlatformFamily, type BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { completeCollection, completeProfile } from '../helpers/complete-profile';

// B84: an own material entered once, with every thickness the business stocks, becomes one stock per thickness.

const material = (extra: Record<string, unknown>) => ({
  id: 'ash', name: 'Ash', code: 'ASH', supplier: 'Mill', surface: 'Oiled', category: 'natural_veneer', construction: 'plywood',
  zones: ['carcass', 'fronts', 'drawers'], edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm ash lipping',
  grain: 'vertical', colour: '#c8b08a', description: 'Oiled ash plywood', ...extra,
});
const FOUR = [
  { thicknessMm: 22, zones: ['fronts'] },
  { thicknessMm: 18 },
  { id: 'ash-back', thicknessMm: 8, zones: ['backing'], edgeBandMm: 0, edgeBanding: 'concealed', name: 'Ash backing', description: 'Ash backing ply' },
  { thicknessMm: 19 },
];
// The category names a platform family (B82: the material-families collection, not resolved here).
const lookup = (key: string, id: string) => key === 'material-families' && isPlatformFamily(id);
const resolve = (own: CollectionChoice['own']) => resolveCollection(MATERIALS, completeCollection(MATERIALS, { own }, { kinds: [] }), { business: 'acme', kinds: [], lookup }, PLATFORM_STUDIO);
const resolved = (own: CollectionChoice['own']) => {
  const result = resolve(own);
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  return result.collection;
};
const problems = (own: CollectionChoice['own']) => {
  const result = resolve(own);
  return result.ok ? [] : result.problems;
};

test('one entry with four stocks gives four items that stocksOf returns sorted by thickness', () => {
  const materials = resolved([material({ thicknesses: FOUR })]);
  const own = materials.offered.filter(e => e.layer === 'own');
  assert.deepEqual(own.map(e => e.id), ['b:acme:ash-22', 'b:acme:ash-18', 'b:acme:ash-back', 'b:acme:ash-19']);
  const items = materials.known.map(e => e.item);
  assert.deepEqual(stocksOf(items, 'b:acme:ash-22').map(s => [s.id, s.thicknessMm]),
    [['b:acme:ash-back', 8], ['b:acme:ash-18', 18], ['b:acme:ash-19', 19], ['b:acme:ash-22', 22]]);
  assert.deepEqual(stocksOf(items, 'b:acme:ash-18', 'fronts').map(s => s.thicknessMm), [18, 19, 22]);
});

test('a stock takes the material\'s fields unless it gives its own: derived and named ids', () => {
  const materials = resolved([material({ thicknesses: FOUR })]);
  const item = (id: string) => materials.get(id)!.item;
  const plain = item('b:acme:ash-18');
  assert.equal(plain.name, 'Ash');
  assert.deepEqual(plain.allowedZones, ['carcass', 'fronts', 'drawers']);
  assert.deepEqual(plain.edgeBand, { thicknessMm: 1, matching: true });
  assert.deepEqual(item('b:acme:ash-22').allowedZones, ['fronts']);
  const back = item('b:acme:ash-back');
  assert.deepEqual([back.name, back.thicknessMm, back.allowedZones, back.edgeBand.thicknessMm, back.edgeBandingSpec, back.aiPromptDescriptor],
    ['Ash backing', 8, ['backing'], 0, 'concealed', 'Ash backing ply']);
  // Each stock's values are what it would be entered alone with (B71 compares them).
  const { id: _id, ...alone } = material({ thicknessMm: 19 });
  assert.deepEqual(materials.get('b:acme:ash-19')!.values, alone);
});

test('an entry with one thicknessMm is still one stock under its own id', () => {
  const materials = resolved([material({ thicknessMm: 18 })]);
  assert.deepEqual(materials.offered.filter(e => e.layer === 'own').map(e => [e.id, (e.item as BoardDecorSKU).thicknessMm]), [['b:acme:ash', 18]]);
});

test('a repeated thickness is refused with the field named', () => {
  assert.deepEqual(problems([material({ thicknesses: [{ thicknessMm: 18 }, { thicknessMm: 19 }, { thicknessMm: 18, id: 'ash-other' }] })]), [
    { path: 'own[0].thicknesses[2].thicknessMm', message: 'repeats 18 from own[0].thicknesses[0]: each thickness appears once' },
  ]);
});

test('a thickness outside the platform\'s 3–60 mm is refused with the field and the limit', () => {
  assert.deepEqual(problems([material({ thicknesses: [{ thicknessMm: 18 }, { thicknessMm: 2 }, { thicknessMm: 61 }, { thicknessMm: 18.5 }] })]), [
    { path: 'own[0].thicknesses[1].thicknessMm', message: 'must be between 3 and 60' },
    { path: 'own[0].thicknesses[2].thicknessMm', message: 'must be between 3 and 60' },
    { path: 'own[0].thicknesses[3].thicknessMm', message: 'must be a multiple of 1 from 3' },
  ]);
});

test('a stock\'s zones come from the zone options; a glass stock outside fronts is refused at its stock', () => {
  assert.deepEqual(problems([material({ thicknesses: [{ thicknessMm: 18, zones: ['roof'] }] })]),
    [{ path: 'own[0].thicknesses[0].zones[0]', message: 'must be one of: carcass, fronts, worktop, backing, drawers, backsplash' }]);
  assert.deepEqual(problems([material({ construction: 'glass', zones: ['fronts'], thicknesses: [{ thicknessMm: 4 }, { thicknessMm: 6, zones: ['carcass'] }] })]),
    [{ path: 'own[0].thicknesses[1].zones', message: 'glass and mirror materials are only allowed in fronts' }]);
});

test('thicknessMm and thicknesses together, or neither, are refused', () => {
  assert.deepEqual(problems([material({ thicknessMm: 18, thicknesses: [{ thicknessMm: 19 }] })]),
    [{ path: 'own[0].thicknesses', message: 'give thicknessMm or thicknesses, not both' }]);
  assert.deepEqual(problems([material({})]),
    [{ path: 'own[0].thicknessMm', message: 'is required: give thicknessMm, or thicknesses for several stocks' }]);
  assert.deepEqual(problems([material({ thicknesses: [] })]), [{ path: 'own[0].thicknesses', message: 'needs at least 1 row' }]);
});

test('a derived id that clashes with another item is refused', () => {
  assert.deepEqual(problems([material({ id: 'ash-18', thicknessMm: 18 }), material({ code: 'ASH2', thicknesses: [{ thicknessMm: 18 }] })]),
    [{ path: 'own[1].thicknesses[0].id', message: 'is already used by own[0]' }]);
});

test('the profile codec takes thicknesses and reports a stock\'s problem at its path', () => {
  const profile = (own: unknown) => (completeProfile({ collections: { materials: { own: [own] } } }));
  const issues = (own: unknown) => {
    try { parseBusinessProfile(profile(own)); return []; } catch (error) { return (error as { issues: { path: unknown[] }[] }).issues.map(i => i.path.join('.')); }
  };
  assert.deepEqual(issues(material({ thicknesses: FOUR })), []);
  assert.deepEqual(issues(material({ thicknesses: [{ thicknessMm: 18 }, { thicknessMm: 18 }] })), ['collections.materials.own.0.thicknesses.1.thicknessMm']);
  assert.deepEqual(issues(material({ thicknesses: [{ thicknessMm: 18, grain: 'none' }] })), ['collections.materials.own.0.thicknesses.0.grain']);
});
