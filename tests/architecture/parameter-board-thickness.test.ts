import { pieceBoards } from '../../src/furniture/domain/boards/piece-boards';
import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { param, parameter, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { pieceConstruction } from '../../src/setup/domain/construction/piece-construction';
import { placePieces } from '../../src/layout/domain/room-pieces';
import { buildModel } from '../../src/build/domain/build-model';
import { createKitchenCover, createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { applyBoardMaterial } from '../../src/furniture/domain/boards/board-stock-selection';
import { effectiveDrawerBoxThicknessMm } from '../../src/catalogue/domain/make/board-values';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { createProject } from '../../src/design/domain/project/project';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';
import { sectionWidths } from '../../src/furniture/domain/wardrobe/shape/wardrobe-shape';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { worked } from '../helpers/worked';
const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platform = studioContext(platformCatalog());

const near = (a: number, b: number, label: string) =>
  assert.ok(Math.abs(a - b) < 1e-6, `${label}: expected ${b}, got ${a}`);

function studioCatalog(overrides: {
  carcassDefault?: { wardrobe?: number; kitchen?: number };
  shelfDefault?: { wardrobe?: number; kitchen?: number };
  drawerDefault?: { wardrobe?: number; kitchen?: number };
  carcassSlot?: { wardrobe?: string; kitchen?: string };
  retire19?: boolean;
} = {}) {
  const result = resolveCatalog(completeProfile({
    parameters: {
      ...(overrides.carcassDefault ? { carcassThickness: { defaults: overrides.carcassDefault } } : {}),
      ...(overrides.shelfDefault ? { shelfThickness: { defaults: overrides.shelfDefault } } : {}),
      ...(overrides.drawerDefault ? { drawerThickness: { defaults: overrides.drawerDefault } } : {}),
    },
    collections: {
      materials: {
        allow: ['egger-h3170-st12', 'egger-u708-st9', 'egger-h3170-st12-backing-6'],
        own: [
          {
            id: 'oak-18', name: 'Studio Oak 18mm', code: 'STD-OAK', supplier: 'Studio', surface: 'Matte',
            category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
            thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
            grain: 'vertical', colour: '#b38b5d', description: '18mm studio oak',
          },
          {
            id: 'oak-19', name: 'Studio Oak 19mm', code: 'STD-OAK', supplier: 'Studio', surface: 'Matte',
            category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
            thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
            grain: 'vertical', colour: '#b38b5d', description: '19mm studio oak',
          },
          {
            id: 'oak-27', name: 'Studio Oak 27mm', code: 'STD-OAK', supplier: 'Studio', surface: 'Matte',
            category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
            thicknessMm: 27, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm oak',
            grain: 'vertical', colour: '#b38b5d', description: '27mm studio oak',
          },
          {
            id: 'walnut-18', name: 'Studio Walnut 18mm', code: 'STD-WAL', supplier: 'Studio', surface: 'Matte',
            category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
            thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm walnut',
            grain: 'vertical', colour: '#6e4e37', description: '18mm studio walnut',
          },
          {
            id: 'walnut-19', name: 'Studio Walnut 19mm', code: 'STD-WAL-ONLY19', supplier: 'Studio', surface: 'Matte',
            category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
            thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm walnut',
            grain: 'vertical', colour: '#6e4e37', description: '19mm studio walnut (no 18mm sibling)',
          },
          {
            id: 'ash-18', name: 'Studio Ash 18mm', code: 'STD-ASH', supplier: 'Studio', surface: 'Matte',
            category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
            thicknessMm: 18, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm ash',
            grain: 'vertical', colour: '#d7c4a3', description: '18mm studio ash',
          },
          {
            id: 'ash-19', name: 'Studio Ash 19mm', code: 'STD-ASH', supplier: 'Studio', surface: 'Matte',
            category: 'natural_veneer', construction: 'plywood', zones: ['carcass', 'fronts', 'drawers'],
            thicknessMm: 19, edgeBandMm: 1, edgeBandMatching: 'matching', edgeBanding: '1mm ash',
            grain: 'vertical', colour: '#d7c4a3', description: '19mm studio ash',
          },
        ],
        defaults: {
          carcass: {
            wardrobe: overrides.carcassSlot?.wardrobe ?? 'b:studio:oak-18',
            kitchen: overrides.carcassSlot?.kitchen ?? 'b:studio:oak-18',
          },
          fronts: {
            wardrobe: 'egger-h3170-st12',
            kitchen: 'egger-u708-st9',
          },
          backing: {
            wardrobe: 'egger-h3170-st12-backing-6',
            kitchen: 'egger-h3170-st12-backing-6',
          },
        },
        ...(overrides.retire19 ? { retired: ['b:studio:oak-19'] } : {}),
      },
    },
  }), { business: 'studio' });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return result.catalog;
}

function clearOpeningMm(design: EditorDesign): number {
  const [piece] = placePieces(PLATFORM_STUDIO, alone(design));
  const sides = pieceBoards(PLATFORM_STUDIO, piece!, [piece!])
    .filter(b => b.role === 'side')
    .sort((a, b) => a.x0 - b.x0);
  assert.equal(sides.length, 2, 'two side boards');
  return Math.round((sides[1]!.x0 - sides[0]!.x1) * 10);
}

test('600 mm single-bay kitchen and wardrobe leave 564 mm at 18 mm and 562 mm at 19 mm', () => {
  const wardrobe60: EditorDesign = { ...createInitialDesign(), w: 60, n: 1 };
  const kitchen60 = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.equal(kitchen60.w, 60);

  assert.equal(clearOpeningMm(wardrobe60), 564);
  assert.equal(clearOpeningMm(kitchen60), 564);

  const wardrobe19 = parameter('carcassThickness').assign!(wardrobe60, 19, PLATFORM_STUDIO)!;
  const kitchen19 = parameter('carcassThickness').assign!(kitchen60, 19, PLATFORM_STUDIO)!;
  assert.ok(wardrobe19 && kitchen19);

  assert.equal(clearOpeningMm(wardrobe19), 562);
  assert.equal(clearOpeningMm(kitchen19), 562);

  // Registry/save values stay whole millimetres while physical board cuts use centimetres.
  assert.equal(param(PLATFORM_STUDIO, wardrobe19, 'carcassThickness'), 19);
  assert.equal(pieceConstruction(PLATFORM_STUDIO, kitchen19).carcassThickness, 19);
  const [kitchenPiece] = placePieces(PLATFORM_STUDIO, alone(kitchen19));
  const kitchenSide = pieceBoards(PLATFORM_STUDIO, kitchenPiece!, [kitchenPiece!]).find(b => b.role === 'side')!;
  near(kitchenSide.cut.thickness, 1.9, 'kitchen side thickness cm');
});

test('stamping swaps 18 mm slot material to 19 mm stock and keeps fronts and backing intact', () => {
  const catalog = studioCatalog({
    carcassDefault: { wardrobe: 19, kitchen: 19 },
    shelfDefault: { wardrobe: 18, kitchen: 18 },
    drawerDefault: { wardrobe: 19, kitchen: 19 },
  });

  const wStamped = stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), { ...createInitialDesign(), w: 60, n: 1 });
  assert.deepEqual(wStamped.skipped, []);
  assert.equal(wStamped.design.construction?.panelThicknessMm, 19);
  assert.equal(wStamped.design.construction?.shelfThicknessMm, 18);
  assert.equal(wStamped.design.construction?.drawerThicknessMm, 19);
  assert.equal(wStamped.design.materials?.carcassDecorId, 'b:studio:oak-19');
  assert.equal(wStamped.design.materials?.shelfDecorId, 'b:studio:oak-18');
  assert.equal(wStamped.design.materials?.drawerDecorId, 'b:studio:oak-19');
  assert.equal(wStamped.design.materials?.frontDecorId, 'egger-h3170-st12');
  assert.equal(wStamped.design.materials?.backingDecorId, 'egger-h3170-st12-backing-6');
  assert.equal(wStamped.design.materials?.linkedDecors, false);

  const kStamped = stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'));
  assert.deepEqual(kStamped.skipped, []);
  assert.equal(kStamped.design.construction?.panelThicknessMm, 19);
  assert.equal(kStamped.design.construction?.shelfThicknessMm, 18);
  assert.equal(kStamped.design.construction?.drawerThicknessMm, 19);
  assert.equal(kStamped.design.materials?.carcassDecorId, 'b:studio:oak-19');
  assert.equal(kStamped.design.materials?.shelfDecorId, 'b:studio:oak-18');
  assert.equal(kStamped.design.materials?.drawerDecorId, 'b:studio:oak-19');
  assert.equal(kStamped.design.materials?.frontDecorId, 'egger-u708-st9');
  assert.equal(kStamped.design.materials?.backingDecorId, 'egger-h3170-st12-backing-6');
  assert.equal(clearOpeningMm(kStamped.design), 562);
});

