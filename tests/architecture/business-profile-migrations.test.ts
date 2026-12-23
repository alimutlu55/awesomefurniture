import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ZodError } from 'zod';
import { collectionRegistry, defineCollection } from '../../src/catalogue/domain/collection-registry';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { defineParameter, parameterRegistry } from '../../src/furniture/domain/construction/parameter-registry';
import { parameter } from '../../src/furniture/domain/construction/parameters';
import {
  businessProfileSchema, deserializeBusinessProfile, parseBusinessProfile, serializeBusinessProfile,
} from '../../src/setup/infrastructure/serialization/business-profile-codec';
import {
  CURRENT_PROFILE_VERSION, migrateBusinessProfile, PROFILE_MIGRATIONS, type ProfileMigration,
} from '../../src/setup/infrastructure/serialization/business-profile-migrations';
import { completeProfile } from '../helpers/complete-profile';

const sampleCollection = {
  key: 'surfaces', label: 'Surfaces',
  items: () => [{ id: 'plain' }], idOf: (item: { id: string }) => item.id, labelOf: (item: { id: string }) => item.id,
};
const sampleSlot = { key: 'sides', label: 'Sides', kinds: () => true, platformDefault: () => 'plain', assign: (design: import('../../src/design/domain/wardrobe/editor-design').EditorDesign) => design };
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

test('all current fixtures migrate unchanged and round-trip byte for byte', () => {
  assert.equal(CURRENT_PROFILE_VERSION, 1);
  assert.deepEqual(PROFILE_MIGRATIONS, []);
  for (const fixture of ['joinery', 'kitchen-studio', 'minimal']) {
    const json = readFileSync(new URL(`../fixtures/businesses/${fixture}.json`, import.meta.url), 'utf8');
    const raw: unknown = JSON.parse(json);
    const migrated = migrateBusinessProfile(raw);
    assert.ok(migrated.ok);
    assert.strictEqual(migrated.value, raw);
    assert.equal(serializeBusinessProfile(deserializeBusinessProfile(json)), json);
  }
});

test('unknown and missing profile versions are refused at schemaVersion', () => {
  for (const raw of [{ schemaVersion: 0 }, { schemaVersion: 2 }, { schemaVersion: '1' }, { schemaVersion: 1.5 }, {}, null]) {
    const expected = [{ path: 'schemaVersion', message: 'unknown profile version' }];
    assert.deepEqual(migrateBusinessProfile(raw), { ok: false, problems: expected });
    for (const run of [() => parseBusinessProfile(raw), () => deserializeBusinessProfile(JSON.stringify(raw))]) {
      assert.throws(run, { issues: [{ code: 'custom', path: ['schemaVersion'], message: 'unknown profile version' }] });
    }
  }
});

test('structural migrations run in order on a private copy and require every step', () => {
  const raw = { schemaVersion: 1, studio: { name: 'Before' } };
  const toTwo: ProfileMigration = {
    from: 1,
    migrate(value) {
      (value['studio'] as { name: string }).name = 'After';
      return { ...value, schemaVersion: 2 };
    },
  };
  const toThree: ProfileMigration = {
    from: 2,
    migrate: value => ({ ...value, schemaVersion: 3, previousVersion: value['schemaVersion'] }),
  };
  assert.deepEqual(migrateBusinessProfile(raw, { current: 2, migrations: [toTwo] }), {
    ok: true, value: { schemaVersion: 2, studio: { name: 'After' } },
  });
  assert.deepEqual(migrateBusinessProfile(raw, { current: 3, migrations: [toThree, toTwo] }), {
    ok: true, value: { schemaVersion: 3, previousVersion: 2, studio: { name: 'After' } },
  });
  assert.deepEqual(raw, { schemaVersion: 1, studio: { name: 'Before' } });
  assert.throws(() => migrateBusinessProfile(raw, { current: 3, migrations: [toTwo] }), /Missing.*version 2/);
  assert.throws(() => migrateBusinessProfile(raw, {
    current: 2, migrations: [{ from: 1, migrate: value => value }],
  }), /must produce version 2/);
});

const renamedParameter = defineParameter({ ...sampleParameter, formerKeys: ['baseHeight'] });
const renamedCollection = defineCollection({
  ...sampleCollection, formerKeys: ['boards'], slots: [{ ...sampleSlot, formerKeys: ['edges'] }],
});
const registries = {
  parameters: parameterRegistry([renamedParameter]).PARAMETERS,
  collections: collectionRegistry([renamedCollection]).COLLECTIONS,
};

