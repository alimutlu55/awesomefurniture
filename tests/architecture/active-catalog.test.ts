import assert from 'node:assert/strict';
import test from 'node:test';
import { activeCatalog, installCatalog, installedCatalogSource } from '../../src/domain/catalog/active-catalog';
import { PUBLIC_BUSINESS, platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';

test('an uninstalled runtime reads the public catalog', () => {
  assert.strictEqual(activeCatalog(), platformCatalog());
  assert.equal(activeCatalog().business, PUBLIC_BUSINESS);
  assert.match(PUBLIC_BUSINESS, /^furnidraw$/);
  assert.equal(installedCatalogSource(), undefined);
});

test('install validates the whole profile and accepts only equivalent repeat installs', () => {
  assert.throws(() => installCatalog({
    business: 'test-shop', profile: {
      schemaVersion: 1, studio: { name: '<test>' }, parameters: { plinthHeight: { max: 99 } },
    },
  }), /studio\.name:.*parameters\.plinthHeight\.max:/);
  assert.equal(installedCatalogSource(), undefined);

  const source = { business: 'test-shop', profile: { schemaVersion: 1, studio: { name: 'Test shop', language: 'en' } } } as const;
  installCatalog(source);
  const catalog = activeCatalog();
  installCatalog({ profile: { studio: { language: 'en', name: 'Test shop' }, schemaVersion: 1 }, business: source.business });
  assert.strictEqual(activeCatalog(), catalog);
  assert.deepEqual(installedCatalogSource(), source);
  assert.throws(() => installCatalog({ ...source, business: 'other-shop' }), /different catalog/);
  assert.throws(() => installCatalog({ ...source, profile: { schemaVersion: 1 } }), /different catalog/);
});

test('catalog resolution rejects unsupported versions and platform lookups reject misspelled keys', () => {
  const result = resolveCatalog({ schemaVersion: 2 }, { business: PUBLIC_BUSINESS });
  assert.ok(!result.ok);
  assert.deepEqual(result.problems.map(problem => problem.path), ['schemaVersion']);

  // @ts-expect-error Platform parameter keys must be spelled correctly.
  assert.throws(() => platformCatalog().parameters.get('plinthHeigth'), /Unknown parameter/);
  // @ts-expect-error Platform collection keys must be spelled correctly.
  assert.throws(() => platformCatalog().collections.get('materails'), /Unknown collection/);
});