test('missing, retired-only and hardware-incompatible stock choices leave the piece unchanged', () => {
  // Missing 19 mm stock for egger-h3170-st12: slot material stays intact and skip is reported.
  const missingCatalog = studioCatalog({
    carcassSlot: { wardrobe: 'egger-h3170-st12' },
    carcassDefault: { wardrobe: 19 },
  });
  const missingResult = stampNewPiece(withStamp(PLATFORM_STUDIO, missingCatalog), createInitialDesign());
  assert.equal(missingResult.design.materials?.carcassDecorId, 'egger-h3170-st12');
  assert.equal(missingResult.design.construction?.panelThicknessMm, undefined);
  assert.deepEqual(missingResult.skipped, [{ key: 'carcassThickness', value: 19, reason: 'missing-stock' }]);

  // Retired-only 19 mm stock is rejected for new choices.
  const retiredCatalog = studioCatalog({ retire19: true });
  const retiredOffered = retiredCatalog.collections.get('materials').offered.map(e => e.item);
  const start = stampNewPiece(withStamp(PLATFORM_STUDIO, studioCatalog()), createInitialDesign()).design;
  const before = structuredClone(start);
  let rejectReason: string | undefined;
  assert.equal(
    parameter('carcassThickness').assign!(start, 19, PLATFORM_STUDIO, { materials: retiredOffered, onReject: r => { rejectReason = r; } }),
    null,
  );
  assert.equal(rejectReason, 'missing-stock');
  assert.deepEqual(start, before);

  // Hardware-incompatible 27 mm stock is refused even when a 27 mm material is offered.
  const offered = studioCatalog().collections.get('materials').offered.map(e => e.item);
  rejectReason = undefined;
  assert.equal(
    parameter('carcassThickness').assign!(start, 27, PLATFORM_STUDIO, { materials: offered, onReject: r => { rejectReason = r; } }),
    null,
  );
  assert.equal(rejectReason, 'outside-range');
  assert.deepEqual(start, before);

  // Changing material on a piece with 19 mm carcass + 18 mm shelf validates both roles together.
  const split = stampNewPiece(withStamp(PLATFORM_STUDIO, studioCatalog({
    carcassDefault: { wardrobe: 19 },
    shelfDefault: { wardrobe: 18 },
  })), createInitialDesign()).design;
  const splitBefore = structuredClone(split);
  const failed = applyBoardMaterial(PLATFORM_STUDIO, split, 'carcass', 'b:studio:walnut-18', offered);
  assert.equal(failed.ok, false);
  if (!failed.ok) assert.equal(failed.reason, 'missing-stock');
  assert.deepEqual(split, splitBefore);
});

