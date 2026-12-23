import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { PARAMETERS, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';

/** B69: with no business choice, a parameter's limit on a piece is the range the platform gives it today
 * (`parameterRange`), as a range with the platform's step. Every parameter, every new design of every kind. */
test('the platform limit on every new piece is today\'s parameterRange', () => {
  const parameters = platformCatalog().parameters;
  let compared = 0;
  for (const entry of PARAMETERS) {
    const resolved = parameters.get(entry.key);
    assert.deepEqual(resolved.limit, { kind: 'range', min: entry.platform.min, max: entry.platform.max, step: entry.platform.step }, entry.key);
    for (const module of FURNITURE) for (const design of module.newDesigns(PLATFORM_STUDIO)) {
      assert.deepEqual(resolved.limitFor(design, PLATFORM_STUDIO), { kind: 'range', step: entry.platform.step, ...parameterRange(PLATFORM_STUDIO, design, entry.key) },
        `${entry.key} on a new ${module.key}${'unit' in design && design.unit ? ` ${design.unit}` : ''}`);
      compared++;
    }
  }
  assert.ok(compared > PARAMETERS.length, `${compared} comparisons`);
});

test('on the platform the port refuses only what the piece cannot be built with, in today\'s words', () => {
  const limits = studioContext(platformCatalog()).limits;
  const base = createKitchenDesign(PLATFORM_STUDIO, 'base');
  const range = parameterRange(PLATFORM_STUDIO, base, 'frontThickness');
  assert.equal(limits.refusal(PLATFORM_STUDIO, 'frontThickness', base, range.min), undefined);
  assert.equal(limits.refusal(PLATFORM_STUDIO, 'frontThickness', base, range.max), undefined);
  const above = limits.refusal(PLATFORM_STUDIO, 'frontThickness', base, range.max + 0.1);
  assert.equal(above?.reason, 'cannot-be-built');
  assert.equal(above?.message, `Choose ${range.min}–${range.max} cm here: anything else cannot be built`
    + (range.limitedBy?.max ? ` with ${range.limitedBy.max}.` : '.'));
  // Every new piece of every kind: a value inside the piece's range is never refused on the platform.
  for (const entry of PARAMETERS) for (const module of FURNITURE) for (const design of module.newDesigns(PLATFORM_STUDIO)) {
    const { min, max } = parameterRange(PLATFORM_STUDIO, design, entry.key);
    if (min > max) assert.equal(limits.refusal(PLATFORM_STUDIO, entry.key, design, min)?.reason, 'nothing-buildable', entry.key);
    else for (const value of [min, max]) assert.equal(limits.refusal(PLATFORM_STUDIO, entry.key, design, value), undefined, `${entry.key} ${value}`);
  }
});
