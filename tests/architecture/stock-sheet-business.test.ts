import type { DrawingInput } from '../../src/furniture/domain/placed-piece';
import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { parameter } from '../../src/furniture/domain/construction/parameters';
import { cabinetBoards } from '../../src/furniture/domain/boards/cabinet-boards';
import { validateForManufacture } from '../../src/checks/domain/drawings/manufacturing-validation';
import { buildModel } from '../../src/checks/domain/build-model';
import { passport } from '../../src/checks/domain/passport';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { cutLayout, pieceCutLayout } from '../../src/build/domain/make-cut-layout';
import { makePiece } from '../../src/build/domain/make-parts';
import { PLATFORM_SHEET, stockSheetOf } from '../../src/furniture/domain/make/stock-sheet';
import { createProject } from '../../src/design/domain/project/project';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { parameterSchema } from '../../src/saving/infrastructure/serialization/parameter-schema';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { cuttingTab } from '../../src/documents/presentation/make/make-panel-tabs';
import { editorState } from '../fixtures/parameter-designs';
import { completeProfile } from '../helpers/complete-profile';
import { withStamp } from '../helpers/platform-catalog';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

/**
 * B16 with a workshop that buys 3050 × 1300 sheets and cuts with a 3.2 mm blade: new wardrobes are stamped with its sheet,
 * and the cut layout, the split over a partition and the passport read it, while the parts stay the
 * public app's. Own file: it installs a catalog for the whole process.
 */
const PROFILE = completeProfile({
  parameters: { stockLength: { defaults: { wardrobe: 3050 } }, stockWidth: { defaults: { wardrobe: 1300 } }, sawKerf: { defaults: { wardrobe: 3.2 } } },
});
const testCatalog = catalogFromSource({ business: 'sheet-shop', profile: PROFILE });
const testStudio = studioContext(testCatalog);
const { sceneToProject } = createEditorMapper({ studioCtx: testStudio });

const BUSINESS_SHEET = { length: 3050, width: 1300, kerf: 3.2, trim: 10 };
const stamped = (): EditorDesign => {
  const { design, skipped } = stampNewPiece(testStudio, createInitialDesign());
  assert.deepEqual(skipped, []);
  return design;
};
const sized = (design: EditorDesign, over: Partial<EditorDesign>): EditorDesign => ({ ...design, ...over });
const publicWardrobe = (over: Partial<EditorDesign>) => sized(createInitialDesign(), over);
const alone = (design: EditorDesign): DrawingInput => ({ pieces: [{ id: 1, name: 'W', x: 0, y: 0, z: 0, angle: 0, design }] });
const make = (design: EditorDesign) => makePiece(testStudio, alone(design), 1)!;
const percent = (layout: ReturnType<typeof cutLayout>) => layout.sheets.map(s => Math.round(s.used * 100));
const oversize = (design: EditorDesign) => pieceCutLayout(testStudio, make(design)).oversize;
const documentOf = (design: EditorDesign) => sceneToProject(createProject('p', 'Sheets'), { activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'Piece', x: 0, y: 0, z: 0, angle: 0, state: editorState(design), chosen: nothingChosen() }] });
const stepMessage = /Use a multiple of 0\.1 mm from 1 mm\./;

test('stock sheet · a new wardrobe is stamped with the business sheet; the trim it does not set stays the platform\'s', () => {
  const design = stamped();
  assert.equal(design.construction?.stockLengthMm, 3050);
  assert.equal(design.construction?.stockWidthMm, 1300);
  assert.equal(design.construction?.sawKerfMm, 3.2);
  assert.equal(design.construction?.stockTrimMm, undefined);
  assert.deepEqual(stockSheetOf(design), BUSINESS_SHEET);
  assert.deepEqual(stockSheetOf(createInitialDesign()), PLATFORM_SHEET, 'a piece that saves none reads the platform sheet');
  assert.deepEqual(stockSheetOf({ construction: { sawKerfMm: 3.2 } }), { ...PLATFORM_SHEET, kerf: 3.2 }, 'a kerf alone keeps the platform size');
});