test('drawer-only construction survives constructionOf and save/load, and shelfDecorId enforces stock family', () => {
  const catalog = studioCatalog();
  const known = studioContext(catalog);
  const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: known });
  const { deserializeProject, parseProject } = createProjectCodec({ studioCtx: known });

  const drawerOnly = parameter('drawerThickness').assign!(createKitchenDesign(known, 'base', 'drawers'), 19, known)!;
  assert.equal(constructionOf(drawerOnly).drawerThicknessMm, 19);
  assert.equal(constructionOf(drawerOnly).panelThicknessMm, undefined);
  assert.equal(constructionOf(drawerOnly).shelfThicknessMm, undefined);

  const doc = sceneToProject(createProject('drawer', 'Drawer'), {
    activeWardrobe: 1, nextWardrobeId: 2,
    wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(platform), ...drawerOnly }, chosen: nothingChosen() }],
  });
  const roundTripped = projectToScene(deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(doc)))!.wardrobes[0]!.state;
  assert.equal(constructionOf(roundTripped).drawerThicknessMm, 19);

  // A shelfDecorId from a different material family is rejected by the codec.
  const badDoc = structuredClone(doc);
  badDoc.wardrobes[0]!.materials = {
    ...badDoc.wardrobes[0]!.materials!,
    carcassDecorId: 'b:studio:oak-19',
    frontDecorId: 'egger-u708-st9',
    shelfDecorId: 'b:studio:walnut-18',
    linkedDecors: false,
  };
  assert.throws(() => parseProject(badDoc), /Shelf stock must belong to the carcass material family/);
});

