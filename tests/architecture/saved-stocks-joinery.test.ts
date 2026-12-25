import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { studioContext, type StudioContext } from '../../src/catalogue/domain/studio-context';
import { cabinetBoards, legacyPartStock } from '../../src/furniture/domain/boards/cabinet-boards';
import { BACK_THICKNESS } from '../../src/furniture/domain/construction/back-parameters';
import { CARCASS_THICKNESS, SHELF_THICKNESS } from '../../src/furniture/domain/boards/board-parameters';
import { legacyDrawerBottomStock } from '../../src/furniture/domain/boards/drawer-box';
import { makePiece } from '../../src/build/domain/make-parts';
import { defaultMaterials } from '../../src/catalogue/domain/materials/configured-materials';
import { createProject } from '../../src/design/domain/project/project';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { BusinessProfile } from '../../src/setup/domain/business-profile';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { alone } from './rule-fixtures';
import { ownMaterialStock } from './own-material-stock';
import { changeParameters } from '../helpers/complete-profile';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';
import { worked } from '../helpers/worked';

/**
 * B72 with a business profile built here. Joinery's oak gets
 * a 6 mm backing beside its 8 mm one; a later version of the profile adds another 6 mm oak backing before it, another
 * retires it. A design that saved its drawer bottom keeps it; a design saved before B72 has it picked as it is read.
 */
const joinery = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
/** A complete profile's offer with `ids` moved from declined to allow (B91: each platform id is in one of them). */
const offering = (choice: { allow: string[]; declined: string[] }, ids: readonly string[]) =>
  ({ allow: [...choice.allow, ...ids], declined: choice.declined.filter(id => !ids.includes(id)) });
const own = joinery.collections.materials.own as { id: string }[];
const oakBacking = ownMaterialStock(own, 'oak-backing');
const backing6 = { ...oakBacking, id: 'oak-backing-6', name: 'Atelier Oak backing 6mm', thicknessMm: 6 };
const backing6New = { ...oakBacking, id: 'oak-backing-6-new', name: 'Atelier Oak backing 6mm, new batch', thicknessMm: 6 };
// A second backing family, made in 8 mm only until a later profile adds a 6 mm stock of it.
const walnutBacking = { ...oakBacking, id: 'walnut-backing', name: 'Atelier Walnut backing', code: 'ADB-WAL' };
const walnutBacking6 = { ...walnutBacking, id: 'walnut-backing-6', name: 'Atelier Walnut backing 6mm', thicknessMm: 6 };
const oak = ownMaterialStock(own, 'oak');
const oak25 = { ...oak, id: 'oak-25', name: 'Atelier Oiled Oak 25mm', thicknessMm: 25, zones: ['carcass'] };
const oak25New = { ...oak25, id: 'oak-25-new', name: 'Atelier Oiled Oak 25mm, new batch' };
// Sized before they are stamped, so joinery's wardrobe starting sizes are left out (as parameter-backs-catalog does).
// B91: left out means the registries' own starting size, stated.
const { parameters } = changeParameters(joinery, { wardrobeDefaultWidth: undefined, wardrobeDefaultHeight: undefined });
const PALETTE_BACKING = 'egger-u705-st9-backing-6';
const profileWith = (materials: object): BusinessProfile => deserializeBusinessProfile(JSON.stringify({
  ...joinery, parameters,
  collections: { ...joinery.collections, materials: {
    ...joinery.collections.materials,
    ...offering(joinery.collections.materials, ['egger-f416-st10', 'egger-f416-st10-backing-6', 'egger-h3157-st12', 'egger-h3157-st12-backing-6', 'egger-u705-st9', PALETTE_BACKING]), ...materials,
  } },
}));
const FIRST = profileWith({ own: [...own, backing6, oak25, walnutBacking] });
const ADDED = profileWith({ own: [...own, backing6New, backing6, oak25New, oak25, walnutBacking6, walnutBacking] });
const RETIRED = profileWith({ own: [...own, backing6, oak25, walnutBacking],
  retired: [...joinery.collections.materials.retired, 'b:joinery:oak-backing-6', 'b:joinery:oak-25'] });
