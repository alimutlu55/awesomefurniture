import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { PIECE_PRESETS_COLLECTION } from '../../src/domain/furniture/furniture-collections';
import { basePresetOf, piecePreset, PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { ZodError } from 'zod';
import { knownItems, platformKnownItems } from '../../src/domain/catalog/known-items';
import { useInstalledItems } from '../../src/domain/catalog/installed-items';
import { presetStorageStartingSize, presetStorageStartingValues, storageStartingSize } from '../../src/domain/catalog/starting-values';
import { SIZE_KINDS, sizeKindOf } from '../../src/domain/furniture/size-kinds';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { starterDesignFromUrl } from '../../src/domain/project/starter-design';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { changeCollections } from '../helpers/complete-profile';
const platformPort = catalogPort(platformCatalog());

/** B63: a business's own storage preset is a platform preset (`basedOn`) under its own id, name, description, category
 * and starting size. Resolved through the `piece-presets` collection's `ownItem`; every bad value refused by path. */

const joinery = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8')) as {
  collections: Record<string, unknown>;
};
const resolveWith = (own: readonly Record<string, unknown>[], more: Record<string, unknown> = {}, collections: Record<string, unknown> = {}) => {
  // B91: each changed collection complete again (what it no longer allows, declined).
  const profile = changeCollections(structuredClone(joinery) as never, { ...collections, 'piece-presets': { own, ...more } } as never);
  return resolveCatalog(deserializeBusinessProfile(JSON.stringify(profile)), { business: 'joinery', assets: '/businesses/joinery/' });
};
const pathOf = (path: readonly PropertyKey[]) => path.map(part => typeof part === 'number' ? `[${part}]` : `.${String(part)}`).join('').slice(1);
/** What loading the profile refuses (the codec's shape check, or the resolver), each as `path: message`. */
const problemsOf = (resolve: () => ReturnType<typeof resolveWith>): string[] => {
  try {
    const result = resolve();
    return result.ok ? [] : result.problems.map(p => `${p.path}: ${p.message}`);
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    return error.issues.map(issue => `${pathOf(issue.path)}: ${issue.message}`);
  }
};
const OAK = { id: 'oak-chest', name: 'Oak chest', basedOn: 'chest', category: 'chests', widthCm: 100 };

test('own storage presets · an own preset resolves to its base under its own id, name, place and size', () => {
  const result = resolveWith([OAK]);
  assert.ok(result.ok, JSON.stringify(result.ok || result.problems));
  const entry = result.catalog.collections.get('piece-presets').get('b:joinery:oak-chest');
  assert.ok(entry);
  assert.equal(entry.layer, 'own');
  assert.equal(entry.label, 'Oak chest');
  // Its base's layout is drawn at the base's size: an own preset opens with its own layout or none (B74).
  const { layout: _chestLayout, ...chest } = piecePreset('chest')!, oak = entry.item;
  assert.deepEqual(oak, {
    ...chest, id: 'b:joinery:oak-chest', name: 'Oak chest', description: chest.description, category: 'chests',
    basedOn: 'chest', size: { w: 100, h: chest.size.h, d: chest.size.d }, ownSize: { w: 100 },
  });
  assert.equal(basePresetOf(oak), 'chest');
  for (const preset of PIECE_PRESETS) assert.equal(basePresetOf(preset), preset.id, 'a platform preset is its own base');
  assert.deepEqual(result.catalog.collections.get('piece-presets').offered.map(e => e.id), [...PIECE_PRESETS.map(p => p.id), 'b:joinery:oak-chest']);
});

test('own storage presets · a description, and each size axis, are its own when given', () => {
  const result = resolveWith([{ ...OAK, description: 'Solid oak', heightCm: 110, depthCm: 50 }]);
  assert.ok(result.ok, JSON.stringify(result.ok || result.problems));
  const oak = result.catalog.collections.get('piece-presets').get('b:joinery:oak-chest')!.item;
  assert.equal(oak.description, 'Solid oak');
  assert.deepEqual(oak.size, { w: 100, h: 110, d: 50 });
  assert.deepEqual(oak.ownSize, { w: 100, h: 110, d: 50 });
});

test('own storage presets · the base is a fixed list of the platform presets, read from the registry', () => {
  const basedOn = PIECE_PRESETS_COLLECTION.ownItem!.fields.find(field => field.key === 'basedOn')!;
  assert.ok(basedOn.kind === 'choice' && 'options' in basedOn.from);
  assert.deepEqual(basedOn.from.options, PIECE_PRESETS.map(p => ({ value: p.id, label: p.name })));
});

test('own storage presets · a bad base, category or size is refused by path', () => {
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, basedOn: 'wardrobe' }])),
    [`collections.piece-presets.own[0].basedOn: must be one of: ${PIECE_PRESETS.map(p => p.id).join(', ')}`]);
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, category: 'no-such-category' }])),
    ['collections.piece-presets.own[0].category: is not an item of furniture-categories']);
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, widthCm: 700 }])),
    ['collections.piece-presets.own[0].widthCm: must be between 20 and 600']);
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, widthCm: 100.5 }])),
    ['collections.piece-presets.own[0].widthCm: must be a multiple of 1 from 20']);
  // A TV unit may start 50 cm high; a chest no lower than its own kind allows.
  assert.ok(resolveWith([{ ...OAK, basedOn: 'tv-unit', category: 'sideboards', heightCm: 50 }]).ok);
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, heightCm: 50 }])),
    ['collections.piece-presets.own[0].heightCm: must be between 60 and 300 for a Chest of drawers']);
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, name: undefined }])), ['collections.piece-presets.own[0].name: Invalid input: expected string, received undefined']);
});

