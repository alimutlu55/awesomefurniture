import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ZodError } from 'zod';
import { PIECE_PRESETS, allowsPresetFitting, presetChoice } from '../../src/furniture/domain/piece-presets';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { createPiecePresetArt } from '../../src/furniture/presentation/piece-preset-art';
import { storagePieceSize } from '../../src/furniture/domain/catalog/stamp';
import { studioContext, type StudioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog, type Catalog } from '../../src/setup/domain/resolve-catalog';
import { deserializeBusinessProfile, parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createEditorModel, createSessionStart } from '../../src/editing/application/projects/editor-model';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createEditorMapper, startingScene } from '../../src/saving/application/editor-mapper';
import { buildStarterDesign } from '../../src/ideas/application/projects/build-starter-design';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createStudioCommands } from '../../src/room/application/commands/studio-commands';
import { specOffer } from '../../src/spec/application/spec-offer';
import { createGuestWork } from '../../src/account/application/guest-work';
import { createProject } from '../../src/design/domain/project/project';
import { createStudio } from '../../src/design/domain/studio/studio-templates';
import { setInsideLength } from '../../src/room/domain/studio-edit';
import { studioObstacles } from '../../src/room/domain/studio-obstacles';
import { createCabinetGeometry } from '../../src/layout/domain/geometry/cabinet-geometry';
import { designToSketch } from '../../src/furniture/domain/sketch/sketch-read';
import { makePiece } from '../../src/build/domain/make-parts';
import { verifyPiece } from '../../src/build/domain/make-verify';
import { JOINT_SYSTEMS } from '../../src/design/domain/make/make-construction';
import { featureOn } from '../../src/setup/domain/features/feature-on';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { alone } from './rule-fixtures';
import { completeProfile } from '../helpers/complete-profile';
const { piecePresetButtons } = createPiecePresetArt({ studioCtx: PLATFORM_STUDIO });
const { projectToScene, sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });
const { hasDesignWork } = createGuestWork({ studioCtx: PLATFORM_STUDIO });

/** B81: the Dressings category and room, the dressing presets that open furnished, and a business's starting room. */

const catalogOf = (business: string): Catalog => {
  const result = resolveCatalog(deserializeBusinessProfile(readFileSync(`tests/fixtures/businesses/${business}.json`, 'utf8')),
    { business, assets: `/businesses/${business}/` });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return result.catalog;
};
const platform = platformCatalog();
const DRESSINGS = PIECE_PRESETS.filter(preset => preset.category === 'dressings');
const emptyProject = () => createProject('empty', 'Untitled design');
/** A session as the editor opens it: the project it was given (an empty one here), under the business's offer and room. */
const freshSession = (catalog: Catalog) => {
  const port = studioContext(catalog), room = catalog.studio?.startingRoom;
  return createEditorModel(port, projectToScene(emptyProject(), room), undefined, furnitureOffer(port).firstKind, room).scene;
};
/** A session with nothing in it, before B81: no starting room. */
const firstPiecesBefore = (port: StudioContext) => createEditorModel(port, undefined, undefined, furnitureOffer(port).firstKind).scene;
const againstWallOne = (scene: EditorScene) =>
  createStudioCommands(PLATFORM_STUDIO, () => scene, { checkpoint: () => {}, discardCheckpoint: () => {}, report: () => {} }).standingAgainst(scene.studio!.walls[0]!.id).list.map(c => c.id);

test('the platform offers a Dressings tile in the Dressing room; its cards are the presets filed under dressings', () => {
  const port = studioContext(platform), offer = furnitureOffer(port);
  assert.ok(DRESSINGS.length > 0);
  assert.ok(offer.rooms.some(room => room.id === 'dressing'));
  assert.ok(offer.tilesIn('dressing').some(tile => tile.id === 'dressings'));
  assert.equal(offer.categoryLabel('dressings'), 'Dressings');
  const markup = piecePresetButtons(offer.storagePresets, id => storagePieceSize(port, id));
  const cards = [...markup.matchAll(/data-add-piece="([^"]+)" data-product-category="dressings"/g)].map(m => m[1]);
  assert.deepEqual(cards, DRESSINGS.map(preset => preset.id));
});