test('stock sheet · at 120 × 200 × 60 the parts are the public ones, laid on 3 business sheets where the public app uses 2', () => {
  const size = { w: 120, h: 200, d: 60 };
  const business = sized(stamped(), size), plain = publicWardrobe(size);
  const mine = make(business), theirs = make(plain);
  assert.equal(theirs.parts.length, 8);
  assert.deepEqual(mine.parts, theirs.parts, 'numbers, sizes, holes and boards');
  const layout = pieceCutLayout(testStudio, mine), today = pieceCutLayout(testStudio, theirs);
  assert.deepEqual(percent(today), [70, 38]);
  assert.deepEqual(percent(layout), [62, 40, 56]);
  assert.deepEqual(layout.oversize, []);
  assert.ok(layout.sheets.every(s => JSON.stringify(s.stock) === JSON.stringify(BUSINESS_SHEET)));
  assert.ok(today.sheets.every(s => s.stock === PLATFORM_SHEET || JSON.stringify(s.stock) === JSON.stringify(PLATFORM_SHEET)));
  assert.deepEqual(validateForManufacture(testStudio, alone(business)).findings, validateForManufacture(testStudio, alone(plain)).findings);
  const p = passport(testStudio, buildModel(testStudio, alone(business))), partArea = mine.parts.reduce((s, q) => s + q.boards.length * q.cut.length * q.cut.width * 100, 0);
  assert.equal(p.sheets, 3);
  assert.equal(p.yield, partArea / (3 * 3050 * 1300));
  assert.equal(passport(testStudio, buildModel(testStudio, alone(plain))).sheets, 2);
});

test('stock sheet · at 200 × 230 × 60 one bay\'s back is larger than the trimmed business sheet; two bays split it', () => {
  const one = sized(stamped(), { w: 200, h: 230, d: 60, n: 1, wt: [1] });
  assert.equal(oversize(one).length, 1, 'the cut layout lists the back as longer than a sheet');
  assert.deepEqual(validateForManufacture(testStudio, alone(one)).findings.filter(f => f.message.includes('sheet')), [], 'and nothing is refused for it');
  assert.equal(cabinetBoards(testStudio, one).length, 9);
  assert.equal(cabinetBoards(testStudio, one).filter(b => b.stock === 'back').length, 1);
  assert.deepEqual(oversize(publicWardrobe({ w: 200, h: 230, d: 60, n: 1, wt: [1] })), [], 'the public sheet takes it');

  const two = sized(stamped(), { w: 200, h: 230, d: 60, n: 2, wt: [1, 1] });
  const backs = cabinetBoards(testStudio, two).filter(b => b.stock === 'back');
  assert.equal(backs.length, 2, 'the back is split over the partition');
  assert.equal(cabinetBoards(testStudio, two).length, 11);
  assert.equal(cabinetBoards(testStudio, publicWardrobe({ w: 200, h: 230, d: 60, n: 2, wt: [1, 1] })).length, 10, 'the public sheet keeps one back');
  assert.deepEqual(oversize(two), []);
});

test('stock sheet · a kitchen profile stamps every unit with boards, never a sink or hob', () => {
  const result = resolveCatalog(completeProfile({ parameters: { stockWidth: { defaults: { kitchen: 1300 } } } }), { business: 'kitchen-sheets' });
  assert.ok(result.ok);
  for (const unit of ['base', 'filler', 'end-panel', 'shelf'] as const) {
    assert.equal(stampNewPiece(withStamp(testStudio, result.catalog), createKitchenDesign(testStudio, unit)).design.construction?.stockWidthMm, 1300, unit);
  }
  for (const unit of ['sink-top', 'hob-top'] as const) {
    assert.equal(stampNewPiece(withStamp(testStudio, result.catalog), createKitchenDesign(testStudio, unit)).design.construction?.stockWidthMm, undefined, unit);
  }
});

