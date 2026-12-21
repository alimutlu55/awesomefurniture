import { PLATFORM_KNOWN } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { stockLimitRefusal } from '../../src/application/commands/stock-limits';
import type { LimitRefusal } from '../../src/domain/catalog/parameter-limits-port';
import type { ParameterDesign } from '../../src/domain/construction/parameter-registry';
import { applies, param, PARAMETERS } from '../../src/domain/construction/parameters';
import { createKitchenDesign } from '../../src/domain/kitchen/kitchen-design';
import { defaultMaterials } from '../../src/domain/materials/configured-materials';
import { createInitialDesign } from '../../src/domain/wardrobe/default-design';

/** B77: `stockLimitRefusal` compares the piece before and after a material choice and asks the business about each
 * changed stock thickness. A recording port stands in for the business. */
const recording = (answer: (key: string, value: number) => LimitRefusal | undefined = () => undefined) => {
  const asked: [string, number][] = [];
  return { asked, limits: { refusal: (_studioCtx: unknown, key: string, _design: ParameterDesign, value: number) => { asked.push([key, value]); return answer(key, value); } } };
};
const NOT_OFFERED = (message: string): LimitRefusal => ({ reason: 'not-offered', message });
const wardrobe = () => ({ ...createInitialDesign(), doors: 'hinged', materials: defaultMaterials() }) as ParameterDesign;
const withConstruction = (design: ParameterDesign, construction: object) =>
  ({ ...design, construction: { joints: 'confirmat', back: 'nailed', ...construction } }) as ParameterDesign;

test('stock limits · the stock thicknesses are the parameters with a `stock` role', () => {
  assert.deepEqual(PARAMETERS.filter(entry => entry.stock).map(entry => entry.key),
    ['frontThickness', 'carcassThickness', 'shelfThickness', 'drawerThickness', 'backThickness']);
});

test('stock limits · a choice that keeps every thickness (a refinish) asks nothing', () => {
  const { asked, limits } = recording(() => NOT_OFFERED('never'));
  const before = wardrobe(), after = { ...before, materials: { ...before.materials, frontDecorId: 'egger-u702-pm' } } as ParameterDesign;
  assert.equal(stockLimitRefusal(PLATFORM_KNOWN, limits, before, after), undefined);
  assert.deepEqual(asked, []);
  // Within the tolerance is the same value.
  assert.equal(stockLimitRefusal(PLATFORM_KNOWN, limits, { ...before, frontThickness: 1.8 }, { ...before, frontThickness: 1.8 + 1e-12 }), undefined);
  assert.deepEqual(asked, []);
});

test('stock limits · a changed thickness is asked with its value on the piece after the choice', () => {
  const { asked, limits } = recording();
  const before = { ...wardrobe(), frontThickness: 1.8 }, after = { ...before, frontThickness: 2.5 };
  assert.equal(stockLimitRefusal(PLATFORM_KNOWN, limits, before, after), undefined, 'allowed');
  assert.deepEqual(asked, [['frontThickness', 2.5]]);
  const back = withConstruction(wardrobe(), { backThicknessMm: 8 });
  asked.length = 0;
  assert.equal(stockLimitRefusal(PLATFORM_KNOWN, limits, wardrobe(), back), undefined);
  assert.deepEqual(asked, [['backThickness', 8]]);
  assert.equal(param(PLATFORM_KNOWN, wardrobe(), 'backThickness'), 6);
});

test('stock limits · the business\'s refusal is returned; the first changed parameter in registry order wins', () => {
  const { asked, limits } = recording((key, value) => NOT_OFFERED(`${key} ${value}`));
  const before = { ...wardrobe(), frontThickness: 1.8 };
  const after = withConstruction({ ...before, frontThickness: 2.5 }, { drawerThicknessMm: 25, backThicknessMm: 4 });
  assert.deepEqual(stockLimitRefusal(PLATFORM_KNOWN, limits, before, after), NOT_OFFERED('frontThickness 2.5'));
  assert.deepEqual(asked, [['frontThickness', 2.5]]);
  const { limits: onlyBacks } = recording((key, value) => key === 'backThickness' ? NOT_OFFERED(`${key} ${value}`) : undefined);
  assert.deepEqual(stockLimitRefusal(PLATFORM_KNOWN, onlyBacks, before, after), NOT_OFFERED('backThickness 4'));
});

test('stock limits · a value the piece cannot be built with is left to the stock selection', () => {
  for (const reason of ['cannot-be-built', 'nothing-buildable'] as const) {
    const { asked, limits } = recording(() => ({ reason, message: reason }));
    const before = { ...wardrobe(), frontThickness: 1.8 };
    assert.equal(stockLimitRefusal(PLATFORM_KNOWN, limits, before, { ...before, frontThickness: 0.6 }), undefined, reason);
    assert.deepEqual(asked, [['frontThickness', 0.6]]);
  }
});

test('stock limits · a parameter that comes to apply is asked; one that does not apply after is not', () => {
  // An old whole-piece stock: its back and fronts follow the carcass, so neither applies.
  const legacy = withConstruction(wardrobe(), { panelThicknessMm: 18 });
  assert.equal(applies(PLATFORM_KNOWN, legacy, 'backThickness'), false);
  const modern = withConstruction(wardrobe(), {});
  assert.equal(param(PLATFORM_KNOWN, legacy, 'backThickness'), param(PLATFORM_KNOWN, modern, 'backThickness'), 'the same value, but it applies only after');
  const { asked, limits } = recording();
  stockLimitRefusal(PLATFORM_KNOWN, limits, legacy, modern);
  assert.deepEqual(asked.map(([key]) => key), ['frontThickness', 'backThickness']);
  asked.length = 0;
  stockLimitRefusal(PLATFORM_KNOWN, limits, modern, legacy);
  assert.deepEqual(asked, [], 'nothing applies to the old stock but what is unchanged');
});

test('stock limits · a piece without a carcass is asked about nothing but its fronts', () => {
  const { asked, limits } = recording();
  const before = createKitchenDesign(PLATFORM_KNOWN, 'base') as ParameterDesign;
  assert.equal(stockLimitRefusal(PLATFORM_KNOWN, limits, before, { ...before, frontThickness: 2.2 }), undefined);
  assert.deepEqual(asked, [['frontThickness', 2.2]]);
});
