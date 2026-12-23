import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { resolveCatalog, type Catalog } from '../../src/setup/domain/resolve-catalog';
import { storageStartingSize } from '../../src/furniture/domain/catalog/starting-values';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { piecePreset, PIECE_PRESETS } from '../../src/furniture/domain/piece-presets';
import { SKETCH_CATALOG, sketchCatalog } from '../../src/ideas/domain/sketch/sketch-catalog';
import { offeredSketchTemplates } from '../../src/ideas/domain/sketch/sketch-catalog-offer';
import { SKETCH_TEMPLATES_COLLECTION } from '../../src/ideas/domain/sketch/sketch-collections';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { stampNewPiece, storagePieceSize, storagePieceStart } from '../../src/furniture/domain/catalog/stamp';
import { createPresetDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { catalogMarkup } from '../../src/ideas/presentation/sketch/sketch-catalog-bar';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { completeProfile } from '../helpers/complete-profile';
const platformPort = studioContext(platformCatalog());

/** B23: the Sketch catalogue is a collection; a business shows the templates it can build, its storage pieces at the size
 * they start at under it (B53). */

const catalogOf = (business: string): Catalog => {
  const json = readFileSync(new URL(`../fixtures/businesses/${business}.json`, import.meta.url), 'utf8');
  const result = resolveCatalog(deserializeBusinessProfile(json), { business, assets: `/businesses/${business}/` });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return result.catalog;
};
const shown = (catalog: Catalog) => offeredSketchTemplates(PLATFORM_STUDIO, furnitureOffer(studioContext(catalog)), sketchCatalog(preset => storageStartingSize(preset, catalog.parameters, PLATFORM_STUDIO)));
const ids = (templates: readonly { id: string }[]) => templates.map(t => t.id);

test('ready-made sketches are the seventeenth collection, the catalogue\'s own templates under their names', () => {
  // Later collections are registered after it (material-families, B82; the sliding ones, B83): its place is pinned, not the total.
  assert.equal(COLLECTIONS.indexOf(SKETCH_TEMPLATES_COLLECTION), 16);
  assert.equal(SKETCH_TEMPLATES_COLLECTION.items(), SKETCH_CATALOG);
  assert.deepEqual(platformPort.offered('sketch-templates').map(entry => [entry.id, entry.label]), SKETCH_CATALOG.map(t => [t.id, t.name]));
});

test('the platform shows every template at today\'s sizes', () => {
  const platform = offeredSketchTemplates(PLATFORM_STUDIO, furnitureOffer(platformPort), SKETCH_CATALOG);
  assert.deepEqual(platform, SKETCH_CATALOG);
  // A walk-in dressing unit (B81) is no template; every other storage preset is, drawn with its own layout (C5).
  for (const preset of PIECE_PRESETS.filter(p => !('sketched' in p))) {
    const t = SKETCH_CATALOG.find(t => t.preset === preset.id)!;
    assert.deepEqual({ w: t.sketch.w, h: t.sketch.h, d: t.sketch.d }, preset.size, preset.id);
  }
  // Built from the platform's starting values, the catalogue is the same.
  assert.deepEqual(sketchCatalog(preset => storageStartingSize(preset, catalogOf('minimal').parameters, PLATFORM_STUDIO)), SKETCH_CATALOG);
});

test('kitchen-studio shows nothing ready-made, and says so', () => {
  assert.deepEqual(ids(shown(catalogOf('kitchen-studio'))), []);
  const bar = catalogMarkup('wardrobes', []);
  assert.ok(bar.includes('Nothing ready-made here: draw your own.') && !bar.includes('data-catalog-group'), bar);
});

test('minimal shows the templates it allows and can build; a group with nothing shown is not drawn', () => {
  const templates = shown(catalogOf('minimal'));
  // It allows six, the chest among them, but offers the dressings alone of the storage pieces (B81): the chest is not shown.
  assert.deepEqual(ids(templates), ['wardrobe-2', 'wardrobe-3', 'wardrobe-4', 'rail-shelf', 'shelves']);
  const bar = catalogMarkup('storage', templates);
  assert.deepEqual([...bar.matchAll(/data-catalog-group="([^"]+)"/g)].map(m => m[1]), ['wardrobes', 'sections']);
  assert.deepEqual([...bar.matchAll(/data-sketch-template="([^"]+)"/g)].map(m => m[1]), ['wardrobe-2', 'wardrobe-3', 'wardrobe-4'],
    'the storage group asked for is not drawn: the first group shown opens');
  const onlyWardrobes = catalogMarkup('storage', templates.filter(t => t.group === 'wardrobes'));
  assert.deepEqual([...onlyWardrobes.matchAll(/data-catalog-group="([^"]+)"/g)].map(m => m[1]), ['wardrobes'], 'it opens on the first group shown');
});

test('a template needs its kind, its storage preset and every fitting of its piece offered', () => {
  const offerOf = (collections: object) => {
    const result = resolveCatalog(completeProfile({ collections }) as never, { business: 'test' });
    assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
    return furnitureOffer(studioContext(result.catalog));
  };
  assert.ok(!ids(offeredSketchTemplates(PLATFORM_STUDIO, offerOf({ 'piece-presets': { retired: ['chest'] } }), SKETCH_CATALOG)).includes('chest'));
  const noDrawers = ids(offeredSketchTemplates(PLATFORM_STUDIO, offerOf({ fittings: { retired: ['drawer'] } }), SKETCH_CATALOG));
  assert.deepEqual(noDrawers, ['wardrobe-2', 'wardrobe-2-mirror', 'wardrobe-3', 'rail-shelf', 'two-rails', 'shelves', 'shoe-cabinet',
    'bookcase', 'bookcase-cupboard', 'wall-shelves', 'wall-cupboard', 'display-cabinet', 'lockers', 'tall-cupboard', 'toy-storage',
    'bathroom-tall', 'mirror-cabinet']);
});

test('joinery: the chest template is 100 cm wide and the TV unit 55 cm high, as a piece from the Add sheet starts', () => {
  const catalog = catalogOf('joinery'), templates = shown(catalog);
  const chest = templates.find(t => t.id === 'chest')!, tv = templates.find(t => t.id === 'tv-unit')!;
  assert.equal(chest.sketch.w, 100);
  assert.equal(tv.sketch.h, 55);
  assert.equal(chest.sketch.h, piecePreset(PLATFORM_STUDIO, 'chest')!.size.h, 'what joinery does not set keeps the preset\'s');
  // Every storage template starts the size the stamp gives a new piece of its preset.
  // A walk-in dressing unit (B81) is no template; every other storage preset is, drawn with its own layout (C5).
  for (const preset of PIECE_PRESETS.filter(p => !('sketched' in p))) {
    const t = templates.find(t => t.preset === preset.id)!;
    const stamped = stampNewPiece(withStamp(PLATFORM_STUDIO, catalog), createPresetDesign(PLATFORM_STUDIO, preset.id)!, storagePieceStart(withStamp(PLATFORM_STUDIO, catalog), preset.id)).design;
    assert.deepEqual({ w: t.sketch.w, h: t.sketch.h, d: t.sketch.d }, { w: stamped.w, h: stamped.h, d: stamped.d }, preset.id);
    assert.deepEqual(storagePieceSize(withStamp(PLATFORM_STUDIO, catalog), preset.id), { w: stamped.w, h: stamped.h, d: stamped.d });
  }
});