/** A kitchen unit with one loose shelf board across its bay, as Add item's Shelf puts it. */
const withShelfBoard = (design: EditorDesign): EditorDesign =>
  ({ ...design, dividers: [{ i: 0, orientation: 'horizontal', x0: 0, x1: sectionWidths(PLATFORM_STUDIO, design)[0]!, y: 40 }] }) as EditorDesign;

test('old projects preserve 16 mm kitchen shelf fallback and B07 fixed filler front minimum', () => {
  // Old kitchen without saved materials keeps 16 mm shelves in both pieceConstruction and physical boards.
  const legacyKitchen: EditorDesign = withShelfBoard({ ...createKitchenDesign(PLATFORM_STUDIO, 'base'), materials: undefined });
  assert.equal(param(PLATFORM_STUDIO, legacyKitchen, 'shelfThickness'), 16);
  assert.equal(pieceConstruction(PLATFORM_STUDIO, legacyKitchen).shelfThickness, 16);
  const [legacyPiece] = placePieces(PLATFORM_STUDIO, alone(legacyKitchen));
  const legacyShelves = pieceBoards(PLATFORM_STUDIO, legacyPiece!, [legacyPiece!]).filter(b => b.role === 'shelf');
  assert.ok(legacyShelves.length > 0);
  for (const shelf of legacyShelves) near(shelf.cut.thickness, 1.6, 'legacy 16 mm kitchen shelf');

  // Legacy wardrobe with explicit 18 mm panelThicknessMm and 18 mm SKU (no stockBacked) keeps an 18 mm back.
  const legacyWardrobe18: EditorDesign = {
    ...createInitialDesign(),
    construction: { joints: 'confirmat', back: 'grooved', panelThicknessMm: 18 },
  };
  const [legacyWPiece] = placePieces(PLATFORM_STUDIO, alone(legacyWardrobe18));
  const legacyBack = pieceBoards(PLATFORM_STUDIO, legacyWPiece!, [legacyWPiece!]).find(b => b.role === 'back')!;
  near(legacyBack.cut.thickness, 1.8, 'legacy wardrobe with panelThicknessMm=18 keeps 18 mm back');

  // Kitchen with saved materials (no construction override) keeps 18 mm shelves in both paths.
  const modernKitchen = withShelfBoard(createKitchenDesign(PLATFORM_STUDIO, 'base'));
  assert.equal(pieceConstruction(PLATFORM_STUDIO, modernKitchen).shelfThickness, 18);
  const [modernPiece] = placePieces(PLATFORM_STUDIO, alone(modernKitchen));
  const modernShelves = pieceBoards(PLATFORM_STUDIO, modernPiece!, [modernPiece!]).filter(b => b.role === 'shelf');
  assert.ok(modernShelves.length > 0);
  for (const shelf of modernShelves) near(shelf.cut.thickness, 1.8, '18 mm kitchen shelf with materials');

  // Fixed filler front minimum with B07 screw: 14 mm on 18 mm carcass, 7 mm on 25 mm carcass.
  const base18 = createKitchenDesign(PLATFORM_STUDIO, 'base');
  const filler18 = createKitchenCover(PLATFORM_STUDIO, base18, 10);
  const range18 = parameterRange(PLATFORM_STUDIO, filler18, 'frontThickness');
  near(range18.min, 1.4, '18 mm carcass fixed filler min');
  assert.equal(range18.limitedBy?.min, 'screw');

  const base25 = parameter('carcassThickness').assign!(base18, 25, PLATFORM_STUDIO)!;
  const filler25 = createKitchenCover(PLATFORM_STUDIO, base25, 10);
  const range25 = parameterRange(PLATFORM_STUDIO, filler25, 'frontThickness');
  near(range25.min, 0.7, '25 mm carcass fixed filler min');
  assert.equal(range25.limitedBy?.min, 'screw');
});