test('former parameter, collection and slot keys migrate to the same catalog as current keys', () => {
  const parameterChoice = Object.freeze({ min: 10, max: sampleParameter.platform.max, defaults: Object.freeze({ wardrobe: 12, kitchen: 12 }) });
  const slotChoice = Object.freeze({ wardrobe: 'plain', kitchen: 'plain' });
  // B91: complete under this test's registries, the same profile under its former and its current keys.
  const { schemaVersion: _version, parameters: _parameters, collections: _collections, ...sections } = completeProfile({}, registries);
  const offer = { allow: ['plain'], declined: [] };
  const old = Object.freeze({
    schemaVersion: 1,
    parameters: Object.freeze({ baseHeight: parameterChoice }),
    collections: Object.freeze({ boards: Object.freeze({ ...offer, defaults: Object.freeze({ edges: slotChoice }) }) }),
    ...sections,
  });
  const current = {
    schemaVersion: 1,
    parameters: { plinthHeight: parameterChoice },
    collections: { surfaces: { ...offer, defaults: { sides: slotChoice } } },
    ...sections,
  };
  const saved = JSON.stringify(old);
  const migrated = migrateBusinessProfile(old, { registries });
  assert.ok(migrated.ok);
  assert.deepEqual(migrated.value, current);
  assert.equal(JSON.stringify(old), saved);

  const schema = businessProfileSchema(registries);
  const migratedProfile = schema.parse(migrated.value);
  const currentProfile = schema.parse(current);
  assert.deepEqual(migratedProfile, currentProfile);
  const migratedCatalog = resolveCatalog(migratedProfile, { business: 'biz', registries });
  const currentCatalog = resolveCatalog(currentProfile, { business: 'biz', registries });
  assert.ok(migratedCatalog.ok && currentCatalog.ok);
  for (const { catalog } of [migratedCatalog, currentCatalog]) {
    const plinth = catalog.parameters.get('plinthHeight');
    assert.deepEqual(plinth.limit, { kind: 'range', min: 10, max: sampleParameter.platform.max, step: sampleParameter.platform.step });
    assert.equal(plinth.defaultFor('kitchen'), 12);
    const surfaces = catalog.collections.get('surfaces');
    assert.equal(surfaces.defaultFor('sides', 'kitchen'), 'plain');
    assert.deepEqual(surfaces.offered.map(entry => entry.id), ['plain']);
  }
});

test('former keys colliding with current keys report the full former paths', () => {
  assert.deepEqual(migrateBusinessProfile({
    schemaVersion: 1,
    parameters: { baseHeight: {}, plinthHeight: {} },
    collections: { boards: {}, surfaces: { defaults: { edges: {}, sides: {} } } },
  }, { registries }), {
    ok: false,
    problems: [
      { path: 'parameters.baseHeight', message: 'renamed to plinthHeight; keep one' },
      { path: 'collections.boards', message: 'renamed to surfaces; keep one' },
      { path: 'collections.surfaces.defaults.edges', message: 'renamed to sides; keep one' },
    ],
    value: { schemaVersion: 1, parameters: { plinthHeight: {} }, collections: { surfaces: { defaults: { sides: {} } } } },
  });
});

test('the codec reports rename conflicts and other errors together', () => {
  const raw = {
    schemaVersion: 1,
    studio: { name: '<Workshop>', accent: null, lengthUnit: 'cm', startingRoom: null },
    parameters: { baseHeight: { max: 16 }, plinthHeight: { max: 31 } },
    collections: { surfaces: { defaults: { edges: {}, sides: { kitchen: 12 } }, invented: true } },
  };
  assert.throws(() => parseBusinessProfile(raw, registries), (error: unknown) => {
    assert.ok(error instanceof ZodError);
    assert.deepEqual(error.issues.map(({ path }) => path), [
      ['parameters', 'baseHeight'],
      ['collections', 'surfaces', 'defaults', 'edges'],
      ['studio', 'name'],
      ['parameters', 'plinthHeight', 'max'],
      ['collections', 'surfaces', 'defaults', 'sides', 'kitchen'],
      ['collections', 'surfaces', 'invented'],
    ]);
    return true;
  });
  assert.deepEqual(raw.parameters.baseHeight, { max: 16 });
  assert.deepEqual(raw.collections.surfaces.defaults.edges, {});
});

test('the codec refuses a rename conflict even when the current value passes validation', () => {
  assert.throws(() => parseBusinessProfile({
    schemaVersion: 1, parameters: { baseHeight: { max: 16 }, plinthHeight: { max: 18 } },
  }, registries), { issues: [{ code: 'custom', path: ['parameters', 'baseHeight'], message: 'renamed to plinthHeight; keep one' }] });
});
