import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/domain/construction/method-registry';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { businessProfileSchema, parseBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

const registry = methodRegistry([
  defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat' }),
], [
  defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }),
  defineMethod({ family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised' }),
  defineMethod({ family: 'test-base', key: 'sunk', label: 'Sunk', model3d: 'test-sunk' }),
]);
const registries = { methods: registry };
const resolve = (methods: unknown) => resolveCatalog({ schemaVersion: 1, methods } as never, { business: 'biz', registries });
const problems = (methods: unknown) => {
  const result = resolve(methods);
  return result.ok ? [] : result.problems.map(({ path, message }) => ({ path, message }));
};

test('methods section · offered methods and defaults, through the port', () => {
  const result = resolve({ 'test-base': { allow: ['raised', 'sunk'], defaults: { wardrobe: 'raised' } } });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  const { methods } = result.catalog;
  assert.deepEqual(methods.offered('test-base').map(method => method.key), ['raised', 'sunk']);
  assert.equal(methods.defaultFor('test-base', 'wardrobe'), 'raised');
  assert.equal(methods.hasBusinessDefault('test-base', 'wardrobe'), true);
  assert.equal(methods.defaultFor('test-base', 'kitchen'), undefined, 'the family does not apply to kitchen units');
  const port = catalogPort(result.catalog);
  assert.deepEqual(port.offeredMethods('test-base').map(method => method.key), ['raised', 'sunk']);
  assert.equal(port.defaultMethod('test-base', 'wardrobe'), 'raised');

  const plain = resolve(undefined);
  assert.ok(plain.ok);
  assert.deepEqual(plain.catalog.methods.offered('test-base').map(method => method.key), ['flat', 'raised', 'sunk']);
  assert.equal(plain.catalog.methods.defaultFor('test-base', 'wardrobe'), 'flat');
  assert.equal(plain.catalog.methods.hasBusinessDefault('test-base', 'wardrobe'), false);
});

test('methods section · errors name their path', () => {
  assert.deepEqual(problems({ 'no-family': {} }), [{ path: 'methods.no-family', message: 'unknown method family' }]);
  assert.deepEqual(problems({ 'test-base': { allow: ['flat', 'legs'] } }), [
    { path: 'methods.test-base.allow[1]', message: 'unknown method legs' },
  ]);
  assert.deepEqual(problems({ 'test-base': { defaults: { wardrobe: 'legs' } } }), [
    { path: 'methods.test-base.defaults.wardrobe', message: 'unknown method legs' },
  ]);
  assert.deepEqual(problems({ 'test-base': { allow: ['flat', 'raised'], defaults: { wardrobe: 'sunk' } } }), [
    { path: 'methods.test-base.defaults.wardrobe', message: 'sunk is not allowed' },
  ]);
  assert.deepEqual(problems({ 'test-base': { allow: ['raised'] } }), [
    { path: 'methods.test-base.defaults.wardrobe', message: 'the platform default flat is not allowed; choose one' },
  ]);
  assert.deepEqual(problems({ 'test-base': { defaults: { kitchen: 'flat', shed: 'flat' } } }), [
    { path: 'methods.test-base.defaults.kitchen', message: 'this family does not apply to this kind' },
    { path: 'methods.test-base.defaults.shed', message: 'is not a kind of furniture' },
  ]);
  assert.deepEqual(problems({ 'test-base': { allow: [], extra: 1 } }), [
    { path: 'methods.test-base.extra', message: 'unknown key' },
    { path: 'methods.test-base.allow', message: 'must allow at least one method' },
  ]);
});

test('methods section · the schema checks the section with the same paths', () => {
  const schema = businessProfileSchema(registries);
  const good = { schemaVersion: 1, methods: { 'test-base': { allow: ['raised'], defaults: { wardrobe: 'raised' } } } } as const;
  assert.deepEqual(schema.parse(good), good);
  const parsed = schema.safeParse({ schemaVersion: 1, methods: { 'test-base': { allow: ['raised'] } } });
  assert.equal(parsed.success, false);
  assert.deepEqual(parsed.error!.issues.map(issue => ({ path: issue.path, message: issue.message })), [
    { path: ['methods', 'test-base', 'defaults', 'wardrobe'], message: 'the platform default flat is not allowed; choose one' },
  ]);
  assert.throws(() => parseBusinessProfile({ schemaVersion: 1, methods: { 'test-base': {} } }), /methods/,
    'the platform knows no family, so its schema refuses one');
});

test('methods section · the platform catalog has the section and the platform\'s families (B28: the base)', () => {
  const { methods } = platformCatalog();
  assert.deepEqual(methods.registry.families.map(family => family.key), ['base']);
  assert.deepEqual(methods.offered('base').map(method => method.key), ['plinth', 'legs']);
  assert.throws(() => methods.offered('test-base'), /Unknown method family/);
});
