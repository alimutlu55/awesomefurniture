import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appCatalog } from '../../src/app/audience';
import { createSceneCommands } from '../../src/application/commands/scene-commands';
import { createSketchCommands, newSketchPiece } from '../../src/application/commands/sketch-commands';
import type { EditorScene, EditorState } from '../../src/application/projects/editor-scene';
import { installCatalog } from '../../src/domain/catalog/active-catalog';
import { storagePieceSize } from '../../src/domain/catalog/stamp';
import { furnitureOffer } from '../../src/domain/furniture/furniture-offer';
import { presetChoice } from '../../src/domain/furniture/piece-presets';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import type { Sketch } from '../../src/domain/sketch/sketch';
import { sketchCatalog, sketchTemplate, templateDrawing } from '../../src/domain/sketch/sketch-catalog';
import { offeredSketchTemplates } from '../../src/domain/sketch/sketch-catalog-offer';
import { recognize } from '../../src/domain/sketch/sketch-recognize';
import { plinthOf, wardrobePanelThickness } from '../../src/domain/wardrobe/carcass';
import { deserializeBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';
import { alone } from './rule-fixtures';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { activeCatalog } from '../../src/domain/catalog/active-catalog';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());
const installedPort = () => catalogPort(activeCatalog());

/** B75 with joinery installed: its own Oak chest is a Sketch template after the platform's chest, drawn with its own
 * layout at the size it starts at, and builds an Oak chest (own file: it installs a catalog for the whole process). */
const text = readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8');
installCatalog({ business: 'joinery', profile: deserializeBusinessProfile(text), assets: '/businesses/joinery/' });

const OAK = 'b:joinery:oak-chest';
/** The templates the sheet shows, as the sheet asks for them. */
const shown = () => {
  const offer = furnitureOffer(appCatalog());
  return offeredSketchTemplates(offer, sketchCatalog(preset => storagePieceSize(preset, installedPort().stamp), offer.storagePresets));
};
const fittingsOf = (state: EditorState) => state.secs.slice(0, state.n).flat().map(item => item.k);

test('joinery own presets in Sketch · the Oak chest is a storage template after the platform chest, 100 × 90 × 45', () => {
  const templates = shown(), ids = templates.map(t => t.id);
  const oak = templates.find(t => t.id === OAK);
  assert.ok(oak, ids.join());
  assert.deepEqual({ id: oak.id, group: oak.group, name: oak.name, preset: oak.preset }, { id: OAK, group: 'storage', name: 'Oak chest', preset: OAK });
  assert.ok(ids.indexOf('chest') >= 0 && ids.indexOf(OAK) > ids.indexOf('chest'), ids.join());
  assert.deepEqual({ w: oak.sketch.w, h: oak.sketch.h, d: oak.sketch.d }, { w: 100, h: 90, d: 45 });
  assert.deepEqual(oak.sketch.root, { fill: 'drawers', count: 4, front: 'open' }, 'its own layout');
});

test('joinery own presets in Sketch · the Oak chest template builds an Oak chest with its four drawers, and it is buildable', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { catalog: installedPort() }), offer = furnitureOffer(appCatalog());
  const active = () => scene.wardrobes.find(w => w.id === scene.activeWardrobe)!;
  const sketches = createSketchCommands({ materials: platformPort.offered('materials').map(entry => entry.item), catalog: installedPort(), active, checkpoint: () => {}, offersFitting: offer.offersFitting });
  const sketch: Sketch = recognize(templateDrawing(sketchTemplate(OAK, shown())!)).sketch!;
  assert.equal(sketch.preset, OAK);
  assert.deepEqual(sketches.check(sketch).problems, []);
  const piece = commands.addCabinet(false, 'regular', undefined, { w: sketch.w, h: sketch.h, d: sketch.d, ...presetChoice(sketch.preset) })!;
  assert.ok(piece);
  assert.deepEqual(sketches.apply(piece, sketch).problems, []);
  assert.equal(piece.state.piecePreset, OAK);
  assert.equal(piece.state.w, 100);
  assert.deepEqual(fittingsOf(piece.state), ['drawer', 'drawer', 'drawer', 'drawer']);
  assert.equal(piece.name, `Oak chest ${piece.id}`);
  const made = makePiece(alone(piece.state), 1);
  assert.ok(made, 'Make takes it down');
  assert.deepEqual(verifyPiece(made).map(d => d.kind + ': ' + d.what), []);
});

test('joinery own presets in Sketch · a dropped Oak chest is drawn with a new Oak chest\'s boards, and reads back at its size', () => {
  const oak = newSketchPiece(installedPort(), OAK);
  assert.deepEqual({ t: wardrobePanelThickness(oak), plinth: plinthOf(oak) }, { t: 1.9, plinth: 12 }, 'joinery\'s boards and plinth');
  const drawing = templateDrawing(sketchTemplate(OAK, shown())!, wardrobePanelThickness(oak), plinthOf(oak));
  assert.deepEqual({ t: drawing.boardThickness, plinth: drawing.plinthHeight, preset: drawing.preset }, { t: 1.9, plinth: 12, preset: OAK });
  const read = recognize(drawing).sketch!;
  assert.deepEqual({ w: read.w, h: read.h, d: read.d, root: read.root }, { w: 100, h: 90, d: 45, root: { fill: 'drawers', count: 4, front: 'open' } });
});

test('joinery own presets in Sketch · sketch-templates narrows the platform\'s templates only; an own preset not offered has none', () => {
  const offer = furnitureOffer(appCatalog()), own = offer.storagePresets;
  const none = { ...offer, offersSketchTemplate: () => false };
  assert.deepEqual(offeredSketchTemplates(none, sketchCatalog(preset => storagePieceSize(preset, installedPort().stamp), own)).map(t => t.id), [OAK]);
  const notOak = { ...offer, offersPreset: (id: string) => id !== OAK && offer.offersPreset(id) };
  assert.ok(!offeredSketchTemplates(notOak, sketchCatalog(preset => storagePieceSize(preset, installedPort().stamp), own)).some(t => t.id === OAK));
});
