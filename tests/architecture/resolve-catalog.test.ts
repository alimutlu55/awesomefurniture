import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registryDefault } from '../../src/setup/domain/registry-profile';
import { withRegistryItems } from '../../src/setup/domain/registry-items';
import { profileRegistries } from '../../src/setup/domain/profile-sections';
import test from 'node:test';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import type { BusinessProfile } from '../../src/setup/domain/business-profile';
import { defineCollection, platformEntries } from '../../src/catalogue/domain/collection-registry';
import { COLLECTIONS, collection } from '../../src/setup/domain/collections';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog, type CatalogResult } from '../../src/setup/domain/resolve-catalog';
import { PARAMETERS, parameterRange } from '../../src/furniture/domain/construction/parameters';
import { FEATURES } from '../../src/setup/domain/features/feature-registry';
import { featureOn } from '../../src/setup/domain/features/feature-on';
import { deserializeBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { resolveCollection } from '../../src/setup/domain/resolve-collection';
import { FURNITURE, type FurnitureModule } from '../../src/furniture/domain/furniture';

import { parameterDesigns } from '../fixtures/parameter-designs';
import { completeCollection, completeProfile } from '../helpers/complete-profile';
import { registryProfile } from '../../src/setup/domain/registry-profile';

const thirdKind: FurnitureModule = {
  ...FURNITURE[0]!,
  key: 'test-kind' as FurnitureModule['key'],
  newDesign: () => ({ ...FURNITURE[0]!.newDesign(PLATFORM_STUDIO), w: 97 }),
};

const thirdKindCollection = defineCollection({
  key: 'test-width', label: 'Width',
  items: () => [{ id: '97' }],
  idOf: item => item.id,
  labelOf: item => item.id,
  slots: [{
    key: 'piece', label: 'Piece', kinds: kind => kind === thirdKind.key,
    platformDefault: (design) => String(design.w), assign: (design) => design,
  }],
});

test('resolveCollection reads the defaults of a supplied furniture kind', () => {
  const kinds = [...FURNITURE, thirdKind];
  const resolved = resolveCollection(thirdKindCollection, completeCollection(thirdKindCollection, {}, { kinds }), { business: 'biz', kinds }, PLATFORM_STUDIO);
  assert.ok(resolved.ok);
  assert.equal(resolved.collection.defaultFor('piece', thirdKind.key), '97');
});

const empty = completeProfile();

function catalogOf<Catalog>(result: Extract<CatalogResult, { ok: false }> | { ok: true; catalog: Catalog }) {
  if (!result.ok) assert.fail(JSON.stringify(result.problems));
  return result.catalog;
}

function paths(result: CatalogResult) {
  assert.ok(!result.ok);
  return result.problems.map(problem => problem.path);
}

test('the public profile uses all platform entries and defaults and is cached on first use', () => {
  const catalog = platformCatalog();
  assert.strictEqual(platformCatalog(), catalog);
  // B91: the registries' complete profile, resolved for a business, is the platform's catalog.
  const business = catalogOf(resolveCatalog(registryProfile(), { business: 'biz' }));
  for (const entry of COLLECTIONS) {
    const expected = platformEntries<unknown>(entry);
    for (const result of [catalog, business]) {
      const resolved = result.collections.get(entry.key);
      assert.deepEqual(resolved.known.map(item => item.id), expected.map(item => item.id), entry.key);
      assert.deepEqual(resolved.offered.map(item => item.id), expected.filter(item => item.layer === 'platform').map(item => item.id), entry.key);
      for (const module of FURNITURE) for (const slot of entry.slots) {
        const expectedDefault = slot.kinds(module.key) ? slot.platformDefault(module.newDesign(PLATFORM_STUDIO), platformStudio()) : undefined;
        assert.equal(resolved.defaultFor(slot.key, module.key), expectedDefault, `${entry.key}.${slot.key}.${module.key}`);
      }
    }
  }
  for (const parameter of PARAMETERS) {
    const { min, max } = parameter.platform;
    for (const result of [catalog, business]) {
      const resolved = result.parameters.get(parameter.key);
      assert.equal(resolved.key, parameter.key);
      assert.equal(resolved.parameter, parameter);
      assert.deepEqual(resolved.limit, { kind: 'range', min, max, step: parameter.platform.step });
    }
    // B91: the public profile is the registries' own and states what each kind's new piece starts at.
    const business_ = parameter.levels.includes('business');
    const states = (module: typeof FURNITURE[number]) =>
      business_ ? withRegistryItems('biz', [], () => registryDefault(parameter, module, profileRegistries(), PLATFORM_STUDIO)) : undefined;
    for (const module of FURNITURE) {
      assert.equal(catalog.parameters.get(parameter.key).stated(module.key), states(module), `${parameter.key}.${module.key}`);
      assert.equal(business.parameters.get(parameter.key).stated(module.key), states(module), `${parameter.key}.${module.key}`);
    }
  }
});

function fixture(business: string) {
  const json = readFileSync(new URL(`../fixtures/businesses/${business}.json`, import.meta.url), 'utf8');
  return catalogOf(resolveCatalog(deserializeBusinessProfile(json), { business, assets: `/businesses/${business}/` }));
}

test('business fixtures resolve to their own offers and workshop defaults', () => {
  const minimal = fixture('minimal');
  const offers = [
    ['materials', ['kronospan-k7166-bs', 'kronospan-k7166-bs-board-25', 'kronospan-k7166-bs-backing-6']],
    ['handle-finishes', ['matte_black']], ['front-styles', ['shaker']], ['handles', ['knob']],
    ['furniture-kinds', ['wardrobe']],
  ] as const;
  for (const [key, ids] of offers) {
    assert.deepEqual(minimal.collections.get(key).offered.map(item => item.id).sort(), [...ids].sort(), key);
  }
  assert.deepEqual(minimal.collections.get('materials').known.map(item => item.id), platformEntries<unknown>(collection('materials')).map(item => item.id));

  const joinery = fixture('joinery');
  assert.ok(joinery.collections.get('materials').isKnown('kronospan-5981-bs'));
  assert.ok(!joinery.collections.get('materials').isOffered('kronospan-5981-bs'));
  const plinth = joinery.parameters.get('plinthHeight');
  assert.deepEqual(plinth.limit, { kind: 'range', min: 10, max: 16, step: 0.1 });
  assert.equal(plinth.defaultFor('kitchen'), 12);
  assert.equal(plinth.defaultFor('wardrobe'), 12);

  const kitchen = fixture('kitchen-studio');
  assert.deepEqual(kitchen.collections.get('kitchen-units').offered.map(item => item.id).sort(), ['b:kitchen-studio:b45', 'base', 'tall', 'upper']);
  assert.deepEqual(kitchen.collections.get('kitchen-presets').offered.map(item => item.id).sort(), ['base', 'drawers', 'tall', 'upper']);
});

test('refusals report every section problem with its full path', () => {
  assert.deepEqual(paths(resolveCatalog(completeProfile({
    studio: { name: '<name>' },
    parameters: { plinthHeight: { max: 31 }, fridgeSplit: {} },
    collections: { invented: {} },
  }), { business: 'bad id' })), ['business', 'studio.name', 'parameters.plinthHeight.max', 'parameters.fridgeSplit', 'collections.invented']);

  assert.deepEqual(paths(resolveCatalog(completeProfile({
    collections: { materials: {
      allow: ['no-such-item'], defaults: { fronts: { kitchen: 'egger-w1100-st9' } }, retired: ['invented'],
    } },
  }), { business: 'biz' })).filter(path => ['collections.materials.allow[0]', 'collections.materials.retired[0]',
    'collections.materials.defaults.fronts.kitchen'].includes(path)),
  ['collections.materials.allow[0]', 'collections.materials.retired[0]', 'collections.materials.defaults.fronts.kitchen']);
});

test('the business id is reported only once even when collections run', () => {
  assert.deepEqual(paths(resolveCatalog(empty, { business: 'bad id' })), ['business']);
});

test('direct callers get shape and unknown-key problems rather than exceptions', () => {
  const invalid = {
    ...empty,
    studio: { name: 'Studio', accent: null, lengthUnit: 'cm', startingRoom: null, unknown: true },
    parameters: { ...empty.parameters, plinthHeight: { defaults: null } },
    collections: { ...empty.collections, materials: { allow: 'all', defaults: { fronts: null } } },
    unknown: true,
  } as unknown as BusinessProfile;
  assert.deepEqual(paths(resolveCatalog(invalid, { business: 'biz' })), [
    'unknown', 'studio.unknown', 'parameters.plinthHeight.defaults', 'collections.materials.allow', 'collections.materials.defaults.fronts',
  ]);
});

const available = { id: 'plain', allowed: true };
const restricted = { id: 'restricted', allowed: false };
const a = defineCollection({
  key: 'a', label: 'A', items: () => [available, restricted],
  idOf: item => item.id, labelOf: item => item.id,
  slots: [{ key: 'finish', label: 'Finish', kinds: () => true, platformDefault: () => undefined, accepts: item => item.allowed }],
  ownItem: {
    fields: [{ key: 'name', kind: 'text', label: 'Name', maxLength: 20 }],
    build: (_, id) => ({ id, allowed: true }),
    check: (item) => item.id.endsWith(':broken') ? [{ path: 'name', message: 'invalid finish name' }] : [],
  },
});

function referTo<const Key extends string>(key: Key, target: string, slot = 'finish') {
  return defineCollection({
    key, label: key, items: () => [],
    idOf: (item: { id: string }) => item.id, labelOf: item => item.id,
    ownItem: {
      fields: [{ key: 'finish', kind: 'choice', label: 'Finish', from: { collection: target, slot } }],
      build: (_, id) => ({ id }),
    },
  });
}

const b = referTo('b', 'a');

function withFinish(finish: string, id = 'x') {
  return completeProfile({ collections: {
    a: { own: [{ id, name: 'Oak' }], retired: ['plain'] },
    b: { own: [{ id: 'pull', finish }] },
  } }, { collections: [a, b] });
}

test('dependent collections can use own items and retired platform items in any registry order', () => {
  for (const collections of [[a, b], [b, a]]) {
    for (const finish of ['b:biz:x', 'plain']) {
      const { collections: resolved } = catalogOf(resolveCatalog(withFinish(finish), { business: 'biz', registries: { collections } }));
      assert.ok(resolved.get('b').isOffered('b:biz:pull'));
      assert.ok(resolved.get('a').isKnown('plain'));
      assert.ok(!resolved.get('a').isOffered('plain'));
    }
  }
});

test('dependent lookups reject an unknown id, an unacceptable item or an unknown slot', () => {
  for (const [finish, dependent] of [['unknown', b], ['restricted', b], ['plain', referTo('b', 'a', 'unknown')]] as const) {
    assert.deepEqual(paths(resolveCatalog(withFinish(finish), { business: 'biz', registries: { collections: [dependent, a] } })),
      ['collections.b.own[0].finish']);
  }
});

test('a failed own item retains its requested id for dependent lookups', () => {
  const options = { business: 'biz', registries: { collections: [b, a] } };
  assert.deepEqual(paths(resolveCatalog(withFinish('b:biz:broken', 'broken'), options)), ['collections.a.own[0].name']);
  assert.deepEqual(paths(resolveCatalog(withFinish('unknown', 'broken'), options)), ['collections.a.own[0].name', 'collections.b.own[0].finish']);
});

test('collection dependencies reject missing targets, self-references and cycles', () => {
  for (const [collections, message] of [
    [[referTo('a', 'missing')], /a.*missing/],
    [[referTo('a', 'a')], /a.*a/],
    [[referTo('a', 'b'), b], /a.*b.*a/],
  ] as const) {
    assert.throws(() => resolveCatalog(completeProfile({}, { collections }), { business: 'biz', registries: { collections } }), message);
  }
  assert.doesNotThrow(platformCatalog);
});

test('catalog-owned data is frozen and borrowed objects are left alone', () => {
  const profile = completeProfile({ studio: { name: 'Studio' }, parameters: { plinthHeight: { defaults: { kitchen: 12 } } } });
  const catalog = catalogOf(resolveCatalog(profile, { business: 'biz', assets: '/businesses/biz/' }));
  const materials = catalog.collections.get('materials');
  const material = materials.known[0]!;
  const plinth = catalog.parameters.get('plinthHeight');
  const source = collection('materials').items()[0]!;
  assert.equal(material.item, source);
  assert.equal(material.item.id, material.id);
  assert.equal(plinth.parameter.platform, PARAMETERS.find(parameter => parameter.key === 'plinthHeight')?.platform);
  for (const value of [catalog, catalog.studio, catalog.parameters, catalog.collections, plinth, plinth.limit,
    materials, materials.offered, materials.known, material, material.picture]) {
    assert.ok(Object.isFrozen(value));
  }
  for (const value of [profile, profile.studio, profile.parameters.plinthHeight.defaults, source, plinth.parameter.platform]) {
    assert.ok(!Object.isFrozen(value));
  }
  assert.notStrictEqual(catalog.studio, profile.studio);
  profile.parameters.plinthHeight.defaults.kitchen = 16;
  assert.equal(plinth.defaultFor('kitchen'), 12);
});

test('catalog lookups use collection keys, item ids and every parameter key', () => {
  const { collections, parameters } = platformCatalog();
  const materials = collections.get('materials');
  const entry = materials.known[0]!;
  assert.strictEqual(materials.get(entry.id), entry);
  assert.equal(materials.get('unknown'), undefined);
  // @ts-expect-error Unknown collection key
  assert.throws(() => collections.get('unknown'), /Unknown collection unknown/);
  // @ts-expect-error Unknown parameter key
  assert.throws(() => parameters.get('unknown'), /Unknown parameter unknown/);
  assert.equal(parameters.get('fridgeSplit').key, 'fridgeSplit');
});

test('the catalog passes supplied kinds through to collection defaults', () => {
  const registries = { kinds: [...FURNITURE, thirdKind], collections: [thirdKindCollection] };
  // The base family has no default of its own for a kind it does not know: the profile states one.
  const catalog = catalogOf(resolveCatalog(completeProfile({ methods: { base: { defaults: { [thirdKind.key]: 'plinth' } } } }, registries), { business: 'biz', registries }));
  assert.equal(catalog.collections.get(thirdKindCollection.key).defaultFor('piece', thirdKind.key), '97');
});

test('the hardware rejects a 27 mm wardrobe default by name', () => {
  const result = resolveCatalog(completeProfile({ parameters: { carcassThickness: { defaults: { wardrobe: 27 } } } }), { business: 'biz' });
  assert.ok(!result.ok);
  assert.deepEqual(result.problems, [{ path: 'parameters.carcassThickness.defaults.wardrobe',
    message: '27 mm cannot be built with confirmat (16–25 mm)' }]);
});

test('the business front range narrows separately for each kitchen design', () => {
  const profile = deserializeBusinessProfile(readFileSync('tests/fixtures/businesses/joinery.json', 'utf8'));
  const catalog = catalogOf(resolveCatalog(profile, { business: 'joinery', assets: '/businesses/joinery/' }));
  const fronts = catalog.parameters.get('frontThickness');
  assert.equal(fronts.defaultFor('kitchen'), 2.2);
  assert.deepEqual(fronts.limit, { kind: 'range', min: 1.8, max: 2.6, step: 0.1 });
  const designs = parameterDesigns();
  for (const [name, design] of Object.entries(designs)) {
    if ((!name.startsWith('unit:') && !name.startsWith('kitchen-preset:')) || !fronts.parameter.appliesTo(design, PLATFORM_STUDIO)) continue;
    const effective = fronts.limitFor(design, PLATFORM_STUDIO), publicRange = parameterRange(PLATFORM_STUDIO, design, 'frontThickness');
    assert.ok(effective.kind === 'range', name);
    assert.equal(effective.min, 1.8, name);
    assert.equal(effective.max, Math.min(2.6, publicRange.max), name);
    assert.ok(2.2 >= effective.min && 2.2 <= effective.max, name);
  }
  assert.deepEqual(fronts.limitFor(designs['kitchen-preset:fridge']!, PLATFORM_STUDIO),
    { kind: 'range', min: 1.8, max: 2.2, step: 0.1, limitedBy: { max: 'applianceKit' } });
});

test('the features section states both audiences, rejects unknown keys and reports agreement overrides in notes', () => {
  const pub = platformCatalog();
  assert.deepEqual(pub.notes, []);
  for (const entry of FEATURES) {
    const resolved = pub.features.get(entry.key);
    assert.equal(resolved.agreed, true);
    assert.equal(resolved.clients, entry.defaultFor.clients);
    assert.equal(resolved.staff, entry.defaultFor.staff);
    assert.ok(Object.isFrozen(resolved));
  }

  // B91: a feature left out is refused, never its defaultFor.
  const full = completeProfile({});
  const { moods: _moods, ...withoutMoods } = full.features as Record<string, unknown>;
  assert.deepEqual(paths(resolveCatalog({ ...full, features: withoutMoods } as never, { business: 'biz' })), ['features.moods']);
  const partial = catalogOf(resolveCatalog(completeProfile({
    features: { make: { clients: false } },
  }), { business: 'biz' }));
  assert.equal(featureOn(partial, 'make', 'clients'), false);
  assert.equal(featureOn(partial, 'make', 'staff'), true);
  assert.equal(featureOn(partial, 'assembly', 'clients'), false);
  assert.equal(featureOn(partial, 'assembly', 'staff'), true);

  assert.deepEqual(paths(resolveCatalog(completeProfile({
    features: { invented: { clients: false } } as never,
  }), { business: 'biz' })), ['features.invented']);

  const restricted = catalogOf(resolveCatalog(completeProfile({
    features: { make: { clients: true, staff: true } },
  }), { business: 'biz', agreement: ['auto-design', 'sketch'] }));
  assert.equal(featureOn(restricted, 'make', 'clients'), false);
  assert.equal(featureOn(restricted, 'make', 'staff'), false);
  assert.equal(featureOn(restricted, 'auto-design', 'clients'), true);
  // Every feature it switches on outside the agreement is noted (B91: a complete profile states them all).
  const noted = restricted.notes.map(note => note.path);
  assert.ok(noted.includes('features.make.clients') && noted.includes('features.make.staff'), JSON.stringify(noted));
  assert.ok(!noted.some(path => path.startsWith('features.auto-design.') || path.startsWith('features.sketch.')), JSON.stringify(noted));
});

test('a business offers some furniture, and wardrobes only with the regular shape they start from (B24)', () => {
  const problems = (collections: object) => {
    const result = resolveCatalog(completeProfile({ collections }) as never, { business: 'biz' });
    return result.ok ? [] : result.problems.map(problem => `${problem.path}: ${problem.message}`);
  };
  assert.deepEqual(problems({ 'furniture-kinds': { allow: [] } }), ['collections.furniture-kinds.allow: offers no kind of furniture: offer at least one']);
  const startsRegular = ['collections.wardrobe-shapes: offers wardrobes but not the regular shape: a plain wardrobe, the first piece of a session and the welcome start regular; offer it'];
  assert.deepEqual(problems({ 'wardrobe-shapes': { allow: ['alcove'] } }), startsRegular);
  assert.deepEqual(problems({ 'wardrobe-shapes': { retired: ['regular'] } }), startsRegular, 'a retired regular shape is not offered');
  assert.deepEqual(problems({ 'furniture-kinds': { allow: ['kitchen'] }, 'wardrobe-shapes': { allow: ['alcove'] } }), [], 'no wardrobes, no shape needed');
  assert.deepEqual(problems({ 'wardrobe-shapes': { allow: ['regular', 'alcove'] } }), []);
  // B23: a kitchen starts from its starting preset (B91: the kitchen-presets `starting` slot, the base preset on the
  // platform), which it offers, with its unit and fittings.
  const startsBase = ['collections.kitchen-presets: offers kitchen cabinets but not the Base cabinet preset: a kitchen starts from it; offer it, its unit and its fittings'];
  assert.deepEqual(problems({ 'kitchen-presets': { allow: ['drawers'] } }),
    ['collections.kitchen-presets.defaults.starting.kitchen: "base" is not offered']);
  assert.deepEqual(problems({ 'kitchen-presets': { allow: ['drawers'], defaults: { starting: { kitchen: 'drawers' } } } }), [], 'it starts from the drawer unit');
  assert.deepEqual(problems({ 'kitchen-presets': { allow: ['drawers'], defaults: { starting: { kitchen: 'drawers' } } }, fittings: { allow: ['shelf'] } }),
    ['collections.kitchen-presets: offers kitchen cabinets but not the Drawer unit preset: a kitchen starts from it; offer it, its unit and its fittings']);
  assert.deepEqual(problems({ 'kitchen-presets': { allow: ['base'] }, 'kitchen-units': { allow: ['upper'] } }), startsBase, 'the base preset without its unit');
  assert.deepEqual(problems({ 'furniture-kinds': { allow: ['wardrobe'] }, 'kitchen-presets': { allow: ['drawers'], defaults: { starting: { kitchen: 'drawers' } } }, fittings: { allow: ['shelf'] } }),
    [], 'no kitchen, no preset needed');
  assert.deepEqual(problems({ 'kitchen-presets': { allow: ['base'] }, fittings: { allow: ['shelf'] } }), [], 'the base preset holds no fitting');
  for (const business of ['joinery', 'kitchen-studio', 'minimal']) assert.ok(fixture(business), `${business} still resolves`);
});

test('a business that offers sliding systems offers a two-track one and a leaf build: a piece starts sliding on them (B83)', () => {
  const problems = (collections: object) => {
    const result = resolveCatalog(completeProfile({ collections }) as never, { business: 'biz' });
    return result.ok ? [] : result.problems.map(problem => `${problem.path}: ${problem.message}`);
  };
  const twoTracks = 'collections.sliding-systems: Offer a 2-track sliding system: a piece starts sliding on two tracks.';
  assert.deepEqual(problems({ 'sliding-systems': { allow: ['triple-track'] } }), [twoTracks]);
  assert.deepEqual(problems({ 'sliding-systems': { allow: ['triple-track', 'top-hung-triple'] } }), [twoTracks]);
  assert.deepEqual(problems({ 'sliding-leaf-builds': { allow: [] } }), ['collections.sliding-leaf-builds: Offer a sliding leaf build.']);
  assert.deepEqual(problems({ 'sliding-systems': { allow: ['top-hung-double'] }, 'sliding-leaf-builds': { allow: ['aluminium'] } }), []);
  assert.deepEqual(problems({ 'sliding-systems': { allow: [] }, 'sliding-leaf-builds': { allow: [] } }), [], 'no sliding doors offered');
});
