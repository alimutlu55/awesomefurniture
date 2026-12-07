import assert from 'node:assert/strict';
import test from 'node:test';
import { defineCollection } from '../../src/domain/catalog/collection-registry';
import { resolveCollection } from '../../src/domain/catalog/resolve-collection';
import { FURNITURE, type FurnitureModule } from '../../src/domain/furniture/furniture';

const thirdKind: FurnitureModule = {
  ...FURNITURE[0]!,
  key: 'test-kind' as FurnitureModule['key'],
  newDesign: () => ({ ...FURNITURE[0]!.newDesign(), w: 97 }),
};

const thirdKindCollection = defineCollection({
  key: 'test-width', label: 'Width',
  items: () => [{ id: '97' }],
  idOf: item => item.id,
  labelOf: item => item.id,
  slots: [{
    key: 'piece', label: 'Piece', kinds: kind => kind === thirdKind.key,
    platformDefault: design => String(design.w),
  }],
});

test('resolveCollection reads the defaults of a supplied furniture kind', () => {
  const resolved = resolveCollection(thirdKindCollection, {}, { business: 'biz', kinds: [...FURNITURE, thirdKind] });
  assert.ok(resolved.ok);
  assert.equal(resolved.collection.defaultFor('piece', thirdKind.key), '97');
});
