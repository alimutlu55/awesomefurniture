import test from 'node:test';
import assert from 'node:assert/strict';
import { FURNITURE_CATEGORIES, ROOMS, categoryAncestors, categoryPath, furnitureCategory, tileCategories, tileOf } from '../../src/design/domain/furniture/furniture-taxonomy';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { kitchenPresetCategory } from '../../src/furniture/domain/kitchen/kitchen-module';

/** Every kind of thing Add furniture offers, with the category it is filed under. */
const items = [...FURNITURE.map(m => ({ what: 'module ' + m.key, category: m.category as string })),
  ...PIECE_PRESETS.map(p => ({ what: 'preset ' + p.id, category: p.category as string })),
  ...KITCHEN_PRESETS.map(p => ({ what: 'kitchen preset ' + p.key, category: kitchenPresetCategory(p) }))];

test('the taxonomy is one tree: unique ids and names, every parent exists, one root', () => {
  const ids = FURNITURE_CATEGORIES.map(c => c.id), labels = FURNITURE_CATEGORIES.map(c => c.label);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  assert.equal(new Set(labels).size, labels.length, 'unique names');
  assert.deepEqual(FURNITURE_CATEGORIES.filter(c => c.parent === null).map(c => c.id), ['furniture']);
  for (const c of FURNITURE_CATEGORIES) if (c.parent) assert.ok(furnitureCategory(c.parent), `${c.id}: parent ${c.parent}`);
  for (const c of FURNITURE_CATEGORIES) assert.ok(categoryPath(c.id).length < 5, `${c.id}: at most five levels`);
  const roomKeys = ROOMS.map(r => r.key) as string[];
  for (const c of FURNITURE_CATEGORIES) for (const r of c.rooms) assert.ok(roomKeys.includes(r), `${c.id}: room ${r}`);
});

test('every item is filed in a tile or a group of one, and every tile has items', () => {
  const tiles = tileCategories().map(c => c.id);
  for (const item of items) assert.ok(tiles.includes(tileOf(item.category)), `${item.what} → ${item.category}`);
  for (const tile of tiles) assert.ok(items.some(i => tileOf(i.category) === tile), `${tile} has nothing in it`);
  assert.deepEqual([tileOf('kitchen-wall'), tileOf('kitchen'), tileOf('chests')], ['kitchen', 'kitchen', 'chests']);
});

test('no tile stands in another: under one there are only groups', () => {
  for (const { id } of tileCategories()) assert.ok(!categoryAncestors(id).some(over => tileCategories().some(tile => tile.id === over)), id);
});

test('a category knows where it sits', () => {
  assert.deepEqual(categoryPath('sideboards'), ['Furniture', 'Cabinets and storage']);
  assert.deepEqual(categoryPath('furniture'), []);
});
