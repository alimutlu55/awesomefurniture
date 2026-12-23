import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { defineMethod, defineMethodFamily, methodRegistry } from '../../src/catalogue/domain/construction/method-registry';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { rangeForParameter } from '../../src/furniture/domain/construction/parameter-limits';
import { parameter, PARAMETERS } from '../../src/furniture/domain/construction/parameters';
import { methodLimitsFor, withMethod, type VariantOf } from '../../src/furniture/domain/construction/piece-methods';
import { pieceVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { parameterDesigns } from '../fixtures/parameter-designs';
import { FURNITURE_LEG_ENTRY, HARDWARE, LEG_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { hardwareCollectionKey } from '../../src/catalogue/domain/hardware/hardware-collections';
import type { HardwareVariantSpec } from '../../src/catalogue/domain/hardware/hardware-types';
import { completeProfile } from '../helpers/complete-profile';

/** B85: an own leg may give its height range (`heightMinMm`, `heightMaxMm` → `heightMm`), and it limits the plinth of a
 * piece that stands on it. */
const resolve = (own: object[]) => resolveCatalog(completeProfile({ collections: { legs: { own } } }) as never, { business: 'fixture' });
const LEGS = hardwareCollectionKey(LEG_ENTRY)!;
const leg = { id: 'tall', name: 'Tall leg', code: 'T1', supplier: 'Stock' };

test('an own leg with a height range of 100–150 mm builds heightMm', () => {
  const result = resolve([{ ...leg, heightMinMm: 100, heightMaxMm: 150 }]);
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  const item = result.catalog.collections.get(LEGS).get('b:fixture:tall')?.item as HardwareVariantSpec | undefined;
  assert.deepEqual(item?.heightMm, { min: 100, max: 150 });
  const plain = resolve([leg]);
  assert.ok(plain.ok);
  assert.equal((plain.catalog.collections.get(LEGS).get('b:fixture:tall')?.item as HardwareVariantSpec).heightMm, undefined,
    'no range given, none built');
});

test('half a height range, or a reversed one, is refused at the field, naming the leg\'s rules', () => {
  const message = 'the height range needs both ends, the lowest first (Adjustable leg rules)';
  for (const [values, field] of [
    [{ heightMinMm: 100 }, 'heightMaxMm'], [{ heightMaxMm: 150 }, 'heightMinMm'], [{ heightMinMm: 150, heightMaxMm: 100 }, 'heightMaxMm'],
  ] as const) {
    const result = resolve([{ ...leg, ...values }]);
    assert.ok(!result.ok, JSON.stringify(values));
    assert.equal(result.problems.length, 1, JSON.stringify(result.problems));
    assert.match(result.problems[0]!.path, new RegExp(`legs.*own\\[0\\].*${field}$`));
    assert.equal(result.problems[0]!.message, message);
  }
});

test('only the leg\'s own product has a height range; a leg in sight is sold in heights of its own, and the platform leg gives none', () => {
  const heightFields = (fields: readonly { key: string }[] | undefined) => (fields ?? []).filter(field => /^height/.test(field.key)).map(field => field.key);
  assert.deepEqual(heightFields(LEG_ENTRY.ownVariant?.fields), ['heightMinMm', 'heightMaxMm']);
  for (const entry of HARDWARE.filter(other => other !== LEG_ENTRY)) assert.deepEqual(heightFields(entry.ownVariant?.fields), entry === FURNITURE_LEG_ENTRY ? ['heightMm'] : [], entry.key);
  for (const entry of HARDWARE) for (const variant of entry.variants ?? []) assert.equal(variant.heightMm, undefined, `${entry.key}/${variant.key}`);
});

/** A piece's leg as a profile would give it: `tall` with 100–150 mm, `plain` with no range; anything else the platform's. */
const TALL: HardwareVariantSpec = { key: 'b:fixture:tall', name: 'Tall leg', sizeLabel: 'T1', heightMm: { min: 100, max: 150 } };
const PLAIN: HardwareVariantSpec = { key: 'b:fixture:plain', name: 'Plain leg', sizeLabel: 'P1' };
const legOf = (variant: HardwareVariantSpec): VariantOf => (studioCtx, design, entry) => entry === LEG_ENTRY ? variant : pieceVariant(studioCtx, design, entry);
const plinth = parameter('plinthHeight');
const withPlinth = (design: EditorDesign, cm: number) => ({ ...design, plinthHeight: cm }) as EditorDesign;

test('hardwareLimits names hardware of the method\'s own', () => {
  assert.throws(() => defineMethod({ family: 'test-base', key: 'feet', label: 'Feet', model3d: 'test-feet', hardwareLimits: { plinthHeight: 'leg' } }),
    /test-base\/feet: plinthHeight is limited by leg, which is not one of its hardware/);
  const method = defineMethod({ family: 'test-base', key: 'feet', label: 'Feet', model3d: 'test-feet', hardware: ['leg'], hardwareLimits: { plinthHeight: 'leg' } });
  assert.deepEqual(method.hardwareLimits, { plinthHeight: 'leg' });
  assert.deepEqual(defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }).hardwareLimits, {});
});

