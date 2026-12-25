// What Add furniture shows: everything the business offers, filed in the category tree with its groups, at any depth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { furnitureCatalog, type CatalogPage } from '../../src/furniture/domain/catalog-pieces';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import type { StudioContext } from '../../src/catalogue/domain/studio-context';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';

const catalogOf = (studioCtx: StudioContext) => furnitureCatalog(studioCtx, furnitureOffer(studioCtx));
const catalog = catalogOf(PLATFORM_STUDIO), pageOf = (id: string, { pages } = catalog) => pages.find(page => page.id === id)!;
const said = ({ label, pieces, groups }: CatalogPage): string => `${label} ${pieces.length}` + (groups.length ? ` (${groups.map(said).join(', ')})` : '');
const entry = (id: string, label: string, item: object) => ({ id, label, layer: 'platform', item: { id, label, ...item } });
/** The platform with other categories: `change` gets its own. */
const withCategories = (change: (own: { id: string; item: object }[]) => object[]): StudioContext => {
  const changed = (of: 'offered' | 'all') => (key: string) => key === 'furniture-categories' ? change([...PLATFORM_STUDIO[of]('furniture-categories')]) : PLATFORM_STUDIO[of](key as never);
  return { ...PLATFORM_STUDIO, offered: changed('offered'), all: changed('all') } as unknown as StudioContext;
};

test('every category that has pieces to show, with how many, and the groups of the kitchen', () => {
  assert.deepEqual(catalog.pages.map(said), ['Wardrobes 8', 'Chests of drawers 2', 'Sideboards and TV units 3', 'Shoe cabinets 2',
    'Kitchen cabinets 25 (Base cabinets 10, Wall cabinets 5, Tall cabinets 5, Strips and panels 2, Empty carcasses 3)', 'Laundry 8', 'Dressings 5']);
});

test('the rooms to filter by are those a category is made for, the one with the most pieces first', () => {
  assert.deepEqual(catalog.rooms.map(room => room.label), ['Kitchen', 'Bedroom', 'Living room', 'Hallway', 'Laundry', 'Dressing room']);
});

test('a category is shown by the piece that says most about it', () => {
  assert.deepEqual(catalog.pages.map(page => page.face.key), ['shape-regular', 'piece-chest', 'piece-sideboard', 'piece-shoe-cabinet', 'kitchen-drawers', 'kitchen-laundry-tower', 'piece-dressing-double']);
});

test('every piece has a name, a key of its own, and the size a new one is made at', () => {
  const pieces = catalog.pages.flatMap(page => page.pieces);
  assert.equal(new Set(pieces.map(piece => piece.key)).size, pieces.length);
  for (const { key, name, size, start } of pieces) assert.ok(name && ('shape' in start || Object.values(size!).every(cm => cm > 0)), key);
  assert.deepEqual(pieces.find(piece => piece.key === 'kitchen-lift')?.size, { w: 80, h: 40, d: 35 });
  // No two cards of one page read the same.
  for (const page of catalog.pages) assert.equal(new Set(page.pieces.map(piece => piece.name)).size, page.pieces.length, page.label);
});

test('a group in a group needs one entry in the tree: its pieces count in every page over it', () => {
  const deeper = catalogOf(withCategories(own => own.flatMap(category => category.id !== 'kitchen-tall' ? [category]
    : [category, entry('kitchen-larders', 'Larders', { parent: 'kitchen-tall', rooms: [] })])));
  assert.equal(said(pageOf('kitchen', deeper)), said(pageOf('kitchen')), 'an empty group is not shown');
  // The tall cabinets a level further down.
  const nested = catalogOf(withCategories(own => own.map(category => category.id !== 'kitchen-tall' ? category : entry('kitchen-tall', 'Tall cabinets', { parent: 'kitchen-high', rooms: [] }))
    .concat(entry('kitchen-high', 'High cabinets', { parent: 'kitchen', rooms: [] }))));
  assert.match(said(pageOf('kitchen', nested)), /High cabinets 5 \(Tall cabinets 5\)/);
  assert.equal(pageOf('kitchen', nested).pieces.length, 25);
});

test('a category that is not offered: a group\'s pieces go to the one over it, a tile\'s are not shown', () => {
  const without = (...ids: string[]): StudioContext => ({ ...PLATFORM_STUDIO, offered: (key: string) => {
    const offered = PLATFORM_STUDIO.offered(key as 'rooms') as readonly { id: string }[];
    return key === 'furniture-categories' ? offered.filter(category => !ids.includes(category.id)) : offered;
  } }) as unknown as StudioContext;
  const kitchen = pageOf('kitchen', catalogOf(without('kitchen-wall')));
  assert.deepEqual([kitchen.pieces.length, kitchen.groups.length], [25, 4]);
  assert.ok(!catalogOf(without('chests')).pages.some(page => page.pieces.some(piece => piece.key === 'piece-chest')));
});

test('every piece of the platform has its photo', () => {
  const photos = readdirSync('public/assets/furniture');
  for (const { key, photo } of catalog.pages.flatMap(page => page.pieces)) assert.ok(photos.includes(photo + '.webp'), key);
});
