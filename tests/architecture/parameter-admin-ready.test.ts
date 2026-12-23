import { PLATFORM_STUDIO, withStamp } from '../helpers/platform-catalog';
import test from 'node:test';
import assert from 'node:assert/strict';
import { PARAMETERS, parameter } from '../../src/furniture/domain/construction/parameters';
import { defineParameter, parameterRegistry } from '../../src/furniture/domain/construction/parameter-registry';
import { parameterGroup } from '../../src/catalogue/domain/construction/parameter-groups';
import { numberField } from '../../src/catalogue/domain/construction/field-descriptors';
import { resolveCatalog, type Catalog } from '../../src/setup/domain/resolve-catalog';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { businessProfileSchema } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { parameterSchema } from '../../src/saving/infrastructure/serialization/parameter-schema';
import { createInitialDesign } from '../../src/furniture/domain/wardrobe/default-design';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { fromShown, parameterDisplay, toShown } from '../../src/kit/presentation/parameter-display';
import { completeProfile } from '../helpers/complete-profile';

/** Every parameter is ready for a business to fill in and for the admin (B56, B42). */
test('admin-ready · every parameter has a label, a unit, help, a known group and a measure', () => {
  for (const p of PARAMETERS) {
    assert.ok(p.label.trim(), `${p.key}: a label`);
    assert.ok(p.unit === 'cm' || p.unit === 'mm', `${p.key}: a unit`);
    assert.ok(parameterGroup(p.group), `${p.key}: a known group`);
    assert.ok(p.measure === 'length' || p.measure === 'stock', `${p.key}: a measure`);
    // One plain sentence: a capital, a full stop, no second sentence, no markup.
    assert.match(p.help, /^[A-Z0-9][^<>]*\.$/, `${p.key}: help is one sentence ("${p.help}")`);
    assert.ok(!/\.\s/.test(p.help), `${p.key}: help is one sentence ("${p.help}")`);
    assert.notEqual(p.help.replace(/\.$/, ''), p.label, `${p.key}: help says more than the label`);
    // A generated sentence never puts "a" before a vowel ("a open shelf") or a plural name ("a upper boxes").
    assert.doesNotMatch(p.help, /\ba [aeiou]/i, `${p.key}: help reads right ("${p.help}")`);
  }
});

test('admin-ready · generated parameters take their help from their generator', () => {
  assert.equal(parameter('drawerMinHeight').help, 'The lowest height this business allows for the drawer fitting.');
  assert.equal(parameter('seasonalMaxHeight').help, 'The highest height this business allows for the upper boxes fitting.');
  assert.equal(parameter('baseUnitMaxWidth').help, 'The widest width this business allows for the base cabinet.');
  assert.equal(parameter('tvUnitPieceMinDepth').help, 'The shallowest depth this business allows for the TV unit.');
  assert.equal(parameter('liftPresetWidth').help, 'The width the lift-up wall cabinet preset is added at.');
  assert.equal(parameter('wardrobeDefaultHeight').help, 'The height a new wardrobe starts at.');
  assert.equal(parameter('upperUnitElevation').help, 'How high above the floor a new wall cabinet hangs, to its underside.');
});

test('admin-ready · an entry without a label or help is refused when it is declared', () => {
  const plain = { ...parameter('railDrop') };
  assert.throws(() => defineParameter({ ...plain, label: ' ' }), /needs a label/);
  assert.throws(() => defineParameter({ ...plain, help: '' }), /needs help/);
});

/** A test-only parameter, declared once, reaches every consumer with no other code. */
type WithGap = EditorDesign & { wallGapMm?: number };
const wallGap = defineParameter({
  key: 'wallGap', unit: 'mm', platform: { min: 2, max: 10, step: 1 }, levels: ['business', 'piece'], group: 'backs',
  label: 'Gap to the wall', help: 'How far the piece stands from the wall behind it.',
  saved: (d) => (d as WithGap).wallGapMm,
  fallback: () => 4,
  assign: (d, wallGapMm) => ({ ...d, wallGapMm }) as WithGap,
  appliesTo: (d) => d.product !== 'kitchen',
});
const registry = parameterRegistry([...PARAMETERS, wallGap] as const);

test('a test-only parameter · the registry, its field and its group', () => {
  assert.equal(registry.parameter('wallGap'), wallGap);
  assert.equal(registry.param(PLATFORM_STUDIO, createInitialDesign(), 'wallGap'), 4);
  assert.equal(registry.applies(PLATFORM_STUDIO, createKitchenDesign(PLATFORM_STUDIO, 'base'), 'wallGap'), false);
  assert.deepEqual(numberField(wallGap), {
    kind: 'number', key: 'wallGap', label: 'Gap to the wall', unit: 'mm', min: 2, max: 10, step: 1,
    help: 'How far the piece stands from the wall behind it.', measure: 'length',
  });
  assert.equal(parameterGroup(wallGap.group)?.label, 'Backs and setbacks');
});

test('a test-only parameter · the display helper shows it in the studio\'s unit', () => {
  const field = numberField(wallGap);
  assert.deepEqual(parameterDisplay(field, 'cm'), { min: .2, max: 1, step: '0.1', suffix: 'cm' });
  assert.equal(toShown(6, field, 'in'), .24);
  assert.equal(fromShown(.24, field, 'in'), 6);
});

test('a test-only parameter · the profile codec, the parameters section, the stamp and the saved file', () => {
  const profile = completeProfile({ parameters: { wallGap: { min: 3, defaults: { wardrobe: 6 } } } }, { parameters: registry.PARAMETERS });
  const schema = businessProfileSchema({ parameters: registry.PARAMETERS });
  assert.deepEqual(schema.parse(profile), profile);
  assert.throws(() => schema.parse({ ...profile, parameters: { wallGap: { defaults: { wardrobe: 11 } } } }));

  const result = resolveCatalog(profile, { business: 'gaps', registries: { parameters: registry.PARAMETERS } });
  assert.equal(result.ok, true, JSON.stringify(!result.ok && result.problems));
  if (!result.ok) return;
  assert.deepEqual(result.catalog.parameters.get('wallGap').limit, { kind: 'range', min: 3, max: 10, step: 1 });
  assert.equal(result.catalog.parameters.list.at(-1)?.key, 'wallGap', 'the catalog lists it, in registry order');
  const stamped = stampNewPiece(withStamp(PLATFORM_STUDIO, result.catalog as unknown as Catalog), createInitialDesign());
  assert.deepEqual(stamped.skipped, []);
  assert.equal((stamped.design as WithGap).wallGapMm, 6, 'a new wardrobe is stamped with the business default');

  const saved = parameterSchema(wallGap);
  assert.equal(saved.parse(6), 6);
  assert.throws(() => saved.parse(11));
});
