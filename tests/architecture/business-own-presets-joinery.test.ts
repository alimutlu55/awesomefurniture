import { pageCatalogOf } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appCatalog, appSpecOffer } from '../../src/app/audience';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { allowsPresetFitting, piecePreset, PIECE_PRESETS, presetChoice } from '../../src/furniture/domain/piece-presets';
import { sizeKindOf } from '../../src/furniture/domain/size-kinds';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { createProject } from '../../src/design/domain/project/project';
import { starterDesignFromUrl } from '../../src/ideas/domain/project/starter-design';
import { MENU_KINDS } from '../../src/design/domain/wardrobe/fittings';
import { POSSESSION_KEYS } from '../../src/design/domain/wardrobe/possessions';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { storagePieceSize } from '../../src/furniture/domain/catalog/stamp';
import { createPiecePresetArt } from '../../src/furniture/presentation/piece-preset-art';
import { alone } from './rule-fixtures';
import { cabinetPieceKind } from '../../src/layout/domain/pieces/piece-kinds';

/** B63 with joinery installed: its own storage preset, the Oak chest (a chest of drawers 100 cm wide, filed under Chests),
 * is offered, drawn, made, linked, saved and reopened after it is retired (own file: it installs a catalog for the whole
 * process). */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
const testPage = pageCatalogOf({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: '/businesses/joinery/' }), testCatalog = testPage.catalog;
const testStudio = studioContext(testCatalog);
const { piecePresetButtons, piecePresetArt } = createPiecePresetArt({ studioCtx: testStudio });
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: testStudio });

const OAK = 'b:joinery:oak-chest';
const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { studioCtx: testStudio }) };
};
const size = (design: { w: number; h: number; d: number }) => ({ w: design.w, h: design.h, d: design.d });

test('joinery own presets · the offer lists the Oak chest after the platform\'s, under Chests', () => {
  const offer = furnitureOffer(appCatalog(testPage));
  assert.deepEqual(offer.storagePresets.map(p => p.id), [...PIECE_PRESETS.map(p => p.id), OAK]);
  assert.ok(offer.offersPreset(OAK));
  assert.ok(offer.tiles.some(tile => tile.id === 'chests'));
  assert.equal(offer.categoryLabel('chests'), 'Commodes');
});

test('joinery own presets · the Add sheet shows an Oak chest card tagged chests, drawn 100 cm wide', () => {
  const offer = furnitureOffer(appCatalog(testPage)), html = piecePresetButtons(offer.storagePresets, preset => storagePieceSize(testStudio, preset));
  const card = html.split('</button>').find(button => button.includes(`data-add-piece="${OAK}"`));
  assert.ok(card, html);
  assert.match(card, /data-product-category="chests"/);
  assert.match(card, /<span>Oak chest<\/span>/);
  assert.deepEqual(storagePieceSize(testStudio, OAK), { w: 100, h: 90, d: 45 });
  const oak = piecePreset(testStudio, OAK)!;
  assert.ok(card.includes(piecePresetArt(oak, { w: 100, h: 90 })), 'drawn at the size it starts at');
  assert.ok(!card.includes(piecePresetArt(oak, { w: 80, h: 90 })), 'not at the chest\'s registry width');
});

test('joinery own presets · a new Oak chest is the chest of drawers under its name, 100 cm wide, and builds', () => {
  const { commands } = room(), chest = commands.addCabinet(false, 'regular', undefined, presetChoice(testStudio, 'chest'))!;
  const oak = commands.addCabinet(false, 'regular', undefined, presetChoice(testStudio, OAK))!;
  assert.equal(oak.name, `Oak chest ${oak.id}`);
  assert.equal(oak.state.piecePreset, OAK);
  assert.deepEqual(size(oak.state), { w: 100, h: chest.state.h, d: chest.state.d });
  assert.equal(sizeKindOf(testStudio, oak.state)?.key, 'chestPiece');
  assert.deepEqual(oak.state.construction?.sizeLimitsMm, chest.state.construction?.sizeLimitsMm, 'held to the chest\'s limits');
  const chestPreset = piecePreset(testStudio, 'chest')!, oakPreset = piecePreset(testStudio, OAK)!;
  for (const kind of MENU_KINDS) assert.equal(allowsPresetFitting(oakPreset, kind), allowsPresetFitting(chestPreset, kind), kind);
  for (const key of POSSESSION_KEYS) assert.equal(oak.state.profile.needs[key], chest.state.profile.needs[key], key);
  assert.equal(oak.state.doors, chest.state.doors);
  assert.equal(cabinetPieceKind(testStudio, oak.state).id, 'chest', 'a room piece of the chest\'s kind');
  assert.equal(cabinetPieceKind(testStudio, oak.state), cabinetPieceKind(testStudio, chest.state));
  const made = makePiece(testStudio, alone(oak.state), 1);
  assert.ok(made, 'Make takes it down');
  assert.deepEqual(verifyPiece(testStudio, made).map(d => d.kind + ': ' + d.what), []);
});

test('joinery own presets · ?starter=piece&preset=b:joinery:oak-chest opens an Oak chest', () => {
  const offer = appSpecOffer(testPage);
  const starter = starterDesignFromUrl(new URL(`https://example.test/editor/?starter=piece&preset=${OAK}`), furnitureOffer(appCatalog(testPage)));
  assert.deepEqual(starter, { kind: 'piece', preset: OAK });
  const project = buildStarterDesign(starter!, 'oak-starter', offer)!;
  assert.equal(project.name, 'My oak chest');
  const state = projectToScene(project)!.wardrobes[0]!.state;
  assert.equal(state.piecePreset, OAK);
  assert.equal(state.w, 100);
});

test('joinery own presets · D3: a saved Oak chest opens, sizes and resets as one after joinery retires it', () => {
  const { scene, commands } = room();
  commands.addCabinet(false, 'regular', undefined, presetChoice(testStudio, OAK));
  commands.setCabinetSize('w', 110);
  const saved = createProjectCodec({ studioCtx: studioContext(testCatalog) }).serializeProject(sceneToProject(createProject('p', 'Oak'), scene));
  // The next joinery version retires the Oak chest.
  const profile = JSON.parse(text) as { collections: Record<string, { retired?: string[] }> };
  profile.collections['piece-presets']!.retired = [OAK];
  const retired = resolveCatalog(deserializeBusinessProfile(JSON.stringify(profile)), { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(retired.ok, JSON.stringify(retired.ok || retired.problems));
  assert.equal(furnitureOffer(appCatalog(testPage)).offersPreset(OAK), true);
  // The page opened under that version reads and builds with its catalog.
  const retiredKnown = studioContext(retired.catalog);
  const { projectToScene } = createEditorMapper({ studioCtx: retiredKnown });
  const opened = projectToScene(createProjectCodec({ studioCtx: studioContext(retired.catalog) }).deserializeProject(saved))!;
  const state = opened.wardrobes[0]!.state;
  assert.equal(state.piecePreset, OAK);
  assert.equal(sizeKindOf(retiredKnown, state)?.key, 'chestPiece');
  assert.equal(piecePreset(retiredKnown, OAK)?.name, 'Oak chest');
  assert.equal(createSceneCommands(() => opened, { studioCtx: studioContext(retired.catalog) }).resetCabinet(), true);
  assert.equal(state.piecePreset, OAK);
  assert.deepEqual(size(state), { w: 110, h: 90, d: 45 });
  assert.equal(state.profile.needs.folded, piecePreset(retiredKnown, 'chest')!.holds.folded);
});