test('reapplying carcass thickness preserves independent shelf stock and per-part overrides', () => {
  const catalog = studioCatalog({
    carcassDefault: { wardrobe: 19 },
    shelfDefault: { wardrobe: 18 },
  });
  const offered = catalog.collections.get('materials').offered.map(e => e.item);
  const stamped = stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), {
    ...createInitialDesign(), w: 80, n: 1,
    secs: [[{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
  }).design;
  // A per-part override set before (no saved stock): the studio makes its oak in 27 mm (B72 saves that stock below).
  stamped.secs[0]![1]!.thicknessMm = 27;

  // Reapplying 19 mm keeps 18 mm shelf SKU/thickness and the 27 mm per-part override.
  const reapplied = parameter('carcassThickness').assign!(stamped, 19, PLATFORM_STUDIO, { materials: offered });
  assert.ok(reapplied);
  assert.equal(reapplied.construction?.panelThicknessMm, 19);
  assert.equal(reapplied.construction?.shelfThicknessMm, 18);
  assert.deepEqual(reapplied.construction?.stockBacked, ['carcass', 'shelf']);
  assert.equal(reapplied.materials?.carcassDecorId, 'b:studio:oak-19');
  assert.equal(reapplied.materials?.shelfDecorId, 'b:studio:oak-18');
  assert.equal(reapplied.secs[0]![1]!.thicknessMm, 27);
  assert.equal(reapplied.secs[0]![1]!.decorId, 'b:studio:oak-27', 'the override saves its stock (B72)');
  // An override the family is not made in (25 mm) refuses the assign, as a missing carcass stock does (B72).
  const no25 = structuredClone(stamped);
  no25.secs[0]![1]!.thicknessMm = 25;
  let partReason: string | undefined;
  assert.equal(parameter('carcassThickness').assign!(no25, 19, PLATFORM_STUDIO, { materials: offered, onReject: r => { partReason = r; } }), null);
  assert.equal(partReason, 'missing-stock');

  // If the 18 mm shelf stock is no longer offered, reapplying carcass thickness is rejected atomically.
  const no18Offered = offered.filter(item => item.id !== 'b:studio:oak-18');
  let reason: string | undefined;
  assert.equal(
    parameter('carcassThickness').assign!(stamped, 19, PLATFORM_STUDIO, { materials: no18Offered, onReject: r => { reason = r; } }),
    null,
  );
  assert.equal(reason, 'missing-stock');

  // Assigning shelf stock alone on a legacy 18 mm wardrobe only scopes stockBacked to 'shelf' and keeps its 18 mm back.
  const legacy18: EditorDesign = {
    ...createInitialDesign(),
    materials: {
      carcassDecorId: 'egger-h3170-st12', frontDecorId: 'egger-h3170-st12',
      handleFinish: 'brushed_brass', internalAccessoryFinish: 'anodized_champagne', linkedDecors: true,
    },
    construction: { joints: 'confirmat', back: 'grooved', panelThicknessMm: 18 },
  };
  const shelfOnly = parameter('shelfThickness').assign!(legacy18, 18, PLATFORM_STUDIO, { materials: offered })!;
  assert.deepEqual(shelfOnly.construction?.stockBacked, ['shelf']);
  const [shelfOnlyPiece] = placePieces(PLATFORM_STUDIO, alone(shelfOnly));
  const shelfOnlyBack = pieceBoards(PLATFORM_STUDIO, shelfOnlyPiece!, [shelfOnlyPiece!]).find(b => b.role === 'back')!;
  near(shelfOnlyBack.cut.thickness, 1.8, 'shelf-only stockBacked leaves legacy 18 mm back unchanged');
});

test('linked front edits validate carcass and independent shelf families together and stay saveable', () => {
  const catalog = studioCatalog();
  const offered = catalog.collections.get('materials').offered.map(e => e.item);
  const known = studioContext(catalog);
  const { sceneToProject } = createEditorMapper({ studioCtx: known });
  const { deserializeProject, serializeProject } = createProjectCodec({ studioCtx: known });
  const linked19: EditorDesign = {
    ...createInitialDesign(),
    construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 19, shelfThicknessMm: 18, stockBacked: ['carcass', 'shelf'] },
    materials: {
      carcassDecorId: 'b:studio:oak-19', frontDecorId: 'b:studio:oak-19', shelfDecorId: 'b:studio:oak-18',
      handleFinish: 'brushed_brass', internalAccessoryFinish: 'anodized_champagne', linkedDecors: true,
    },
  };

  // A 19 mm front whose family has no 18 mm shelf is rejected so carcass and shelf never split across families.
  const rejected = applyBoardMaterial(known, linked19, 'fronts', 'b:studio:walnut-19', offered);
  assert.equal(rejected.ok, false);
  if (rejected.ok === false) assert.equal(rejected.reason, 'missing-stock');

  // A 19 mm front whose family also offers 18 mm shelves updates carcass, front and shelf together and saves cleanly.
  const swapped = applyBoardMaterial(known, linked19, 'fronts', 'b:studio:ash-19', offered);
  assert.equal(swapped.ok, true);
  if (swapped.ok === true) {
    assert.equal(swapped.value.materials?.carcassDecorId, 'b:studio:ash-19');
    assert.equal(swapped.value.materials?.frontDecorId, 'b:studio:ash-19');
    assert.equal(swapped.value.materials?.shelfDecorId, 'b:studio:ash-18');
    assert.equal(swapped.value.materials?.linkedDecors, true);
    const doc = sceneToProject(createProject('linked', 'Linked'), {
      activeWardrobe: 1, nextWardrobeId: 2,
      wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(platform), ...swapped.value }, chosen: nothingChosen() }],
    });
    assert.doesNotThrow(() => deserializeProject(serializeProject(doc)));
  }
});