test('methodLimitsFor · a test registry: the method\'s own limit, then its hardware\'s height, named by the variant', () => {
  const registry = methodRegistry([
    defineMethodFamily({ key: 'test-base', label: 'Test base', appliesTo: module => module.autoDesign, default: 'flat',
      builds: design => (design.plinthHeight ?? 0) > 0 }),
  ], [
    defineMethod({ family: 'test-base', key: 'flat', label: 'Flat', model3d: 'test-flat' }),
    defineMethod({ family: 'test-base', key: 'raised', label: 'Raised', model3d: 'test-raised', hardware: ['leg'],
      limits: { plinthHeight: { kind: 'range', min: 8, max: 12, step: .1 } }, hardwareLimits: { plinthHeight: 'leg' } }),
  ]);
  const raised = withPlinth(withMethod(createInitialDesign(), 'test-base', 'raised'), 10);
  assert.deepEqual(methodLimitsFor(PLATFORM_STUDIO, raised, plinth, registry, legOf(TALL)), [
    { limit: { kind: 'range', min: 8, max: 12, step: .1 }, label: 'Raised' },
    { limit: { kind: 'range', min: 10, max: 15, step: .1 }, label: 'Tall leg' },
  ]);
  assert.deepEqual(methodLimitsFor(PLATFORM_STUDIO, raised, { key: 'plinthHeight', unit: 'mm' }, registry, legOf(TALL))[1]?.limit,
    { kind: 'range', min: 100, max: 150, step: 1 }, 'in the parameter\'s unit');
  assert.deepEqual(methodLimitsFor(PLATFORM_STUDIO, raised, plinth, registry, legOf(PLAIN)).map(found => found.label), ['Raised'], 'a leg with no height');
  assert.deepEqual(methodLimitsFor(PLATFORM_STUDIO, raised, plinth, registry).map(found => found.label), ['Raised'], 'the platform leg');
  assert.deepEqual(methodLimitsFor(PLATFORM_STUDIO, withPlinth(raised, 0), plinth, registry, legOf(TALL)).map(found => found.label), ['Raised', 'Tall leg'],
    'at a 0 cm plinth the family builds nothing, but the piece still stands on its leg once raised');
  assert.deepEqual(methodLimitsFor(PLATFORM_STUDIO, withPlinth(createInitialDesign(), 10), plinth, registry, legOf(TALL)), [], 'flat fits no leg');
  // Each end is named by the entry that set it: 10 by the leg, 12 by the method.
  assert.deepEqual(rangeForParameter(PLATFORM_STUDIO, plinth, raised, undefined, registry, legOf(TALL)),
    { min: 10, max: 12, limitedBy: { min: 'Tall leg', max: 'Raised' } });
});