for (const preset of DRESSINGS) test(`dressings · ${preset.name} opens furnished with its layout, Auto design off, and is buildable`, () => {
  const minimal = catalogOf('minimal'), port = studioContext(minimal);
  assert.equal(featureOn(minimal, 'auto-design', 'clients'), false);
  assert.ok(furnitureOffer(port).offersPreset(preset.id));
  for (const catalog of [port, studioContext(platform)]) {
    const design = createEditorState(catalog, preset.id);
    const kinds = design.secs.flat().map(item => item.k);
    assert.ok(kinds.length > 0, 'it opens furnished');
    for (const kind of kinds) assert.ok(allowsPresetFitting(preset, kind), kind);
    // What it opens with reads back as its layout, which leaves unsaid what each fitting is for (sketch-fittings.ts says it).
    const read = designToSketch(PLATFORM_STUDIO, design, () => true);
    assert.ok(read.ok, read.ok ? '' : read.message);
    const drawn = (layout: unknown) => JSON.parse(JSON.stringify(layout, (key, value) => key === 'purpose' ? undefined : value));
    assert.deepEqual(drawn(read.sketch.root), drawn(preset.layout));
    for (const joints of JOINT_SYSTEMS) {
      const mp = makePiece(PLATFORM_STUDIO, alone({ ...design, construction: { joints, back: 'nailed' } }), 1);
      assert.ok(mp, 'Make takes it down');
      assert.deepEqual(verifyPiece(PLATFORM_STUDIO, mp).map(d => d.kind + ': ' + d.what), [], joints);
    }
  }
});

test('minimal: a session with nothing in it starts in the walk-in, its first offered dressing against wall 1; a dressing unit is a second piece in the room', () => {
  const minimal = catalogOf('minimal'), port = studioContext(minimal), offer = furnitureOffer(port);
  assert.equal(minimal.studio?.startingRoom, 'walk-in');
  // It offers no Wardrobes category: the first piece is the first storage piece it offers, in offer order.
  assert.ok(!offer.categories.some(category => category.id === 'wardrobe'));
  assert.equal(offer.firstPreset?.id, offer.storagePresets[0]!.id);
  assert.equal(offer.firstPreset?.id, 'dressing-hanging');
  const scene = freshSession(minimal);
  assert.equal(scene.studio?.template, 'walk-in');
  assert.deepEqual(scene.wardrobes.map(piece => [piece.name, piece.state.piecePreset]), [['Hanging unit 1', 'dressing-hanging']]);
  assert.ok(scene.wardrobes[0]!.state.secs.flat().length > 0, 'opened furnished');
  assert.deepEqual(againstWallOne(scene), [scene.wardrobes[0]!.id], 'the first piece stands against the wardrobe wall');
  const added = createSceneCommands(() => scene, { studioCtx: port }).addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'dressing-hanging'));
  assert.ok(added, 'added');
  assert.equal(scene.wardrobes.length, 2);
  assert.equal(added.state.piecePreset, 'dressing-hanging');
  assert.ok(added.state.secs.flat().length > 0, 'furnished');
  const walls = createCabinetGeometry(PLATFORM_STUDIO, () => [], () => studioObstacles(scene.studio));
  assert.ok(!walls.cabinetCollides(added), 'inside the room');
});

test('the platform, joinery and kitchen-studio start a session as before: a wardrobe with no room, a kitchen in the bedroom', () => {
  for (const catalog of [platform, catalogOf('joinery'), catalogOf('kitchen-studio')]) {
    const port = studioContext(catalog), name = catalog.studio?.name ?? catalog.business;
    assert.equal(catalog.studio?.startingRoom, undefined, name);
    assert.equal(furnitureOffer(port).firstPreset, undefined, `${name}: the first piece is its first kind's own`);
    assert.equal(createSessionStart({ studioCtx: port }).untouched(catalog.studio?.startingRoom), undefined, name);
    // The editor's own path: an empty project is today's empty bedroom, and a session given no scene makes its first piece.
    assert.deepEqual(projectToScene(emptyProject(), catalog.studio?.startingRoom), startingScene(), name);
    assert.deepEqual(createEditorModel(port, undefined, undefined, furnitureOffer(port).firstKind, catalog.studio?.startingRoom).scene,
      firstPiecesBefore(port), name);
  }
  const wardrobe = firstPiecesBefore(studioContext(platform));
  assert.equal(wardrobe.wardrobes.length, 1);
  assert.equal(wardrobe.studio, undefined, 'a wardrobe with no room');
  const kitchen = firstPiecesBefore(studioContext(catalogOf('kitchen-studio')));
  assert.equal(kitchen.studio?.template, 'bedroom', 'a kitchen in the bedroom');
  assert.equal(kitchen.wardrobes[0]?.state.product, 'kitchen');
});

