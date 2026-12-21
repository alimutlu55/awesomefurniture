import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { catalogPort } from '../../src/domain/catalog/catalog-port';
import { platformCatalog } from '../../src/domain/catalog/platform-catalog';
import { PARAMETERS, parameterRange } from '../../src/domain/construction/parameters';
import { FURNITURE } from '../../src/domain/furniture/furniture';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';

/** B69: with no business choice, a parameter's limit on a piece is the range the platform gives it today
 * (`parameterRange`), as a range with the platform's step. Every parameter, every new design of every kind. */
test('the platform limit on every new piece is today\'s parameterRange', () => {
  const parameters = platformCatalog().parameters;
  let compared = 0;
  for (const entry of PARAMETERS) {
    const resolved = parameters.get(entry.key);
    assert.deepEqual(resolved.limit, { kind: 'range', min: entry.platform.min, max: entry.platform.max, step: entry.platform.step }, entry.key);
    for (const module of FURNITURE) for (const design of module.newDesigns(PLATFORM_KNOWN)) {
      assert.deepEqual(resolved.limitFor(design, PLATFORM_KNOWN), { kind: 'range', step: entry.platform.step, ...parameterRange(design, entry.key, PLATFORM_KNOWN) },
        `${entry.key} on a new ${module.key}${'unit' in design && design.unit ? ` ${design.unit}` : ''}`);
      compared++;
    }
  }
  assert.ok(compared > PARAMETERS.length, `${compared} comparisons`);
});

test('on the platform the port refuses only what the piece cannot be built with, in today\'s words', () => {
  const limits = catalogPort(platformCatalog()).limits;
  const base = createKitchenDesign('base', PLATFORM_KNOWN);
  const range = parameterRange(base, 'frontThickness', PLATFORM_KNOWN);
  assert.equal(limits.refusal('frontThickness', base, range.min, PLATFORM_KNOWN), undefined);
  assert.equal(limits.refusal('frontThickness', base, range.max, PLATFORM_KNOWN), undefined);
  const above = limits.refusal('frontThickness', base, range.max + 0.1, PLATFORM_KNOWN);
  assert.equal(above?.reason, 'cannot-be-built');
  assert.equal(above?.message, `Choose ${range.min}–${range.max} cm here: anything else cannot be built`
    + (range.limitedBy?.max ? ` with ${range.limitedBy.max}.` : '.'));
  // Every new piece of every kind: a value inside the piece's range is never refused on the platform.
  for (const entry of PARAMETERS) for (const module of FURNITURE) for (const design of module.newDesigns(PLATFORM_KNOWN)) {
    const { min, max } = parameterRange(design, entry.key, PLATFORM_KNOWN);
    if (min > max) assert.equal(limits.refusal(entry.key, design, min, PLATFORM_KNOWN)?.reason, 'nothing-buildable', entry.key);
    else for (const value of [min, max]) assert.equal(limits.refusal(entry.key, design, value, PLATFORM_KNOWN), undefined, `${entry.key} ${value}`);
  }
});
