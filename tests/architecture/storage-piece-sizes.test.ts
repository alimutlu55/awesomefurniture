import { constructionOf } from '../../src/catalogue/domain/make/saved-construction';
import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { PLATFORM_OFFER } from './platform-offer';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { type EditorCabinet, startingScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { PARAMETERS, param, type ParameterKey } from '../../src/furniture/domain/construction/parameters';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { PIECE_PRESETS, piecePreset, presetChoice, type PiecePreset, type PiecePresetId } from '../../src/furniture/domain/piece-presets';
import { SIZE_KINDS, sizeKindOf } from '../../src/furniture/domain/size-kinds';
import { createPiecePresetArt } from '../../src/furniture/presentation/piece-preset-art';
import { createProject } from '../../src/design/domain/project/project';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
const { piecePresetButtons } = createPiecePresetArt({ studioCtx: PLATFORM_STUDIO });
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const platformPort = studioContext(platformCatalog());

/** B53 in the public app: storage pieces (`PIECE_PRESETS`) made through the one creation path. */

/** What each creator made at ffeb11b4, before B53 (the Add sheet, `addPiece` and a starter link made the same piece). */
const before = (name: string, size: { w: number; h: number; d: number }, z: number, piecePreset: PiecePresetId,
  needs: { folded?: number; shoes?: number; small?: number }): EditorCabinet => ({
  id: 1, name, x: 0, y: 0, z, angle: 0,
  state: {
    ...size, n: 1, wt: [100, 100, 100, 100, 100, 100], secs: [[], [], [], [], [], []], dividers: [], fin: 'Oak', doors: 'none',
    profile: {
      needs: { short: 0, long: 0, pants: 0, folded: 0, shoes: 0, small: 0, handbags: 0, books: 0, ...needs },
      reach: 185, longDrop: 160, upper: 'none', drawers: 'auto', allowLift: false, density: 'comfort', growth: 15, jackets: 0,
      coats: 0, accessible: false, reachStd: 185, engaged: false,
    },
    proposal: null,
    materials: {
      carcassDecorId: 'egger-h1318-st10', frontDecorId: 'egger-h1318-st10', handleFinish: 'brushed_brass',
      internalAccessoryFinish: 'anodized_champagne', linkedDecors: true,
    },
    sel: 0, item: -1, divider: -1, space: null, open: false, piecePreset,
  },
});
/** The presets there were before B53; the dressings (B81) came after it and open furnished (dressings.test.ts). */
const BEFORE_B53: Partial<Record<PiecePresetId, EditorCabinet>> = {
  chest: before('Chest of drawers 1', { w: 80, h: 90, d: 45 }, 22.5, 'chest', { folded: 24, small: 30 }),
  sideboard: before('Sideboard 1', { w: 180, h: 75, d: 45 }, 22.5, 'sideboard', { small: 30 }),
  'tv-unit': before('TV unit 1', { w: 200, h: 50, d: 40 }, 20, 'tv-unit', { small: 24 }),
  'shoe-cabinet': before('Shoe cabinet 1', { w: 80, h: 120, d: 35 }, 17.5, 'shoe-cabinet', { shoes: 16 }),
};

const fromAddSheet = (id: PiecePresetId, empty = false) => {
  const scene = startingScene();
  return createSceneCommands(() => scene, { studioCtx: platformPort }).addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, id, empty));
};
const fromAddPiece = (id: PiecePresetId) => {
  const scene = startingScene(), added = createSceneCommands(() => scene, { studioCtx: platformPort }).addPiece({ family: 'cabinet', id });
  return scene.wardrobes.find(piece => String(piece.id) === added?.id);
};
/** A starter is a saved project: read back as JSON, without the keys the mapper leaves undefined. */
const fromStarter = (id: PiecePresetId) => {
  const project = buildStarterDesign({ kind: 'piece', preset: id }, 'starter', PLATFORM_OFFER), piece = project && projectToScene(project)?.wardrobes[0];
  return piece && JSON.parse(JSON.stringify(piece)) as EditorCabinet;
};