test('startingScene with the walk-in: Reset, an empty project and a starter link start in it', () => {
  const minimal = catalogOf('minimal'), port = studioContext(minimal), offer = specOffer(minimal);
  assert.equal(startingScene('walk-in').studio?.template, 'walk-in');
  assert.equal(startingScene().studio?.template, 'bedroom', 'none named: the bedroom');
  // Reset: the room, empty.
  const scene = freshSession(minimal), commands = createSceneCommands(() => scene, { studioCtx: port, startingRoom: 'walk-in' });
  commands.resetScene();
  assert.deepEqual(scene, startingScene('walk-in'));
  // An empty project: no scene of its own, so the session starts in the room with its first piece.
  assert.equal(projectToScene(emptyProject(), 'walk-in'), undefined);
  assert.equal(freshSession(minimal).studio?.template, 'walk-in');
  // A project that has a room keeps it.
  assert.equal(projectToScene(sceneToProject(emptyProject(), startingScene('bedroom')), 'walk-in')?.studio?.template, 'bedroom');
  // Starter links: a dressing unit, a wardrobe and a kitchen, each in the room.
  const piece = buildStarterDesign({ kind: 'piece', preset: 'dressing-shoes' }, 'piece', offer, 'walk-in');
  assert.equal(piece?.studio?.template, 'walk-in');
  assert.equal(piece?.wardrobes.length, 1);
  const wardrobe = buildStarterDesign({ kind: 'wardrobe', width: 200, shape: 'regular' }, 'wardrobe', offer, 'walk-in');
  assert.equal(wardrobe?.studio?.template, 'walk-in');
  const opened = projectToScene(wardrobe!)!;
  assert.deepEqual(againstWallOne(opened), [opened.wardrobes[0]!.id], 'the starter\'s wardrobe against wall 1');
  const kitchen = buildStarterDesign({ kind: 'kitchen' }, 'kitchen', specOffer(platform), 'walk-in');
  assert.equal(kitchen?.studio?.template, 'walk-in');
  // None named: the starters are as before.
  assert.equal(buildStarterDesign({ kind: 'wardrobe', width: 200, shape: 'regular' }, 'wardrobe', specOffer(platform))?.studio, undefined);
  assert.equal(buildStarterDesign({ kind: 'kitchen' }, 'kitchen', specOffer(platform))?.studio?.template, 'bedroom');
});

test('the fresh checks: an untouched walk-in start is no design work, a resized walk-in is', () => {
  const untouched = sceneToProject(emptyProject(), startingScene('walk-in'));
  assert.equal(hasDesignWork(untouched, 'walk-in'), false);
  assert.equal(hasDesignWork(untouched), true, 'where the bedroom is the starting room, a walk-in is work');
  assert.equal(hasDesignWork(sceneToProject(emptyProject(), startingScene()), 'walk-in'), true, 'and the bedroom is work under the walk-in');
  const studio = createStudio('walk-in'), resized = setInsideLength(PLATFORM_STUDIO, studio, studio.walls[0]!.id, 260);
  assert.ok(resized);
  assert.equal(hasDesignWork({ ...untouched, studio: resized }, 'walk-in'), true);
});

test('the fresh checks: the session\'s own untouched start is no design work; moving its piece or adding one is', () => {
  const minimal = catalogOf('minimal'), port = studioContext(minimal), start = createSessionStart({ studioCtx: port }).untouched('walk-in');
  assert.ok(start);
  const draft = emptyProject(), scene = freshSession(minimal);
  assert.equal(hasDesignWork(sceneToProject(draft, scene), 'walk-in', start), false);
  // Under another project's id (the ids a saved design is given), it is still nothing yet.
  assert.equal(hasDesignWork(sceneToProject(createProject('other-id', 'Untitled design'), scene), 'walk-in', start), false);
  const moved = structuredClone(scene);
  moved.wardrobes[0]!.x += 5;
  assert.equal(hasDesignWork(sceneToProject(draft, moved), 'walk-in', start), true, 'moved');
  const added = structuredClone(scene);
  assert.ok(createSceneCommands(() => added, { studioCtx: port }).addCabinet(false, 'regular', undefined, presetChoice(PLATFORM_STUDIO, 'dressing-shoes')));
  assert.equal(hasDesignWork(sceneToProject(draft, added), 'walk-in', start), true, 'a second piece');
  const emptied = structuredClone(scene);
  emptied.wardrobes[0]!.state.secs[0] = [];
  assert.equal(hasDesignWork(sceneToProject(draft, emptied), 'walk-in', start), true, 'its fittings taken out');
});

test('a profile whose starting room is not a built-in room is refused at studio.startingRoom', () => {
  for (const startingRoom of ['cellar', 'custom', 3]) {
    assert.throws(() => parseBusinessProfile(completeProfile({ studio: { name: 'Dressings', startingRoom } })), (error: unknown) => {
      assert.ok(error instanceof ZodError);
      assert.deepEqual(error.issues.map(issue => issue.path), [['studio', 'startingRoom']]);
      return true;
    }, String(startingRoom));
  }
  assert.equal(parseBusinessProfile(completeProfile({ studio: { name: 'Dressings', startingRoom: 'walk-in' } })).studio?.startingRoom, 'walk-in');
});
