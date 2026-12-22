import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/domain/construction/method-registry';
import { gateByMethods } from '../../src/domain/construction/method-parameters';
import { certifyFamily } from '../../src/domain/construction/method-certify';
import { makePiece } from '../../src/domain/make/make-parts';
import { METHODS } from '../../src/domain/construction/methods';
import { methodHardware, pieceMethods, withEachMethod, withMethod } from '../../src/domain/construction/piece-methods';
import { FURNITURE } from '../../src/domain/furniture/furniture';
import { defineParameter, parameterRegistry } from '../../src/domain/construction/parameter-registry';
import { PARAMETERS } from '../../src/domain/construction/parameters';
import { pieceConstruction } from '../../src/domain/construction/piece-construction';
import { resolveCatalog, type Catalog } from '../../src/domain/catalog/resolve-catalog';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { studioContext, platformStudio, type StudioContext } from '../../src/domain/catalog/studio-context';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/domain/wardrobe/editor-design';
import { createMethodModels, type MethodModel } from '../../src/presentation/viewport/method-models';
import { cabinetLegMesh } from '../../src/presentation/viewport/hardware-models';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import type { BusinessProfile } from '../../src/domain/catalog/business-profile';
import { createProjectCodec } from '../../src/infrastructure/serialization/project-codec';
import { createProject } from '../../src/domain/project/project';
import { createEditorMapper, startingScene } from '../../src/application/projects/editor-mapper';
import type { EditorState } from '../../src/application/projects/editor-scene';
import { goldenWardrobes } from './rule-fixtures';
import { walkMethodFamily, type WalkProfile } from './method-walk';
import { completeProfile } from '../helpers/complete-profile';
const { renderPieceMethods } = createMethodModels({ studioCtx: PLATFORM_STUDIO });

/** The frame's builders, as the renderer passes them; the test models draw nothing with them. */
const builders = { box: () => new THREE.Object3D(), prism: () => new THREE.Object3D(),
  materials: { plinth: new THREE.MeshBasicMaterial(), hardware: new THREE.MeshBasicMaterial() } };

/** A test-only family: declared here and nowhere else, it reaches every consumer through the kit alone (B26). */
type Raised = EditorDesign & { raiseHeightMm?: number };
const raiseHeight = defineParameter({
  key: 'raiseHeight', unit: 'mm', platform: { min: 20, max: 80, step: 1 }, levels: ['business', 'piece'], group: 'backs',
  label: 'Raise height', help: 'How far a raised base lifts the piece off the floor.',
  saved: (d) => (d as Raised).raiseHeightMm,
  fallback: () => 40,
  assign: (d, raiseHeightMm) => ({ ...d, raiseHeightMm }) as Raised,
  appliesTo: () => true,
});
const methods = methodRegistry([
  defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat' }),
], [
  defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }),
  defineMethod({
    family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised',
    parameters: ['raiseHeight'], hardware: ['leg'], limits: { raiseHeight: { kind: 'range', min: 30, max: 60, step: 1 } },
  }),
]);
const parameters = parameterRegistry(gateByMethods([...PARAMETERS, raiseHeight] as const, methods));
const registries = { methods, parameters: parameters.PARAMETERS };

const rod = new THREE.CylinderGeometry(1, 1, 1, 8), steel = new THREE.MeshBasicMaterial();
const drawn: string[] = [];
const models: Readonly<Record<string, MethodModel>> = {
  'test-flat': ({ method }) => { drawn.push(method.key); return null; },
  // Built from the hardware builders: a leg at each front corner, as high as the piece is raised.
  'test-raised': ({ design, method }) => {
    drawn.push(method.key);
    const group = new THREE.Group(), height = parameters.param(PLATFORM_STUDIO, design as EditorDesign, 'raiseHeight') / 10;
    for (const side of [-1, 1]) group.add(cabinetLegMesh(new THREE.Vector3(side * 20, 0, 0), height, rod, steel));
    return group;
  },
};

/** A fixture under this test's registries: its complete profile states the platform base family's parameters, so a
 * default for a kind no piece of it can take here (plinthSetback on a wardrobe, which needs legs) is left out. */
