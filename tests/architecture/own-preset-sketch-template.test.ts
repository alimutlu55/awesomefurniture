import { sketchInterior } from '../../src/furniture/domain/sketch/sketch-layout';
import { pageCatalogOf } from '../helpers/platform-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appCatalog } from '../../src/app/audience';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import { createSketchCommands } from '../../src/ideas/application/commands/sketch-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { storagePieceSize } from '../../src/furniture/domain/catalog/stamp';
import { readyMadeOffer } from '../../src/ideas/domain/ready-made-offer';
import { piecePreset, presetChoice } from '../../src/furniture/domain/piece-presets';
import { SKETCH_BOARD, type SketchSplit } from '../../src/design/domain/sketch/sketch';
import { storageLayout, sketchCatalog, sketchTemplate, templateDrawing } from '../../src/ideas/domain/sketch/sketch-catalog';
import { offeredSketchTemplates } from '../../src/ideas/domain/sketch/sketch-catalog-offer';
import { recognize } from '../../src/ideas/domain/sketch/sketch-recognize';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/** B75: an own preset with no layout of its own is a Sketch template drawn with its base preset's layout, at the size it
 * starts at, and builds that preset. A test profile: joinery with its Oak chest swapped for an Oak sideboard 150 cm wide
 * and no layout (own file: it installs a catalog for the whole process). */
const profile = JSON.parse(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
// Its own set and room use the Oak chest: not this test's subject, left out with it.
delete profile.collections['furniture-sets'].own;
delete profile.collections['room-templates'].own;
profile.collections['piece-presets'].own = [{ id: 'oak-sideboard', name: 'Oak sideboard', basedOn: 'sideboard', category: 'sideboards', widthCm: 150 }];
const testPage = pageCatalogOf({ business: 'joinery', profile: deserializeBusinessProfile(JSON.stringify(profile)), assets: '/businesses/joinery/' }), testCatalog = testPage.catalog;
const testStudio = studioContext(testCatalog);

const OWN = 'b:joinery:oak-sideboard';
const shown = () => {
  const offer = readyMadeOffer(appCatalog(testPage));
  return offeredSketchTemplates(testStudio, offer, sketchCatalog(preset => storagePieceSize(testStudio, preset), offer.storagePresets));
};

test('own preset with no layout · its template is the sideboard\'s layout drawn at its own starting size', () => {
  const template = shown().find(t => t.id === OWN);
  assert.ok(template, shown().map(t => t.id).join());
  assert.deepEqual({ group: template.group, name: template.name, preset: template.preset }, { group: 'storage', name: 'Oak sideboard', preset: OWN });
  const size = storagePieceSize(testStudio, OWN);
  assert.equal(size.w, 150);
  assert.deepEqual({ w: template.sketch.w, h: template.sketch.h, d: template.sketch.d }, size);
  // The sideboard preset's own layout (C5: the one preset form), its uprights kept in their places across this width.
  assert.deepEqual(template.sketch.root, storageLayout(piecePreset(testStudio, 'sideboard')!, size), 'the sideboard\'s layout across its own width');
  const { W } = sketchInterior(template.sketch), root = template.sketch.root as SketchSplit, inner = root.b as SketchSplit;
  const clears = [root.at - SKETCH_BOARD / 2, inner.at - root.at - SKETCH_BOARD, W - inner.at - SKETCH_BOARD / 2];
  for (const clear of clears) assert.ok(Math.abs(clear - clears[0]!) < .3, `three bays alike: ${clears.join(', ')}`);
});

test('own preset with no layout · its template builds a piece of that preset', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: testStudio });
  const active = () => scene.wardrobes.find(w => w.id === scene.activeWardrobe)!;
  const sketches = createSketchCommands({ studioCtx: testStudio, active, checkpoint: () => {} });
  const sketch = recognize(templateDrawing(sketchTemplate(OWN, shown())!)).sketch!;
  assert.deepEqual(sketches.check(sketch).problems, []);
  const piece = commands.addCabinet(false, 'regular', undefined, { w: sketch.w, h: sketch.h, d: sketch.d, ...presetChoice(testStudio, sketch.preset) })!;
  assert.ok(piece);
  assert.deepEqual(sketches.apply(piece, sketch).problems, []);
  assert.equal(piece.state.piecePreset, OWN);
  assert.equal(piece.state.w, 150);
  assert.equal(piece.state.n, 3, 'three bays, as the sideboard is drawn');
  assert.equal(piece.name, `Oak sideboard ${piece.id}`);
});
