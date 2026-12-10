import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appCatalog, appSpecOffer } from '../../src/app/audience';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { buildStarterDesign } from '../../src/application/projects/build-starter-design';
import { projectToScene, sceneToProject } from '../../src/application/projects/editor-mapper';
import type { EditorScene } from '../../src/application/projects/editor-scene';
import { activeCatalog, installCatalog } from '../../src/domain/catalog/active-catalog';
import { useInstalledItems } from '../../src/domain/catalog/installed-items';
import { knownItems } from '../../src/domain/catalog/known-items';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { allowsPresetFitting, piecePreset, PIECE_PRESETS, presetChoice } from '../../src/domain/furniture/piece-presets';
import { sizeKindOf } from '../../src/domain/furniture/size-kinds';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { createProject } from '../../src/domain/project/project';
import { starterDesignFromUrl } from '../../src/domain/project/starter-design';
import { MENU_KINDS } from '../../src/domain/wardrobe/fittings';
import { POSSESSION_KEYS } from '../../src/domain/wardrobe/possessions';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { deserializeProject, serializeProject } from '../../src/infrastructure/serialization/project-codec';
import { storagePieceSize } from '../../src/domain/catalog/stamp';
import { piecePresetArt, piecePresetButtons } from '../../src/presentation/editor/piece-preset-art';
import { alone } from './rule-fixtures';
import { cabinetPieceKind } from '../../src/domain/pieces/piece-kinds';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
const installedPort = () => catalogPort(activeCatalog());

/** B63 with joinery installed: its own storage preset, the Oak chest (a chest of drawers 100 cm wide, filed under Chests),
 * is offered, drawn, made, linked, saved and reopened after it is retired (own file: it installs a catalog for the whole
 * process). */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
installCatalog({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: '/businesses/joinery/' });

const OAK = 'b:joinery:oak-chest';
const room = () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  return { scene, commands: createSceneCommands(() => scene, { catalog: installedPort() }) };
};
const size = (design: { w: number; h: number; d: number }) => ({ w: design.w, h: design.h, d: design.d });

test('joinery own presets · the offer lists the Oak chest after the platform\'s, under Chests', () => {
  const offer = furnitureOffer(appCatalog());
  assert.deepEqual(offer.storagePresets.map(p => p.id), [...PIECE_PRESETS.map(p => p.id), OAK]);
  assert.ok(offer.offersPreset(OAK));
  assert.ok(offer.tiles.some(tile => tile.id === 'chests'));
  assert.equal(offer.categoryLabel('chests'), 'Commodes');
});

test('joinery own presets · the Add sheet shows an Oak chest card tagged chests, drawn 100 cm wide', () => {
  const offer = furnitureOffer(appCatalog()), html = piecePresetButtons(offer.storagePresets, preset => storagePieceSize(preset, installedPort().stamp));
  const card = html.split('</button>').find(button => button.includes(`data-add-piece="${OAK}"`));
  assert.ok(card, html);
  assert.match(card, /data-product-category="chests"/);
  assert.match(card, /<span>Oak chest<\/span>/);
  assert.deepEqual(storagePieceSize(OAK, installedPort().stamp), { w: 100, h: 90, d: 45 });
  const oak = piecePreset(OAK)!;
  assert.ok(card.includes(piecePresetArt(oak, { w: 100, h: 90 })), 'drawn at the size it starts at');
  assert.ok(!card.includes(piecePresetArt(oak, { w: 80, h: 90 })), 'not at the chest\'s registry width');
});

test('joinery own presets · a new Oak chest is the chest of drawers under its name, 100 cm wide, and builds', () => {
  const { commands } = room(), chest = commands.addCabinet(false, 'regular', undefined, presetChoice('chest'))!;
  const oak = commands.addCabinet(false, 'regular', undefined, presetChoice(OAK))!;
  assert.equal(oak.name, `Oak chest ${oak.id}`);
  assert.equal(oak.state.piecePreset, OAK);
  assert.deepEqual(size(oak.state), { w: 100, h: chest.state.h, d: chest.state.d });
  assert.equal(sizeKindOf(oak.state)?.key, 'chestPiece');
  assert.deepEqual(oak.state.construction?.sizeLimitsMm, chest.state.construction?.sizeLimitsMm, 'held to the chest\'s limits');
  const chestPreset = piecePreset('chest')!, oakPreset = piecePreset(OAK)!;
  for (const kind of MENU_KINDS) assert.equal(allowsPresetFitting(oakPreset, kind), allowsPresetFitting(chestPreset, kind), kind);
  for (const key of POSSESSION_KEYS) assert.equal(oak.state.profile.needs[key], chest.state.profile.needs[key], key);
  assert.equal(oak.state.doors, chest.state.doors);
  assert.equal(cabinetPieceKind(oak.state).id, 'chest', 'a room piece of the chest\'s kind');
  assert.equal(cabinetPieceKind(oak.state), cabinetPieceKind(chest.state));
  const made = makePiece(alone(oak.state), 1);
  assert.ok(made, 'Make takes it down');
  assert.deepEqual(verifyPiece(made).map(d => d.kind + ': ' + d.what), []);
});

test('joinery own presets · ?starter=piece&preset=b:joinery:oak-chest opens an Oak chest', () => {
  const offer = appSpecOffer();
  const starter = starterDesignFromUrl(new URL(`https://example.test/editor/?starter=piece&preset=${OAK}`), furnitureOffer(appCatalog()));
  assert.deepEqual(starter, { kind: 'piece', preset: OAK });
  const project = buildStarterDesign(starter!, 'oak-starter', offer)!;
  assert.equal(project.name, 'My oak chest');
  const state = projectToScene(project)!.wardrobes[0]!.state;
  assert.equal(state.piecePreset, OAK);
  assert.equal(state.w, 100);
});

test('joinery own presets · D3: a saved Oak chest opens, sizes and resets as one after joinery retires it', () => {
  const { scene, commands } = room();
  commands.addCabinet(false, 'regular', undefined, presetChoice(OAK));
  commands.setCabinetSize('w', 110);
  const saved = serializeProject(sceneToProject(createProject('p', 'Oak'), scene), knownItems(activeCatalog()));
  // The next joinery version retires the Oak chest.
  const profile = JSON.parse(text) as { collections: Record<string, { retired?: string[] }> };
  profile.collections['piece-presets']!.retired = [OAK];
  const retired = resolveCatalog(deserializeBusinessProfile(JSON.stringify(profile)), { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(retired.ok, JSON.stringify(retired.ok || retired.problems));
  assert.equal(furnitureOffer(appCatalog()).offersPreset(OAK), true);
  // What installing that version gives the lookups: its known items.
  useInstalledItems(knownItems(retired.catalog));
  try {
    const opened = projectToScene(deserializeProject(saved, knownItems(retired.catalog)))!;
    const state = opened.wardrobes[0]!.state;
    assert.equal(state.piecePreset, OAK);
    assert.equal(sizeKindOf(state)?.key, 'chestPiece');
    assert.equal(piecePreset(OAK)?.name, 'Oak chest');
    assert.equal(createSceneCommands(() => opened, { catalog: installedPort() }).resetCabinet(), true);
    assert.equal(state.piecePreset, OAK);
    assert.deepEqual(size(state), { w: 110, h: 90, d: 45 });
    assert.equal(state.profile.needs.folded, piecePreset('chest')!.holds.folded);
  } finally {
    useInstalledItems(knownItems(activeCatalog()));
  }
});