const underTestFamily = (profile: BusinessProfile): BusinessProfile => ({
  ...profile,
  parameters: Object.fromEntries(Object.entries(profile.parameters ?? {}).map(([key, choice]) => {
    const parameter = parameters.parameter(key as never);
    const applies = (kind: string) => FURNITURE.find(module => module.key === kind)!.newDesigns(PLATFORM_STUDIO)
      .flatMap(design => withEachMethod(design, methods)).some(design => parameter.appliesTo(design, PLATFORM_STUDIO));
    return [key, { ...choice, defaults: Object.fromEntries(Object.entries(choice.defaults ?? {}).filter(([kind]) => applies(kind))) }];
  })),
});
const fixtures: WalkProfile[] = ['joinery', 'kitchen-studio', 'minimal'].map(name => ({
  name,
  profile: underTestFamily(deserializeBusinessProfile(readFileSync(new URL(`../fixtures/businesses/${name}.json`, import.meta.url), 'utf8'))),
  assets: `/businesses/${name}/`,
}));

test('a test-only family · walked through every consumer on the business fixtures and certified', () => {
  walkMethodFamily(methods, 'test-base', models, {
    parameters: parameters.PARAMETERS, profiles: fixtures, designs: goldenWardrobes().map(([, design]) => design),
  });
});

test('a test-only family · the walk names the method and the step that is missing', () => {
  const walk = (registry: typeof methods, own = models) =>
    () => walkMethodFamily(registry, 'test-base', own, { parameters: parameters.PARAMETERS, designs: [] });
  assert.throws(walk(methods, { 'test-flat': models['test-flat']! }), /test-base\/raised: 7\. its 3D model key test-raised has a builder/);
  const unknownHardware = methodRegistry(methods.families, [methods.method('test-base', 'flat'),
    defineMethod({ ...methods.method('test-base', 'raised'), hardware: ['no-such-part'] })]);
  assert.throws(walk(unknownHardware), /test-base\/raised: 6\. its hardware no-such-part is in HARDWARE/);
  const unknownParameter = methodRegistry(methods.families, [methods.method('test-base', 'flat'),
    defineMethod({ ...methods.method('test-base', 'raised'), parameters: ['noSuchSetting'] })]);
  assert.throws(walk(unknownParameter), /test-base\/raised: 5\. its parameter noSuchSetting exists/);
});

test('a test-only family · offered by a profile, stamped with its parameter, saved, read back and drawn', () => {
  const profile = completeProfile({
    methods: { 'test-base': { allow: ['raised'], defaults: { wardrobe: 'raised' } } },
    parameters: { raiseHeight: { defaults: { wardrobe: 50 } } },
  }, registries);
  const result = resolveCatalog(profile, { business: 'raised', registries });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  assert.deepEqual(studioContext(result.catalog).offeredMethods('test-base').map(method => method.label), ['Raised']);
  const { design } = stampNewPiece(withStamp(PLATFORM_STUDIO, result.catalog as unknown as Catalog), createInitialDesign());
  assert.deepEqual(pieceMethods(design, methods), { 'test-base': 'raised' });
  assert.equal((design as Raised).raiseHeightMm, 50);

  drawn.length = 0;
  const group = new THREE.Group();
  renderPieceMethods(design, group, builders, models, methods);
  renderPieceMethods(createInitialDesign(), group, builders, models, methods);
  assert.deepEqual(drawn, ['raised', 'flat'], 'each through its own model key');
  assert.equal(group.children.length, 1);
  assert.equal(group.children[0]!.children.length, 2, 'two legs from cabinetLegMesh');
});

test('a test-only family · certifyFamily returns no finding for either method on the golden wardrobes', () => {
  const findings = certifyFamily(PLATFORM_STUDIO, methods, 'test-base', goldenWardrobes().map(([, design]) => design));
  assert.deepEqual(Object.keys(findings), ['flat', 'raised']);
  assert.deepEqual(findings, { flat: [], raised: [] });
});

