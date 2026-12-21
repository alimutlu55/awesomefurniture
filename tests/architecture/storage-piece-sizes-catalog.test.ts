import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { stampNewPiece, storagePieceStart } from '../../src/domain/catalog/stamp';
import { createPresetDesign } from '../../src/domain/wardrobe/default-design';
import { completeProfile } from '../helpers/complete-profile';

/** B53: the catalog checks of B15 and B51 cover the storage size kinds, found through `WARDROBE_MODULE.newDesigns()`. */

const resolve = (parameters: Record<string, unknown>) => resolveCatalog(completeProfile({ parameters }) as never, { business: 'probe' });
const problems = (parameters: Record<string, unknown>) => {
  const resolved = resolve(parameters);
  return resolved.ok ? [] : resolved.problems.map(problem => `${problem.path}: ${problem.message}`);
};

test('storage catalog · a chest default outside its own limit is refused by startingSizesFitSizeLimits', () => {
  assert.deepEqual(problems({
    chestPieceDefaultWidth: { defaults: { wardrobe: 1300 } }, chestPieceMaxWidth: { defaults: { wardrobe: 1200 } },
  }), ['parameters.chestPieceDefaultWidth.defaults.wardrobe: 130 cm is outside Chest of drawers widths 20–120 cm (parameters.chestPieceMaxWidth): a new one would not fit its own limits']);
  // The preset's own start, which a complete profile states (B91), is checked against its limit.
  assert.deepEqual(problems({ tvUnitPieceMinHeight: { defaults: { wardrobe: 600 } } }),
    ['parameters.tvUnitPieceDefaultHeight.defaults.wardrobe: 50 cm is outside TV unit heights 60–300 cm (parameters.tvUnitPieceMinHeight): a new one would not fit its own limits']);
});

test('storage catalog · a chest value is a wardrobe default, never a kitchen one', () => {
  assert.deepEqual(problems({ chestPieceDefaultWidth: { defaults: { kitchen: 1000 } } }),
    ['parameters.chestPieceDefaultWidth.defaults.kitchen: this parameter does not apply to this kind']);
  assert.deepEqual(problems({ chestPieceDefaultWidth: { defaults: { wardrobe: 1000 } }, chestPieceMaxWidth: { defaults: { wardrobe: 1200 } } }), []);
});

test('storage catalog · a new chest is stamped at the business size with its own record; the others keep theirs', () => {
  const resolved = resolve({ chestPieceDefaultWidth: { defaults: { wardrobe: 1000 } }, chestPieceMaxWidth: { defaults: { wardrobe: 1200 } } });
  assert.ok(resolved.ok);
  const chest = stampNewPiece(createPresetDesign(PLATFORM_STUDIO, 'chest')!, resolved.catalog, PLATFORM_STUDIO, storagePieceStart('chest', resolved.catalog, PLATFORM_STUDIO)).design;
  assert.deepEqual([chest.w, chest.h, chest.d], [100, 90, 45]);
  assert.deepEqual(chest.construction?.sizeLimitsMm, { kind: 'chestPiece', w: { max: 1200 } });
  const sideboard = stampNewPiece(createPresetDesign(PLATFORM_STUDIO, 'sideboard')!, resolved.catalog, PLATFORM_STUDIO, storagePieceStart('sideboard', resolved.catalog, PLATFORM_STUDIO)).design;
  assert.deepEqual([sideboard.w, sideboard.h, sideboard.d], [180, 75, 45]);
  assert.equal(sideboard.construction?.sizeLimitsMm, undefined);
});
