import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDesignCommands } from '../../src/planner/application/commands/design-commands';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { param } from '../../src/furniture/domain/construction/parameters';
import { ensureDrawerStock } from '../../src/furniture/domain/make/drawer-stock';
import { completeProfile } from '../helpers/complete-profile';
import { worked } from '../helpers/worked';

/**
 * B77 with a business profile built here (its own file: it installs a catalog for the whole process). Its limits sit
 * inside the platform's and the hardware's range: fronts 1.8–2.2 cm, drawer boxes 19–22 mm, backs 6–8 mm. Its own
 * materials come in thicknesses outside them. Choosing a material keeps to the limit, with the studio's message.
 */
const BOARD = {
  supplier: 'Bench and Board', surface: 'Oiled', category: 'natural_veneer', construction: 'plywood', edgeBandMm: 1,
  edgeBandMatching: 'matching', edgeBanding: '1mm matching lipping', grain: 'vertical', colour: '#b38b5d', description: 'Veneered plywood',
};
const own = [
  { id: 'oak', name: 'Bench Oak', code: 'BB-OAK', zones: ['fronts'], thicknessMm: 18 },
  { id: 'oak-22', name: 'Bench Oak 22mm', code: 'BB-OAK', zones: ['fronts'], thicknessMm: 22 },
  { id: 'oak-25', name: 'Bench Oak 25mm', code: 'BB-OAK', zones: ['fronts'], thicknessMm: 25 },
  { id: 'walnut-25', name: 'Bench Walnut 25mm', code: 'BB-WAL', zones: ['fronts'], thicknessMm: 25 },
  { id: 'birch', name: 'Bench Birch', code: 'BB-BIR', zones: ['carcass', 'drawers'], thicknessMm: 18 },
  { id: 'birch-22', name: 'Bench Birch 22mm', code: 'BB-BIR', zones: ['drawers'], thicknessMm: 22 },
  { id: 'birch-25', name: 'Bench Birch 25mm', code: 'BB-BIR', zones: ['drawers'], thicknessMm: 25 },
  { id: 'pine', name: 'Bench Pine', code: 'BB-PIN', zones: ['carcass', 'drawers'], thicknessMm: 18 },
  { id: 'pine-25', name: 'Bench Pine 25mm', code: 'BB-PIN', zones: ['carcass'], thicknessMm: 25 },
  { id: 'backing-4', name: 'Bench backing 4mm', code: 'BB-BAK', zones: ['backing'], thicknessMm: 4 },
  { id: 'backing-8', name: 'Bench backing 8mm', code: 'BB-BAK', zones: ['backing'], thicknessMm: 8 },
].map(item => ({ ...BOARD, ...item }));
const profile = completeProfile({
  studio: { name: 'Bench and Board' },
  parameters: {
    frontThickness: { min: 1.8, max: 2.2, defaults: { wardrobe: 1.8, kitchen: 1.8 } },
    drawerThickness: { min: 19, max: 22, defaults: { wardrobe: 22, kitchen: 22 } },
    backThickness: { min: 6, max: 8 },
  },
  collections: { materials: {
    own, allow: ['egger-f416-st10', 'egger-f416-st10-backing-6', 'egger-h3157-st12', 'egger-h3157-st12-backing-6', 'egger-u705-st9', 'egger-u705-st9-backing-6', 'agc-glass-planibel-grey-float'],
    defaults: { fronts: { wardrobe: 'b:bench:oak', kitchen: 'b:bench:oak' }, carcass: { wardrobe: 'b:bench:birch', kitchen: 'b:bench:birch' } },
  } },
});
const testCatalog = catalogFromSource({ business: 'bench', profile: profile as never });
const testStudio = studioContext(testCatalog);
const catalog = studioContext(testCatalog);
const FRONTS = 'Bench and Board: Front thickness is 1.8–2.2 cm here.';
const DRAWERS = 'Bench and Board: Drawer box thickness is 19–22 mm here.';
const BACKS = 'Bench and Board: Back thickness is 6–8 mm here.';

const commands = (state: EditorDesign, said: string[]) =>
  createDesignCommands(testStudio, worked(() => state), { report: message => { said.push(message); } }, { fittings: undefined, items: catalog, limits: catalog.limits });