test('stock sheet · a scene of a public and a stamped piece joins each group\'s sheets, each with its own size and area', () => {
  const size = { w: 120, h: 200, d: 60 };
  const plain = publicWardrobe(size), business = sized(stamped(), size);
  const input: DrawingInput = { pieces: [
    { id: 1, name: 'A', x: 0, y: 0, z: 0, angle: 0, design: plain },
    { id: 2, name: 'B', x: 200, y: 0, z: 0, angle: 0, design: business },
  ] };
  const model = buildModel(testStudio, input), p = passport(testStudio, model);
  assert.equal(p.sheets, 5);
  assert.deepEqual(p.layout.sheets.map(s => [s.stock.length, s.stock.width, s.stock.kerf]),
    [[2800, 2070, 4], [2800, 2070, 4], [3050, 1300, 3.2], [3050, 1300, 3.2], [3050, 1300, 3.2]]);
  assert.deepEqual(percent(p.layout), [70, 38, 62, 40, 56]);
  // Numbered once across the scene: the second piece's parts follow the first's.
  assert.ok(p.layout.sheets.slice(0, 2).every(s => s.parts.every(q => q.n <= 8)));
  assert.ok(p.layout.sheets.slice(2).every(s => s.parts.every(q => q.n > 8)));
  const partArea = model.pieces.reduce((s, q) => s + q.make.parts.reduce((t, r) => t + r.boards.length * r.cut.length * r.cut.width * 100, 0), 0);
  assert.equal(p.yield, partArea / (2 * 2800 * 2070 + 3 * 3050 * 1300));
});

test('stock sheet · a 3.2 mm kerf is accepted by the profile, the stamp and the saved file; 3.25 is refused', () => {
  const profile = (kerf: number) => resolveCatalog(completeProfile({ parameters: { sawKerf: { defaults: { wardrobe: kerf } } } }), { business: 'kerf' });
  assert.ok(profile(3.2).ok);
  const refused = profile(3.25);
  assert.ok(!refused.ok);
  assert.deepEqual(refused.ok ? [] : refused.problems, [{ path: 'parameters.sawKerf.defaults.wardrobe', message: 'must be a multiple of 0.1 from 1' }]);

  const kerf = parameter('sawKerf');
  assert.equal(kerf.assign!(createInitialDesign(), 3.2, testStudio)?.construction?.sawKerfMm, 3.2);
  assert.equal(kerf.assign!(createInitialDesign(), 3.25, testStudio)?.construction?.sawKerfMm, undefined, 'the saved format keeps no value off the step');
  assert.equal(constructionOf({ construction: { sawKerfMm: 3.25 } }).sawKerfMm, undefined);

  const doc = JSON.parse(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(stamped()))) as Record<string, any>;
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).parseProject(doc).wardrobes[0]!.construction?.sawKerfMm, 3.2);
  doc.wardrobes[0].construction.sawKerfMm = 3.25;
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(doc), stepMessage);
});

test('stock sheet · a whole step is unchanged: a handle height of 805 is refused, 800 accepted', () => {
  const profile = (mm: number) => resolveCatalog(completeProfile({ parameters: { handleHeight: { defaults: { wardrobe: mm } } } }), { business: 'handles' });
  assert.ok(profile(800).ok);
  assert.ok(!profile(805).ok);
  assert.equal(constructionOf({ construction: { handleHeightMm: 805 } }).handleHeightMm, undefined);
  assert.equal(constructionOf({ construction: { handleHeightMm: 800 } }).handleHeightMm, 800);
  const doc = JSON.parse(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(createInitialDesign()))) as Record<string, any>;
  doc.wardrobes[0].construction = { joints: 'confirmat', back: 'nailed', handleHeightMm: 800 };
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).parseProject(doc).wardrobes[0]!.construction?.handleHeightMm, 800);
  doc.wardrobes[0].construction.handleHeightMm = 805;
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(doc), /Use a multiple of 10 mm from 800 mm\./);
});

