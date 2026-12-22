import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/domain/construction/method-registry';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { studioContext } from '../../src/domain/catalog/studio-context';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { businessProfileSchema, parseBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { completeProfile } from '../helpers/complete-profile';

const registry = methodRegistry([
  defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat' }),
], [
  defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }),
  defineMethod({ family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised' }),
  defineMethod({ family: 'test-base', key: 'sunk', label: 'Sunk', model3d: 'test-sunk' }),
]);
const registries = { methods: registry };
const resolve = (methods: unknown) => resolveCatalog(completeProfile({ methods }, registries) as never, { business: 'biz', registries });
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
  assert.equal(methods.defaultFor('test-base', 'kitchen'), undefined, 'the family does not apply to kitchen units');
  const port = studioContext(result.catalog);
  assert.deepEqual(port.offeredMethods('test-base').map(method => method.key), ['raised', 'sunk']);
  assert.equal(port.defaultMethod('test-base', 'wardrobe'), 'raised');

  const plain = resolve(undefined);
  assert.ok(plain.ok);
  assert.deepEqual(plain.catalog.methods.offered('test-base').map(method => method.key), ['flat', 'raised', 'sunk']);
  assert.equal(plain.catalog.methods.defaultFor('test-base', 'wardrobe'), 'flat');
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
  // B91: a default left out is a gap, never the family's.
  assert.deepEqual(problems({ 'test-base': { allow: ['raised'] } }), [
    { path: 'methods.test-base.defaults.wardrobe', message: 'is not stated: a profile states every setting' },
  ]);
  const twice = resolveCatalog({ ...completeProfile({}, registries), methods: { 'test-base': { allow: ['flat', 'raised'], declined: ['sunk', 'flat'], defaults: { wardrobe: 'flat' } } } },
    { business: 'biz', registries });
  assert.deepEqual(!twice.ok && twice.problems, [{ path: 'methods.test-base.declined[1]', message: 'flat is already listed at allow[0]' }]);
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
  const good = completeProfile({ methods: { 'test-base': { allow: ['raised'], defaults: { wardrobe: 'raised' } } } }, registries);
  assert.deepEqual(schema.parse(good), good);
  const parsed = schema.safeParse(completeProfile({ methods: { 'test-base': { allow: ['raised'] } } }, registries));
  assert.equal(parsed.success, false);
  assert.deepEqual(parsed.error!.issues.map(issue => ({ path: issue.path, message: issue.message })), [
    { path: ['methods', 'test-base', 'defaults', 'wardrobe'], message: 'is not stated: a profile states every setting' },
  ]);
  assert.throws(() => parseBusinessProfile(completeProfile({ methods: { 'test-base': {} } })), /methods/,
    'the platform knows no family, so its schema refuses one');
});

test('methods section · the platform catalog has the section and the platform\'s families (B28: the base)', () => {
  const { methods } = platformCatalog();
<<<<<<< HEAD
  assert.deepEqual(methods.registry.families.map(family => family.key), ['base', 'corner', 'carcass', 'joints', 'back', 'top-edge', 'skirting']);
=======
  assert.deepEqual(methods.registry.families.map(family => family.key), ['base', 'corner', 'carcass', 'joints', 'back', 'top-edge', 'drawer-box']);
>>>>>>> origin/feature/makers-review
  assert.deepEqual(methods.offered('base').map(method => method.key), ['plinth', 'legs', 'open-legs']);
  // The platform supports every method; a business offers those its profile selects.
  assert.deepEqual(methods.offered('carcass').map(method => method.key), ['top-over-sides', 'rail-top', 'sides-through']);
  assert.deepEqual(methods.offered('joints').map(method => method.key), ['confirmat', 'cam', 'dowel', 'domino', 'biscuit', 'cabineo', 'clamex']);
  assert.deepEqual(methods.offered('back').map(method => method.key), ['nailed', 'grooved']);
  assert.deepEqual(methods.offered('top-edge').map(method => method.key), ['square', 'rounded', 'slanted']);
  assert.throws(() => methods.offered('test-base'), /Unknown method family/);
});