test('material commands preserve legacy numeric-only finish edits while rejecting missing stock on stock-backed pieces', () => {
  // Legacy numeric-only 25 mm wardrobe (not stockBacked) still accepts Alpine White as before.
  const legacy25 = {
    ...createEditorState(platform),
    ...parameter('carcassThickness').assign!(createInitialDesign(), 25, PLATFORM_STUDIO)!,
  };
  const legacyCommands = createDesignCommands(PLATFORM_STUDIO, worked(() => legacy25), {}, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(legacyCommands.setOwnDecor('carcass', 'egger-w1100-st9'), true);
  assert.equal(legacy25.materials?.carcassDecorId, 'egger-w1100-st9');
  assert.equal(legacy25.construction?.panelThicknessMm, 25);

  // Stock-backed 19 mm wardrobe refuses Alpine White (18 mm only) and leaves the piece unchanged.
  const stockBacked19 = {
    ...createEditorState(platform),
    construction: { joints: 'confirmat' as const, back: 'nailed' as const, panelThicknessMm: 19, stockBacked: ['carcass' as const] },
  };
  const before = structuredClone(stockBacked19);
  const reports: string[] = [];
  const commands = createDesignCommands(PLATFORM_STUDIO, worked(() => stockBacked19), { report: msg => reports.push(msg) }, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(commands.setOwnDecor('carcass', 'egger-w1100-st9'), false);
  assert.equal(commands.setDecor('carcass', 'egger-w1100-st9'), false);
  assert.equal(commands.applyDesignerPalette('light-oak-angora'), false);
  assert.equal(stockBacked19.materials?.carcassDecorId, before.materials?.carcassDecorId);
  assert.equal(stockBacked19.construction?.panelThicknessMm, 19);
  assert.ok(reports.some(msg => msg.includes('19 mm')));

  // A valid palette on a stock-backed 18 mm piece applies its board finishes, updated per-part SKUs, AND handles, accessories, profile and lighting.
  const stockBacked18: ReturnType<typeof createEditorState> = {
    ...createEditorState(platform),
    secs: [[{ k: 'shelf', h: 30, thicknessMm: 18, decorId: 'egger-h1318-st10' }], [], [], [], [], []],
    construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 18, stockBacked: ['carcass', 'drawer'] },
    materials: {
      carcassDecorId: 'egger-h1318-st10', frontDecorId: 'egger-h1318-st10',
      handleFinish: 'brushed_brass', internalAccessoryFinish: 'anodized_champagne',
      frontProfile: 'micro_shaker', integratedLed: true, linkedDecors: true,
    },
  };
  const paletteCommands = createDesignCommands(PLATFORM_STUDIO, worked(() => stockBacked18), {}, { fittings: undefined, items: platform, limits: platform.limits });
  assert.equal(paletteCommands.applyDesignerPalette('light-oak-angora'), true);
  assert.equal(stockBacked18.materials?.carcassDecorId, 'egger-u705-st9');
  assert.equal(stockBacked18.materials?.frontDecorId, 'egger-h3157-st12');
  assert.equal(stockBacked18.materials?.drawerDecorId, 'egger-u705-st9');
  assert.equal(stockBacked18.materials?.backingDecorId, 'egger-u705-st9-backing-6');
  assert.equal(stockBacked18.materials?.handleFinish, 'matte_black');
  assert.equal(stockBacked18.materials?.internalAccessoryFinish, 'matte_black');
  assert.equal(stockBacked18.materials?.frontProfile, 'slab');
  assert.equal(stockBacked18.materials?.integratedLed, false);
  assert.equal(stockBacked18.secs[0]![0]!.decorId, 'egger-u705-st9');
  const paletteDoc = sceneToProject(createProject('pal', 'Palette'), {
    activeWardrobe: 1, nextWardrobeId: 2,
    wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: stockBacked18, chosen: nothingChosen() }],
  });
  assert.doesNotThrow(() => createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(paletteDoc)));

  // Project codec refuses a per-part shelf SKU whose thickness disagrees with or omits thicknessMm.
  const mismatchedDoc = structuredClone(paletteDoc);
  mismatchedDoc.wardrobes[0]!.sections[0]!.items[0]!.editorItem!.thicknessMm = 22;
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(mismatchedDoc), /Part stock thickness must match the saved part thickness/);
  const omittedThicknessDoc = structuredClone(paletteDoc);
  delete omittedThicknessDoc.wardrobes[0]!.sections[0]!.items[0]!.editorItem!.thicknessMm;
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(omittedThicknessDoc), /Part stock thickness must match the saved part thickness/);
});

