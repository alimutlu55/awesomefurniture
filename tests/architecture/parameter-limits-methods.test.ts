import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/catalogue/domain/construction/method-registry';
import { defineParameter } from '../../src/furniture/domain/construction/parameter-registry';
import { gateByMethods } from '../../src/furniture/domain/construction/method-parameters';
import { PARAMETERS } from '../../src/furniture/domain/construction/parameters';
import { rangeForParameter } from '../../src/furniture/domain/construction/parameter-limits';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { parameterLimits } from '../../src/catalogue/domain/parameter-limits-port';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { completeProfile } from '../helpers/complete-profile';

/** A test registry (B28): a parameter with an `off` value and a family whose methods limit it as a range and as a list. */
type Lifted = EditorDesign & { liftCm?: number };
const lift = defineParameter({
  key: 'liftHeight', unit: 'cm', platform: { min: 0, max: 30, step: .1 }, off: 0, levels: ['business', 'piece'], group: 'base',
  label: 'Lift height', help: 'How far the piece stands off the floor.',
  saved: (d) => (d as Lifted).liftCm, fallback: () => 8, assign: (d, liftCm) => ({ ...d, liftCm }) as Lifted, appliesTo: () => true,
});
const methods = methodRegistry([
  defineMethodFamily({ key: 'test-lift', label: 'Test lift', appliesTo: module => module.autoDesign, default: 'frame' }),
], [
  defineMethod({ family: 'test-lift', key: 'frame', label: 'Test frame', model3d: 'test-frame',
    limits: { liftHeight: { kind: 'range', min: 5, max: Infinity, step: .1 } } }),
  defineMethod({ family: 'test-lift', key: 'feet', label: 'Test feet', model3d: 'test-feet' }),
  defineMethod({ family: 'test-lift', key: 'slats', label: 'Test slats', model3d: 'test-slats', limits: { liftHeight: { kind: 'list', values: [4, 10, 12] } } }),
]);
const parameters = gateByMethods([...PARAMETERS, lift] as const, methods);
const wardrobe = createInitialDesign();
const range = (design: EditorDesign) => rangeForParameter(PLATFORM_STUDIO, lift, design, undefined, methods);

test('method limits · a range\'s ends and a list\'s lowest and highest narrow the piece, named by the method', () => {
  assert.deepEqual(range(wardrobe), { min: 5, max: 30, limitedBy: { min: 'Test frame' } });
  assert.deepEqual(range(withMethod(wardrobe, 'test-lift', 'feet')), { min: 0, max: 30 });
  assert.deepEqual(range(withMethod(wardrobe, 'test-lift', 'slats')), { min: 4, max: 12, limitedBy: { min: 'Test slats', max: 'Test slats' } });
  assert.deepEqual(range(createKitchenDesign(PLATFORM_STUDIO, 'base')), { min: 0, max: 30 }, 'the family does not apply to a kitchen unit');
  const { key: _key, ...keyless } = lift;
  assert.deepEqual(rangeForParameter(PLATFORM_STUDIO, keyless, wardrobe, undefined, methods), { min: 0, max: 30 }, 'a range asked without a key has no method limit');
});

test('method limits · refusal: below the frame cannot be built, off is always buildable, the business still decides', () => {
  const plain = resolveCatalog(completeProfile({}, { methods, parameters }), { business: 'lift', registries: { methods, parameters } });
  assert.ok(plain.ok, JSON.stringify(!plain.ok && plain.problems));
  const limits = parameterLimits(plain.catalog);
  const three = limits.refusal(PLATFORM_STUDIO, 'liftHeight', wardrobe, 3);
  assert.equal(three?.reason, 'cannot-be-built');
  assert.equal(three?.limitedBy, 'Test frame');
  assert.equal(three?.message, 'Choose 5–30 cm here: anything else cannot be built with Test frame.');
  for (const value of [0, 5, 12]) assert.equal(limits.refusal(PLATFORM_STUDIO, 'liftHeight', wardrobe, value), undefined, `${value} is allowed`);
  assert.equal(limits.refusal(PLATFORM_STUDIO, 'liftHeight', withMethod(wardrobe, 'test-lift', 'feet'), 3), undefined, 'feet carry no limit');
  assert.deepEqual(limits.limitFor(PLATFORM_STUDIO, 'liftHeight', wardrobe), { kind: 'range', min: 5, max: 30, step: .1, limitedBy: { min: 'Test frame' } });
  assert.equal(limits.refusal(PLATFORM_STUDIO, 'liftHeight', withMethod(wardrobe, 'test-lift', 'slats'), 0), undefined, 'off beside a list');
  assert.equal(limits.refusal(PLATFORM_STUDIO, 'liftHeight', withMethod(wardrobe, 'test-lift', 'slats'), 13)?.reason, 'cannot-be-built', 'a list narrows by its lowest and highest');

  const business = resolveCatalog(completeProfile({ studio: { name: 'Lift & Co' }, parameters: { liftHeight: { min: 2, max: 20 } } }, { methods, parameters }),
    { business: 'lift', registries: { methods, parameters } });
  assert.ok(business.ok, JSON.stringify(!business.ok && business.problems));
  const refused = parameterLimits(business.catalog).refusal(PLATFORM_STUDIO, 'liftHeight', wardrobe, 0);
  assert.equal(refused?.reason, 'not-offered', 'off is checked against the business\'s own limit');
  assert.equal(refused?.message, 'Lift & Co: Lift height is 2–20 cm here.');
  assert.equal(parameterLimits(business.catalog).refusal(PLATFORM_STUDIO, 'liftHeight', wardrobe, 4)?.message,
    'Choose 5–20 cm here: anything else cannot be built with Test frame.');
});
