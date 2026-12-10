import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/domain/construction/method-registry';
import { withMethod } from '../../src/domain/construction/piece-methods';
import { METHOD_MODELS, renderPieceMethods, type MethodModel } from '../../src/presentation/viewport/method-models';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';

const registry = methodRegistry([
  defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat' }),
], [
  defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }),
  defineMethod({ family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised' }),
]);
const drawn: string[] = [];
const model = (name: string): MethodModel => ({ design, method }) => {
  drawn.push(`${name}:${method.family}/${method.key}:${design.product ?? 'wardrobe'}`);
  return Object.assign(new THREE.Group(), { name });
};
const models = { 'test-flat': model('flat'), 'test-raised': model('raised') };

test('method models · each of the piece\'s methods is drawn through its model key', () => {
  drawn.length = 0;
  const group = new THREE.Group();
  renderPieceMethods(createInitialDesign(), group, models, registry);
  renderPieceMethods(withMethod(createInitialDesign(), 'test-base', 'raised'), group, models, registry);
  assert.deepEqual(drawn, ['flat:test-base/flat:wardrobe', 'raised:test-base/raised:wardrobe']);
  assert.deepEqual(group.children.map(child => child.name), ['flat', 'raised']);
});

test('method models · nothing is drawn for a piece with no method, nor by the platform', () => {
  drawn.length = 0;
  const group = new THREE.Group();
  renderPieceMethods(createKitchenDesign('base'), group, models, registry);
  renderPieceMethods(withMethod(createInitialDesign(), 'test-base', 'raised'), group);
  renderPieceMethods(createInitialDesign(), group, {}, registry);
  assert.deepEqual(drawn, []);
  assert.equal(group.children.length, 0);
  assert.deepEqual(Object.keys(METHOD_MODELS), []);
});
