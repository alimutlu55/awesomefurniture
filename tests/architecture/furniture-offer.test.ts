import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalogPort, defaultCatalogPort } from '../../src/domain/catalog/catalog-port';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { FURNITURE, furnitureKind } from '../../src/domain/furniture/furniture';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { FURNITURE_CATEGORIES, ROOMS, categoryPath, leafCategories } from '../../src/domain/furniture/furniture-taxonomy';
import { PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { SHAPE_TEMPLATES } from '../../src/domain/wardrobe/shape/shape-templates';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** What Add furniture, the starter links and the first piece of a session offer (B24, furniture-offer.ts). */

const offerOf = (profile: object, business = 'fixture') => {
  const result = resolveCatalog({ schemaVersion: 1, ...profile } as never, { business });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return furnitureOffer(catalogPort(result.catalog));
};
const fixture = (business: string) => {
  const json = readFileSync(new URL(`../fixtures/businesses/${business}.json`, import.meta.url), 'utf8');
  const result = resolveCatalog(deserializeBusinessProfile(json), { business, assets: `/businesses/${business}/` });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return furnitureOffer(catalogPort(result.catalog));
};
const ids = (entries: readonly { id: string }[]) => entries.map(entry => entry.id);
const labels = (entries: readonly { label: string }[]) => entries.map(entry => entry.label);
/** Every card Add furniture can draw, with the kind it makes and the category it is filed under. */
const cards = [
  ...FURNITURE.map(module => ({ what: `module ${module.key}`, kind: module.key as string, category: module.category as string })),
  ...PIECE_PRESETS.map(preset => ({ what: `preset ${preset.id}`, kind: furnitureKind(createPresetDesign(preset.id)) as string, category: preset.category as string })),
];

test('the platform offers today\'s lists: every kind, category, room and shape, with today\'s names', () => {
  const offer = furnitureOffer(defaultCatalogPort());
  assert.deepEqual(offer.kinds.map(entry => entry.item), FURNITURE);
  assert.deepEqual(offer.categories.map(entry => entry.item), FURNITURE_CATEGORIES);
  assert.deepEqual(labels(offer.categories), FURNITURE_CATEGORIES.map(c => c.label));
  assert.deepEqual(offer.rooms.map(entry => entry.item), ROOMS);
  assert.deepEqual(labels(offer.rooms), ROOMS.map(r => r.label));
  assert.deepEqual(offer.shapes.map(entry => entry.item), SHAPE_TEMPLATES);
  assert.deepEqual(labels(offer.shapes), SHAPE_TEMPLATES.map(t => t.name));
  // Today's tiles: every leaf category, since each holds something.
  assert.deepEqual(offer.tiles.map(entry => entry.item), leafCategories());
  assert.equal(offer.firstKind, 'wardrobe');
  for (const c of FURNITURE_CATEGORIES) assert.deepEqual(offer.categoryPath(c.id), categoryPath(c.id), c.id);
  for (const c of FURNITURE_CATEGORIES) assert.equal(offer.categoryLabel(c.id), c.label);
  for (const room of ROOMS) assert.deepEqual(offer.tilesIn(room.key).map(entry => entry.item), leafCategories().filter(c => (c.rooms as readonly string[]).includes(room.key)), room.key);
  for (const preset of PIECE_PRESETS) assert.ok(offer.offersPreset(preset.id), preset.id);
  assert.ok(!offer.offersPreset('no-such-preset'));
  assert.ok(!offer.offersShape('room'), 'room is the code\'s own shape, never offered as a template');
});

test('kitchen-studio: kitchens only, one tile, the four rooms, a base unit first', () => {
  const offer = fixture('kitchen-studio');
  assert.deepEqual(ids(offer.kinds), ['kitchen']);
  assert.deepEqual(ids(offer.tiles), ['kitchen']);
  assert.deepEqual(labels(offer.tiles), ['Kitchen cabinets']);
  assert.deepEqual(ids(offer.rooms), ['bedroom', 'living', 'hallway', 'kitchen']);
  for (const room of ['bedroom', 'living', 'hallway']) assert.deepEqual(ids(offer.tilesIn(room)), [], room);
  assert.deepEqual(ids(offer.tilesIn('kitchen')), ['kitchen']);
  assert.equal(offer.firstKind, 'kitchen');
  assert.ok(!offer.offersKind('wardrobe'));
  for (const preset of PIECE_PRESETS) assert.ok(!offer.offersPreset(preset.id), `${preset.id} is a piece of the wardrobe module`);
});

test('minimal: wardrobes and storage pieces, no kitchen', () => {
  const offer = fixture('minimal');
  assert.deepEqual(ids(offer.kinds), ['wardrobe']);
  assert.deepEqual(labels(offer.tiles), ['Wardrobes', 'Chests of drawers', 'Sideboards and TV units', 'Shoe cabinets']);
  assert.equal(offer.firstKind, 'wardrobe');
  assert.ok(!offer.offersKind('kitchen'));
});

test('joinery: every kind, category and room', () => {
  const offer = fixture('joinery');
  assert.deepEqual(ids(offer.kinds), ['wardrobe', 'kitchen']);
  assert.deepEqual(ids(offer.tiles), leafCategories().map(c => c.id));
});

test('every tile a fixture offers holds at least one card of an offered kind', () => {
  for (const business of ['joinery', 'kitchen-studio', 'minimal']) {
    const offer = fixture(business);
    for (const tile of offer.tiles) {
      assert.ok(cards.some(card => card.category === tile.id && offer.offersKind(card.kind)), `${business}: ${tile.id} holds nothing`);
    }
    // And no category that holds a card of an offered kind is missing a tile, where the category is offered.
    for (const card of cards.filter(card => offer.offersKind(card.kind))) {
      if (offer.categories.some(c => c.id === card.category)) assert.ok(offer.tiles.some(t => t.id === card.category), `${business}: ${card.what}`);
    }
  }
});

test('a business\'s names: tiles, rooms, shapes and the path use them; unoffered parents keep the registry\'s', () => {
  const offer = offerOf({ collections: {
    'furniture-categories': { allow: ['wardrobe', 'kitchen'], labels: { wardrobe: 'Armoires', furniture: 'Mobilier' } },
    rooms: { labels: { bedroom: 'Chambre' } },
    'wardrobe-shapes': { allow: ['regular', 'sloped'], labels: { sloped: 'Mansardé' } },
  } });
  assert.deepEqual(labels(offer.tiles), ['Armoires', 'Kitchen cabinets']);
  assert.equal(offer.categoryLabel('wardrobe'), 'Armoires');
  assert.deepEqual(offer.categoryPath('wardrobe'), ['Furniture', 'Cabinets and storage'],
    'a parent the business does not offer still names the path; the port carries offered items only');
  assert.equal(labels(offer.rooms)[0], 'Chambre');
  assert.deepEqual(labels(offer.shapes), ['Regular', 'Mansardé']);
  assert.ok(offer.offersShape('sloped') && !offer.offersShape('attic'));
  const named = offerOf({ collections: { 'furniture-categories': { labels: { furniture: 'Mobilier', 'cabinets-storage': 'Rangements' } } } });
  assert.deepEqual(named.categoryPath('chests'), ['Mobilier', 'Rangements']);
});

test('the room filter: offered rooms only; a tile shows under each room it is filed in, and every tile under all', () => {
  const offer = offerOf({ collections: { rooms: { allow: ['bedroom', 'kitchen'] } } });
  assert.deepEqual(ids(offer.rooms), ['bedroom', 'kitchen']);
  assert.deepEqual(ids(offer.tilesIn('bedroom')), ['wardrobe', 'chests']);
  assert.deepEqual(ids(offer.tilesIn('kitchen')), ['kitchen']);
  // Sideboards are filed only in the living room, which is not offered: they show under All rooms alone.
  assert.ok(ids(offer.tilesIn('all')).includes('sideboards'));
  assert.ok(!offer.rooms.some(room => room.id === 'living'));
});

test('a category that is not offered is no tile, even when it holds an offered kind', () => {
  const offer = offerOf({ collections: { 'furniture-categories': { retired: ['chests'] } } });
  assert.ok(!ids(offer.tiles).includes('chests'));
  assert.ok(offer.offersPreset(PIECE_PRESETS.find(p => p.category === 'chests')!.id), 'its preset\'s kind is still offered');
});