const everywhere = methodRegistry([defineMethodFamily({ key: 'test-any', label: 'Test any', appliesTo: () => true, default: 'plain' })], [
  defineMethod({ family: 'test-any', key: 'plain', label: 'Plain', model3d: 'test-plain' }),
  defineMethod({ family: 'test-any', key: 'hollow', label: 'Hollow', model3d: 'test-hollow' }),
]);
const makeAlone = (design: EditorDesign) => makePiece(PLATFORM_STUDIO, { pieces: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, design }] }, 1);

test('a test-only family · certification leaves out a piece Make never sets out (a sink or hob top)', () => {
  const tops = [createKitchenDesign(PLATFORM_STUDIO, 'sink-top'), createKitchenDesign(PLATFORM_STUDIO, 'hob-top')];
  for (const top of tops) assert.equal(makeAlone(top), null, `a ${top.unit} sets out no boards with or without a method`);
  assert.deepEqual(certifyFamily(PLATFORM_STUDIO, everywhere, 'test-any', [...tops, createInitialDesign(), createKitchenDesign(PLATFORM_STUDIO, 'base')]), { plain: [], hollow: [] });
});

test('a test-only family · certification fails closed on a method that empties a piece', () => {
  // A stub Make (certifyMethod's optional `make`) that takes nothing apart once the hollow method is the piece's.
  const make = (_studioCtx: StudioContext, design: EditorDesign) => pieceMethods(design, everywhere)['test-any'] === 'hollow' ? null : makeAlone(design);
  const findings = certifyFamily(PLATFORM_STUDIO, everywhere, 'test-any', [createInitialDesign(), createKitchenDesign(PLATFORM_STUDIO, 'sink-top')], make);
  assert.deepEqual(findings.plain, []);
  assert.deepEqual(findings.hollow!.map(defect => [defect.kind, defect.what]), [['count', 'The piece sets out no boards']],
    'the wardrobe is reported once; the sink top, empty either way, is left out');
});

