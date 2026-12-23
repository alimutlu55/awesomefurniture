import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import { PLATFORM_OFFER } from './platform-offer';
import assert from 'node:assert/strict';
import { buildFromSpec } from '../../src/spec/application/build-from-spec';
import { createDesignSpecCodec } from '../../src/spec/infrastructure/serialization/design-spec-codec';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { categoriesForSpace, createAddSuggestions, orderForSpace } from '../../src/editor/presentation/add-suggestions.js';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { worked } from '../helpers/worked';
const { projectToScene } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** The phone Add item sheet follows the selected space: products and category pills in the order that suits it. */

function sheetFor(cuts: number[]) {
  const built = buildFromSpec(createDesignSpecCodec({ studioCtx: platformStudio() }).parseDesignSpec({ specVersion: 1, wardrobes: [{ width: 100, height: 230 }] }), 'p', { offer: PLATFORM_OFFER });
  assert.ok(built.ok);
  const state: any = projectToScene(built.project)!.wardrobes[0]!.state;
  const geometry: any = createWardrobeGeometry(PLATFORM_STUDIO, () => state), width = geometry.widths()[0];
  // Shelf boards across the bay, at each cut.
  state.dividers = cuts.map(y => ({ i: 0, orientation: 'horizontal', x0: 0, x1: width, y }));
  return geometry.sectionSpaces(0).map((q: any) => {
    const space = { i: 0, x: (q.x0 + q.x1) / 2, y: (q.y0 + q.y1) / 2 }, add = createAddSuggestions(PLATFORM_STUDIO, worked(() => state, { space }), geometry, PLATFORM_OFFER.offersFitting);
    const ordered = orderForSpace(add.addSuggestions().list);
    return { bottom: q.y0, pills: categoriesForSpace(ordered, ['storage', 'hanging', 'drawers', 'shelves']), first: ordered.filter(x => x.fit).map(x => x.k) };
  }).sort((a: any, c: any) => a.bottom - c.bottom);
}

test('floor, within reach and above reach each lead with what suits them', () => {
  const [floor, reach, high] = sheetFor([60, 185]);
  assert.equal(floor.first[0], 'shoe', 'shoes at floor level');
  assert.equal(floor.pills.at(-1), 'hanging', 'nothing hangs in a low space');
  assert.equal(reach.pills[0], 'hanging', 'within reach, hanging first');
  assert.notEqual(reach.pills[0], 'storage');
  assert.equal(reach.first[0], 'short');
  assert.equal(high.first[0], 'seasonal', 'above reach, boxes first');
  assert.equal(high.pills.at(-1), 'hanging');
});

test('a full-height space leads with hanging, storage never first', () => {
  const [full] = sheetFor([]);
  assert.equal(full.pills[0], 'hanging');
  assert.deepEqual(full.first.slice(0, 2), ['short', 'long']);
});
