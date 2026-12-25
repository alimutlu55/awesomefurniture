import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createMakeCommands } from '../../src/build/application/commands/make-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { nothingChosen, type EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { pieceConstruction } from '../../src/setup/domain/construction/piece-construction';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { buildModel } from '../../src/build/domain/build-model';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { resolveMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createProject } from '../../src/design/domain/project/project';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { completeProfile } from '../helpers/complete-profile';
import { withStamp } from '../helpers/platform-catalog';
import { worked } from '../helpers/worked';

const near = (a: number, b: number, label: string) =>
  assert.ok(Math.abs(a - b) < 1e-6, `${label}: expected ${b}, got ${a}`);

const profile = completeProfile({
  parameters: {
    carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } },
    shelfThickness: { defaults: { wardrobe: 18, kitchen: 18 } },
    drawerThickness: { defaults: { wardrobe: 19, kitchen: 19 } },
  },
  collections: {
    materials: {
      allow: ['egger-h3170-st12', 'egger-u708-st9', 'egger-h3170-st12-backing-6'],
      own: [
        {
          id: 'oak-18-retired', name: 'Board Studio Oak 18mm (Retired)', code: 'BS-OAK', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
          thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: 'Retired 18mm board studio oak',
        },
        {
          id: 'oak-18', name: 'Board Studio Oak 18mm', code: 'BS-OAK', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
          thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: '18mm board studio oak',
        },
        {
          id: 'oak-18-alt', name: 'Board Studio Oak 18mm Batch B', code: 'BS-OAK', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
          thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: 'Second offered 18mm board studio oak',
        },
        {
          id: 'oak-15', name: 'Board Studio Oak 15mm', code: 'BS-OAK', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'drawers'],
          thicknessMm: 15, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: '15mm board studio oak',
        },
        {
          id: 'oak-18-co', name: 'Board Studio Carcass Oak 18mm', code: 'BS-OAK-CO', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'drawers'],
          thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: '18mm drawer-compatible sibling for carcass-only 19mm oak',
        },
        {
          id: 'oak-19-carcass-only', name: 'Board Studio Carcass Oak 19mm', code: 'BS-OAK-CO', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass'],
          thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: '19mm carcass-only oak',
        },
        {
          id: 'solo-19-carcass', name: 'Board Studio Solo 19mm', code: 'BS-SOLO', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass'],
          thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm solo',
          grain: 'vertical', colour: '#9d7a54', description: '19mm carcass-only board with no drawer sibling',
        },
        {
          id: 'walnut-18', name: 'Board Studio Walnut 18mm', code: 'BS-WALNUT', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'drawers'],
          thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm walnut',
          grain: 'vertical', colour: '#6e4f3a', description: '18mm board studio walnut',
        },
        {
          id: 'walnut-19', name: 'Board Studio Walnut 19mm', code: 'BS-WALNUT', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'drawers'],
          thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm walnut',
          grain: 'vertical', colour: '#6e4f3a', description: '19mm board studio walnut',
        },
        {
          id: 'oak-19', name: 'Board Studio Oak 19mm', code: 'BS-OAK', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
          thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: '19mm board studio oak',
        },
        {
          id: 'oak-22', name: 'Board Studio Oak 22mm', code: 'BS-OAK', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
          thicknessMm: 22, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
          grain: 'vertical', colour: '#b38b5d', description: '22mm board studio oak',
        },
        {
          id: 'retired-19', name: 'Retired Elm 19mm', code: 'BS-ELM', supplier: 'Board Studio', surface: 'Matte',
          category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
          thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm elm',
          grain: 'vertical', colour: '#8d6e63', description: 'Retired 19mm elm',
        },
      ],
      defaults: {
        carcass: { wardrobe: 'b:board-studio:oak-18', kitchen: 'b:board-studio:oak-18' },
        fronts: { wardrobe: 'egger-h3170-st12', kitchen: 'egger-u708-st9' },
        backing: { wardrobe: 'egger-h3170-st12-backing-6', kitchen: 'egger-h3170-st12-backing-6' },
      },
      retired: ['b:board-studio:oak-18-retired', 'b:board-studio:retired-19'],
    },
  },
});

const testCatalog = catalogFromSource({ business: 'board-studio', profile });
const testStudio = studioContext(testCatalog);
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: testStudio });

test('installed 19 mm stock builds valid Make pieces and engine models with independent 18 mm shelves and per-part overrides', () => {
  const catalog = testCatalog;

  // Wardrobe: 19 mm carcass, 18 mm shelves, 19 mm drawer box, one 25 mm per-part shelf override.
  const baseWardrobe: EditorDesign = {
    ...createInitialDesign(), w: 60, n: 1, doors: 'hinged',
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  };
  const wStamped = stampNewPiece(withStamp(testStudio, catalog), baseWardrobe);
  assert.deepEqual(wStamped.skipped, []);
  const wDesign = wStamped.design;
  wDesign.secs[0]![2]!.thicknessMm = 25;

  const [wPiece] = placePieces(testStudio, alone(wDesign));
  const wBoards = pieceBoards(testStudio, wPiece!, [wPiece!]);
  const wSides = wBoards.filter(b => b.role === 'side').sort((a, b) => a.x0 - b.x0);
  assert.equal(Math.round((wSides[1]!.x0 - wSides[0]!.x1) * 10), 562);
  for (const s of wSides) near(s.cut.thickness, 1.9, 'wardrobe side');

  // Shelves: regular shelves use 18 mm oak-18; the per-part override shelf is 25 mm.
  const wShelves = wBoards.filter(b => b.role === 'shelf');
  assert.ok(wShelves.some(s => Math.abs(s.cut.thickness - 1.8) < 1e-6 && s.decorId === 'b:board-studio:oak-18'));
  assert.ok(wShelves.some(s => Math.abs(s.cut.thickness - 2.5) < 1e-6));

  // Fronts and backing stayed independent.
  const wDoor = wBoards.find(b => b.role === 'door')!;
  near(wDoor.cut.thickness, 1.8, 'wardrobe door stays 18 mm');
  const wBack = wBoards.find(b => b.role === 'back')!;
  near(wBack.cut.thickness, 0.6, 'wardrobe back stays 6 mm');

  const wBuilt = makePiece(testStudio, alone(wDesign), 1)!;
  assert.ok(wBuilt);
  assert.deepEqual(verifyPiece(testStudio, wBuilt), []);
  const wModel = buildModel(testStudio, alone(wDesign));
  assert.ok(wModel.pieces[0]!.make.parts.some(p => p.name === 'Side' && p.decorId === 'b:board-studio:oak-19' && Math.abs(p.cut.thickness - 1.9) < 1e-6));
  assert.ok(wModel.pieces[0]!.make.parts.some(p => p.name === 'Shelf' && p.decorId === 'b:board-studio:oak-18' && Math.abs(p.cut.thickness - 1.8) < 1e-6));
  assert.ok(wModel.pieces[0]!.make.parts.some(p => p.name === 'Box side' && p.decorId === 'b:board-studio:oak-19' && Math.abs(p.cut.thickness - 1.9) < 1e-6));

  // Kitchen base unit with a loose shelf board + kitchen drawer unit: 19 mm carcass, 18 mm shelves, 19 mm drawer box, valid Make.
  const kBase = stampNewPiece(withStamp(testStudio, catalog), createKitchenDesign(testStudio, 'base')).design;
  const kCupboard = { ...kBase, dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: sectionWidths(testStudio, kBase)[0]!, y: 40 }] } as EditorDesign;
  const kBuilt = makePiece(testStudio, alone(kCupboard), 1)!;
  assert.ok(kBuilt);
  assert.deepEqual(verifyPiece(testStudio, kBuilt), []);
  const kModel = buildModel(testStudio, alone(kCupboard));
  assert.ok(kModel.pieces[0]!.make.parts.some(p => p.name === 'Side' && p.decorId === 'b:board-studio:oak-19' && Math.abs(p.cut.thickness - 1.9) < 1e-6));
  assert.ok(kModel.pieces[0]!.make.parts.some(p => p.name === 'Shelf' && p.decorId === 'b:board-studio:oak-18' && Math.abs(p.cut.thickness - 1.8) < 1e-6));

  const kDrawers = stampNewPiece(withStamp(testStudio, catalog), createKitchenDesign(testStudio, 'base', 'drawers')).design;
  const kdBuilt = makePiece(testStudio, alone(kDrawers), 1)!;
  assert.ok(kdBuilt);
  assert.deepEqual(verifyPiece(testStudio, kdBuilt), []);
  const kdModel = buildModel(testStudio, alone(kDrawers));
  assert.ok(kdModel.pieces[0]!.make.parts.some(p => p.name === 'Box side' && p.decorId === 'b:board-studio:oak-19' && Math.abs(p.cut.thickness - 1.9) < 1e-6));
  assert.ok(kdModel.pieces[0]!.make.parts.some(p => p.stock === 'front' && p.decorId === 'egger-u708-st9' && Math.abs(p.cut.thickness - 1.8) < 1e-6));
});

