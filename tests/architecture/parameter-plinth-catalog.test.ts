import { catalogFromSource } from '../../src/domain/catalog/catalog-source';
import { studioContext } from '../../src/domain/catalog/studio-context';
import assert from 'node:assert/strict';
import test from 'node:test';
import { stampNewPiece } from '../../src/domain/catalog/stamp';
import { pieceConstruction } from '../../src/domain/construction/piece-construction';
import { kitchenSpans } from '../../src/domain/kitchen/kitchen-runs';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { makePiece } from '../../src/domain/make/make-parts';
import { verifyPiece } from '../../src/domain/make/make-verify';
import { cabinetBoards } from '../../src/domain/drawings/cabinet-boards';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';
import { alone } from './rule-fixtures';
import { completeProfile } from '../helpers/complete-profile';

/** B11 with a business profile installed: its plinth height and setback defaults stamp new pieces (own file: it
 * installs a catalog for the whole process). */
const profile = completeProfile({
  parameters: {
    plinthHeight: { min: 10, max: 16, defaults: { wardrobe: 15, kitchen: 10 } },
    plinthSetback: { defaults: { kitchen: 8 } },
  },
});
const testCatalog = catalogFromSource({ business: 'plinth-studio', profile });
const testStudio = studioContext(testCatalog);

test('plinth catalog · a business stamps a 150 mm wardrobe plinth, keeping the carcass', () => {
  const plain = createInitialDesign(), { design, skipped } = stampNewPiece(testStudio, createInitialDesign());
  assert.deepEqual(skipped, []);
  assert.equal(design.plinthHeight, 15);
  assert.equal(design.h, plain.h + 7);
  assert.equal(pieceConstruction(testStudio, design).plinthHeight, 15);
  assert.equal(cabinetBoards(testStudio, design).find(b => b.name === 'Base')!.y0, 15);
  const mp = makePiece(testStudio, alone(design), 1);
  assert.ok(mp);
  assert.deepEqual(verifyPiece(testStudio, mp).map(d => d.what), []);
  assert.deepEqual(testCatalog.parameters.get('plinthHeight').limitFor(design, testStudio), { kind: 'range', min: 10, max: 16, step: 0.1 });
});

test('plinth catalog · a business stamps a 100 mm kitchen plinth set back 80 mm', () => {
  const { design, skipped } = stampNewPiece(testStudio, createKitchenDesign(testStudio, 'base'));
  assert.deepEqual(skipped, []);
  assert.deepEqual([design.plinthHeight, design.plinthSetback, design.h], [10, 8, 88]);
  const units = [0, 60].map((x, i) => ({ id: i + 1, x, y: 0, z: 0, angle: 0, state: design }));
  const plinth = kitchenSpans(testStudio, units).find(s => s.kind === 'plinth')!;
  assert.deepEqual([plinth.height, plinth.depth], [10, design.d - 8]);
  const upper = stampNewPiece(testStudio, createKitchenDesign(testStudio, 'upper')).design;
  assert.deepEqual([upper.plinthHeight, upper.plinthSetback], [undefined, undefined], 'a wall unit takes neither');
});
