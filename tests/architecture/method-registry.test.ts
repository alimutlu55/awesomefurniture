import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMethod, defineMethodFamily, familyDefault, methodRegistry } from '../../src/domain/construction/method-registry';
import { METHODS } from '../../src/domain/construction/methods';

const family = defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat' });
const flat = defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' });
const raised = defineMethod({ family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised', parameters: ['raiseHeight'] });

test('method registry · an entry is checked and frozen when it is declared', () => {
  assert.ok(Object.isFrozen(family) && Object.isFrozen(raised) && Object.isFrozen(raised.parameters));
  assert.deepEqual(flat.parameters, []);
  assert.deepEqual(flat.hardware, []);
  assert.deepEqual(flat.limits, {});
  assert.throws(() => defineMethodFamily({ ...family, key: 'Test Base' }), /kebab-case/);
  assert.throws(() => defineMethodFamily({ ...family, label: ' ' }), /needs a label/);
  assert.throws(() => defineMethodFamily({ ...family, default: {} }), /needs a default/);
  assert.throws(() => defineMethod({ ...flat, key: 'Flat' }), /kebab-case/);
  assert.throws(() => defineMethod({ ...flat, label: '' }), /test-base\/flat: it needs a label/);
  assert.throws(() => defineMethod({ ...flat, model3d: '' }), /needs a 3D model key/);
  assert.throws(() => defineMethod({ ...raised, parameters: ['raiseHeight', 'raiseHeight'] }), /named twice/);
  assert.throws(() => defineMethod({ ...raised, hardware: ['leg', 'leg'] }), /named twice/);
});

test('method registry · keys are unique and each family has its default among its methods', () => {
  const registry = methodRegistry([family], [flat, raised]);
  assert.equal(registry.family('test-base'), family);
  assert.equal(registry.method('test-base', 'raised'), raised);
  assert.deepEqual(registry.methodsOf('test-base'), [flat, raised]);
  assert.equal(registry.isMethod('test-base', 'raised'), true);
  assert.equal(registry.isMethod('test-base', 'legs'), false);
  assert.equal(registry.isMethod('other', 'flat'), false);
  assert.throws(() => registry.family('other'), /Unknown method family other/);
  assert.throws(() => registry.method('test-base', 'legs'), /Unknown method test-base\/legs/);
  assert.throws(() => methodRegistry([family, family], [flat]), /share a key/);
  assert.throws(() => methodRegistry([family], [flat, flat]), /share the key flat/);
  assert.throws(() => methodRegistry([family], [raised]), /its default flat is not one of its methods/);
  assert.throws(() => methodRegistry([], [flat]), /unknown family test-base/);
  const perKind = defineMethodFamily({ ...family, default: { wardrobe: 'flat', kitchen: 'legs' } });
  assert.throws(() => methodRegistry([perKind], [flat, raised]), /its default legs/);
});

test('method registry · a family default is one key or one per kind', () => {
  assert.equal(familyDefault(family, 'kitchen'), 'flat');
  const perKind = defineMethodFamily({ ...family, default: { wardrobe: 'raised' } });
  assert.equal(familyDefault(perKind, 'wardrobe'), 'raised');
  assert.equal(familyDefault(perKind, 'kitchen'), undefined);
  assert.equal(familyDefault(perKind, 'toString'), undefined);
});

test('method registry · the platform registers no family yet', () => {
  assert.deepEqual(METHODS.families, []);
  assert.deepEqual(METHODS.methods, []);
});