test('saved pieces survive studio default changes and retired stock reopens with its own 19 mm geometry', () => {
  const catalog = testCatalog;
  const known = studioContext(catalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });

  const wardrobe = stampNewPiece(withStamp(known, catalog), {
    ...createInitialDesign(), w: 60, n: 1,
    secs: [[{ k: 'shelf', h: 30 }], [], [], [], [], []],
  }).design;
  wardrobe.secs[0]![0]!.thicknessMm = 25;
  const kitchen = stampNewPiece(withStamp(known, catalog), createKitchenDesign(known, 'base')).design;

  const savedJson = serializeProject(sceneToProject(createProject('p', 'Studio'), {
    activeWardrobe: 1, nextWardrobeId: 3,
    wardrobes: [
      { id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...wardrobe }, chosen: nothingChosen() },
      { id: 2, name: 'K', x: 100, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...kitchen }, chosen: nothingChosen() },
    ],
  }));

  // Change studio defaults to 22 mm and reopen the saved project: nothing is restamped.
  const updatedProfile = {
    ...profile,
    parameters: completeProfile({ parameters: { carcassThickness: { defaults: { wardrobe: 22, kitchen: 22 } } } }).parameters,
  };
  const nextCatalog = resolveCatalog(updatedProfile, { business: 'board-studio' });
  assert.ok(nextCatalog.ok);
  const reopened = projectToScene(createProjectCodec({ studioCtx: studioContext(nextCatalog.catalog) }).deserializeProject(savedJson))!;

  const wRe = reopened.wardrobes[0]!.state;
  const kRe = reopened.wardrobes[1]!.state;
  assert.equal(wRe.materials?.carcassDecorId, 'b:board-studio:oak-19');
  assert.equal(wRe.materials?.shelfDecorId, 'b:board-studio:oak-18');
  assert.equal(wRe.materials?.drawerDecorId, 'b:board-studio:oak-19');
  assert.equal(wRe.secs[0]![0]!.thicknessMm, 25);
  assert.equal(kRe.materials?.carcassDecorId, 'b:board-studio:oak-19');
  assert.equal(kRe.materials?.shelfDecorId, 'b:board-studio:oak-18');

  const [wPiece] = placePieces(known, alone(wRe));
  const wSides = pieceBoards(known, wPiece!, [wPiece!]).filter(b => b.role === 'side').sort((a, b) => a.x0 - b.x0);
  assert.equal(Math.round((wSides[1]!.x0 - wSides[0]!.x1) * 10), 562);

  const [kPiece] = placePieces(known, alone(kRe));
  const kSides = pieceBoards(known, kPiece!, [kPiece!]).filter(b => b.role === 'side').sort((a, b) => a.x0 - b.x0);
  assert.equal(Math.round((kSides[1]!.x0 - kSides[0]!.x1) * 10), 562);

  // Retired 19 mm stock already saved on a stock-backed piece still loads and builds with 19 mm boards.
  const retiredDesign: EditorDesign = {
    ...createInitialDesign(), w: 60, n: 1,
    construction: { joints: 'confirmat', back: 'nailed', stockBacked: ['carcass'] },
    materials: {
      carcassDecorId: 'b:board-studio:retired-19',
      frontDecorId: 'egger-h3170-st12',
      handleFinish: 'brushed_brass',
      internalAccessoryFinish: 'anodized_champagne',
      linkedDecors: false,
    },
  };
  const retiredJson = serializeProject(sceneToProject(createProject('r', 'Retired'), {
    activeWardrobe: 1, nextWardrobeId: 2,
    wardrobes: [{ id: 1, name: 'R', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...retiredDesign }, chosen: nothingChosen() }],
  }));
  const retiredRestored = projectToScene(deserializeProject(retiredJson))!.wardrobes[0]!.state;
  const [rPiece] = placePieces(known, alone(retiredRestored));
  const rSides = pieceBoards(known, rPiece!, [rPiece!]).filter(b => b.role === 'side').sort((a, b) => a.x0 - b.x0);
  assert.equal(Math.round((rSides[1]!.x0 - rSides[0]!.x1) * 10), 562);
  near(rSides[0]!.cut.thickness, 1.9, 'retired 19 mm stock opens at 19 mm');

  // Pre-B08 kitchen with a 19 mm carcass/drawer SKU (no stockBacked) keeps 18 mm carcass and drawer boxes on reopen.
  const legacyKitchen19Sku: EditorDesign = {
    ...createKitchenDesign(known, 'base', 'drawers'),
    materials: {
      carcassDecorId: 'b:board-studio:oak-19',
      frontDecorId: 'egger-u708-st9',
      drawerDecorId: 'b:board-studio:oak-19',
      handleFinish: 'brushed_brass',
      internalAccessoryFinish: 'anodized_champagne',
      linkedDecors: false,
    },
  };
  const legacyKitchenBuilt = makePiece(known, alone(legacyKitchen19Sku), 1)!;
  const legacyKSides = legacyKitchenBuilt.boards.filter(b => b.name === 'Side');
  const legacyKBoxSides = legacyKitchenBuilt.boards.filter(b => b.name === 'Box side');
  assert.ok(legacyKSides.length === 2 && legacyKBoxSides.length > 0);
  for (const s of legacyKSides) near(s.cut.thickness, 1.8, 'pre-B08 kitchen keeps 18 mm carcass');
  for (const b of legacyKBoxSides) near(b.cut.thickness, 1.8, 'pre-B08 kitchen keeps 18 mm drawer box');

  // Pre-B08 wardrobe with a 19 mm front SKU (no stockBacked) keeps 18 mm inner drawer front and 18 mm box sides.
  const legacyWardrobeInnerDrawer: EditorDesign = {
    ...createInitialDesign(), w: 80, n: 1,
    secs: [[{ k: 'drawer', h: 20 }], [], [], [], [], []],
    materials: {
      carcassDecorId: 'b:board-studio:oak-18',
      frontDecorId: 'b:board-studio:oak-19',
      handleFinish: 'brushed_brass',
      internalAccessoryFinish: 'anodized_champagne',
      linkedDecors: false,
    },
  };
  const legacyWBuilt = makePiece(known, alone(legacyWardrobeInnerDrawer), 1)!;
  near(legacyWBuilt.boards.find(b => b.name === 'Drawer front')!.cut.thickness, 1.8, 'pre-B08 inner drawer front stays 18 mm');
  for (const b of legacyWBuilt.boards.filter(b => b.name === 'Box side')) near(b.cut.thickness, 1.8, 'pre-B08 drawer box side stays 18 mm');
});

