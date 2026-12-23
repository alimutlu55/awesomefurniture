import test from 'node:test';
import assert from 'node:assert/strict';
import { chosenLeaf, createSelectionState } from '../../src/editing/presentation/selection-state.js';
import { nothingChosen } from '../../src/editing/application/projects/editor-scene';

// A chosen door leaf holds while its wardrobe is focused and its bay is chosen with nothing inside it.
test('a chosen leaf lets go when anything else is chosen', () => {
  const s = { ...createSelectionState(), focusOn: true, deep: true, leaf: { wardrobe: 3, bay: 1, key: '1.0.0' } };
  const chosen = { ...nothingChosen(), bay: 1 };
  assert.equal(chosenLeaf(s, 3, chosen), '1.0.0');
  assert.equal(chosenLeaf(s, 4, chosen), null, 'another wardrobe');
  assert.equal(chosenLeaf(s, 3, { ...chosen, bay: 0 }), null, 'another bay');
  assert.equal(chosenLeaf(s, 3, { ...chosen, item: 2 }), null, 'a fitting');
  assert.equal(chosenLeaf(s, 3, { ...chosen, divider: 0 }), null, 'a board');
  assert.equal(chosenLeaf({ ...s, deep: false }, 3, chosen), null, 'back to the wardrobe');
  assert.equal(chosenLeaf({ ...s, focusOn: false }, 3, chosen), null, 'nothing chosen');
  assert.equal(createSelectionState().leaf, null, 'none to begin with');
});
