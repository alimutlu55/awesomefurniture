import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COLLECTIONS } from '../../src/domain/catalog/collections';
import { defineCollection, type AnyCollection } from '../../src/domain/catalog/collection-registry';
import { knownItems, platformKnownItems } from '../../src/domain/catalog/known-items';
import { platformCatalog, PUBLIC_BUSINESS } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { decorCatalog } from '../../src/domain/materials/decor-catalog';
import type { BoardDecorSKU } from '../../src/domain/materials/decor-types';
import { MATERIALS } from '../../src/domain/materials/material-collections';

function materialsWithOwnItem(): AnyCollection {
  const base = decorCatalog[0]!;
  return defineCollection<BoardDecorSKU, 'materials'>({
    key: MATERIALS.key,
    label: MATERIALS.label,
    items: MATERIALS.items,
    idOf: MATERIALS.idOf,
    labelOf: MATERIALS.labelOf,
    ...(MATERIALS.pictureOf ? { pictureOf: MATERIALS.pictureOf } : {}),
    slots: MATERIALS.slots,
    ownItem: {
      fields: [
        { kind: 'text', key: 'name', label: 'Name', maxLength: 60 },
        { kind: 'colour', key: 'colour', label: 'Colour' },
      ],
      build: (values, id) => ({
        ...base,
        id,
        code: String(values['name']),
        name: String(values['name']),
        allowedZones: ['carcass', 'fronts'],
        pbr: { ...base.pbr, albedo: String(values['colour']) },
      }),
    },
  });
}

function collectionsWithOwnMaterials(): readonly AnyCollection[] {
  return COLLECTIONS.map(c => c.key === 'materials' ? materialsWithOwnItem() : c);
}

test('knownItems · platformKnownItems is memoized and exposes every platform item', () => {
  const first = platformKnownItems();
  const second = platformKnownItems();
  assert.strictEqual(first, second);
  assert.strictEqual(first, knownItems(platformCatalog()));
  assert.equal(first.business, PUBLIC_BUSINESS);
  assert.ok(Object.isFrozen(first));
  for (const col of COLLECTIONS as readonly AnyCollection[]) {
    for (const item of col.items()) {
      const id = col.idOf(item);
      assert.equal(first.has(col.key, id), true, `${col.key}:${id} is known`);
      assert.equal(first.get(col.key, id)?.item, item, `${col.key}:${id} returns registry item`);
    }
    assert.equal(first.has(col.key, '__nonexistent__'), false);
    assert.equal(first.get(col.key, '__nonexistent__'), undefined);
  }
});

test('knownItems · includes own and retired items from a resolved catalog', () => {
  const retiredId = decorCatalog[decorCatalog.length - 1]!.id;
  const resolved = resolveCatalog({
    schemaVersion: 1,
    collections: {
      materials: {
        own: [{ id: 'oak', name: 'Joinery Oak', colour: '#8b6f4e' }],
        retired: [retiredId],
      },
    },
  }, { business: 'joinery', registries: { collections: collectionsWithOwnMaterials() } });
  assert.ok(resolved.ok, !resolved.ok ? JSON.stringify(resolved.problems) : '');
  const known = knownItems(resolved.catalog);
  assert.strictEqual(known, knownItems(resolved.catalog), 'memoized per catalog');
  assert.equal(known.business, 'joinery');
  assert.equal(known.has('materials', 'b:joinery:oak'), true);
  assert.equal(known.get('materials', 'b:joinery:oak')?.item.name, 'Joinery Oak');
  assert.equal(known.has('materials', retiredId), true, 'retired items remain known');
  assert.equal(resolved.catalog.collections.get('materials').isOffered(retiredId), false, 'retired items are not offered');
  assert.equal(platformKnownItems().has('materials', 'b:joinery:oak'), false);
});