test('own storage presets · sized through the base\'s kind: its own size wins over the business\'s starting size', () => {
  const result = resolveWith([OAK, { id: 'tall-chest', name: 'Tall chest', basedOn: 'chest', category: 'chests', heightCm: 110 }]);
  assert.ok(result.ok, JSON.stringify(result.ok || result.problems));
  const { catalog } = result, presets = catalog.collections.get('piece-presets');
  const oak = presets.get('b:joinery:oak-chest')!.item, tall = presets.get('b:joinery:tall-chest')!.item;
  // joinery starts a chest 100 cm wide (chestPieceDefaultWidth): the tall chest takes it, and its own height.
  assert.deepEqual(presetStorageStartingSize(oak, catalog.parameters), { w: 100, h: 90, d: 45 });
  assert.deepEqual(presetStorageStartingSize(tall, catalog.parameters), { w: 100, h: 110, d: 45 });
  assert.deepEqual(presetStorageStartingValues(tall, catalog.parameters), { chestPieceDefaultWidth: 1000, chestPieceDefaultHeight: 1100, chestPieceDefaultDepth: 450 });
  const wide = resolveWith([{ ...OAK, widthCm: 110 }]);
  assert.ok(wide.ok);
  assert.equal(presetStorageStartingSize(wide.catalog.collections.get('piece-presets').get('b:joinery:oak-chest')!.item, wide.catalog.parameters).w, 110);
  // Through the installed catalog's known items: the lookups, the size kind and the stamp's starting values.
  useInstalledItems(knownItems(catalog));
  try {
    assert.equal(piecePreset('b:joinery:tall-chest'), tall);
    assert.equal(sizeKindOf({ piecePreset: 'b:joinery:tall-chest' })?.key, 'chestPiece');
    assert.deepEqual(storageStartingSize('b:joinery:tall-chest', catalog.parameters), { w: 100, h: 110, d: 45 });
    assert.equal(sizeKindOf({ piecePreset: 'b:joinery:no-such-piece' }), undefined);
  } finally {
    useInstalledItems(platformKnownItems());
  }
  assert.equal(piecePreset('b:joinery:tall-chest'), undefined, 'the platform knows no own preset');
  assert.equal(SIZE_KINDS.filter(kind => kind.preset).length, PIECE_PRESETS.length, 'an own preset has no kind of its own');
});

test('own storage presets · a starting size outside the base kind\'s business limits is refused', () => {
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, widthCm: 400 }])), [
    'collections.piece-presets: offers Oak chest at 400 cm wide, outside Chest of drawers widths 20–120 cm (parameters.chestPieceMaxWidth): leave it out or widen the limit',
  ]);
  // Retired, it is not offered and not checked.
  assert.ok(resolveWith([{ ...OAK, widthCm: 400 }], { retired: ['b:joinery:oak-chest'] }).ok);
});

test('own storage presets · the offer lists them after the platform\'s, under their category, and links may ask for them', () => {
  const result = resolveWith([OAK]);
  assert.ok(result.ok);
  const offer = furnitureOffer(catalogPort(result.catalog));
  assert.deepEqual(offer.storagePresets.map(p => p.id), [...PIECE_PRESETS.map(p => p.id), 'b:joinery:oak-chest']);
  assert.ok(offer.offersPreset('b:joinery:oak-chest'));
  assert.ok(offer.tiles.some(tile => tile.id === 'chests'));
  const link = new URL('https://example.test/editor/?starter=piece&preset=b:joinery:oak-chest');
  assert.deepEqual(starterDesignFromUrl(link, offer), { kind: 'piece', preset: 'b:joinery:oak-chest' });
  assert.equal(starterDesignFromUrl(link, furnitureOffer(platformPort)), null, 'refused on the platform');
  // Retired: still known, no longer offered.
  const retired = resolveWith([OAK], { retired: ['b:joinery:oak-chest'] });
  assert.ok(retired.ok);
  assert.equal(furnitureOffer(catalogPort(retired.catalog)).offersPreset('b:joinery:oak-chest'), false);
  assert.ok(retired.catalog.collections.get('piece-presets').isKnown('b:joinery:oak-chest'));
});

test('own storage presets · one filed under a category the business does not offer is refused', () => {
  const categories = platformPort.offered('furniture-categories').map(entry => entry.id).filter(id => id !== 'shoe-cabinets');
  const narrowed = { 'furniture-categories': { allow: categories, labels: { 'shoe-cabinets': 'Meubles à chaussures' } } };
  assert.ok(resolveWith([OAK], {}, narrowed).ok, 'a platform preset filed there is no problem');
  assert.deepEqual(problemsOf(() => resolveWith([{ ...OAK, category: 'shoe-cabinets' }], {}, narrowed)), [
    'collections.piece-presets: Oak chest is filed under Meubles à chaussures, which is not offered: offer it or choose another',
  ]);
});