test('the public app · the base family: each kind reads its default, nothing is stamped or saved', () => {
<<<<<<< HEAD
  assert.deepEqual(METHODS.families.map(family => family.key), ['base', 'corner', 'carcass', 'joints', 'back', 'top-edge', 'skirting']);
=======
  assert.deepEqual(METHODS.families.map(family => family.key), ['base', 'corner', 'carcass', 'joints', 'back', 'top-edge', 'drawer-box']);
>>>>>>> origin/feature/makers-review
  const port = studioContext(platformCatalog());
  for (const [fresh, base] of [[createInitialDesign(), 'plinth'], [createKitchenDesign(PLATFORM_STUDIO, 'base'), 'legs']] as const) {
    const { design } = stampNewPiece(port, fresh);
    assert.equal(design.construction?.methods, undefined, 'nothing stamped');
    // The corner, top edge and skirting families apply to wardrobes and storage pieces only; their defaults are read, never stamped.
    // The carcass, joints and back families apply to every kind; their defaults are read, never stamped.
<<<<<<< HEAD
    const everyKind = { carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed' };
    assert.deepEqual(pieceMethods(design), base === 'plinth' ? { base, corner: 'butt', ...everyKind, 'top-edge': 'square', skirting: 'taken-off' } : { base, ...everyKind });
=======
    const everyKind = { carcass: 'top-over-sides', joints: 'confirmat', back: 'nailed', 'drawer-box': 'knock-down' };
    assert.deepEqual(pieceMethods(design), base === 'plinth' ? { base, corner: 'butt', ...everyKind, 'top-edge': 'square' } : { base, ...everyKind });
>>>>>>> origin/feature/makers-review
    assert.deepEqual(pieceConstruction(PLATFORM_STUDIO, withMethod(design, 'test-base', 'raised')), pieceConstruction(PLATFORM_STUDIO, design),
      'a saved method the platform does not know changes no parameter');
  }
  const scene = startingScene(), known = platformStudio();
  const { sceneToProject } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
  [createInitialDesign(), createKitchenDesign(known, 'base')].forEach((state, i) =>
    scene.wardrobes.push({ id: i + 1, name: `Piece ${i + 1}`, x: i * 300, y: 0, z: 0, angle: 0, state: state as EditorState }));
  const json = serializeProject(sceneToProject(createProject('one', 'Bedroom'), scene));
  assert.equal(json.includes('"methods"'), false, 'saved with no methods key');
  assert.equal(serializeProject(deserializeProject(json)), json, 'read and saved again, byte for byte');
});

/** A test-only family with a method that does not apply to a kind (`Method.appliesTo`) and a part a piece may not build
 * (`MethodFamily.builds`), B28's three kit fields. */
const stand = defineMethodFamily({
  key: 'test-stand', label: 'Test stand', appliesTo: () => true, builds: design => design.w > 50,
  default: { wardrobe: 'frame', kitchen: 'feet' },
});
const standMethods = [
  defineMethod({ family: 'test-stand', key: 'frame', label: 'Frame', model3d: 'test-frame', parts: 'test-frame', appliesTo: module => module.autoDesign }),
  defineMethod({ family: 'test-stand', key: 'feet', label: 'Feet', model3d: 'test-feet', hardware: ['leg'] }),
];
const stands = methodRegistry([stand], standMethods, FURNITURE);

test('a test-only family · a method that does not apply to a kind is never its piece\'s', () => {
  const kitchen = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.deepEqual(pieceMethods(withMethod(kitchen, 'test-stand', 'frame'), stands), { 'test-stand': 'feet' }, 'a saved frame reads as the default');
  assert.deepEqual(pieceMethods(withMethod(createInitialDesign(), 'test-stand', 'feet'), stands), { 'test-stand': 'feet' });
  assert.deepEqual(withEachMethod(kitchen, stands).map(design => pieceMethods(design, stands)['test-stand']), ['feet', 'feet'],
    'the kitchen unit is tried as it is and on feet, never on a frame');
  assert.equal(withEachMethod(createInitialDesign(), stands).length, 3);
  assert.throws(() => methodRegistry([defineMethodFamily({ ...stand, default: 'frame' })], standMethods, FURNITURE),
    /test-stand: its default frame for kitchen does not apply to kitchen/);
  assert.doesNotThrow(() => methodRegistry(METHODS.families, METHODS.methods, FURNITURE), 'the platform\'s defaults apply to their kinds');

  const refused = resolveCatalog(completeProfile({ methods: { 'test-stand': { defaults: { kitchen: 'frame' } } } }, { methods: stands, parameters: PARAMETERS }),
    { business: 'stand', registries: { methods: stands, parameters: PARAMETERS } });
  assert.ok(!refused.ok);
  assert.deepEqual(refused.problems.map(problem => [problem.path, problem.message]),
    [['methods.test-stand.defaults.kitchen', `frame does not apply to ${FURNITURE.find(module => module.key === 'kitchen')!.label}`]]);

  const seen: string[] = [];
  const make = (_studioCtx: StudioContext, design: EditorDesign) => { seen.push(design.product ?? 'wardrobe'); return makeAlone(design); };
  assert.deepEqual(certifyFamily(PLATFORM_STUDIO, stands, 'test-stand', [createInitialDesign(), kitchen], make), { frame: [], feet: [] });
  assert.deepEqual(seen, ['wardrobe', 'wardrobe', 'kitchen'], 'the frame is not tried on the kitchen unit');
});

test('a test-only family · a part the piece does not build lists no hardware and draws nothing', () => {
  const wide = withMethod(createInitialDesign(), 'test-stand', 'feet'), narrow = { ...wide, w: 40 };
  assert.deepEqual(methodHardware(wide, stands), ['leg']);
  assert.deepEqual(pieceMethods(narrow, stands), { 'test-stand': 'feet' }, 'the piece keeps its method');
  assert.deepEqual(methodHardware(narrow, stands), [], 'but not its hardware');
  const drawnStands: string[] = [], group = new THREE.Group();
  const standModels: Readonly<Record<string, MethodModel>> = {
    'test-frame': ({ method }) => { drawnStands.push(method.key); return null; },
    'test-feet': ({ method }) => { drawnStands.push(method.key); return null; },
  };
  renderPieceMethods(narrow, group, builders, standModels, stands);
  renderPieceMethods(wide, group, builders, standModels, stands);
  assert.deepEqual(drawnStands, ['feet']);
  assert.equal(stands.method('test-stand', 'frame').parts, 'test-frame');
});
