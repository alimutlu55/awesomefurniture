import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createSketchCommands } from '../../src/application/commands/sketch-commands';
import { buildStarterDesign } from '../../src/application/projects/build-starter-design';
import { createEditorModel } from '../../src/application/projects/editor-model';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { param } from '../../src/domain/construction/parameters';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { SKETCH_CATALOG } from '../../src/domain/sketch/sketch-catalog';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { alone } from './rule-fixtures';
import { drawersBehindDoors, innerFrontThicknesses } from './inner-front-probe';

const business = 'joinery';
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
installCatalog({ business, profile, assets: `/businesses/${business}/` });

test('new joinery wardrobes use buildable 19 mm stock and kitchens keep their own construction', () => {
  const model = createEditorModel();
  assert.equal(model.activeCabinet().state.construction?.panelThicknessMm, 19);
  assert.equal(model.activeCabinet().state.materials?.carcassDecorId, 'b:joinery:oak-19');
  assert.equal(model.activeCabinet().state.materials?.frontDecorId, 'egger-h3170-st12');
  // B13: the wardrobe's 1.8 default resolves its 18 mm front to itself and makes the fronts stock-backed.
  assert.equal(param(model.activeCabinet().state, 'frontThickness'), 1.8);
  assert.ok(model.activeCabinet().state.construction?.stockBacked?.includes('front'));
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene);
  const wardrobe = commands.addCabinet();
  assert.ok(wardrobe);
  assert.equal(wardrobe.state.construction?.panelThicknessMm, 19);
  assert.equal(wardrobe.state.materials?.carcassDecorId, 'b:joinery:oak-19');
  const built = makePiece(alone(wardrobe.state), 1);
  assert.ok(built);
  assert.deepEqual(verifyPiece(built), []);
  const kitchen = commands.addKitchenUnit('base');
  assert.ok(kitchen);
  assert.equal(param(kitchen.state, 'plinthHeight'), 12);
  assert.equal(param(kitchen.state, 'frontThickness'), 2.2);
  // B13: 2.2 is the front material's stock, so the oak front is its 22 mm board; the carcass keeps its own construction.
  assert.equal(kitchen.state.materials?.frontDecorId, 'b:joinery:oak-22');
  assert.deepEqual(kitchen.state.construction?.stockBacked, ['front']);
  assert.equal(kitchen.state.construction?.panelThicknessMm, undefined);
});

test('Sketch checks and adds a piece with joinery stock', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const sketch = SKETCH_CATALOG.find(template => template.id === 'rail-shelf')!.sketch;
  const piece = createSceneCommands(() => scene).addCabinet(false, 'regular', undefined, { w: sketch.w, h: sketch.h, d: sketch.d });
  assert.ok(piece);
  const commands = createSketchCommands({ active: () => piece, checkpoint: () => {} });
  const preview = commands.check(sketch);
  assert.equal(preview.design.construction?.panelThicknessMm, 19);
  assert.deepEqual(preview.problems, []);
  assert.deepEqual(commands.apply(piece, sketch).problems, []);
  assert.equal(piece.state.construction?.panelThicknessMm, 19);
});

test('preset and starter pieces stamp, while a copy retains the source’s stock', () => {
  const preset = buildStarterDesign({ kind: 'piece', preset: 'chest' }, 'preset');
  assert.equal(preset?.wardrobes[0]?.construction?.panelThicknessMm, 19);
  const wardrobe = buildStarterDesign({ kind: 'wardrobe', width: 200, shape: 'regular' }, 'starter');
  assert.equal(wardrobe?.wardrobes[0]?.construction?.panelThicknessMm, 19);
  const kitchen = buildStarterDesign({ kind: 'kitchen' }, 'kitchen');
  assert.equal(kitchen?.wardrobes[0]?.plinthHeight, 12);

  const model = createEditorModel();
  model.activeCabinet().state.construction = { joints: 'confirmat', back: 'grooved', panelThicknessMm: 22 };
  const copy = createSceneCommands(() => model.scene).addCabinet(true);
  assert.equal(copy?.state.construction?.panelThicknessMm, 22);
});

test('B49: a joinery wardrobe\'s inner drawer fronts are its 18 mm front material in the drawings, Make and 3D (3D drew 19)', () => {
  const state = drawersBehindDoors(createEditorModel().activeCabinet().state);
  assert.deepEqual(state.construction?.stockBacked, ['carcass', 'front']);
  assert.equal(state.construction?.panelThicknessMm, 19);
  const { drawings, make, view } = innerFrontThicknesses(state);
  assert.deepEqual({ drawings, make, view }, { drawings: [1.8, 1.8, 1.8], make: [1.8, 1.8, 1.8], view: [1.8, 1.8, 1.8] });
});
