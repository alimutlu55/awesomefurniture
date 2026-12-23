import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import type { EditorState } from '../../src/editing/application/projects/editor-scene';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformStudio } from '../../src/setup/domain/platform-catalog';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { furnitureOffer } from '../../src/furniture/domain/furniture-offer';
import { createWardrobeGeometry } from '../../src/furniture/domain/geometry/wardrobe-geometry.js';
import { HARDWARE, LEG_ENTRY } from '../../src/catalogue/domain/hardware/hardware-registry';
import { pieceVariant, withHardwareVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import type { KitchenUnitKey } from '../../src/design/domain/kitchen/kitchen-units';
import { plannerTakes } from '../../src/planner/domain/planner-fittings';
import { FITTINGS } from '../../src/design/domain/wardrobe/fittings';
import { fittingHardwareOffered } from '../../src/furniture/domain/wardrobe/fitting-offer';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { createKitchenSuggestions } from '../../src/furniture/presentation/kitchen-suggestions';
import { createSceneCommands } from '../../src/layout/application/commands/scene-commands';
import type { EditorScene } from '../../src/editing/application/projects/editor-scene';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { KITCHEN_PRESETS } from '../../src/furniture/domain/kitchen/kitchen-design';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';
import { completeCollection, completeProfile } from '../helpers/complete-profile';
import { collection } from '../../src/setup/domain/collections';
const { kitchenSuggestions } = createKitchenSuggestions({ studioCtx: PLATFORM_STUDIO });
const { sceneToProject } = createEditorMapper({ studioCtx: PLATFORM_STUDIO });

/** B48: every hardware entry has variants; a fitting whose hardware a business offers none of is not offered; a generated
 * collection's slot is optional and its own products take a board range. */
const text = readFileSync(new URL('../fixtures/businesses/kitchen-studio.json', import.meta.url), 'utf8');
const resolved = (profile: object, business = 'fixture') => {
  const result = resolveCatalog(completeProfile({ ...profile }) as never, { business });
  assert.ok(result.ok, result.ok ? '' : JSON.stringify(result.problems));
  return result.catalog;
};
const problemsOf = (profile: object, business = 'fixture') => {
  const result = resolveCatalog(completeProfile({ ...profile }) as never, { business });
  return result.ok ? [] : result.problems;
};
const studio = deserializeBusinessProfile(text);
const port = studioContext(resolved(studio, 'kitchen-studio')), offer = furnitureOffer(port);
// The same profile without B48's line: what kitchen-studio offered before.
const { 'lift-fittings': _lifts, ...before } = studio.collections as Record<string, unknown>;
const offerBefore = furnitureOffer(studioContext(resolved({ ...studio, collections: before }, 'kitchen-studio')));

test('every hardware entry has a variant and declares variantChoice; each alternatives entry with a collection names it', () => {
  for (const entry of HARDWARE) {
    assert.ok(entry.variants?.length, entry.key);
    assert.ok(entry.variantChoice, entry.key);
    if (entry.collection) assert.equal(entry.variantChoice, 'alternatives', entry.key);
  }
  assert.equal(HARDWARE.filter(entry => entry.collection).length, 13);
});

test('kitchen-studio offers no lift fitting, so no flap: not in offersFitting, fittingLimit, Add item or Auto design', () => {
  assert.deepEqual(port.offered('lift-fittings'), []);
  assert.equal(offer.offersFitting('flap'), false);
  assert.ok(offer.fittingLimit && !offer.fittingLimit.includes('flap'), String(offer.fittingLimit));
  assert.ok(offerBefore.offersFitting('flap'), 'kitchen-studio offered the flap before B48');
  // Add item in a wall unit, where the flap goes: not there. A flap is a front of its own, never a card of Add item, on
  // the platform either (fitting-fit.ts goesInside): it is a door's Type (Fronts).
  const wall = { ...createEditorState(port), ...createKitchenDesign(PLATFORM_STUDIO, 'upper' as KitchenUnitKey), sel: 0, item: -1, space: null } as EditorState;
  const addItem = (offersFitting: (kind: string) => boolean) => kitchenSuggestions(wall as never, createWardrobeGeometry(PLATFORM_STUDIO, () => wall), offersFitting).list.map(card => card.k);
  assert.ok(!addItem(offer.offersFitting).includes('flap'), addItem(offer.offersFitting).join(', '));
  assert.ok(!addItem(furnitureOffer(studioContext(platformCatalog())).offersFitting).includes('flap'));
  // Auto design is told the business's fittings and never takes the flap.
  const config = createWardrobeGeometry(PLATFORM_STUDIO, () => wall as never, undefined, { fittings: offer.fittingLimit }).plannerConfig();
  assert.ok(!plannerTakes(PLATFORM_STUDIO, config, 'flap'));
  assert.ok(!plannerTakes(PLATFORM_STUDIO, { fittings: offer.fittingLimit }, 'flap'));
});

test('kitchen-studio offers every other fitting it offered before B48', () => {
  const now = offer.fittings.map(entry => entry.id), then = offerBefore.fittings.map(entry => entry.id);
  assert.deepEqual(now, then.filter(id => id !== 'flap'));
  for (const kind of FITTINGS.map(f => f.key)) if (kind !== 'flap') assert.equal(offer.offersFitting(kind), offerBefore.offersFitting(kind), kind);
});

test('fittingHardwareOffered asks the fitting\'s hardware: parts and sizes come with their set', () => {
  const none = () => [], all = () => [{}];
  assert.equal(fittingHardwareOffered('flap', none), false);
  assert.equal(fittingHardwareOffered('flap', all), true);
  assert.equal(fittingHardwareOffered('shelf', none), true, 'a shelf is built with nothing a business narrows');
  // A cargo pull-out's mechanism is parts: only its runners can take it out.
  assert.equal(fittingHardwareOffered('cargo', collection => collection === 'drawer-runners' ? [{}] : []), true);
  assert.equal(fittingHardwareOffered('cargo', collection => collection === 'drawer-runners' ? [] : [{}]), false);
});

test('the platform offers every fitting, as before', () => {
  const platform = furnitureOffer(studioContext(platformCatalog()));
  assert.equal(platform.fittingLimit, undefined);
  for (const f of FITTINGS) assert.ok(platform.offersFitting(f.key), f.key);
});

test('legs: a business may offer none; offering only its own needs a default', () => {
  const catalog = resolved({ collections: { legs: { allow: [] } } });
  assert.deepEqual(studioContext(catalog).offered('legs'), []);
  const ownOnly = { legs: { allow: [], own: [{ id: 'sockel', name: 'Sockel', code: 'S1', supplier: 'Stock' }] } };
  assert.deepEqual(problemsOf({ collections: ownOnly }).map(p => p.message),
    ['is not stated: a profile states every setting', 'is not stated: a profile states every setting']);
  assert.ok(resolved({ collections: { legs: { ...ownOnly.legs, defaults: { pieces: { wardrobe: 'b:fixture:sockel', kitchen: 'b:fixture:sockel' } } } } }));
});

test('an own leg with half a board range is refused, naming the rule', () => {
  const half = { legs: { own: [{ id: 'half', name: 'Half', code: 'H1', supplier: 'Stock', boardMinMm: 22 }] } };
  const problems = problemsOf({ collections: half });
  assert.equal(problems.length, 1, JSON.stringify(problems));
  assert.match(problems[0]!.path, /legs.*own\[0\].*boardMaxMm/);
  assert.equal(problems[0]!.message, 'the board range needs both ends, the lowest first (Adjustable leg rules)');
  const backwards = { legs: { own: [{ id: 'back', name: 'Back', code: 'B1', supplier: 'Stock', boardMinMm: 22, boardMaxMm: 18 }] } };
  assert.equal(problemsOf({ collections: backwards })[0]?.message, 'the board range needs both ends, the lowest first (Adjustable leg rules)');
});

test('a platform wardrobe and every kitchen preset save no hardware choice', () => {
  const scene: EditorScene = { wardrobes: [], activeWardrobe: 0, nextWardrobeId: 1 };
  const commands = createSceneCommands(() => scene, { studioCtx: studioContext(platformCatalog()) });
  assert.ok(commands.addCabinet());
  for (const preset of KITCHEN_PRESETS) assert.ok(commands.addKitchenUnit(preset.key), preset.key);
  for (const cabinet of scene.wardrobes) assert.equal(cabinet.state.construction?.hardware, undefined, cabinet.name);
  assert.ok(!createProjectCodec({ studioCtx: platformStudio() }).serializeProject(sceneToProject(createProject('p', 'P'), scene)).includes('"hardware"'));
});

test('withHardwareVariant leaves a piece that already uses the id; pieceVariant reads an unknown id as the default', () => {
  const design = createKitchenDesign(PLATFORM_STUDIO, 'base' as KitchenUnitKey);
  assert.equal(withHardwareVariant(PLATFORM_STUDIO, design, 'leg', 'adjustable-leg'), design, 'already the piece\'s: unchanged');
  // An id only an installed catalog knows reads as the default here (the codec refuses unknown ids on load).
  const unknown = withHardwareVariant(PLATFORM_STUDIO, design, 'leg', 'b:x:leg');
  assert.equal(unknown.construction?.hardware?.leg, 'b:x:leg');
  assert.equal(pieceVariant(PLATFORM_STUDIO, unknown, LEG_ENTRY).key, 'adjustable-leg');
});

test('the catalog checks ask the same offer: joinery without drawer runners refuses its own drawer chest', () => {
  const joinery = deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8'));
  const check = (collections: object) => {
    const result = resolveCatalog({ ...joinery, collections: { ...joinery.collections, ...collections } } as never, { business: 'joinery', assets: '/businesses/joinery/' });
    return result.ok ? [] : result.problems.map(problem => `${problem.path}: ${problem.message}`);
  };
  assert.deepEqual(check({}), []);
  const noRunners = check({ 'drawer-runners': completeCollection(collection('drawer-runners' as never), { allow: [] }) });
  const retired = check({ fittings: { ...joinery.collections!.fittings, retired: ['drawer', 'sdrawer'] } });
  assert.ok(noRunners.some(problem => /^collections\.piece-presets\.own\[0\]\.layout.*: Drawer is not offered here$/.test(problem)), noRunners.join('\n'));
  assert.deepEqual(noRunners, retired, 'no runners refuses the chest as no drawers does');
});
