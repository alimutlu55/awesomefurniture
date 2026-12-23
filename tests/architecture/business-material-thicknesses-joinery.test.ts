import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { checkRetirement } from '../../src/setup/domain/retirement';
import { stocksOf } from '../../src/catalogue/domain/materials/material-stocks';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

// B84: joinery's oak is one entry with four thicknesses. Each resolves to the very stock the four separate entries gave
// before (`joinery-oak-before-b84.json`, the entries as they were at d1417060), field by field.

const JSON_TEXT = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const BEFORE = JSON.parse(readFileSync(new URL('../fixtures/joinery-oak-before-b84.json', import.meta.url), 'utf8')) as Record<string, unknown>[];
const IDS = ['oak', 'oak-19', 'oak-22', 'oak-backing'];
const resolve = (json: string) => {
  const resolved = resolveCatalog(deserializeBusinessProfile(json), { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(resolved.ok, JSON.stringify(resolved.ok || resolved.problems));
  return resolved.catalog;
};
const now = resolve(JSON_TEXT);
const before = resolve((() => {
  const profile = JSON.parse(JSON_TEXT);
  // The four old oak entries in place of the one; joinery's other own materials (B82's walnut) stay as they are.
  profile.collections.materials.own = [...BEFORE, ...profile.collections.materials.own.filter((entry: { id: string }) => entry.id !== 'oak')];
  return JSON.stringify(profile);
})());

test('joinery\'s oak is one own entry with its four thicknesses', () => {
  const own = (JSON.parse(JSON_TEXT).collections.materials.own as Record<string, unknown>[]).filter(entry => entry['code'] === 'ADB-OAK');
  assert.equal(own.length, 1);
  assert.deepEqual((own[0]!['thicknesses'] as { id: string; thicknessMm: number }[]).map(s => [s.id, s.thicknessMm]),
    [['oak', 18], ['oak-19', 19], ['oak-22', 22], ['oak-backing', 8]]);
});

test('every oak id resolves to the same stock as the four old entries, field by field', () => {
  const materials = now.collections.get('materials'), old = before.collections.get('materials');
  for (const id of IDS.map(id => `b:joinery:${id}`)) {
    const item = materials.get(id)!.item, was = old.get(id)!.item;
    assert.deepEqual(Object.keys(item).sort(), Object.keys(was).sort(), id);
    for (const key of Object.keys(was) as (keyof typeof was)[]) assert.deepEqual(item[key], was[key], `${id}.${key}`);
    assert.deepEqual(materials.get(id)!.label, old.get(id)!.label, `${id} label`);
    assert.deepEqual(materials.get(id)!.picture, old.get(id)!.picture, `${id} picture`);
  }
  assert.deepEqual(materials.offered.map(e => e.id), old.offered.map(e => e.id));
  assert.deepEqual(materials.known.map(e => e.id), old.known.map(e => e.id));
  assert.equal(materials.defaultFor('carcass', 'wardrobe'), 'b:joinery:oak');
});

test('stocksOf groups the four as before, sorted by thickness', () => {
  const items = now.collections.get('materials').known.map(e => e.item);
  assert.deepEqual(stocksOf(items, 'b:joinery:oak').map(s => [s.id, s.thicknessMm]),
    [['b:joinery:oak-backing', 8], ['b:joinery:oak', 18], ['b:joinery:oak-19', 19], ['b:joinery:oak-22', 22]]);
});

test('B71: publishing the one entry after the four changes no value under any id', () => {
  assert.deepEqual(checkRetirement(before, now), []);
});
