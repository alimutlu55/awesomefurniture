import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { PIECE_PRESETS_COLLECTION } from '../../src/domain/furniture/furniture-collections';
import { basePresetOf, piecePreset, PIECE_PRESETS } from '../../src/domain/furniture/piece-presets';
import { ZodError } from 'zod';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

/** B63: a business's own storage preset is a platform preset (`basedOn`) under its own id, name, description, category
 * and starting size. Resolved through the `piece-presets` collection's `ownItem`; every bad value refused by path. */

const joinery = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8')) as {
  collections: Record<string, unknown>;
};
const resolveWith = (own: readonly Record<string, unknown>[], more: Record<string, unknown> = {}) => {
  const profile = structuredClone(joinery);
  profile.collections['piece-presets'] = { own, ...more };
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
  const chest = piecePreset('chest')!, oak = entry.item;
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
    ['collections.piece-presets.own[0].basedOn: must be one of: chest, sideboard, tv-unit, shoe-cabinet']);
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