test('Size panel, per-part overrides, cabinet finish, palettes and retired SKUs stay consistent with offered stocks', () => {
  const catalog = testCatalog;
  const stamped = stampNewPiece(withStamp(testStudio, catalog), {
    ...createInitialDesign(), w: 80, n: 1,
    secs: [[{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  }).design;
  const state = { ...createEditorState(testStudio), ...stamped };
  const scene: EditorScene = { wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const makeCommands = createMakeCommands(testStudio, () => scene, { materials: testStudio.offered('materials').map(entry => entry.item), checkpoint: () => {}, limits: studioContext(testCatalog).limits, methods: studioContext(testCatalog), report: () => {} });
  const designCommands = createDesignCommands(testStudio, worked(() => state), {}, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  const sceneCommands = createSceneCommands(() => scene, { studioCtx: testStudio });

  // Generic cabinet finish command (setCabinetFinish) rejects 18 mm-only SKU on 19 mm carcass so shelf never splits families.
  assert.equal(sceneCommands.setCabinetFinish(scene.wardrobes[0]!, 'carcass', 'egger-h3170-st12'), false);
  assert.equal(state.materials?.carcassDecorId, 'b:board-studio:oak-19');
  assert.equal(state.materials?.shelfDecorId, 'b:board-studio:oak-18');

  // Changing carcass 19 -> 18 -> 22 preserves the explicit 18 mm shelf choice through the temporary 18 == 18 match.
  assert.equal(makeCommands.setPanelThickness(1, { kind: 'wardrobe' }, 18), true);
  assert.equal(state.construction?.panelThicknessMm, 18);
  assert.equal(state.construction?.shelfThicknessMm, 18);
  assert.equal(state.materials?.carcassDecorId, 'b:board-studio:oak-18');

  assert.equal(makeCommands.setPanelThickness(1, { kind: 'wardrobe' }, 22), true);
  assert.equal(state.construction?.panelThicknessMm, 22);
  assert.equal(state.construction?.shelfThicknessMm, 18);
  assert.equal(state.materials?.carcassDecorId, 'b:board-studio:oak-22');
  assert.equal(state.materials?.shelfDecorId, 'b:board-studio:oak-18');
  const [piece22] = placePieces(testStudio, alone(state));
  near(pieceBoards(testStudio, piece22!, [piece22!]).find(b => b.role === 'back')!.cut.thickness, 0.6, 'stock-backed 22 mm carcass keeps 6 mm back');

  // Size panel refuses a thickness not offered by the studio (20 mm).
  assert.equal(makeCommands.setPanelThickness(1, { kind: 'wardrobe' }, 20), false);
  assert.equal(state.construction?.panelThicknessMm, 22);
  assert.equal(state.materials?.carcassDecorId, 'b:board-studio:oak-22');

  // Per-part shelf override rejects missing 20 mm stock and sends exact 18 mm SKU to Make on a 19 mm carcass.
  const single19 = stampNewPiece(withStamp(testStudio, catalog), {
    ...createInitialDesign(), w: 80, n: 1,
    secs: [[{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  }).design;
  const { shelfThicknessMm: _shelfMm, ...carcassOnly } = single19.construction!;
  single19.construction = carcassOnly;
  delete single19.materials!.shelfDecorId;
  const partState = { ...createEditorState(testStudio), ...single19 };
  const partScene: EditorScene = { wardrobes: [{ id: 1, name: 'P', x: 0, y: 0, z: 0, angle: 0, state: partState, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const partMake = createMakeCommands(testStudio, () => partScene, { materials: testStudio.offered('materials').map(entry => entry.item), checkpoint: () => {}, limits: studioContext(testCatalog).limits, methods: studioContext(testCatalog), report: () => {} });
  assert.equal(partMake.setPanelThickness(1, { kind: 'item', bay: 0, index: 0 }, 20), false);
  assert.equal(partState.secs[0]![0]!.thicknessMm, undefined);
  assert.equal(partMake.setPanelThickness(1, { kind: 'item', bay: 0, index: 0 }, 18), true);
  assert.equal(partState.secs[0]![0]!.decorId, 'b:board-studio:oak-18');
  const builtPart = makePiece(testStudio, alone(partState), 1)!;
  assert.ok(builtPart.parts.some(p => p.name === 'Shelf' && Math.abs(p.cut.thickness - 1.8) < 1e-6 && p.decorId === 'b:board-studio:oak-18'));
  assert.ok(!builtPart.parts.some(p => p.decorId === 'b:board-studio:oak-18-retired'));

  // Saving and reopening preserves the exact offered 18 mm SKU rather than re-picking the retired 18 mm sibling.
  const partKnown = studioContext(catalog);
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: partKnown });
  const partJson = serializeProject(sceneToProject(createProject('part', 'Part'), partScene));
  const partReopened = projectToScene(deserializeProject(partJson))!.wardrobes[0]!.state;
  assert.equal(partReopened.secs[0]![0]!.decorId, 'b:board-studio:oak-18');
  const builtReopened = makePiece(testStudio, alone(partReopened), 1)!;
  assert.ok(builtReopened.parts.some(p => p.name === 'Shelf' && Math.abs(p.cut.thickness - 1.8) < 1e-6 && p.decorId === 'b:board-studio:oak-18'));
  assert.ok(!builtReopened.parts.some(p => p.decorId === 'b:board-studio:oak-18-retired'));

  // Real designer palette ('light-oak-angora') cannot assign an 18 mm SKU to a 22 mm stock-backed piece.
  assert.equal(designCommands.applyDesignerPalette('light-oak-angora'), false);
  assert.equal(state.materials?.carcassDecorId, 'b:board-studio:oak-22');

  // Retired SKU is rejected as a new choice even on a plain piece with no thickness settings.
  const plain = createEditorState(testStudio);
  const plainCommands = createDesignCommands(testStudio, worked(() => plain), {}, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  const prevDecor = plain.materials?.carcassDecorId;
  assert.equal(plainCommands.setOwnDecor('carcass', 'b:board-studio:retired-19'), false);
  assert.equal(plainCommands.setDecor('carcass', 'b:board-studio:retired-19'), false);
  assert.equal(plain.materials?.carcassDecorId, prevDecor);
});

test('carcass-only 19 mm studio default pairs drawer box wall thickness and SKU consistently across save and reopen', () => {
  const carcassOnlyProfile = {
    ...profile,
    parameters: completeProfile({ parameters: { carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } } } }).parameters,
  };
  const resolved = resolveCatalog(carcassOnlyProfile, { business: 'board-studio' });
  assert.ok(resolved.ok);
  const catalog = resolved.catalog;
  const known = studioContext(catalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });

  const wardrobe = stampNewPiece(withStamp(known, catalog), {
    ...createInitialDesign(), w: 60, n: 1, doors: 'hinged',
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  }).design;
  const kitchen = stampNewPiece(withStamp(known, catalog), createKitchenDesign(known, 'base', 'drawers')).design;

  assert.equal(wardrobe.materials?.drawerDecorId, undefined);
  assert.equal(kitchen.materials?.drawerDecorId, undefined);
  assert.equal(pieceConstruction(known, wardrobe).drawerThickness, 19);
  assert.equal(pieceConstruction(known, kitchen).drawerThickness, 19);

  const savedJson = serializeProject(sceneToProject(createProject('co', 'Carcass Only'), {
    activeWardrobe: 1, nextWardrobeId: 3,
    wardrobes: [
      { id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...wardrobe }, chosen: nothingChosen() },
      { id: 2, name: 'K', x: 100, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...kitchen }, chosen: nothingChosen() },
    ],
  }));
  const reopened = projectToScene(deserializeProject(savedJson))!;
  const wRe = reopened.wardrobes[0]!.state;
  const kRe = reopened.wardrobes[1]!.state;

  for (const [label, design] of [['wardrobe', wRe], ['kitchen', kRe]] as const) {
    assert.equal(pieceConstruction(known, design).drawerThickness, 19, `${label} pieceConstruction`);
    const built = makePiece(known, alone(design), 1)!;
    assert.ok(built, `${label} built`);
    assert.deepEqual(verifyPiece(known, built), [], `${label} verifyPiece`);
    const boxWalls = built.parts.filter(p => p.name === 'Box side' || p.name === 'Box back' || p.name === 'Box front');
    assert.ok(boxWalls.length >= 2, `${label} has drawer box walls`);
    for (const wall of boxWalls) {
      near(wall.cut.thickness, 1.9, `${label} ${wall.name} thickness`);
      assert.equal(wall.decorId, 'b:board-studio:oak-19', `${label} ${wall.name} decorId`);
    }
  }

  // When a studio sets a 19 mm carcass default AND an 18 mm drawer slot (with no drawerThickness default),
  // drawer box walls use 18 mm with the 18 mm drawer SKU.
  const drawerSlotProfile = {
    ...carcassOnlyProfile,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          drawers: { wardrobe: 'b:board-studio:oak-18', kitchen: 'b:board-studio:oak-18' },
        },
      },
    } }).collections,
  };
  const resolvedWithSlot = resolveCatalog(drawerSlotProfile, { business: 'board-studio' });
  assert.ok(resolvedWithSlot.ok);
  const kSlot = stampNewPiece(withStamp(known, resolvedWithSlot.catalog), createKitchenDesign(known, 'base', 'drawers')).design;
  assert.equal(pieceConstruction(known, kSlot).drawerThickness, 18);
  const kSlotBuilt = makePiece(known, alone(kSlot), 1)!;
  assert.deepEqual(verifyPiece(known, kSlotBuilt), []);
  for (const wall of kSlotBuilt.parts.filter(p => p.name === 'Box side' || p.name === 'Box back' || p.name === 'Box front')) {
    near(wall.cut.thickness, 1.8, `drawer-slot ${wall.name} thickness`);
    assert.equal(wall.decorId, 'b:board-studio:oak-18', `drawer-slot ${wall.name} decorId`);
  }
});

