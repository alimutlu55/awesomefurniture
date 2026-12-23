import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { specOffer } from '../../src/spec/application/spec-offer';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorModel } from '../../src/editing/application/projects/editor-model';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { param } from '../../src/furniture/domain/construction/parameters';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { SKETCH_CATALOG } from '../../src/ideas/domain/sketch/sketch-catalog';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { alone } from './rule-fixtures';
import { drawersBehindDoors, innerFrontThicknesses } from './inner-front-probe';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { constructionDetails } from '../../src/documents/domain/construction-details';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { frontRevealOf } from '../../src/furniture/domain/wardrobe/front-values';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { fittingDepthOf } from '../../src/furniture/domain/wardrobe/door-fit';
import { addItem } from './interior-probe';

const business = 'joinery';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business, profile, assets: `/businesses/${business}/` });
const testStudio = studioContext(testCatalog);

test('new joinery wardrobes use buildable 19 mm stock and kitchens keep their own construction', () => {
  const model = createEditorModel(testStudio);
  assert.equal(model.activeCabinet().state.construction?.panelThicknessMm, 19);
  assert.equal(model.activeCabinet().state.materials?.carcassDecorId, 'b:joinery:oak-19');
  assert.equal(model.activeCabinet().state.materials?.frontDecorId, 'egger-h3170-st12');
  // B13: the wardrobe's 1.8 default resolves its 18 mm front to itself and makes the fronts stock-backed.
  assert.equal(param(testStudio, model.activeCabinet().state, 'frontThickness'), 1.8);
  assert.ok(model.activeCabinet().state.construction?.stockBacked?.includes('front'));
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: testStudio });
  const wardrobe = commands.addCabinet();
  assert.ok(wardrobe);
  assert.equal(wardrobe.state.construction?.panelThicknessMm, 19);
  assert.equal(wardrobe.state.materials?.carcassDecorId, 'b:joinery:oak-19');
  const built = makePiece(testStudio, alone(wardrobe.state), 1);
  assert.ok(built);
  assert.deepEqual(verifyPiece(testStudio, built), []);
  const kitchen = commands.addKitchenUnit('base');
  assert.ok(kitchen);
  assert.equal(param(testStudio, kitchen.state, 'plinthHeight'), 12);
  assert.equal(param(testStudio, kitchen.state, 'frontThickness'), 2.2);
  // B13: 2.2 is the front material's stock, so the oak front is its 22 mm board; the carcass keeps its own construction.
  assert.equal(kitchen.state.materials?.frontDecorId, 'b:joinery:oak-22');
  assert.deepEqual(kitchen.state.construction?.stockBacked, ['front']);
  assert.equal(kitchen.state.construction?.panelThicknessMm, undefined);
});

test('Sketch checks and adds a piece with joinery stock', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const sketch = SKETCH_CATALOG.find(template => template.id === 'rail-shelf')!.sketch;
  const piece = createSceneCommands(() => scene, { studioCtx: testStudio }).addCabinet(false, 'regular', undefined, { w: sketch.w, h: sketch.h, d: sketch.d });
  assert.ok(piece);
  const commands = createSketchCommands({ studioCtx: testStudio, active: () => piece, checkpoint: () => {} });
  const preview = commands.check(sketch);
  assert.equal(preview.design.construction?.panelThicknessMm, 19);
  assert.deepEqual(preview.problems, []);
  assert.deepEqual(commands.apply(piece, sketch).problems, []);
  assert.equal(piece.state.construction?.panelThicknessMm, 19);
});

test('preset and starter pieces stamp, while a copy retains the source’s stock', () => {
  const preset = buildStarterDesign({ kind: 'piece', preset: 'chest' }, 'preset', specOffer(testCatalog));
  assert.equal(preset?.wardrobes[0]?.construction?.panelThicknessMm, 19);
  const wardrobe = buildStarterDesign({ kind: 'wardrobe', width: 200, shape: 'regular' }, 'starter', specOffer(testCatalog));
  assert.equal(wardrobe?.wardrobes[0]?.construction?.panelThicknessMm, 19);
  const kitchen = buildStarterDesign({ kind: 'kitchen' }, 'kitchen', specOffer(testCatalog));
  assert.equal(kitchen?.wardrobes[0]?.plinthHeight, 12);

  const model = createEditorModel(testStudio);
  model.activeCabinet().state.construction = { joints: 'confirmat', back: 'grooved', panelThicknessMm: 22 };
  const copy = createSceneCommands(() => model.scene, { studioCtx: testStudio }).addCabinet(true);
  assert.equal(copy?.state.construction?.panelThicknessMm, 22);
});

