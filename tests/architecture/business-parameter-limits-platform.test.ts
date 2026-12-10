import assert from 'node:assert/strict';
import test from 'node:test';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { PARAMETERS, parameterRange } from '../../src/domain/construction/parameters';
import { FURNITURE } from '../../src/domain/furniture/furniture';

/** B69: with no business choice, a parameter's limit on a piece is the range the platform gives it today
 * (`parameterRange`), as a range with the platform's step. Every parameter, every new design of every kind. */
test('the platform limit on every new piece is today\'s parameterRange', () => {
  const parameters = platformCatalog().parameters;
  let compared = 0;
  for (const entry of PARAMETERS) {
    const resolved = parameters.get(entry.key);
    assert.deepEqual(resolved.limit, { kind: 'range', min: entry.platform.min, max: entry.platform.max, step: entry.platform.step }, entry.key);
    for (const module of FURNITURE) for (const design of module.newDesigns()) {
      assert.deepEqual(resolved.limitFor(design), { kind: 'range', step: entry.platform.step, ...parameterRange(design, entry.key) },
        `${entry.key} on a new ${module.key}${'unit' in design && design.unit ? ` ${design.unit}` : ''}`);
      compared++;
    }
  }
  assert.ok(compared > PARAMETERS.length, `${compared} comparisons`);
});
