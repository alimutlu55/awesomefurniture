import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/domain/construction/method-registry';
import { methodHardware, methodLimits, pieceMethods, withMethod } from '../../src/domain/construction/piece-methods';
import { constructionOf, isDefaultConstruction } from '../../src/domain/make/make-construction';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { createProject } from '../../src/domain/project/project';
import { platformStudio } from '../../src/domain/catalog/studio-context';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

const registry = methodRegistry([
  defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat' }),
], [
  defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }),
  defineMethod({
    family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised',
    hardware: ['leg'], limits: { plinthHeight: { kind: 'range', min: 8, max: 12, step: 1 } },
  }),
]);

test('piece methods · the saved one, else the family default, for families that apply to the kind', () => {
  const wardrobe = createInitialDesign();
  assert.deepEqual(pieceMethods(wardrobe, registry), { 'test-base': 'flat' });
  assert.deepEqual(pieceMethods(withMethod(wardrobe, 'test-base', 'raised'), registry), { 'test-base': 'raised' });
  assert.deepEqual(pieceMethods(withMethod(wardrobe, 'test-base', 'gone'), registry), { 'test-base': 'flat' }, 'an unknown key reads as the default');
  assert.deepEqual(pieceMethods(createKitchenDesign(PLATFORM_STUDIO, 'base'), registry), {}, 'the family does not apply to a kitchen unit');
<<<<<<< HEAD
  assert.deepEqual(pieceMethods(withMethod(wardrobe, 'test-base', 'raised')), { base: 'plinth', corner: 'butt', carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed', 'top-edge': 'square', skirting: 'taken-off' },
=======
  assert.deepEqual(pieceMethods(withMethod(wardrobe, 'test-base', 'raised')), { base: 'plinth', corner: 'butt', carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed', 'top-edge': 'square', 'drawer-box': 'knock-down' },
>>>>>>> origin/feature/makers-review
    'the platform knows no test-base family');
  assert.deepEqual(methodHardware(withMethod(wardrobe, 'test-base', 'raised'), registry), ['leg']);
  assert.deepEqual(methodHardware(wardrobe, registry), []);
  assert.deepEqual(methodLimits(withMethod(wardrobe, 'test-base', 'raised'), registry), { plinthHeight: { kind: 'range', min: 8, max: 12, step: 1 } });
});

test('piece methods · constructionOf and isDefaultConstruction carry construction.methods', () => {
  assert.equal('methods' in constructionOf({}), false, 'nothing saved, nothing written');
  assert.equal('methods' in constructionOf({ construction: { methods: {} } }), false);
  const raised = constructionOf({ construction: { methods: { 'test-base': 'raised' } } });
  assert.deepEqual(raised.methods, { 'test-base': 'raised' });
  assert.equal(isDefaultConstruction(raised), false);
  assert.equal(isDefaultConstruction(constructionOf({})), true);
});

function savedWith(construction: object | undefined) {
  const scene = startingScene();
  const state = { ...createInitialDesign(), ...(construction ? { construction: constructionOf({ construction }) } : {}) } as EditorState;
  scene.wardrobes.push({ id: 1, name: 'Wardrobe', x: 0, y: 0, z: 0, angle: 0, state });
  return sceneToProject(createProject('one', 'Bedroom'), scene);
}

test('piece methods · the codec saves and reads them; an unknown pair is dropped and the piece kept', () => {
  const known = platformStudio();
  const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: known });
  const { deserializeProject, serializeProject, parseProject } = createProjectCodec({ studioCtx: known });
  const project = savedWith({ methods: { 'test-base': 'raised' } });
  const read = deserializeProject(serializeProject(project, registry), registry);
  assert.deepEqual(read.wardrobes[0]!.construction?.methods, { 'test-base': 'raised' });
  const scene = projectToScene(read)!;
  assert.deepEqual(pieceMethods(scene.wardrobes[0]!.state, registry), { 'test-base': 'raised' });
  const copied = sceneToProject(read, scene);
  assert.notEqual(copied.wardrobes[0]!.construction!.methods, scene.wardrobes[0]!.state.construction!.methods, 'the mapper copies the record');

  const mixed = savedWith({ methods: { 'test-base': 'raised', 'gone-family': 'x' } });
  assert.deepEqual(parseProject(mixed, registry).wardrobes[0]!.construction?.methods, { 'test-base': 'raised' });
  const platform = parseProject(project);
  assert.equal(platform.wardrobes.length, 1, 'the platform, which knows no family, keeps the piece');
  assert.equal(Object.hasOwn(platform.wardrobes[0]!.construction!, 'methods'), false, 'and keeps no methods key');
});

test('piece methods · a design saved before B26 round-trips byte for byte', () => {
  const known = platformStudio();
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  for (const project of [createProject('one', 'Bedroom'), savedWith(undefined), savedWith({ joints: 'cam', back: 'grooved' })]) {
    const json = serializeProject(project);
    assert.equal(json.includes('"methods"'), false);
    assert.equal(serializeProject(deserializeProject(json)), json);
    assert.equal(serializeProject(deserializeProject(json, registry), registry), json);
  }
});