const ASSETS = 'https://assets.example/joinery/';
const testCatalog = catalogFromSource({ business: 'joinery', profile: FIRST, assets: ASSETS });
const testStudio = studioContext(testCatalog);
/** The items of the profile version the page was opened with: a later visit reads designs under a later version. */
let current: StudioContext = testStudio;
const { sceneToProject, projectToScene } = createEditorMapper({ studioCtx: current });
/** Opens the page under a version of the profile: its catalog's items are the ones designs are read and built with. */
function install(profile: BusinessProfile) {
  const resolved = resolveCatalog(profile, { business: 'joinery', assets: ASSETS });
  assert.ok(resolved.ok);
  current = studioContext(resolved.catalog);
  return current;
}

const BACKING_8 = 'b:joinery:oak-backing', BACKING_6 = 'b:joinery:oak-backing-6', BACKING_6_NEW = 'b:joinery:oak-backing-6-new';
const drawers = { w: 160, h: 220, n: 2, secs: [[{ k: 'drawer', h: 20 }, { k: 'drawer', h: 20 }], [{ k: 'shelf', h: 40 }], [], [], [], []] };
const commands = (state: EditorDesign) => {
  const items = studioContext(testCatalog);
  return createDesignCommands(current, worked(() => state), { report: message => assert.fail(message) }, { fittings: undefined, items, limits: items.limits });
};
const bottoms = (design: EditorDesign) => makePiece(current, alone(design), 1)!.boards.filter(b => b.name === 'Box bottom').map(b => b.decorId);
/** Saved under the first profile, reopened under `profile` (installed), as a later visit opens it. */
function reopen(design: EditorDesign, profile: BusinessProfile): EditorDesign {
  const json = createProjectCodec({ studioCtx: install(FIRST) }).serializeProject(sceneToProject(createProject('b72', 'Saved stocks'), {
    activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, state: design, chosen: nothingChosen() }],
  }));
  return projectToScene(createProjectCodec({ studioCtx: install(profile) }).deserializeProject(json))!.wardrobes[0]!.state;
}
/** The saved bottom stays under a profile that adds a 6 mm stock before it and under one that retires it. */
function keepsBottom(design: EditorDesign, saved: string) {
  assert.equal(design.materials?.drawerBottomDecorId, saved);
  for (const [name, profile] of [['added', ADDED], ['retired', RETIRED]] as const) {
    const reopened = reopen(design, profile);
    assert.equal(reopened.materials?.drawerBottomDecorId, saved, `${name}: opens with its saved bottom`);
    const cut = bottoms(reopened);
    assert.ok(cut.length > 0, 'the drawers have bottoms');
    assert.deepEqual(new Set(cut), new Set([saved]), `${name}: every drawer bottom is cut from the saved stock`);
  }
  install(FIRST);
}

test('saved stocks · the backing chosen in the Finish panel saves its 6 mm bottom, which no later stock moves', () => {
  install(FIRST);
  const state = { ...createEditorState(testStudio), ...drawers } as EditorDesign;
  assert.equal(commands(state).setDecor('backing', BACKING_8), true);
  assert.equal(state.materials?.backingDecorId, BACKING_8);
  assert.deepEqual(new Set(bottoms(state)), new Set([BACKING_6]));
  // Today's read-time pick would move to the stock added before it: the saved one does not.
  install(ADDED);
  assert.equal(legacyDrawerBottomStock(current, BACKING_8), BACKING_6_NEW);
  keepsBottom(state, BACKING_6);
});