for (const withCarcassThickness of [false, true]) {
  test(`carcass rollback re-resolves shelves in the retained family (${withCarcassThickness ? 'numeric and material defaults' : 'material default'})`, () => {
    const soloCarcass = profile.collections.materials.own.find(item => item.id === 'solo-19-carcass')!;
    const defaults = {
      ...profile.collections.materials.defaults,
      carcass: { wardrobe: 'b:board-studio:solo-19-carcass', kitchen: 'b:board-studio:solo-19-carcass' },
      drawers: { wardrobe: 'b:board-studio:oak-15', kitchen: 'b:board-studio:oak-15' },
    };
    const resolved = resolveCatalog({
      ...profile,
      parameters: completeProfile({ parameters: {
        ...(withCarcassThickness ? { carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } } } : {}),
        shelfThickness: { defaults: { wardrobe: 18, kitchen: 18 } },
        drawerThickness: { defaults: { wardrobe: 25, kitchen: 25 } },
      } }).parameters,
      collections: completeProfile({ collections: {
        materials: {
          ...profile.collections.materials,
          allow: [...profile.collections.materials.allow, 'egger-h1318-st10', 'egger-w1100-st9'],
          own: [...profile.collections.materials.own, { ...soloCarcass, id: 'solo-18-shelf', thicknessMm: 18 }],
          defaults,
        },
      } }).collections,
    }, { business: 'board-studio' });
    assert.ok(resolved.ok);
    const known = studioContext(resolved.catalog);
    const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
    const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });
    const wardrobe: EditorDesign = {
      ...createInitialDesign(), w: 60, n: 1,
      secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
    };
    const kitchen = createKitchenDesign(known, 'base', 'drawers');

    for (const [kind, initial] of [['wardrobe', wardrobe], ['kitchen', kitchen]] as const) {
      const before = structuredClone(initial);
      const { design, skipped } = stampNewPiece(withStamp(known, resolved.catalog), initial);
      assert.deepEqual(initial, before);
      assert.deepEqual([...skipped].sort((a, b) => a.key.localeCompare(b.key)), [
        { key: 'carcassThickness', value: 19, reason: 'missing-stock' },
        { key: 'drawerThickness', value: 25, reason: 'missing-stock' },
      ]);
      const json = serializeProject(sceneToProject(createProject('rollback', 'Stock rollback'), {
        activeWardrobe: 1, nextWardrobeId: 2,
        wardrobes: [{ id: 1, name: kind, x: 0, y: 0, z: 0, angle: 0,
          state: { ...createEditorState(testStudio), construction: undefined, ...design }, chosen: nothingChosen() }],
      }));
      const state = projectToScene(deserializeProject(json))!.wardrobes[0]!.state;
      const carcassId = resolveMaterials(initial).carcassDecorId;
      assert.equal(state.materials?.carcassDecorId, carcassId);
      assert.equal(state.materials?.frontDecorId, defaults.fronts[kind]);
      assert.equal(state.materials?.backingDecorId, defaults.backing[kind]);
      assert.equal(state.construction?.shelfThicknessMm, 18);
      assert.equal(state.materials?.shelfDecorId ?? carcassId, carcassId);
      assert.deepEqual(state.secs[0]?.map(item => item.h), initial.secs[0]?.map(item => item.h));

      const built = makePiece(known, alone(state), 1)!;
      assert.deepEqual(verifyPiece(known, built), []);
      const roles = ['Side', 'Box side', 'Box back', kind === 'kitchen' ? 'Box front' : 'Shelf'];
      for (const role of roles) {
        const parts = built.parts.filter(part => part.name === role);
        assert.ok(parts.length > 0, `${kind} builds ${role}`);
        for (const part of parts) {
          near(part.cut.thickness, 1.8, `${kind} ${role} keeps 18 mm stock`);
          assert.equal(part.decorId, carcassId, `${kind} ${role} uses the retained family`);
        }
      }
    }
  });
}