test('drawer walls are made of thinner board than the cabinet: from 12 mm, where a cabinet and its shelves start at 18', () => {
  const { deserializeProject, serializeProject } = createProjectCodec({ studioCtx: PLATFORM_STUDIO }), { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
  const opened = (design: EditorDesign) => projectToScene(deserializeProject(serializeProject(sceneToProject(createProject('walls', 'Walls'), {
    activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'K', x: 0, y: 0, z: 0, angle: 0, state: { ...createEditorState(platform), ...design }, chosen: nothingChosen() }],
  }))))!.wardrobes[0]!.state;
  const kitchen = createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), walls = (mm: number): EditorDesign => ({ ...kitchen, construction: { ...constructionOf(kitchen), drawerThicknessMm: mm } });
  for (const mm of [12, 15, 16]) {
    assert.equal(param(PLATFORM_STUDIO, walls(mm), 'drawerThickness'), mm);
    assert.equal(constructionOf(opened(walls(mm))).drawerThicknessMm, mm, `${mm} mm saved and opened again`);
  }
  assert.equal(constructionOf(walls(11)).drawerThicknessMm, undefined);
  for (const [key, field] of [['carcassThickness', 'panelThicknessMm'], ['shelfThickness', 'shelfThicknessMm']] as const) {
    assert.equal(parameter(key).assign!(kitchen, 17, PLATFORM_STUDIO), null, key);
    assert.equal(constructionOf({ construction: { [field]: 17 } })[field], undefined, key);
  }
  // The runner such a drawer runs on says which of them it carries: the app's own takes 16 mm walls and thicker.
  assert.deepEqual(parameterRange(PLATFORM_STUDIO, kitchen, 'drawerThickness'), { min: 16, max: 25, limitedBy: { min: 'runner', max: 'runner' } });
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, alone(parameter('drawerThickness').assign!(kitchen, 16, PLATFORM_STUDIO)!), 1)!), []);
});

