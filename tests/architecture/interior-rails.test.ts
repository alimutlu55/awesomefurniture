import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { constructionOf } from '../../src/domain/make/make-construction';
import { railDropOf, railRadius } from '../../src/domain/wardrobe/interior-values';
import { FIGURE_FACTS } from '../../src/presentation/marketing/home-figures';
import { railDrops, railsBehindDoors } from './interior-probe';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
const platformPort = catalogPort(platformCatalog());

/** B14: every reader hangs a rail the piece's rail drop under the top of its space; the 3D rail has the rail entry's
 * radius. */

test('rails · the drawings, the clearances, Make and the 3D view hang the rail 6 cm under its space by default', () => {
  const drops = railDrops(railsBehindDoors(createEditorState(platformPort)));
  assert.deepEqual({ drawings: drops.drawings, clearances: drops.clearances, make: drops.make, view: drops.view },
    { drawings: [6, 6], clearances: [6, 6], make: [6, 6], view: [6, 6] });
  assert.deepEqual(drops.radius, [1.25], 'the 3D rail is the rail model\'s 25 mm (it was drawn at 1.2 cm)');
  assert.equal(railRadius(), 1.25);
  assert.equal(FIGURE_FACTS.find(f => f.key === 'rail')!.mm, 60, 'the home figure states the platform\'s rail drop');
});

test('rails · with railDrop 80 every reader hangs the rail 8 cm under its space', () => {
  const state = railsBehindDoors(createEditorState(platformPort));
  state.construction = { ...constructionOf(state), railDropMm: 80 };
  assert.equal(railDropOf(state), 8);
  const drops = railDrops(state);
  assert.deepEqual({ drawings: drops.drawings, clearances: drops.clearances, make: drops.make, view: drops.view },
    { drawings: [8, 8], clearances: [8, 8], make: [8, 8], view: [8, 8] });
});