test('saved stocks · a backing with no 6 mm stock saves itself as the bottom, which a 6 mm stock added later never moves', () => {
  install(FIRST);
  const WALNUT = 'b:joinery:walnut-backing';
  const state = { ...createEditorState(testStudio), ...drawers } as EditorDesign;
  assert.equal(commands(state).setDecor('backing', WALNUT), true);
  assert.deepEqual(new Set(bottoms(state)), new Set([WALNUT]), 'cut from the 8 mm backing, as the read-time pick did');
  install(ADDED);
  assert.equal(legacyDrawerBottomStock(current, WALNUT), 'b:joinery:walnut-backing-6', 'today’s read-time pick would move');
  keepsBottom(state, WALNUT);
});

test('saved stocks · a designer palette saves its backing’s bottom', () => {
  install(FIRST);
  const plain = { ...createEditorState(testStudio), ...createInitialDesign(), ...drawers, materials: undefined, construction: undefined } as EditorDesign;
  assert.equal(commands(plain).applyDesignerPalette('light-oak-angora'), true);
  assert.equal(plain.materials?.backingDecorId, PALETTE_BACKING);
  keepsBottom(plain, PALETTE_BACKING);

  // A stock-backed piece takes the palette through applyBoardMaterial, and saves the bottom the same way.
  const backed = { ...createEditorState(testStudio), ...createInitialDesign(), ...drawers,
    materials: { ...defaultMaterials(), carcassDecorId: 'egger-f416-st10', frontDecorId: 'egger-h3157-st12', linkedDecors: false },
    construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 18, stockBacked: ['carcass'] } } as EditorDesign;
  assert.equal(commands(backed).applyDesignerPalette('light-oak-angora'), true);
  assert.equal(backed.materials?.backingDecorId, PALETTE_BACKING);
  keepsBottom(backed, PALETTE_BACKING);
});

test('saved stocks · the back thickness saves the new backing with its bottom', () => {
  install(FIRST);
  const state = { ...createEditorState(testStudio), ...drawers } as EditorDesign;
  assert.equal(commands(state).setDecor('backing', BACKING_6), true);
  assert.equal(state.materials?.drawerBottomDecorId, BACKING_6);
  const offered = studioContext(testCatalog).offered('materials').map(entry => entry.item);
  const thicker = BACK_THICKNESS.assign!(state, 8, current, { materials: offered }) as EditorDesign;
  assert.equal(thicker.materials?.backingDecorId, BACKING_8);
  assert.equal(thicker.construction?.backThicknessMm, 8);
  keepsBottom(thicker, BACKING_6);
});

test('saved stocks · a design saved before B72 opens and keeps today’s pick (legacyDrawerBottomStock)', () => {
  install(FIRST);
  const state = { ...createEditorState(testStudio), ...drawers } as EditorDesign;
  assert.equal(commands(state).setDecor('backing', BACKING_8), true);
  const { drawerBottomDecorId: _saved, ...before } = state.materials!;
  const old = { ...state, materials: before };
  const reopened = reopen(old, FIRST);
  assert.equal(reopened.materials?.drawerBottomDecorId, undefined);
  assert.equal(legacyDrawerBottomStock(current, BACKING_8), BACKING_6);
  assert.deepEqual(new Set(bottoms(reopened)), new Set([legacyDrawerBottomStock(current, BACKING_8)]));
  // The legacy path reads the installed catalog as the design is read: a stock added before it moves it, as before B72.
  const moved = reopen(old, ADDED);
  assert.deepEqual(new Set(bottoms(moved)), new Set([BACKING_6_NEW]));
  install(FIRST);
});

test('saved stocks · a saved bottom must be a stock of the backing’s family', () => {
  install(FIRST);
  const state = { ...createEditorState(testStudio), ...drawers } as EditorDesign;
  assert.equal(commands(state).setDecor('backing', BACKING_8), true);
  const wrong = { ...state, materials: { ...state.materials!, drawerBottomDecorId: PALETTE_BACKING } };
  assert.throws(() => reopen(wrong, FIRST), /Drawer bottom stock must belong to the backing material family/);
  install(FIRST);
});