test('stock sheet · a wardrobe with all four saves, opens and saves again byte for byte; one with none lays out as today', () => {
  const four = { ...createInitialDesign(), construction: { joints: 'confirmat', back: 'nailed', stockLengthMm: 4100, stockWidthMm: 2070, sawKerfMm: 3.2, stockTrimMm: 15 } } as EditorDesign;
  const text = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(four));
  const reopened = createProjectCodec({ studioCtx: platformStudio() }).parseProject(JSON.parse(text)).wardrobes[0]!;
  assert.deepEqual(stockSheetOf(reopened), { length: 4100, width: 2070, kerf: 3.2, trim: 15 });
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text)), text);

  const none = publicWardrobe({ w: 120, h: 200, d: 60 }), plainText = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(none));
  assert.doesNotMatch(plainText, /stockLengthMm|stockWidthMm|sawKerfMm|stockTrimMm/);
  const opened = createProjectCodec({ studioCtx: platformStudio() }).parseProject(JSON.parse(plainText)).wardrobes[0]!;
  assert.deepEqual(stockSheetOf(opened), PLATFORM_SHEET);
  const parts = make(none).parts;
  assert.deepEqual(pieceCutLayout(testStudio, make(none)), cutLayout(testStudio, parts, PLATFORM_SHEET));
});

test('stock sheet · the public Cutting tab captions the platform sheet and draws 2 sheets; the business tab its own', () => {
  const plain = make(publicWardrobe({ w: 120, h: 200, d: 60 })), business = make(sized(stamped(), { w: 120, h: 200, d: 60 }));
  const tab = cuttingTab(pieceCutLayout(testStudio, plain), stockSheetOf(plain.piece.design), () => 'Oak');
  assert.match(tab, /^<p class="make-sub" translate="no">2800 × 2070 mm · ✂ 4 mm<\/p>/);
  assert.equal(tab.match(/<svg class="make-stock"/g)?.length, 2);
  assert.match(tab, /viewBox="0 0 360 266\.1"/, 'drawn by the platform sheet: 360 × 2070 / 2800');
  const mine = cuttingTab(pieceCutLayout(testStudio, business), stockSheetOf(business.piece.design), () => 'Oak');
  assert.match(mine, /^<p class="make-sub" translate="no">3050 × 1300 mm · ✂ 3\.2 mm<\/p>/);
  assert.equal(mine.match(/<svg class="make-stock"/g)?.length, 3);
  assert.match(mine, /viewBox="0 0 360 153\.4"/, 'drawn by its own sheet: 360 × 1300 / 3050');
});

test('stock sheet · a whole-millimetre step stays exact: a value off the whole millimetre is refused everywhere', () => {
  const off = 800.0000005;
  assert.ok(!resolveCatalog(completeProfile({ parameters: { handleHeight: { defaults: { wardrobe: off } } } }), { business: 'exact' }).ok);
  assert.equal(constructionOf({ construction: { handleHeightMm: off } }).handleHeightMm, undefined);
  assert.equal(parameter('handleHeight').assign!(createInitialDesign(), off, testStudio)?.construction?.handleHeightMm, undefined);
  assert.ok(!parameterSchema(parameter('handleHeight')).safeParse(off).success);
  assert.ok(parameterSchema(parameter('sawKerf')).safeParse(3.2).success);
  assert.ok(!parameterSchema(parameter('sawKerf')).safeParse(3.25).success);
  assert.equal(constructionOf({ construction: { sawKerfMm: 3.2 } }).sawKerfMm, 3.2);
});

test('edgebander pre-mill · a piece with one saves and opens with it; one with none saves none; off the step is refused', () => {
  const milled = { ...createInitialDesign(), construction: { joints: 'confirmat', back: 'nailed', edgePreMillMm: 0.5 } } as EditorDesign;
  const text = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(milled));
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).parseProject(JSON.parse(text)).wardrobes[0]!.construction?.edgePreMillMm, 0.5);
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text)), text);
  assert.doesNotMatch(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(documentOf(publicWardrobe({ w: 120, h: 200, d: 60 }))), /edgePreMillMm/);
  const doc = JSON.parse(text);
  doc.wardrobes[0].construction.edgePreMillMm = 0.55;
  assert.throws(() => createProjectCodec({ studioCtx: platformStudio() }).parseProject(doc), /Use a multiple of 0\.1 mm from 0 mm\./);
});