test('B08 follow-up acceptance: drawer-only default, carcass-only fallback, 15 mm rejection, codec validation, and exact offered SKU', () => {
  const catalog = testCatalog;
  const known = studioContext(catalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { serializeProject, deserializeProject } = createProjectCodec({ studioCtx: known });

  // Case 1: Only a 19 mm drawer material default (and also with an unrelated shelfThickness default).
  for (const [params, extraDefaults] of [
    [{}, {}],
    [{ shelfThickness: { defaults: { wardrobe: 22, kitchen: 22 } } }, { carcass: { wardrobe: 'b:board-studio:oak-18', kitchen: 'b:board-studio:oak-18' } }],
  ] as const) {
    const drawerOnlyProfile = {
      ...completeProfile({}),
      parameters: completeProfile({ parameters: params }).parameters,
      collections: completeProfile({ collections: {
        materials: {
          own: profile.collections.materials.own,
          retired: profile.collections.materials.retired,
          defaults: {
            ...extraDefaults,
            drawers: { wardrobe: 'b:board-studio:oak-19', kitchen: 'b:board-studio:oak-19' },
          },
        },
      } }).collections,
    };
    const res = resolveCatalog(drawerOnlyProfile, { business: 'board-studio' });
    assert.ok(res.ok);
    const w = stampNewPiece(withStamp(known, res.catalog), {
      ...createInitialDesign(), w: 60, n: 1, doors: 'hinged',
      secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
    });
    const k = stampNewPiece(withStamp(known, res.catalog), createKitchenDesign(known, 'base', 'drawers'));
    assert.deepEqual(w.skipped, []);
    assert.deepEqual(k.skipped, []);
    const saved = serializeProject(sceneToProject(createProject('d19', 'Drawer19'), {
      activeWardrobe: 1, nextWardrobeId: 3,
      wardrobes: [
        { id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...w.design }, chosen: nothingChosen() },
        { id: 2, name: 'K', x: 100, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...k.design }, chosen: nothingChosen() },
      ],
    }));
    const re = projectToScene(deserializeProject(saved))!;
    for (const [label, st] of [['wardrobe', re.wardrobes[0]!.state], ['kitchen', re.wardrobes[1]!.state]] as const) {
      assert.equal(pieceConstruction(known, st).drawerThickness, 19, `${label} drawerThickness`);
      const built = makePiece(known, alone(st), 1)!;
      assert.deepEqual(verifyPiece(known, built), [], `${label} verifyPiece`);
      const walls = built.parts.filter(p => p.name === 'Box side' || p.name === 'Box back' || p.name === 'Box front');
      assert.ok(walls.length >= 2);
      for (const wall of walls) {
        near(wall.cut.thickness, 1.9, `${label} ${wall.name}`);
        assert.equal(wall.decorId, 'b:board-studio:oak-19', `${label} ${wall.name} decor`);
      }
    }
  }

  // Case 3: 19 mm carcass with explicit 18 mm drawer material preserves drawer choice when carcass changes.
  const explicitDrawerProfile = {
    ...profile,
    parameters: completeProfile({ parameters: { carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } } } }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          drawers: { wardrobe: 'b:board-studio:oak-18', kitchen: 'b:board-studio:oak-18' },
        },
      },
    } }).collections,
  };
  const expRes = resolveCatalog(explicitDrawerProfile, { business: 'board-studio' });
  assert.ok(expRes.ok);
  const expW = { ...createEditorState(testStudio), ...stampNewPiece(withStamp(known, expRes.catalog), {
    ...createInitialDesign(), w: 60, n: 1,
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  }).design };
  const expScene: EditorScene = { wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: expW, chosen: nothingChosen() }], activeWardrobe: 1, nextWardrobeId: 2 };
  const expMake = createMakeCommands(known, () => expScene, { materials: testStudio.offered('materials').map(entry => entry.item), checkpoint: () => {}, limits: studioContext(testCatalog).limits, methods: studioContext(testCatalog), report: () => {} });
  assert.equal(expMake.setPanelThickness(1, { kind: 'wardrobe' }, 22), true);
  assert.equal(expW.materials?.carcassDecorId, 'b:board-studio:oak-22');
  assert.equal(expW.materials?.drawerDecorId, 'b:board-studio:oak-18');
  assert.equal(pieceConstruction(known, expW).drawerThickness, 18);

  // Case 4: 19 mm carcass SKU restricted to `carcass`, eligible 18 mm sibling available.
  const carcassOnlySiblingProfile = {
    ...profile,
    parameters: completeProfile({ parameters: { carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } } } }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          carcass: { wardrobe: 'b:board-studio:oak-18-co', kitchen: 'b:board-studio:oak-18-co' },
        },
      },
    } }).collections,
  };
  const coRes = resolveCatalog(carcassOnlySiblingProfile, { business: 'board-studio' });
  assert.ok(coRes.ok);
  const coW = stampNewPiece(withStamp(known, coRes.catalog), {
    ...createInitialDesign(), w: 60, n: 1,
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  });
  const coK = stampNewPiece(withStamp(known, coRes.catalog), createKitchenDesign(known, 'base', 'drawers'));
  assert.deepEqual(coW.skipped, []);
  assert.deepEqual(coK.skipped, []);
  const coSaved = serializeProject(sceneToProject(createProject('co-sib', 'CO Sibling'), {
    activeWardrobe: 1, nextWardrobeId: 3,
    wardrobes: [
      { id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...coW.design }, chosen: nothingChosen() },
      { id: 2, name: 'K', x: 100, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...coK.design }, chosen: nothingChosen() },
    ],
  }));
  const coRe = projectToScene(deserializeProject(coSaved))!;
  for (const [label, st] of [['wardrobe', coRe.wardrobes[0]!.state], ['kitchen', coRe.wardrobes[1]!.state]] as const) {
    assert.equal(pieceConstruction(known, st).carcassThickness, 19, `${label} carcassThickness`);
    assert.equal(pieceConstruction(known, st).drawerThickness, 18, `${label} drawerThickness`);
    const built = makePiece(known, alone(st), 1)!;
    assert.deepEqual(verifyPiece(known, built), [], `${label} verifyPiece`);
    assert.ok(built.parts.some(p => p.name === 'Side' && Math.abs(p.cut.thickness - 1.9) < 1e-6 && p.decorId === 'b:board-studio:oak-19-carcass-only'));
    const walls = built.parts.filter(p => p.name === 'Box side' || p.name === 'Box back' || p.name === 'Box front');
    assert.ok(walls.length >= 2);
    for (const wall of walls) {
      near(wall.cut.thickness, 1.8, `${label} ${wall.name}`);
      assert.equal(wall.decorId, 'b:board-studio:oak-18-co', `${label} ${wall.name} decor`);
    }
  }

  // Case 5: Explicit 15 mm drawer stock, thinner than the runner and the dowels take, is rejected cleanly.
  const bad15Profile = {
    ...profile,
    parameters: completeProfile({ parameters: { carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } } } }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          drawers: { wardrobe: 'b:board-studio:oak-15', kitchen: 'b:board-studio:oak-15' },
        },
      },
    } }).collections,
  };
  const bad15Res = resolveCatalog(bad15Profile, { business: 'board-studio' });
  assert.ok(bad15Res.ok);
  const bad15K = stampNewPiece(withStamp(known, bad15Res.catalog), createKitchenDesign(known, 'base', 'drawers'));
  assert.ok(bad15K.skipped.some(s => s.key === 'drawerThickness' && s.value === 15 && s.reason === 'outside-range'));
  assert.notEqual(bad15K.design.materials?.drawerDecorId, 'b:board-studio:oak-15');
  const bad15Built = makePiece(known, alone(bad15K.design), 1)!;
  assert.ok(!bad15Built.parts.some(p => p.decorId === 'b:board-studio:oak-15'));

  // Command path also rejects 15 mm drawer stock.
  const cmdDrawerState = { ...createEditorState(testStudio), ...coW.design };
  let reported = '';
  const cmdDrawer = createDesignCommands(known, worked(() => cmdDrawerState), { report: msg => { reported = msg; } }, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  assert.equal(cmdDrawer.setOwnDecor('drawers', 'b:board-studio:oak-15'), false);
  assert.match(reported, /outside/i);
  assert.equal(cmdDrawerState.materials?.drawerDecorId, 'b:board-studio:oak-18-co');

  // Case 6: Carcass-only SKU with NO drawer-eligible sibling is rejected on a cabinet with drawers, allowed without drawers.
  const soloProfile = {
    ...profile,
    parameters: completeProfile({ parameters: {} }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          carcass: { wardrobe: 'b:board-studio:solo-19-carcass', kitchen: 'b:board-studio:solo-19-carcass' },
        },
      },
    } }).collections,
  };
  const soloRes = resolveCatalog(soloProfile, { business: 'board-studio' });
  assert.ok(soloRes.ok);
  const noDrawerCupboard = stampNewPiece(withStamp(known, soloRes.catalog), createKitchenDesign(known, 'base'));
  assert.deepEqual(noDrawerCupboard.skipped, []);
  assert.equal(noDrawerCupboard.design.materials?.carcassDecorId, 'b:board-studio:solo-19-carcass');
  const withDrawerKitchen = stampNewPiece(withStamp(known, soloRes.catalog), createKitchenDesign(known, 'base', 'drawers'));
  assert.ok(withDrawerKitchen.skipped.some(s => s.key === 'carcassThickness' && s.reason === 'missing-stock'));
  assert.notEqual(withDrawerKitchen.design.materials?.carcassDecorId, 'b:board-studio:solo-19-carcass');

  // Switching an existing cabinet with drawers to solo-19-carcass rejects and leaves original piece intact.
  const existingWithDrawer = { ...createEditorState(testStudio), ...stampNewPiece(withStamp(known, catalog), createKitchenDesign(known, 'base', 'drawers')).design };
  delete existingWithDrawer.materials!.drawerDecorId;
  delete existingWithDrawer.materials!.shelfDecorId;
  const { drawerThicknessMm: _dMm, shelfThicknessMm: _sMm, ...soloBaseConst } = existingWithDrawer.construction!;
  existingWithDrawer.construction = { ...soloBaseConst, stockBacked: ['carcass'] };
  const beforeSolo = structuredClone(existingWithDrawer);
  let soloReport = '';
  const soloCmd = createDesignCommands(known, worked(() => existingWithDrawer), { report: msg => { soloReport = msg; } }, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  assert.equal(soloCmd.setOwnDecor('carcass', 'b:board-studio:solo-19-carcass'), false);
  assert.match(soloReport, /not eligible for drawers/i);
  assert.deepEqual(existingWithDrawer, beforeSolo);

  // Case 7: Malformed stock-backed project is rejected at the project codec for carcass, shelf, and drawer mismatches.
  const validDoc = sceneToProject(createProject('m', 'Malformed'), {
    activeWardrobe: 1, nextWardrobeId: 2,
    wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: {
      ...createEditorState(testStudio),
      ...stampNewPiece(withStamp(known, catalog), {
        ...createInitialDesign(), w: 60, n: 1,
        secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
      }).design,
    }, chosen: nothingChosen() }],
  });
  const validJson = serializeProject(validDoc);
  assert.doesNotThrow(() => deserializeProject(validJson));

  const badCarcass = structuredClone(validDoc);
  badCarcass.wardrobes[0]!.construction = { ...badCarcass.wardrobes[0]!.construction!, panelThicknessMm: 22 };
  assert.throws(() => deserializeProject(JSON.stringify(badCarcass)), /Carcass stock thickness must match/);

  const badShelf = structuredClone(validDoc);
  badShelf.wardrobes[0]!.construction = { ...badShelf.wardrobes[0]!.construction!, shelfThicknessMm: 22 };
  assert.throws(() => deserializeProject(JSON.stringify(badShelf)), /Shelf stock thickness must match/);

  const badDrawer = structuredClone(validDoc);
  badDrawer.wardrobes[0]!.construction = { ...badDrawer.wardrobes[0]!.construction!, drawerThicknessMm: 22 };
  assert.throws(() => deserializeProject(JSON.stringify(badDrawer)), /Drawer stock must be drawer-eligible and match/);

  const badIneligibleDrawer = structuredClone(validDoc);
  badIneligibleDrawer.wardrobes[0]!.materials!.carcassDecorId = 'b:board-studio:solo-19-carcass';
  delete badIneligibleDrawer.wardrobes[0]!.materials!.shelfDecorId;
  delete badIneligibleDrawer.wardrobes[0]!.materials!.drawerDecorId;
  const { shelfThicknessMm: _s, drawerThicknessMm: _d, ...ineligibleConst } = badIneligibleDrawer.wardrobes[0]!.construction!;
  badIneligibleDrawer.wardrobes[0]!.construction = { ...ineligibleConst, stockBacked: ['carcass'] };
  assert.throws(() => deserializeProject(JSON.stringify(badIneligibleDrawer)), /Drawer stock must be eligible for drawers/);

  // Case 8: Two offered 18 mm SKUs in the same family keep the exact second ID; unoffered platform SKU is rejected on legacy piece.
  const twoSkuState = {
    ...createEditorState(testStudio),
    construction: { joints: 'confirmat' as const, back: 'nailed' as const, panelThicknessMm: 18, stockBacked: ['carcass' as const] },
    materials: {
      ...createEditorState(testStudio).materials!,
      carcassDecorId: 'b:board-studio:oak-18',
      frontDecorId: 'egger-h3170-st12',
      backingDecorId: 'egger-h3170-st12-backing-6',
      linkedDecors: false,
    },
  };
  const twoSkuCmd = createDesignCommands(known, worked(() => twoSkuState), {}, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  assert.equal(twoSkuCmd.setOwnDecor('carcass', 'b:board-studio:oak-18-alt'), true);
  assert.equal(twoSkuState.materials?.carcassDecorId, 'b:board-studio:oak-18-alt');
  const twoSkuJson = serializeProject(sceneToProject(createProject('two', 'Two'), {
    activeWardrobe: 1, nextWardrobeId: 2,
    wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: twoSkuState, chosen: nothingChosen() }],
  }));
  const twoSkuRe = projectToScene(deserializeProject(twoSkuJson))!.wardrobes[0]!.state;
  assert.equal(twoSkuRe.materials?.carcassDecorId, 'b:board-studio:oak-18-alt');
  assert.ok(makePiece(known, alone(twoSkuRe), 1)!.parts.some(p => p.name === 'Side' && p.decorId === 'b:board-studio:oak-18-alt'));

  // Known non-retired platform SKU outside the studio's offered list is rejected even on a legacy piece.
  const legacyPiece = createEditorState(testStudio);
  const prevLegacyCarcass = legacyPiece.materials?.carcassDecorId;
  const legacyCmd = createDesignCommands(known, worked(() => legacyPiece), {}, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  assert.equal(legacyCmd.setOwnDecor('carcass', 'egger-w1100-st9'), false);
  assert.equal(legacyCmd.setDecor('carcass', 'egger-w1100-st9'), false);
  assert.equal(legacyPiece.materials?.carcassDecorId, prevLegacyCarcass);

  // Follow-up 1: Converting a shelf to a drawer via editItem validates drawer stock just like Add Drawer.
  const noDrawerSolo = {
    ...createEditorState(testStudio),
    ...stampNewPiece(withStamp(known, soloRes.catalog), {
      ...createInitialDesign(), w: 60, n: 1,
      secs: [[{ k: 'shelf', h: 30 }], [], [], [], [], []],
    }).design,
  };
  let convertReport = '';
  const convertCmd = createDesignCommands(known, worked(() => noDrawerSolo), { report: msg => { convertReport = msg; } }, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  assert.equal(convertCmd.editItem(0, 0, { kind: 'drawer' }), false);
  assert.match(convertReport, /not eligible for drawers/i);
  assert.equal(noDrawerSolo.secs[0]![0]!.k, 'shelf');

  // When a carcass-only board HAS an eligible drawer sibling, converting shelf -> drawer resolves it cleanly.
  const coNoDrawer = {
    ...createEditorState(testStudio),
    ...stampNewPiece(withStamp(known, coRes.catalog), {
      ...createInitialDesign(), w: 60, n: 1,
      secs: [[{ k: 'shelf', h: 30 }], [], [], [], [], []],
    }).design,
  };
  assert.equal(coNoDrawer.materials?.carcassDecorId, 'b:board-studio:oak-19-carcass-only');
  assert.equal(coNoDrawer.materials?.drawerDecorId, undefined);
  const coConvertCmd = createDesignCommands(known, worked(() => coNoDrawer), {}, { fittings: undefined, items: studioContext(testCatalog), limits: studioContext(testCatalog).limits });
  assert.equal(coConvertCmd.editItem(0, 0, { kind: 'drawer' }), true);
  assert.equal(coNoDrawer.secs[0]![0]!.k, 'drawer');
  assert.equal(coNoDrawer.materials?.drawerDecorId, 'b:board-studio:oak-18-co');
  const coConvertedJson = serializeProject(sceneToProject(createProject('conv', 'Conv'), {
    activeWardrobe: 1, nextWardrobeId: 2,
    wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: coNoDrawer, chosen: nothingChosen() }],
  }));
  assert.doesNotThrow(() => deserializeProject(coConvertedJson));

  // Follow-up 2: A 15 mm carcass material default is rejected via carcass range checks in both wardrobe and kitchen.
  const bad15CarcassProfile = {
    ...profile,
    parameters: completeProfile({ parameters: {} }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          carcass: { wardrobe: 'b:board-studio:oak-15', kitchen: 'b:board-studio:oak-15' },
        },
      },
    } }).collections,
  };
  const bad15CarcassRes = resolveCatalog(bad15CarcassProfile, { business: 'board-studio' });
  assert.ok(bad15CarcassRes.ok);
  for (const piece of [createInitialDesign(), createKitchenDesign(known, 'base')]) {
    const stamped = stampNewPiece(withStamp(known, bad15CarcassRes.catalog), piece);
    assert.ok(stamped.skipped.some(s => s.key === 'carcassThickness' && s.value === 15 && s.reason === 'outside-range'));
    assert.notEqual(stamped.design.materials?.carcassDecorId, 'b:board-studio:oak-15');
    const built = makePiece(known, alone(stamped.design), 1)!;
    assert.ok(!built.parts.some(p => p.decorId === 'b:board-studio:oak-15'));
  }

  // Follow-up 3: Combined drawer defaults (18 mm walnut drawer material + 19 mm drawerThickness default with min 19)
  // keep the walnut drawer family and resolve walnut-19 instead of falling back to the carcass oak family.
  const combinedDrawerProfile = {
    ...profile,
    parameters: completeProfile({ parameters: {
      carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } },
      drawerThickness: { min: 19, defaults: { wardrobe: 19, kitchen: 19 } },
    } }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          drawers: { wardrobe: 'b:board-studio:walnut-18', kitchen: 'b:board-studio:walnut-18' },
        },
      },
    } }).collections,
  };
  const combRes = resolveCatalog(combinedDrawerProfile, { business: 'board-studio' });
  assert.ok(combRes.ok);
  const combW = stampNewPiece(withStamp(known, combRes.catalog), {
    ...createInitialDesign(), w: 60, n: 1,
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  });
  const combK = stampNewPiece(withStamp(known, combRes.catalog), createKitchenDesign(known, 'base', 'drawers'));
  assert.deepEqual(combW.skipped, []);
  assert.deepEqual(combK.skipped, []);
  for (const [label, st] of [['wardrobe', combW.design], ['kitchen', combK.design]] as const) {
    assert.equal(st.materials?.carcassDecorId, 'b:board-studio:oak-19', `${label} carcass stays oak-19`);
    assert.equal(st.materials?.drawerDecorId, 'b:board-studio:walnut-19', `${label} drawer resolves walnut-19`);
    assert.equal(pieceConstruction(known, st).drawerThickness, 19, `${label} drawerThickness`);
    const built = makePiece(known, alone(st), 1)!;
    assert.deepEqual(verifyPiece(known, built), [], `${label} verifyPiece`);
    const walls = built.parts.filter(p => p.name === 'Box side' || p.name === 'Box back' || p.name === 'Box front');
    assert.ok(walls.length >= 2);
    for (const wall of walls) {
      near(wall.cut.thickness, 1.9, `${label} ${wall.name}`);
      assert.equal(wall.decorId, 'b:board-studio:walnut-19', `${label} ${wall.name} decor`);
    }
  }

  // Follow-up 4a: Invalid 16 mm carcass default + valid 19 mm drawer default preserves the 19 mm drawer stock
  // across stamp, save, reopen, and Make for both wardrobe and kitchen.
  const badCarcassGoodDrawer = resolveCatalog({
    ...profile,
    parameters: completeProfile({ parameters: {} }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          carcass: { wardrobe: 'b:board-studio:oak-15', kitchen: 'b:board-studio:oak-15' },
          drawers: { wardrobe: 'b:board-studio:oak-19', kitchen: 'b:board-studio:oak-19' },
        },
      },
    } }).collections,
  }, { business: 'board-studio' });
  assert.ok(badCarcassGoodDrawer.ok);
  const bcgdW = stampNewPiece(withStamp(known, badCarcassGoodDrawer.catalog), {
    ...createInitialDesign(), w: 60, n: 1,
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  });
  const bcgdK = stampNewPiece(withStamp(known, badCarcassGoodDrawer.catalog), createKitchenDesign(known, 'base', 'drawers'));
  assert.ok(bcgdW.skipped.some(s => s.key === 'carcassThickness' && s.value === 15 && s.reason === 'outside-range'));
  assert.ok(bcgdK.skipped.some(s => s.key === 'carcassThickness' && s.value === 15 && s.reason === 'outside-range'));
  const bcgdJson = serializeProject(sceneToProject(createProject('bcgd', 'BCGD'), {
    activeWardrobe: 1, nextWardrobeId: 3,
    wardrobes: [
      { id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...bcgdW.design }, chosen: nothingChosen() },
      { id: 2, name: 'K', x: 100, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...bcgdK.design }, chosen: nothingChosen() },
    ],
  }));
  const bcgdRe = projectToScene(deserializeProject(bcgdJson))!;
  for (const [label, st] of [['wardrobe', bcgdRe.wardrobes[0]!.state], ['kitchen', bcgdRe.wardrobes[1]!.state]] as const) {
    assert.notEqual(st.materials?.carcassDecorId, 'b:board-studio:oak-15');
    assert.equal(st.materials?.drawerDecorId, 'b:board-studio:oak-19', `${label} keeps 19 mm drawer SKU`);
    assert.equal(pieceConstruction(known, st).drawerThickness, 19, `${label} keeps 19 mm drawerThickness`);
    const built = makePiece(known, alone(st), 1)!;
    assert.deepEqual(verifyPiece(known, built), [], `${label} verifyPiece`);
    const walls = built.parts.filter(p => p.name === 'Box side' || p.name === 'Box back' || p.name === 'Box front');
    assert.ok(walls.length >= 2);
    for (const wall of walls) {
      near(wall.cut.thickness, 1.9, `${label} ${wall.name}`);
      assert.equal(wall.decorId, 'b:board-studio:oak-19', `${label} ${wall.name} decor`);
    }
  }

  // Follow-up 4b: Valid carcass-only 19 mm default + invalid drawer default (16 mm)
  // resolves an eligible drawer sibling (or reverts carcass if none exists) so save, reopen, and Make succeed.
  const goodCarcassBadDrawer = resolveCatalog({
    ...profile,
    parameters: completeProfile({ parameters: {
      carcassThickness: { defaults: { wardrobe: 19, kitchen: 19 } },
      drawerThickness: { defaults: { wardrobe: 25, kitchen: 25 } },
    } }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          carcass: { wardrobe: 'b:board-studio:oak-18-co', kitchen: 'b:board-studio:oak-18-co' },
          drawers: { wardrobe: 'b:board-studio:oak-15', kitchen: 'b:board-studio:oak-15' },
        },
      },
    } }).collections,
  }, { business: 'board-studio' });
  assert.ok(goodCarcassBadDrawer.ok);
  const gcbdW = stampNewPiece(withStamp(known, goodCarcassBadDrawer.catalog), {
    ...createInitialDesign(), w: 60, n: 1,
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  });
  const gcbdK = stampNewPiece(withStamp(known, goodCarcassBadDrawer.catalog), createKitchenDesign(known, 'base', 'drawers'));
  assert.ok(gcbdW.skipped.some(s => s.key === 'drawerThickness' && s.reason === 'missing-stock'));
  assert.ok(gcbdK.skipped.some(s => s.key === 'drawerThickness' && s.reason === 'missing-stock'));
  const gcbdJson = serializeProject(sceneToProject(createProject('gcbd', 'GCBD'), {
    activeWardrobe: 1, nextWardrobeId: 3,
    wardrobes: [
      { id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...gcbdW.design }, chosen: nothingChosen() },
      { id: 2, name: 'K', x: 100, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), ...gcbdK.design }, chosen: nothingChosen() },
    ],
  }));
  const gcbdRe = projectToScene(deserializeProject(gcbdJson))!;
  for (const [label, st] of [['wardrobe', gcbdRe.wardrobes[0]!.state], ['kitchen', gcbdRe.wardrobes[1]!.state]] as const) {
    assert.equal(st.materials?.carcassDecorId, 'b:board-studio:oak-19-carcass-only', `${label} keeps 19 mm carcass`);
    assert.equal(st.materials?.drawerDecorId, 'b:board-studio:oak-18-co', `${label} resolves eligible 18 mm drawer sibling`);
    const built = makePiece(known, alone(st), 1)!;
    assert.deepEqual(verifyPiece(known, built), [], `${label} verifyPiece`);
    const walls = built.parts.filter(p => p.name === 'Box side' || p.name === 'Box back' || p.name === 'Box front');
    assert.ok(walls.length >= 2);
    for (const wall of walls) {
      near(wall.cut.thickness, 1.8, `${label} ${wall.name}`);
      assert.equal(wall.decorId, 'b:board-studio:oak-18-co', `${label} ${wall.name} decor`);
    }
  }

  // When carcass-only SKU has NO drawer sibling and drawer default is rejected, carcass is reverted so save/Make succeed.
  const soloBadDrawer = resolveCatalog({
    ...profile,
    parameters: completeProfile({ parameters: {} }).parameters,
    collections: completeProfile({ collections: {
      materials: {
        ...profile.collections.materials,
        defaults: {
          ...profile.collections.materials.defaults,
          carcass: { wardrobe: 'b:board-studio:solo-19-carcass', kitchen: 'b:board-studio:solo-19-carcass' },
          drawers: { wardrobe: 'b:board-studio:oak-15', kitchen: 'b:board-studio:oak-15' },
        },
      },
    } }).collections,
  }, { business: 'board-studio' });
  assert.ok(soloBadDrawer.ok);
  const sbdW = stampNewPiece(withStamp(known, soloBadDrawer.catalog), {
    ...createInitialDesign(), w: 60, n: 1,
    secs: [[{ k: 'drawer', h: 20 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  });
  const sbdK = stampNewPiece(withStamp(known, soloBadDrawer.catalog), createKitchenDesign(known, 'base', 'drawers'));
  const sbdJson = serializeProject(sceneToProject(createProject('sbd', 'SBD'), {
    activeWardrobe: 1, nextWardrobeId: 3,
    wardrobes: [
      { id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), construction: undefined, ...sbdW.design }, chosen: nothingChosen() },
      { id: 2, name: 'K', x: 100, y: 0, z: 0, angle: 0, state: { ...createEditorState(testStudio), construction: undefined, ...sbdK.design }, chosen: nothingChosen() },
    ],
  }));
  const sbdRe = projectToScene(deserializeProject(sbdJson))!;
  for (const [label, st] of [['wardrobe', sbdRe.wardrobes[0]!.state], ['kitchen', sbdRe.wardrobes[1]!.state]] as const) {
    assert.notEqual(st.materials?.carcassDecorId, 'b:board-studio:solo-19-carcass', `${label} reverts carcass-only SKU`);
    const built = makePiece(known, alone(st), 1)!;
    assert.deepEqual(verifyPiece(known, built), [], `${label} verifyPiece`);
    assert.ok(built.parts.some(p => p.name === 'Box side'), `${label} still builds drawer box`);
  }
});
