import assert from 'node:assert/strict';
import test from 'node:test';
import { withBacking } from '../../src/catalogue/domain/make/backing-stock';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { decorCatalog } from '../../src/catalogue/domain/materials/decor-catalog';
import type { BoardDecorSKU } from '../../src/catalogue/domain/materials/decor-types';

/** B72: the backing and the drawers' bottom stock are saved together. */
const sku = (id: string) => decorCatalog.find(item => item.id === id)!;
const BACKING_6 = sku('egger-f416-st10-backing-6');
const stock = (from: BoardDecorSKU, id: string, thicknessMm: number): BoardDecorSKU => ({ ...from, id, thicknessMm });

test('withBacking · a 6 mm backing is its own bottom stock', () => {
  const m = withBacking(defaultMaterials(), BACKING_6, decorCatalog);
  assert.equal(m.backingDecorId, BACKING_6.id);
  assert.equal(m.drawerBottomDecorId, BACKING_6.id);
});

test('withBacking · a thicker backing saves its family’s 6 mm stock as the bottom', () => {
  const eight = stock(BACKING_6, 'f416-backing-8', 8);
  const m = withBacking(defaultMaterials(), eight, [...decorCatalog, eight]);
  assert.equal(m.backingDecorId, eight.id);
  assert.equal(m.drawerBottomDecorId, BACKING_6.id);
});

test('withBacking · the first 6 mm stock among the items the writer chooses from', () => {
  const eight = stock(BACKING_6, 'f416-backing-8', 8), other6 = stock(BACKING_6, 'f416-backing-6-b', 6);
  assert.equal(withBacking(defaultMaterials(), eight, [other6, BACKING_6, eight]).drawerBottomDecorId, other6.id);
  assert.equal(withBacking(defaultMaterials(), eight, [eight, other6]).drawerBottomDecorId, other6.id,
    'only the items given: a stock the writer does not offer is never saved');
});

test('withBacking · no 6 mm stock in the family: the bottom is the backing itself, replacing a stale one', () => {
  const eight = stock(BACKING_6, 'f416-backing-8', 8);
  const before = { ...defaultMaterials(), drawerBottomDecorId: 'egger-h1318-st10-backing-6' };
  const m = withBacking(before, eight, [eight]);
  assert.equal(m.backingDecorId, eight.id);
  assert.equal(m.drawerBottomDecorId, eight.id, 'what the read-time pick falls back to');
});

test('withBacking · leaves every other material as it was', () => {
  const before = { ...defaultMaterials(), drawerDecorId: 'egger-f416-st10', shelfDecorId: 'x' };
  const { backingDecorId: _b, drawerBottomDecorId: _d, ...rest } = withBacking(before, BACKING_6, decorCatalog);
  assert.deepEqual(rest, before);
});