test('19 mm drawer box reaches Make and engine on kitchen applied fronts and wardrobe inner fronts', () => {
  const kitchen = parameter('drawerThickness').assign!(createKitchenDesign(PLATFORM_STUDIO, 'base', 'drawers'), 19, PLATFORM_STUDIO)!;
  const kBuilt = makePiece(PLATFORM_STUDIO, alone(kitchen), 1)!;
  assert.ok(kBuilt);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, kBuilt), []);
  const kBoxWalls = kBuilt.boards.filter(b => b.name === 'Box side' || b.name === 'Box back' || b.name === 'Box front');
  assert.ok(kBoxWalls.length > 0);
  for (const b of kBoxWalls) near(b.cut.thickness, 1.9, `kitchen ${b.name}`);
  for (const b of kBuilt.boards.filter(b => b.name === 'Box bottom')) near(b.cut.thickness, 0.6, 'kitchen Box bottom');
  for (const b of kBuilt.boards.filter(b => b.stock === 'front')) near(b.cut.thickness, 1.8, 'kitchen applied front');
  const kModel = buildModel(PLATFORM_STUDIO, alone(kitchen));
  assert.ok(kModel.pieces[0]!.make.boards.some(b => b.name === 'Box side' && Math.abs(b.cut.thickness - 1.9) < 1e-6));

  const wardrobe: EditorDesign = {
    ...createInitialDesign(), w: 80, n: 1,
    secs: [[{ k: 'drawer', h: 20 }], [], [], [], [], []],
  };
  const w19 = parameter('drawerThickness').assign!(wardrobe, 19, PLATFORM_STUDIO)!;
  const wBuilt = makePiece(PLATFORM_STUDIO, alone(w19), 1)!;
  assert.ok(wBuilt);
  assert.deepEqual(verifyPiece(PLATFORM_STUDIO, wBuilt), []);
  const wBoxWalls = wBuilt.boards.filter(b => b.name === 'Box side' || b.name === 'Box back');
  assert.equal(wBoxWalls.length, 3);
  for (const b of wBoxWalls) near(b.cut.thickness, 1.9, `wardrobe ${b.name}`);
  const innerFront = wBuilt.boards.find(b => b.name === 'Drawer front')!;
  assert.ok(innerFront);
  near(innerFront.cut.thickness, 1.8, 'wardrobe inner front stays 18 mm');
  for (const b of wBuilt.boards.filter(b => b.name === 'Box bottom')) near(b.cut.thickness, 0.6, 'wardrobe Box bottom');
  const wModel = buildModel(PLATFORM_STUDIO, alone(w19));
  assert.ok(wModel.pieces[0]!.make.boards.some(b => b.name === 'Box back' && Math.abs(b.cut.thickness - 1.9) < 1e-6));

  // Legacy 25 mm wardrobe: pieceConstruction, effectiveDrawerBoxThicknessMm and Make all agree on 25 mm drawer walls.
  const legacy25: EditorDesign = {
    ...createInitialDesign(), w: 80, n: 1,
    secs: [[{ k: 'drawer', h: 28 }], [], [], [], [], []],
    construction: { joints: 'confirmat', back: 'grooved', panelThicknessMm: 25 },
  };
  assert.equal(param(PLATFORM_STUDIO, legacy25, 'drawerThickness'), 25);
  assert.equal(pieceConstruction(PLATFORM_STUDIO, legacy25).drawerThickness, 25);
  assert.equal(effectiveDrawerBoxThicknessMm(PLATFORM_STUDIO, legacy25, 2.5), 25);
  assert.equal(effectiveDrawerBoxThicknessMm(PLATFORM_STUDIO, legacy25, 1.9), 19);
  const legacy25Built = makePiece(PLATFORM_STUDIO, alone(legacy25), 1)!;
  const legacy25Walls = legacy25Built.boards.filter(b => b.name === 'Box side' || b.name === 'Box back');
  assert.equal(legacy25Walls.length, 3);
  for (const b of legacy25Walls) near(b.cut.thickness, 2.5, `legacy 25 mm ${b.name}`);
});
