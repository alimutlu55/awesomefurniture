import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateForManufacture } from '../../src/domain/drawings/manufacturing-validation';
import { makePiece } from '../../src/domain/make/make-parts';
import { pieceCutLayout } from '../../src/domain/make/make-cut-layout';
import { alone, wardrobe } from './rule-fixtures';

/**
 * A part larger than the stock sheet refuses nothing: the person drawing is not the workshop, who may buy a larger sheet,
 * order the part cut to size or join it. The cut layout names it.
 */
test('a 240 × 230 cm wardrobe whose back is larger than a sheet is not refused, and its cut layout names the back', () => {
  const input = alone(wardrobe({ w: 240, h: 230, n: 1 }));
  assert.deepEqual(validateForManufacture(PLATFORM_STUDIO, input).findings.filter(f => f.severity === 'critical'), []);
  assert.equal(pieceCutLayout(PLATFORM_STUDIO, makePiece(PLATFORM_STUDIO, input, 1)!).oversize.length, 1);
});