test('the platform · an own leg with a range narrows the plinth on legs and names itself', () => {
  const unit = createKitchenDesign(PLATFORM_STUDIO, 'base');
  assert.deepEqual(rangeForParameter(PLATFORM_STUDIO, plinth, unit), { min: 0, max: 30 }, 'the platform leg: as high as it reaches');
  assert.deepEqual(rangeForParameter(PLATFORM_STUDIO, plinth, unit, undefined, METHODS, legOf(TALL)), { min: 10, max: 15, limitedBy: { min: 'Tall leg', max: 'Tall leg' } });
  const wardrobe = createInitialDesign();
  assert.deepEqual(rangeForParameter(PLATFORM_STUDIO, plinth, wardrobe, undefined, METHODS, legOf(TALL)), { min: 5, max: 30, limitedBy: { min: 'Plinth frame' } },
    'a wardrobe on a plinth frame stands on no leg');
  assert.deepEqual(rangeForParameter(PLATFORM_STUDIO, plinth, withMethod(wardrobe, 'base', 'legs'), undefined, METHODS, legOf(TALL)),
    { min: 10, max: 15, limitedBy: { min: 'Tall leg', max: 'Tall leg' } });
  // A wall unit has no plinth at all: plinthHeight does not apply to it, so no leg limits it (`hasPlinth`).
  assert.equal(plinth.appliesTo(createKitchenDesign(PLATFORM_STUDIO, 'upper'), PLATFORM_STUDIO), false, 'a wall unit takes no plinth height');
});

test('no range, no change · an own leg with no range gives every piece the platform leg\'s range, on its base and on legs', () => {
  for (const [name, design] of Object.entries(parameterDesigns())) {
    for (const piece of [design, withMethod(design, 'base', 'legs')]) {
      for (const entry of PARAMETERS.filter(other => other.appliesTo(piece, PLATFORM_STUDIO))) {
        assert.deepEqual(rangeForParameter(PLATFORM_STUDIO, entry, piece, undefined, METHODS, legOf(PLAIN)), rangeForParameter(PLATFORM_STUDIO, entry, piece), `${name} ${entry.key}`);
      }
    }
  }
});

test('the profile check · a business default its default leg cannot reach is refused, named by the leg', () => {
  const profile = (defaults: object, legs: object = { own: [{ ...leg, heightMinMm: 100, heightMaxMm: 150 }] }) => resolveCatalog(completeProfile({
    collections: { legs: { ...legs, defaults: { pieces: { wardrobe: 'b:fixture:tall', kitchen: 'b:fixture:tall' } } } },
    methods: { base: { defaults: { wardrobe: 'legs' } } },
    // B91: both kinds stated, each a height the tall leg reaches unless a case says otherwise.
    parameters: { plinthHeight: { defaults: { wardrobe: 12, kitchen: 12, ...defaults } } },
  }) as never, { business: 'fixture' });
  const problems = (result: ReturnType<typeof resolveCatalog>) => result.ok ? [] : result.problems.map(problem => [problem.path, problem.message]);
  assert.deepEqual(problems(profile({ wardrobe: 16 })),
    [['parameters.plinthHeight.defaults.wardrobe', '16 cm cannot be built on Tall leg (10–15 cm; 0 for none)']]);
  assert.deepEqual(problems(profile({ kitchen: 9 })),
    [['parameters.plinthHeight.defaults.kitchen', '9 cm cannot be built on Tall leg (10–15 cm; 0 for none)']]);
  for (const ok of [{ wardrobe: 0 }, { wardrobe: 10 }, { wardrobe: 15, kitchen: 12 }]) assert.deepEqual(problems(profile(ok)), [], JSON.stringify(ok));
  assert.deepEqual(problems(profile({ wardrobe: 16 }, { own: [leg] })), [], 'a leg with no range limits nothing');
});

test('the profile check · joinery with the platform catalog installed: its Sockel 120 is read from the profile itself', () => {
  // The platform catalog installed, as in the public app: it knows no Sockel 120.
  const joinery = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
  const check = (parameters: object) => {
    const result = resolveCatalog({ ...joinery, parameters: { ...joinery.parameters, ...parameters } } as never, { business: 'joinery', assets: '/businesses/joinery/' });
    return result.ok ? [] : result.problems.map(problem => [problem.path, problem.message]);
  };
  assert.deepEqual(check({}), [], 'joinery as it is: its 12 cm default stands on Sockel 120');
  const plinth = (joinery.parameters as Record<string, object>)['plinthHeight']!;
  assert.deepEqual(check({ plinthHeight: { ...plinth, defaults: { wardrobe: 16, kitchen: 12 } } }),
    [['parameters.plinthHeight.defaults.wardrobe', '16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)']]);
});
