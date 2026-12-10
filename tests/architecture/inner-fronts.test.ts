import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditorState } from '../../src/application/projects/editor-state';
import { glassDecors } from '../../src/domain/materials/decor-library';
import { innerFrontThickness } from '../../src/domain/wardrobe/front-values';
import { drawersBehindDoors, innerFrontThicknesses } from './inner-front-probe';

/** B49: a drawer's own front behind the doors has one thickness in the drawings, Make and the 3D view
 * (front-values.ts innerFrontThickness), and is never cut from glass. The joinery row is in stamp-joinery.test.ts. */

test('inner fronts · the public wardrobe: 1.8 everywhere, at z 57.9–59.7 as before', () => {
  const state = drawersBehindDoors(createEditorState());
  assert.deepEqual(innerFrontThicknesses(state), { drawings: [1.8, 1.8, 1.8], make: [1.8, 1.8, 1.8], view: [1.8, 1.8, 1.8], z: [57.9, 59.7] });
});

test('inner fronts · glass doors over a glass front material on a stock-backed carcass: 1.8, not 0.6 glass', () => {
  const state = drawersBehindDoors(createEditorState());
  state.construction = { joints: 'confirmat', back: 'nailed', stockBacked: ['carcass'] };
  state.doors = 'glass';
  state.materials = { ...state.materials!, frontDecorId: glassDecors[0]!.id };
  assert.equal(innerFrontThickness(state), 1.8);
  assert.deepEqual(innerFrontThicknesses(state), { drawings: [1.8, 1.8, 1.8], make: [1.8, 1.8, 1.8], view: [1.8, 1.8, 1.8], z: [57.9, 59.7] });
});