/** C5: a storage piece comes built, its drawers in overlay fronts; its empty carcass is the piece before B53 was, with them. */
const asSaved = (piece: EditorCabinet) => JSON.parse(JSON.stringify(piece)) as EditorCabinet;
const carcassOf = (id: PiecePresetId) => { const b = BEFORE_B53[id]!; return { ...b, state: { ...b.state, drawerFronts: 'overlay' as const } }; };
for (const preset of PIECE_PRESETS.filter(p => p.id in BEFORE_B53)) test(`storage pieces · a new ${preset.name} is the carcass it was before B53, built as its preset, from every creator`, () => {
  const empty = fromAddSheet(preset.id, true);
  assert.ok(empty);
  assert.deepEqual(asSaved(empty), carcassOf(preset.id), 'its empty carcass');
  const built = asSaved(fromAddSheet(preset.id)!);
  assert.ok(built.state.secs.flat().length > 0, 'it comes built');
  for (const [creator, make] of [['addPiece', fromAddPiece], ['starter link', fromStarter]] as const) {
    const piece = make(preset.id);
    assert.ok(piece, creator);
    assert.deepEqual(asSaved(piece), built, `${creator}: the piece the Add sheet adds`);
    assert.equal(piece.state.construction?.sizeLimitsMm, undefined, creator);
  }
});

const sizes = (design: EditorDesign) => {
  const { w, h, d } = furnitureModule(design).sizes(PLATFORM_STUDIO, design);
  return { w, h, d };
};
const scene = (piece: EditorCabinet) => ({ activeWardrobe: piece.id, nextWardrobeId: piece.id + 1, wardrobes: [piece] });

test('storage pieces · a size kind each, generated from PIECE_PRESETS after the kitchen units', () => {
  const storage = SIZE_KINDS.slice(-PIECE_PRESETS.length);
  assert.deepEqual(storage.map(kind => kind.key), ['chestPiece', 'sideboardPiece', 'tvUnitPiece', 'shoeCabinetPiece',
    'dressingHangingPiece', 'dressingDoublePiece', 'dressingDrawersPiece', 'dressingShoesPiece',
    // The ready-made rooms' pieces.
    'bookcasePiece', 'bookcaseCupboardPiece', 'wallShelvesPiece', 'wallCupboardPiece', 'displayCabinetPiece', 'drinksCabinetPiece',
    'deskPiece', 'storageBenchPiece', 'windowSeatPiece', 'lockersPiece', 'tallCupboardPiece', 'toyStoragePiece', 'changingUnitPiece',
    'bathroomTallPiece', 'mirrorCabinetPiece']);
  assert.deepEqual(storage.map(kind => kind.preset), PIECE_PRESETS.map(preset => preset.id));
  assert.equal(sizeKindOf(PLATFORM_STUDIO, { piecePreset: 'chest' })?.key, 'chestPiece');
  assert.equal(sizeKindOf(PLATFORM_STUDIO, { product: 'wardrobe', piecePreset: 'tv-unit' })?.key, 'tvUnitPiece');
  assert.equal(sizeKindOf(PLATFORM_STUDIO, { piecePreset: 'no-such-piece' }), undefined);
  // Each storage kind brings its own nine: a starting size and a lowest and highest value on each axis.
  const keys = new Set(PARAMETERS.map(p => p.key as string));
  for (const kind of storage) {
    for (const name of ['DefaultWidth', 'DefaultHeight', 'DefaultDepth', 'MinWidth', 'MaxWidth', 'MinHeight', 'MaxHeight', 'MinDepth', 'MaxDepth']) {
      assert.ok(keys.has(kind.key + name), kind.key + name);
    }
  }
});

test('storage pieces · fallbacks: the preset\'s size, and the wardrobe\'s range from as low as the piece is made', () => {
  const chest = createEditorState(platformPort, 'chest'), tv = createEditorState(platformPort, 'tv-unit');
  assert.equal(param(PLATFORM_STUDIO, chest, 'chestPieceDefaultWidth'), 800);
  assert.equal(param(PLATFORM_STUDIO, tv, 'tvUnitPieceDefaultHeight'), 500);
  assert.equal(param(PLATFORM_STUDIO, tv, 'tvUnitPieceMinHeight'), 500);
  assert.equal(param(PLATFORM_STUDIO, chest, 'chestPieceMinHeight'), 600);
  assert.equal(param(PLATFORM_STUDIO, chest, 'chestPieceMaxWidth'), 6000);
});

test('storage pieces · the kinds keep to themselves', () => {
  const wardrobe = createEditorState(platformPort), chest = createEditorState(platformPort, 'chest'), sideboard = createEditorState(platformPort, 'sideboard');
  const applies = (key: ParameterKey, design: EditorDesign) => PARAMETERS.find(entry => entry.key === key)!.appliesTo(design, PLATFORM_STUDIO);
  assert.equal(applies('wardrobeDefaultWidth', chest), false);
  assert.equal(applies('wardrobeMaxWidth', chest), false);
  assert.equal(applies('chestPieceDefaultWidth', chest), true);
  assert.equal(applies('chestPieceDefaultWidth', wardrobe), false);
  assert.equal(applies('chestPieceDefaultWidth', sideboard), false);
  assert.equal(applies('chestPieceMaxWidth', sideboard), false);
});