test('B49: a joinery wardrobe\'s inner drawer fronts are its 18 mm front material in the drawings, Make and 3D (3D drew 19)', () => {
  const state = drawersBehindDoors(createEditorModel(testStudio).activeCabinet().state);
  assert.deepEqual(state.construction?.stockBacked, ['carcass', 'front']);
  assert.equal(state.construction?.panelThicknessMm, 19);
  const { drawings, make, view } = innerFrontThicknesses(state, testStudio);
  assert.deepEqual({ drawings, make, view }, { drawings: [1.8, 1.8, 1.8], make: [1.8, 1.8, 1.8], view: [1.8, 1.8, 1.8] });
});

test('B49: a joinery kitchen is stamped with a 2 mm reveal that survives a save, and draws its own D1 beside a public 3 mm unit', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const kitchen = createSceneCommands(() => scene, { studioCtx: testStudio }).addKitchenUnit('base');
  assert.ok(kitchen);
  assert.equal(kitchen.state.fronts?.reveal, 2);
  const known = testStudio!;
  const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: known });
  const { deserializeProject, serializeProject } = createProjectCodec({ studioCtx: known });
  const reopened = projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('p', 'P'), scene))))!;
  const back = reopened.wardrobes.find(w => w.id === kitchen.id)!.state;
  assert.equal(back.fronts?.reveal, 2);
  assert.equal(frontRevealOf(back), .2);
  const wardrobe = createSceneCommands(() => scene, { studioCtx: testStudio }).addCabinet();
  assert.equal(wardrobe?.state.fronts?.reveal, undefined, 'a joinery wardrobe keeps the platform\'s 2 mm unwritten');
  const pub = { ...createKitchenDesign(known, 'base') };
  const titles = constructionDetails(known, placePieces(known, { pieces: [
    { id: 1, name: 'J', x: 0, y: 0, z: 0, angle: 0, design: kitchen.state }, { id: 2, name: 'P', x: 80, y: 0, z: 0, angle: 0, design: pub },
  ] })).flat().map(v => v.title).filter(t => t.startsWith('D1'));
  assert.equal(titles.length, 2, titles.join(' | '));
  assert.ok(titles.some(t => t.endsWith('· 2 mm reveal')) && titles.some(t => t.endsWith('· 3 mm reveal')), titles.join(' | '));
});

test('B14: a joinery wardrobe 53 cm deep behind hinged doors keeps side-facing rails; the public one faces them front', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const stamped = createSceneCommands(() => scene, { studioCtx: testStudio }).addCabinet()!.state;
  assert.equal(stamped.construction?.minHangingDepthMm, 500, 'stamped with the joinery\'s slim-hanger depth');
  Object.assign(stamped, { d: 53, n: 1, doors: 'hinged', secs: [[], [], [], [], [], []] });
  assert.ok(Math.abs(fittingDepthOf(testStudio, stamped).depth - 51) < 1e-9, 'clear fitting depth 51 cm');
  const hangingFindings = (state: typeof stamped) =>
    validateForManufacture(testStudio, alone(state)).findings.filter(f => f.id.startsWith('hanging-depth:'));
  // The same piece without the business's hanging depth: the platform's 530 mm, as on the public app.
  const { minHangingDepthMm: _, ...platform } = stamped.construction!;
  for (const k of ['short', 'long'] as const) {
    const joinery = structuredClone(stamped);
    assert.equal(!!addItem(joinery, k, testStudio).front, false, `joinery ${k}: side-facing`);
    assert.deepEqual(hangingFindings(joinery), [], `joinery ${k}: no hanging-depth finding`);
    const publicPiece = Object.assign(structuredClone(stamped), { construction: platform });
    assert.equal(!!addItem(publicPiece, k, testStudio).front, true, `public ${k}: front-facing`);
    assert.deepEqual(hangingFindings(publicPiece), [], `public ${k}: no hanging-depth finding`);
  }
});