const OAK = 'b:joinery:oak', OAK_25 = 'b:joinery:oak-25', OAK_25_NEW = 'b:joinery:oak-25-new';
/** A wardrobe in joinery's 18 mm oak whose first shelf was set to 25 mm before the carcass was stock-backed. */
const thickShelf = (): EditorDesign => {
  const design = { ...createEditorState(testStudio), ...createInitialDesign(), w: 80, n: 1, construction: undefined,
    secs: [[{ k: 'shelf', h: 30 }, { k: 'shelf', h: 30 }], [], [], [], [], []],
    materials: { ...defaultMaterials(), carcassDecorId: OAK, frontDecorId: 'egger-h3170-st12', linkedDecors: false } } as EditorDesign;
  design.secs[0]![0]!.thicknessMm = 25;
  return design;
};
const shelf25 = (design: EditorDesign) => cabinetBoards(current, design).filter(b => Math.abs(b.cut.thickness - 2.5) < 1e-6).map(b => b.decorId);

test('saved stocks · a part set before its role was stock-backed saves its stock, which no later stock moves', () => {
  install(FIRST);
  const offered = studioContext(testCatalog).offered('materials').map(entry => entry.item);
  const backed = CARCASS_THICKNESS.assign!(thickShelf(), 18, current, { materials: offered, onReject: (_, message) => assert.fail(message) }) as EditorDesign;
  assert.ok(backed.construction?.stockBacked?.includes('carcass'));
  assert.equal(backed.secs[0]![0]!.decorId, OAK_25, 'the shelf saves the oak’s 25 mm stock');
  assert.equal(backed.secs[0]![1]!.decorId, undefined, 'a shelf at the carcass thickness saves nothing');
  assert.deepEqual(shelf25(backed), [OAK_25]);
  const shelves = SHELF_THICKNESS.assign!(thickShelf(), 18, current, { materials: offered, onReject: (_, message) => assert.fail(message) }) as EditorDesign;
  assert.equal(shelves.secs[0]![0]!.decorId, OAK_25, 'the shelf thickness saves it too');
  install(ADDED);
  assert.equal(legacyPartStock(current, OAK, 25), OAK_25_NEW, 'today’s read-time pick would move');
  for (const [name, profile] of [['added', ADDED], ['retired', RETIRED]] as const) {
    const reopened = reopen(backed, profile);
    assert.equal(reopened.secs[0]![0]!.decorId, OAK_25, `${name}: opens with the shelf's saved stock`);
    assert.deepEqual(shelf25(reopened), [OAK_25], `${name}: its drawings board keeps it`);
  }
  install(FIRST);
});

test('saved stocks · a part with no stock to save refuses the assign', () => {
  install(FIRST);
  const offered = studioContext(testCatalog).offered('materials').map(entry => entry.item).filter(item => item.id !== OAK_25);
  let reason: string | undefined;
  assert.equal(CARCASS_THICKNESS.assign!(thickShelf(), 18, current, { materials: offered, onReject: r => { reason = r; } }), null);
  assert.equal(reason, 'missing-stock');
});

test('saved stocks · a part saved before B72 opens and keeps today’s pick (legacyPartStock)', () => {
  install(FIRST);
  const old = { ...thickShelf(), construction: { joints: 'confirmat', back: 'nailed', panelThicknessMm: 18, stockBacked: ['carcass'] } } as EditorDesign;
  const reopened = reopen(old, FIRST);
  assert.equal(reopened.secs[0]![0]!.decorId, undefined);
  assert.equal(legacyPartStock(current, OAK, 25), OAK_25);
  assert.deepEqual(shelf25(reopened), [OAK_25]);
  assert.deepEqual(shelf25(reopen(old, ADDED)), [OAK_25_NEW], 'the legacy pick reads the installed catalog, as before B72');
  install(FIRST);
});
