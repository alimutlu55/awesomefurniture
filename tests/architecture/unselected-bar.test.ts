import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSelectionTitle } from '../../src/editor/presentation/selection-title';
import { contextualActions } from '../../src/layout/domain/pieces/contextual-actions.js';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';

// With nothing selected the bar is the room's, however many pieces stand in it, so furniture can always be added. A room
// with one piece once kept that piece's bar, and there was no way to add a second.
const piece = (id: number, state: object) => ({ id, name: 'Piece ' + id, state, x: id * 400, y: 0, z: 0, rotation: 0 });
const titleOf = (wardrobes: object[]) => createSelectionTitle({ studioCtx: PLATFORM_STUDIO, model: { scene: { wardrobes, activeWardrobe: 1 }, activeCabinet: () => wardrobes[0] },
  selectionState: { focusOn: false, viewMode: 'furniture' }, tools: { several: () => null, leave() {} } } as unknown as Parameters<typeof createSelectionTitle>[0]);

test('nothing selected: the bar leads with adding furniture in an empty room, with one piece of any kind and with several', () => {
  const wardrobe = createEditorState(studioContext(platformCatalog())), kitchen = createKitchenDesign(PLATFORM_STUDIO, 'base');
  for (const [name, scene] of Object.entries({ empty: [], wardrobe: [piece(1, wardrobe)], kitchen: [piece(1, kitchen)], two: [piece(1, wardrobe), piece(2, wardrobe)] }))
    for (const compact of [false, true]) assert.equal(contextualActions(titleOf(scene).unselected(), undefined, compact)[0]![0], 'add', name);
  assert.equal(titleOf([piece(1, wardrobe)]).unselected(), 'all');
  assert.deepEqual([1, 2].map(n => titleOf(Array.from({ length: n }, (_, i) => piece(i + 1, wardrobe))).describe('all')),
    [{ name: 'All furniture', detail: '1 piece' }, { name: 'All furniture', detail: '2 pieces' }], 'one piece is named as several are');
});