/** A new wardrobe under the studio (stamped: its fronts are cut from the 18 mm oak), with hinged doors. */
const wardrobe = () => ({ ...createEditorState(testStudio), doors: 'hinged' }) as EditorDesign;
/** A wardrobe saved before the business limited its drawer boxes: no saved construction, two drawers, 18 mm boxes. */
const savedWithDrawers = () => ({
  ...createEditorState(testStudio), construction: undefined, n: 2,
  secs: [[{ k: 'drawer', h: 20 }, { k: 'drawer', h: 20 }], [], [], [], [], []],
  materials: { ...createEditorState(testStudio).materials!, carcassDecorId: 'b:bench:birch', frontDecorId: 'b:bench:oak', linkedDecors: false, drawerDecorId: undefined },
}) as EditorDesign;
const snapshot = (design: EditorDesign) => JSON.stringify({ materials: design.materials, construction: design.construction, frontThickness: design.frontThickness, doors: design.doors });

test('material limits · a wardrobe\'s stock-backed fronts: a 25 mm front is refused with the studio\'s name, a 22 mm one taken', () => {
  const state = wardrobe(), said: string[] = [];
  assert.ok(state.construction?.stockBacked?.includes('front'), 'the stamp cuts the fronts from the oak');
  assert.equal(state.frontThickness, 1.8);
  const before = snapshot(state);
  assert.equal(commands(state, said).setDecor('fronts', 'b:bench:oak-25'), false);
  assert.deepEqual(said, [FRONTS]);
  assert.equal(snapshot(state), before, 'nothing changes');
  assert.equal(commands(state, said).setDecor('fronts', 'b:bench:oak-22'), true, said.at(-1));
  assert.equal(state.frontThickness, 2.2);
  assert.equal(state.materials?.frontDecorId, 'b:bench:oak-22');
});

test('material limits · a kitchen base unit\'s stock-backed fronts: 25 mm refused with the studio\'s name, 22 mm taken', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 }, said: string[] = [];
  const room = createSceneCommands(() => scene, { report: message => { said.push(message); }, studioCtx: catalog });
  const base = room.addKitchenUnit('base')!;
  assert.ok(base.state.construction?.stockBacked?.includes('front'));
  const before = snapshot(base.state);
  assert.equal(room.setCabinetFinish(base, 'fronts', 'b:bench:oak-25'), false);
  assert.deepEqual(said, [FRONTS]);
  assert.equal(snapshot(base.state), before);
  assert.equal(room.setCabinetFinish(base, 'fronts', 'b:bench:oak-22'), true, said.at(-1));
  assert.equal(base.state.frontThickness, 2.2);
});

test('material limits · drawer boxes: a 25 mm drawer material is refused with the studio\'s name, a 22 mm one taken', () => {
  const state = savedWithDrawers(), said: string[] = [];
  assert.equal(param(testStudio, state, 'drawerThickness'), 18, 'saved before the limit: 18 mm boxes open and stay (D3)');
  const before = snapshot(state);
  assert.equal(commands(state, said).setDecor('drawers', 'b:bench:birch-25'), false);
  assert.deepEqual(said, [DRAWERS]);
  assert.equal(snapshot(state), before);
  assert.equal(commands(state, said).setDecor('drawers', 'b:bench:birch-22'), true, said.at(-1));
  assert.equal(param(testStudio, state, 'drawerThickness'), 22);
});

test('material limits · the back: a 4 mm backing is refused with the studio\'s name, an 8 mm one taken', () => {
  const state = wardrobe(), said: string[] = [];
  assert.equal(param(testStudio, state, 'backThickness'), 6);
  const before = snapshot(state);
  assert.equal(commands(state, said).setDecor('backing', 'b:bench:backing-4'), false);
  assert.deepEqual(said, [BACKS]);
  assert.equal(snapshot(state), before);
  assert.equal(commands(state, said).setDecor('backing', 'b:bench:backing-8'), true, said.at(-1));
  assert.equal(param(testStudio, state, 'backThickness'), 8);
});

test('material limits · a palette whose drawer stock falls outside is refused whole, with one message', () => {
  const state = savedWithDrawers(), said: string[] = [];
  assert.equal(commands(state, said).setDecor('drawers', 'b:bench:birch-22'), true, said.at(-1));
  assert.equal(param(testStudio, state, 'drawerThickness'), 22);
  // The palette's drawers are cut from its body, an 18 mm board: the boxes would become 18 mm.
  const before = snapshot(state);
  assert.equal(commands(state, said).applyDesignerPalette('light-oak-angora'), false);
  assert.deepEqual(said, [DRAWERS]);
  assert.equal(snapshot(state), before, 'materials and construction unchanged');
});

