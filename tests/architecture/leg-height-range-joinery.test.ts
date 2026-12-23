import { catalogFromSource } from '../../src/setup/domain/catalog-source';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { fieldChoices } from '../../src/catalogue/domain/construction/field-choices';
import { pieceMethods } from '../../src/furniture/domain/construction/piece-methods';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { LEG_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { pieceVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import type { EditorDesign } from '../../src/design/domain/wardrobe/editor-design';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';

/** B85 with joinery installed (own file: it installs a catalog for the whole process): joinery's Sockel 120 winds from
 * 100 to 150 mm, so a unit or a wardrobe standing on it takes a plinth of 10–15 cm (or none), inside joinery's 10–16. */
const profile = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
const testCatalog = catalogFromSource({ business: 'joinery', profile, assets: '/businesses/joinery/' });
const testStudio = studioContext(testCatalog);
const { limits } = studioContext(testCatalog);

function added(add: (commands: ReturnType<typeof createSceneCommands>) => { state: unknown } | null | undefined): EditorDesign {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const piece = add(createSceneCommands(() => scene, { studioCtx: studioContext(testCatalog) }));
  assert.ok(piece);
  return piece.state as EditorDesign;
}

for (const [name, piece] of [
  ['kitchen unit', added(commands => commands.addKitchenUnit('base'))],
  ['wardrobe on legs', added(commands => commands.addCabinet())],
] as const) {
  test(`joinery · a ${name} on Sockel 120 takes 10–15 cm, or none`, () => {
    assert.equal(pieceMethods(piece).base, 'legs');
    assert.equal(pieceVariant(testStudio, piece, LEG_ENTRY).name, 'Sockel 120');
    const nine = limits.refusal(testStudio, 'plinthHeight', piece, 9);
    assert.equal(nine?.reason, 'cannot-be-built');
    assert.equal(nine?.limitedBy, 'Sockel 120');
    assert.equal(nine?.message, 'Choose 10–15 cm here: anything else cannot be built with Sockel 120.');
    for (const value of [10, 12, 15]) assert.equal(limits.refusal(testStudio, 'plinthHeight', piece, value), undefined, `${value} is allowed`);
    // 0 (no plinth) is never refused by the leg (B28's off): only joinery's own 10–16 cm, which leaves 0 out, decides it.
    assert.deepEqual(limits.refusal(testStudio, 'plinthHeight', piece, 0), { reason: 'not-offered', message: 'Atelier du Bois: Plinth height is 10–16 cm here.' });
    const sixteen = limits.refusal(testStudio, 'plinthHeight', piece, 16);
    assert.equal(sixteen?.reason, 'cannot-be-built', 'joinery allows 16; the leg does not');
    assert.equal(sixteen?.limitedBy, 'Sockel 120');
    const limit = limits.limitFor(testStudio, 'plinthHeight', piece);
    assert.deepEqual(limit.kind === 'range' && [limit.min, limit.max, limit.limitedBy], [10, 15, { min: 'Sockel 120', max: 'Sockel 120' }]);
    // The plinth field (kitchen-construction-fields.ts) offers what fieldChoices makes of limitFor.
    const choices = fieldChoices(limit, piece.plinthHeight ?? 0);
    assert.deepEqual(choices.kind === 'range' && [choices.min, choices.max, choices.title], [10, 15, 'Limited by Sockel 120']);
  });
}

test('joinery · a wardrobe on Sockel 120 set to a 0 cm plinth still cannot be raised past its leg', () => {
  const piece = { ...added(commands => commands.addCabinet()), plinthHeight: 0 } as EditorDesign;
  const sixteen = limits.refusal(testStudio, 'plinthHeight', piece, 16);
  assert.equal(sixteen?.reason, 'cannot-be-built');
  assert.equal(sixteen?.limitedBy, 'Sockel 120');
  assert.equal(limits.refusal(testStudio, 'plinthHeight', piece, 12), undefined, '0 → 12 is taken');
});

test('joinery · the profile check refuses a 16 cm wardrobe default on Sockel 120, as with the platform installed', () => {
  // leg-height-range.test.ts runs the same check with the platform catalog installed: the installed catalog changes nothing.
  const plinth = (profile.parameters as Record<string, object>)['plinthHeight']!;
  const result = resolveCatalog({ ...profile, parameters: { ...profile.parameters, plinthHeight: { ...plinth, defaults: { wardrobe: 16, kitchen: 12 } } } } as never,
    { business: 'joinery', assets: '/businesses/joinery/' });
  assert.deepEqual(result.ok ? [] : result.problems.map(problem => [problem.path, problem.message]),
    [['parameters.plinthHeight.defaults.wardrobe', '16 cm cannot be built on Sockel 120 (10–15 cm; 0 for none)']]);
});
