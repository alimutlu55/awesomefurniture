import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { HARDWARE, LEG_ENTRY } from '../../src/domain/hardware/hardware-registry';
import { hardwareCollectionKey } from '../../src/domain/hardware/hardware-collections';
import type { HardwareVariantSpec } from '../../src/domain/hardware/hardware-types';

/** B85: an own leg may give its height range (`heightMinMm`, `heightMaxMm` → `heightMm`), and it limits the plinth of a
 * piece that stands on it. */
const resolve = (own: object[]) => resolveCatalog({ schemaVersion: 1, collections: { legs: { own } } } as never, { business: 'fixture' });
const LEGS = hardwareCollectionKey(LEG_ENTRY)!;
const leg = { id: 'tall', name: 'Tall leg', code: 'T1', supplier: 'Stock' };

test('an own leg with a height range of 100–150 mm builds heightMm', () => {
  const result = resolve([{ ...leg, heightMinMm: 100, heightMaxMm: 150 }]);
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  const item = result.catalog.collections.get(LEGS).get('b:fixture:tall')?.item as HardwareVariantSpec | undefined;
  assert.deepEqual(item?.heightMm, { min: 100, max: 150 });
  const plain = resolve([leg]);
  assert.ok(plain.ok);
  assert.equal((plain.catalog.collections.get(LEGS).get('b:fixture:tall')?.item as HardwareVariantSpec).heightMm, undefined,
    'no range given, none built');
});

test('half a height range, or a reversed one, is refused at the field, naming the leg\'s rules', () => {
  const message = 'the height range needs both ends, the lowest first (Adjustable leg rules)';
  for (const [values, field] of [
    [{ heightMinMm: 100 }, 'heightMaxMm'], [{ heightMaxMm: 150 }, 'heightMinMm'], [{ heightMinMm: 150, heightMaxMm: 100 }, 'heightMaxMm'],
  ] as const) {
    const result = resolve([{ ...leg, ...values }]);
    assert.ok(!result.ok, JSON.stringify(values));
    assert.equal(result.problems.length, 1, JSON.stringify(result.problems));
    assert.match(result.problems[0]!.path, new RegExp(`legs.*own\\[0\\].*${field}$`));
    assert.equal(result.problems[0]!.message, message);
  }
});

test('only the leg\'s own product has the height fields; the platform leg gives no height', () => {
  const heightFields = (fields: readonly { key: string }[] | undefined) => (fields ?? []).filter(field => /^height/.test(field.key)).map(field => field.key);
  assert.deepEqual(heightFields(LEG_ENTRY.ownVariant?.fields), ['heightMinMm', 'heightMaxMm']);
  for (const entry of HARDWARE.filter(other => other !== LEG_ENTRY)) assert.deepEqual(heightFields(entry.ownVariant?.fields), [], entry.key);
  for (const entry of HARDWARE) for (const variant of entry.variants ?? []) assert.equal(variant.heightMm, undefined, `${entry.key}/${variant.key}`);
});
