import assert from 'node:assert/strict';
import test from 'node:test';
import { collectionRegistry, defineCollection } from '../../src/domain/catalog/collection-registry';
import { defineParameter, parameterRegistry } from '../../src/domain/construction/parameter-registry';
import { parameter } from '../../src/domain/construction/parameters';

const sampleCollection = {
  key: 'surfaces', label: 'Surfaces',
  items: () => [{ id: 'plain' }], idOf: (item: { id: string }) => item.id, labelOf: (item: { id: string }) => item.id,
};
const sampleSlot = { key: 'sides', label: 'Sides', kinds: () => true, platformDefault: () => 'plain' };
const sampleParameter = parameter('plinthHeight');

test('former keys cannot claim current keys or other former keys', () => {
  for (const formerKeys of [['first'], ['second'], ['shared']] as const) {
    assert.throws(() => parameterRegistry([
      defineParameter({ ...sampleParameter, key: 'first', formerKeys: ['shared'] }),
      defineParameter({ ...sampleParameter, key: 'second', formerKeys }),
    ]), /Parameters: former key.*already reserved/);

    assert.throws(() => collectionRegistry([
      defineCollection({ ...sampleCollection, key: 'first', formerKeys: ['shared'] }),
      defineCollection({ ...sampleCollection, key: 'second', formerKeys }),
    ]), /Collections: former key.*already reserved/);

    assert.throws(() => defineCollection({
      ...sampleCollection, slots: [
        { ...sampleSlot, key: 'first', formerKeys: ['shared'] },
        { ...sampleSlot, key: 'second', formerKeys },
      ],
    }), /Collection surfaces slots: former key.*already reserved/);
  }
});
