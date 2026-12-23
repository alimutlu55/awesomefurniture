import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/catalogue/domain/construction/method-registry';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { METHOD_MODELS, createMethodModels, type MethodModel } from '../../src/view-3d/presentation/method-models';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { parameter } from '../../src/furniture/domain/construction/parameters';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
const { renderPieceMethods } = createMethodModels({ studioCtx: PLATFORM_STUDIO });

/** The frame's builders, as the renderer passes them; the test models draw nothing with them. */
const builders = { box: () => new THREE.Object3D(), prism: () => new THREE.Object3D(),
  materials: { plinth: new THREE.MeshBasicMaterial(), hardware: new THREE.MeshBasicMaterial() } };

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
  renderPieceMethods(createInitialDesign(), group, builders, models, registry);
  renderPieceMethods(withMethod(createInitialDesign(), 'test-base', 'raised'), group, builders, models, registry);
  assert.deepEqual(drawn, ['flat:test-base/flat:wardrobe', 'raised:test-base/raised:wardrobe']);
  assert.deepEqual(group.children.map(child => child.name), ['flat', 'raised']);
});

test('method models · nothing is drawn for a piece with no method, nor for a key with no builder', () => {
  drawn.length = 0;
  const group = new THREE.Group();
  renderPieceMethods(createKitchenDesign(PLATFORM_STUDIO, 'base'), group, builders, models, registry);
  renderPieceMethods(createInitialDesign(), group, builders, {}, registry);
  assert.deepEqual(drawn, []);
  assert.equal(group.children.length, 0);
});

/** The platform's base models (B28), drawn with real builders: a box adds a mesh to the group it is given. */
const real = {
  box: (w: number, h: number, d: number, x: number, y: number, z: number, material: THREE.Material, parent?: THREE.Object3D) => {
    const mesh = Object.assign(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material), { name: 'board' });
    mesh.position.set(x, y, z);
    parent?.add(mesh);
    return mesh;
  },
  prism: () => new THREE.Object3D(),
  materials: { plinth: new THREE.MeshBasicMaterial(), hardware: new THREE.MeshBasicMaterial() },
};
const drawnBase = (design: EditorDesign) => {
  const group = new THREE.Group();
  renderPieceMethods(design, group, real);
  const meshes = group.children.flatMap(child => child.children) as THREE.Mesh[];
  return { boards: meshes.filter(m => m.name === 'board'), legs: meshes.filter(m => m.geometry instanceof THREE.CylinderGeometry) };
};

test('method models · the base: a frame through plinth-frame, legs and their board through legs', () => {
  assert.deepEqual(Object.keys(METHOD_MODELS), ['plinth-frame', 'legs', 'furniture-legs', 'square-corner', 'formed-corner', 'carcass-boards', 'joint-connectors', 'back-board']);
  const frame = drawnBase(createInitialDesign());
  assert.equal(frame.legs.length, 0);
  assert.equal(frame.boards.length, cabinetBoards(PLATFORM_STUDIO, createInitialDesign()).filter(b => b.stock === 'plinth').length, 'the frame\'s rails and bearers');
  const onLegs = parameter('plinthHeight').assign!(withMethod(createInitialDesign(), 'base', 'legs'), 12, PLATFORM_STUDIO)!;
  const legs = drawnBase(onLegs);
  assert.equal(legs.legs.length, 4);
  assert.equal(legs.boards.length, 1, 'its own plinth board');
  assert.ok(Math.abs(legs.boards[0]!.position.y - 6) < 1e-9);
  const kitchen = drawnBase(createKitchenDesign(PLATFORM_STUDIO, 'base'));
  assert.equal(kitchen.legs.length, 4, 'a kitchen unit draws its four legs');
  assert.equal(kitchen.boards.length, 0, 'its plinth is its run\'s');
  assert.deepEqual(drawnBase(createKitchenDesign(PLATFORM_STUDIO, 'upper')), { boards: [], legs: [] }, 'a wall unit builds no base');
});