/** A wardrobe saved before the limit with a stock-backed 25 mm carcass that its drawer boxes follow, and no drawers yet. */
const thickCarcass = () => ({
  ...createEditorState(testStudio), n: 2, secs: [[], [], [], [], [], []],
  construction: { joints: 'confirmat', back: 'nailed', stockBacked: ['carcass'] },
  materials: { ...createEditorState(testStudio).materials!, carcassDecorId: 'b:bench:pine-25', frontDecorId: 'b:bench:oak', linkedDecors: false, drawerDecorId: undefined },
}) as EditorDesign;

test('material limits · giving a piece drawers can change its drawer box thickness (ensureDrawerStock)', () => {
  const state = thickCarcass(), offered = catalog.offered('materials').map(entry => entry.item);
  assert.equal(param(testStudio, state, 'drawerThickness'), 25, 'the boxes follow the 25 mm carcass');
  const drawn = ensureDrawerStock(testStudio, state, offered);
  assert.ok(drawn.ok);
  // The 25 mm pine is not made for drawers, and its family has no 25 mm drawer stock: the boxes take its 18 mm one.
  assert.equal(drawn.value.materials?.drawerDecorId, 'b:bench:pine');
  assert.equal(param(testStudio, drawn.value, 'drawerThickness'), 18);
});

test('material limits · adding a drawer that would cut 18 mm boxes is refused with the studio\'s name', () => {
  const state = thickCarcass(), said: string[] = [];
  const before = snapshot(state);
  commands(state, said).addMod('drawer');
  assert.deepEqual(said, [DRAWERS]);
  assert.equal(snapshot(state), before);
  assert.ok(state.secs.flat().every(item => item.k !== 'drawer'));
});

test('material limits · a piece saved with 2.5 cm fronts takes another 25 mm front (a refinish), and may move inside', () => {
  const state = wardrobe(), said: string[] = [];
  // Saved before the business narrowed its fronts: cut from the 25 mm oak (D3).
  Object.assign(state, { frontThickness: 2.5, materials: { ...state.materials!, frontDecorId: 'b:bench:oak-25' } });
  assert.ok(state.construction?.stockBacked?.includes('front'));
  assert.equal(commands(state, said).setDecor('fronts', 'b:bench:walnut-25'), true, said.at(-1));
  assert.equal(state.materials?.frontDecorId, 'b:bench:walnut-25');
  assert.equal(state.frontThickness, 2.5, 'the thickness is unchanged, so nothing is asked');
  assert.equal(commands(state, said).setOwnDecor('fronts', 'b:bench:oak-25'), true, said.at(-1));
  assert.equal(commands(state, said).setDecor('fronts', 'b:bench:oak'), true, said.at(-1));
  assert.equal(state.frontThickness, 1.8);
  assert.deepEqual(said, []);
});

test('material limits · setOwnDecor keeps to the limit too', () => {
  const state = wardrobe(), said: string[] = [];
  assert.equal(commands(state, said).setOwnDecor('fronts', 'b:bench:oak-25'), false);
  assert.deepEqual(said, [FRONTS]);
  assert.equal(state.frontThickness, 1.8);
});

test('material limits · glass keeps its own thickness: a glass front is taken on fronts that follow their material', () => {
  // Saved with no front thickness of its own: the fronts are as thick as their material.
  const plain = () => ({ ...wardrobe(), frontThickness: undefined, construction: undefined }) as EditorDesign;
  const state = plain(), said: string[] = [];
  assert.equal(param(testStudio, state, 'frontThickness'), 1.8);
  assert.equal(commands(state, said).setDecor('fronts', 'agc-glass-planibel-grey-float'), true, said.at(-1));
  assert.equal(param(testStudio, state, 'frontThickness'), 0.6, 'the glass\'s own 6 mm, outside the board limit and not asked');
  assert.deepEqual(said, []);
  // A board front is still asked.
  const board = plain();
  assert.equal(commands(board, said).setDecor('fronts', 'b:bench:oak-25'), false);
  assert.deepEqual(said, [FRONTS]);
  assert.equal(param(testStudio, board, 'frontThickness'), 1.8);
});