test('storage pieces · a TV unit may be resized back down to 50 cm, the others keep 60 and a tall one 180', () => {
  const heightAfter = (id: PiecePresetId, ...heights: number[]) => {
    const room = startingScene(), commands = createSceneCommands(() => room, { studioCtx: platformPort });
    const piece = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, id))!;
    return heights.map(h => { commands.setCabinetSize('h', h); return piece.state.h; });
  };
  assert.deepEqual(heightAfter('tv-unit', 55, 45), [55, 50], 'TV unit: 55, then held to its lowest');
  assert.deepEqual(heightAfter('chest', 55), [60]);
  assert.deepEqual(heightAfter('sideboard', 55), [60]);
  const room = startingScene(), commands = createSceneCommands(() => room, { studioCtx: platformPort });
  const shoes = commands.addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'shoe-cabinet'))!;
  commands.setCabinetSize('h', 200);
  assert.equal(shoes.state.h, 200);
  assert.deepEqual(sizes(shoes.state).h, [180, 300]);
});

test('storage pieces · a wardrobe is unchanged', () => {
  const wardrobe = createEditorState(platformPort);
  assert.equal(wardrobe.h, 230);
  assert.equal(sizeKindOf(PLATFORM_STUDIO, wardrobe)?.key, 'wardrobe');
  assert.deepEqual(sizes(wardrobe), { w: [20, 600], h: [180, 300], d: [15, 90] });
});

test('storage pieces · a chest\'s own record survives save and load; a project from before B53 loads with the storage range', () => {
  const chest = fromAddSheet('chest')!;
  chest.state.construction = constructionOf({ construction: { sizeLimitsMm: { kind: 'chestPiece', w: { max: 1200 } } } });
  const text = createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'Chest'), scene(chest)));
  const loaded = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text))!.wardrobes[0]!.state;
  assert.deepEqual(loaded.construction?.sizeLimitsMm, { kind: 'chestPiece', w: { max: 1200 } });
  assert.deepEqual(sizes(loaded), { w: [20, 120], h: [60, 300], d: [15, 90] });
  assert.equal(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(text)), text);
  // Saved before B53: a chest stamped with a wardrobe's record, or with none. Both take the platform's storage range.
  for (const construction of [{ sizeLimitsMm: { kind: 'wardrobe', w: { min: 1000, max: 3000 } } }, undefined]) {
    const old = fromAddSheet('chest')!;
    if (construction) old.state.construction = constructionOf({ construction });
    const back = projectToScene(createProjectCodec({ studioCtx: platformStudio() }).deserializeProject(createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'Old'), scene(old)))))!.wardrobes[0]!.state;
    assert.deepEqual(back.construction?.sizeLimitsMm, construction?.sizeLimitsMm);
    assert.deepEqual(sizes(back), { w: [20, 600], h: [60, 300], d: [15, 90] });
  }
});

test('storage pieces · the Add sheet says what a piece is for, not a size a business may change', () => {
  for (const preset of PIECE_PRESETS) assert.doesNotMatch(preset.description, /\d|×|\bcm\b/, preset.id);
  assert.match(piecePresetButtons(PIECE_PRESETS, id => piecePreset(PLATFORM_STUDIO, id)!.size), /title="Chest of drawers · Drawers for a bedroom"/);
});

test('storage pieces · a preset made lower than it starts still opens with everything it holds', () => {
  for (const preset of PIECE_PRESETS as readonly PiecePreset[]) {
    if (preset.leastHeight === undefined) continue;
    const scene = startingScene(), said: string[] = [], commands = createSceneCommands(() => scene, { studioCtx: platformPort, report: m => said.push(m) });
    const usual = commands.addCabinet(false, 'regular', undefined, { preset: preset.id })!, count = usual.state.secs.map(items => items.length);
    const low = commands.addCabinet(false, 'regular', undefined, { preset: preset.id, h: preset.leastHeight })!;
    assert.equal(low.state.h, preset.leastHeight, preset.id);
    assert.deepEqual(low.state.secs.map(items => items.length), count, `${preset.id}: ${said.join('; ')}`);
  }
});
