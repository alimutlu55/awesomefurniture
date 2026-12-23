import { PLATFORM_STUDIO } from '../helpers/platform-catalog';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { furnitureModule } from '../../src/furniture/domain/furniture';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { withMethod } from '../../src/furniture/domain/construction/piece-methods';
import test from 'node:test';
import { ZodError } from 'zod';
import { businessParameters, checkCollectionShape, checkParameterChoice } from '../../src/setup/domain/business-profile';
import { defineCollection } from '../../src/catalogue/domain/collection-registry';
import { resolveCollection } from '../../src/setup/domain/resolve-collection';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { platformStudio } from '../../src/catalogue/domain/studio-context';
import { collection, COLLECTIONS } from '../../src/setup/domain/collections';
import { defineParameter } from '../../src/furniture/domain/construction/parameter-registry';
import { parameter } from '../../src/furniture/domain/construction/parameters';
import { FITTING_HEIGHT_PARAMETERS } from '../../src/furniture/domain/construction/fitting-size-parameters';
import { SIZE_LIMIT_PARAMETERS } from '../../src/furniture/domain/size-limit-parameters';
import { STARTING_PARAMETERS } from '../../src/furniture/domain/starting-size-parameters';
import { FURNITURE } from '../../src/furniture/domain/furniture';
import { APP_LANGUAGES } from '../../src/basics/domain/language/app-languages';
import {
  businessProfileSchema, deserializeBusinessProfile, MAX_BUSINESS_PROFILE_BYTES, parseBusinessProfile, serializeBusinessProfile,
} from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { APP_LANGUAGES as presentationLanguages } from '../../src/kit/presentation/i18n/languages';
import { completeProfile } from '../helpers/complete-profile';

test('business defaults belong to workshop standards that apply to a new piece', () => {
  const parameters = businessParameters();
  assert.deepEqual(parameters.map(parameter => parameter.key), [
    'plinthHeight', 'plinthSetback', 'cornerStrip', 'endPanelDefaultThickness', 'frontThickness', 'worktopThickness', 'worktopOverhang', 'ventGrilleWidth', 'ventGrilleHeight', 'carcassThickness', 'shelfThickness', 'drawerThickness',
    'backThickness', 'backGrooveLip', 'partitionSetback', 'fittingSetback',
    'frontReveal', 'innerFrontGap', 'innerFrontReveal', 'innerFrontSideGap', 'handleHeight',
    'railDrop', 'minHangingDepth', 'kitchenShelfBackGap', 'kitchenShelfFrontInset', 'kitchenShelfSideGap',
    'stockLength', 'stockWidth', 'sawKerf', 'stockTrim', 'edgePreMill',
    'contourLeastRadius', 'cornerRadius', 'kerfWidth', 'kerfSkin', 'kerfLeastRadius', 'laminateLayer', 'laminateLeastRadius', 'topRailDepth', 'inductionHoodGap', 'ceramicHoodGap', 'gasHoodGap', 'wallStripSide', 'wallStripTop', 'wallStripOver', 'topThickness', 'topFrontReach', 'topSideReach', 'topEdgeRadius', 'topSlantEdge',
    ...FITTING_HEIGHT_PARAMETERS.map(parameter => parameter.key), ...STARTING_PARAMETERS.map(parameter => parameter.key),
    ...SIZE_LIMIT_PARAMETERS.map(parameter => parameter.key),
  ]);
  // Every piece a new one of each kind can start as (B15: each kitchen unit, so a wall unit's limit takes defaults.kitchen).
  const newPieces = FURNITURE.flatMap(module => module.newDesigns(PLATFORM_STUDIO));
  // Or a method owns it (a rounded corner's blade and bends): it applies to a new piece built with that method, and the
  // command that sets the method takes the business's default (corner-commands.ts).
  const withOwner = (piece: (typeof newPieces)[number]) => METHODS.families.flatMap(family => METHODS.methodsOf(family.key)
    .filter(method => method.parameters?.length && METHODS.applies(method, furnitureModule(piece)))
    .map(method => withMethod(piece, family.key, method.key)));
  for (const parameter of parameters) {
    assert.ok(newPieces.some(piece => parameter.appliesTo(piece, PLATFORM_STUDIO) || withOwner(piece).some(built => parameter.appliesTo(built, PLATFORM_STUDIO))), parameter.key);
  }
});

test('the domain keeps the original presentation language list and order', () => {
  assert.strictEqual(APP_LANGUAGES, presentationLanguages);
  assert.deepEqual(APP_LANGUAGES, [
    { code: 'en', name: 'English' }, { code: 'de', name: 'Deutsch' }, { code: 'fr', name: 'Français' },
    { code: 'es', name: 'Español' }, { code: 'pl', name: 'Polski' }, { code: 'pt', name: 'Português' }, { code: 'tr', name: 'Türkçe' },
  ]);
});

test('parameter choices are checked against the workshop range and the new piece', () => {
  const carcass = parameter('carcassThickness');
  assert.deepEqual(checkParameterChoice(carcass, { min: 18, max: 22, defaults: { wardrobe: 19, kitchen: 19 } }, PLATFORM_STUDIO), []);
  assert.deepEqual(checkParameterChoice(carcass, { min: 19, max: 22, defaults: { wardrobe: 18, kitchen: 19, other: 19 } }, PLATFORM_STUDIO)
    .map(problem => problem.path), ['defaults.wardrobe', 'defaults.other']);
  const plinth = parameter('plinthHeight');
  assert.deepEqual(checkParameterChoice(plinth, { min: 10, max: 16, defaults: { wardrobe: 12, kitchen: 12 } }, PLATFORM_STUDIO), []);
  assert.deepEqual(checkParameterChoice(plinth, { min: 10, max: 16, defaults: { wardrobe: 8, kitchen: 12 } }, PLATFORM_STUDIO)
    .map(problem => problem.path), ['defaults.wardrobe']);
  const worktop = parameter('worktopThickness');
  assert.deepEqual(checkParameterChoice(worktop, { defaults: { wardrobe: 4 } }, PLATFORM_STUDIO)
    .map(problem => problem.path), ['defaults.wardrobe']);
});

test('a range that leaves out the platform default needs a default for each kind it applies to', () => {
  const plinth = parameter('plinthHeight'), carcass = parameter('carcassThickness'), worktop = parameter('worktopThickness');
  // A new wardrobe and a new kitchen unit both start at 8 cm, below this range.
  assert.deepEqual(checkParameterChoice(plinth, { min: 10, max: 16 }, PLATFORM_STUDIO).map(problem => problem.path), ['defaults.wardrobe', 'defaults.kitchen']);
  assert.deepEqual(checkParameterChoice(plinth, { min: 10, defaults: { kitchen: 12 } }, PLATFORM_STUDIO).map(problem => problem.path), ['defaults.wardrobe']);
  assert.deepEqual(checkParameterChoice(plinth, { max: 6, defaults: { wardrobe: 5 } }, PLATFORM_STUDIO).map(problem => problem.path), ['defaults.kitchen']);
  // Board thickness: both kinds start at 18 mm, so a range from 19 mm needs both.
  assert.deepEqual(checkParameterChoice(carcass, { min: 19, max: 22, defaults: { wardrobe: 19 } }, PLATFORM_STUDIO).map(problem => problem.path), ['defaults.kitchen']);
  // A range that keeps the platform default, or a kind the parameter does not apply to, needs nothing.
  assert.deepEqual(checkParameterChoice(plinth, { min: 6, max: 16 }, PLATFORM_STUDIO), []);
  assert.deepEqual(checkParameterChoice(carcass, { min: 18, max: 22 }, PLATFORM_STUDIO), []);
  assert.deepEqual(checkParameterChoice(worktop, { min: 5, max: 6, defaults: { kitchen: 5 } }, PLATFORM_STUDIO), []);
  // An invalid range reports itself, not also a missing default.
  assert.deepEqual(checkParameterChoice(plinth, { min: 16, max: 10 }, PLATFORM_STUDIO).map(problem => problem.path), ['max']);
});

test('collection shape validates slots and kind applicability independently of item availability', () => {
  const materials = collection('materials');
  assert.deepEqual(checkCollectionShape(materials, { allow: ['no-such-item'], defaults: { fronts: { kitchen: 'unknown' } } }, PLATFORM_STUDIO), []);
  assert.deepEqual(checkCollectionShape(materials, { defaults: { unknown: {}, worktop: { wardrobe: 'unknown' } } }, PLATFORM_STUDIO)
    .map(problem => problem.path), ['defaults.unknown', 'defaults.worktop.wardrobe']);
  assert.deepEqual(checkCollectionShape(collection('front-overlays'), { own: [] }, PLATFORM_STUDIO)
    .map(problem => problem.path), ['own']);
});

for (const fixture of ['joinery', 'kitchen-studio', 'minimal']) {
  test(`${fixture}: the profile parses, resolves and round-trips byte for byte`, () => {
    const json = readFileSync(new URL(`../fixtures/businesses/${fixture}.json`, import.meta.url), 'utf8');
    const profile = deserializeBusinessProfile(json);
    for (const parameter of businessParameters()) {
      const choice = profile.parameters?.[parameter.key];
      if (choice) assert.deepEqual(checkParameterChoice(parameter, choice, PLATFORM_STUDIO), [], parameter.key);
    }
    for (const entry of COLLECTIONS) {
      const choice = profile.collections?.[entry.key] ?? {};
      // The registry contains different item types. Each resolver gets only its own entry. An own item's choice of
      // another collection (an own storage preset's category, B63) is looked up among the platform's items, or the
      // profile's own items of that collection (an own material's own family, B82).
      const own = (key: string) => (profile.collections?.[key as never] as { own?: { id: unknown }[] } | undefined)?.own ?? [];
      const result = resolveCollection<unknown>(entry, choice, { business: fixture, assets: `/businesses/${fixture}/`,
        lookup: (key, id) => platformStudio().has(key, id) || own(key).some(item => `b:${fixture}:${String(item.id)}` === id) }, PLATFORM_STUDIO);
      if (!result.ok) assert.fail(`${entry.key}: ${JSON.stringify(result.problems)}`);
    }
    assert.equal(serializeBusinessProfile(profile), json);
  });
}

test('names: a renamable collection takes labels; a profile without them is unchanged', () => {
  const profile = completeProfile({ collections: { 'furniture-categories': { labels: { wardrobe: 'Armoires' } }, rooms: { allow: ['bedroom'] } } });
  assert.deepEqual(parseBusinessProfile(profile), profile);
  assert.equal(serializeBusinessProfile(parseBusinessProfile(profile)), JSON.stringify(profile, null, 2));
  assert.ok(!('labels' in parseBusinessProfile(profile).collections!['rooms']!), 'no labels key appears where none was given');
});

test('names: the catalog refuses a name on a collection that is not renamable, and a name for an unknown item, at their paths', () => {
  const paths = (collections: object) => {
    const result = resolveCatalog(completeProfile({ collections }) as never, { business: 'fixture' });
    return result.ok ? [] : result.problems.map(problem => problem.path);
  };
  assert.deepEqual(paths({ 'furniture-kinds': { labels: { wardrobe: 'Armoires' } } }), ['collections.furniture-kinds.labels']);
  assert.deepEqual(paths({ 'furniture-categories': { labels: { lofts: 'Mezzanines' } } }), ['collections.furniture-categories.labels.lofts']);
  const named = resolveCatalog(completeProfile({ collections: { 'furniture-categories': { labels: { wardrobe: 'Armoires' } } } }), { business: 'fixture' });
  assert.ok(named.ok && named.catalog.collections.get('furniture-categories').get('wardrobe')?.label === 'Armoires');
});

test('the version is enough for an empty profile', () => {
  assert.deepEqual(parseBusinessProfile(completeProfile()), completeProfile());
});

type Path = readonly (string | number)[];
function assertRefused(run: () => unknown, paths: readonly Path[], message?: RegExp) {
  assert.throws(run, (error: unknown) => {
    assert.ok(error instanceof ZodError);
    assert.deepEqual(error.issues.map(issue => issue.path), paths);
    if (message) assert.match(error.message, message);
    return true;
  });
}

const invalidProfiles: readonly [string, object, Path][] = [
  ['top-level key', { tenant: 'joinery' }, ['tenant']],
  ['method family key', { methods: { invented: {} } }, ['methods', 'invented']],
  ['feature key', { features: { invented: {} } }, ['features', 'invented']],
  ['parameter key', { parameters: { invented: {} } }, ['parameters', 'invented']],
  ['piece-only parameter', { parameters: { fridgeSplit: {} } }, ['parameters', 'fridgeSplit']],
  ['collection key', { collections: { invented: {} } }, ['collections', 'invented']],
  ['collection slot', { collections: { materials: { defaults: { surface: {} } } } }, ['collections', 'materials', 'defaults', 'surface']],
  ['parameter kind', { parameters: { plinthHeight: { defaults: { 'unknown.kind': 10 } } } }, ['parameters', 'plinthHeight', 'defaults', 'unknown.kind']],
  ['collection kind', { collections: { materials: { defaults: { fronts: { unknown: 'oak' } } } } }, ['collections', 'materials', 'defaults', 'fronts', 'unknown']],
  ['parameter applicability', { parameters: { worktopThickness: { defaults: { wardrobe: 4 } } } }, ['parameters', 'worktopThickness', 'defaults', 'wardrobe']],
  ['slot applicability', { collections: { materials: { defaults: { worktop: { wardrobe: 'oak' } } } } }, ['collections', 'materials', 'defaults', 'worktop', 'wardrobe']],
  ['default outside business range', { parameters: { plinthHeight: { min: 10, defaults: { wardrobe: 12, kitchen: 8 } } } }, ['parameters', 'plinthHeight', 'defaults', 'kitchen']],
  ['missing default for a kind the range excludes', { parameters: { plinthHeight: { min: 10, max: 16, defaults: { kitchen: 12 } } } }, ['parameters', 'plinthHeight', 'defaults', 'wardrobe']],
  ['value outside platform range', { parameters: { plinthHeight: { max: 31 } } }, ['parameters', 'plinthHeight', 'max']],
  ['value off the step', { parameters: { carcassThickness: { defaults: { wardrobe: 18.5 } } } }, ['parameters', 'carcassThickness', 'defaults', 'wardrobe']],
  ['missing studio name', { studio: {} }, ['studio', 'name']],
  ['markup in name', { studio: { name: '<b>Joinery</b>' } }, ['studio', 'name']],
  ['raw logo URL', { studio: { name: 'Joinery', logo: 'https://example.com/logo.png' } }, ['studio', 'logo']],
  ['short accent colour', { studio: { name: 'Joinery', accent: '#fff' } }, ['studio', 'accent']],
  ['unknown length unit', { studio: { name: 'Joinery', lengthUnit: 'ft' } }, ['studio', 'lengthUnit']],
  ['unknown language', { studio: { name: 'Joinery', language: 'ja' } }, ['studio', 'language']],
  ['wrong type', { studio: { name: 'Joinery', logo: null } }, ['studio', 'logo']],
  ['own items not supported', { collections: { 'front-overlays': { own: [{ id: 'semi' }] } } }, ['collections', 'front-overlays', 'own']],
  ['empty allow pattern', { collections: { materials: { allow: [''] } } }, ['collections', 'materials', 'allow', 0]],
  ['blank retired id', { collections: { materials: { retired: [' '] } } }, ['collections', 'materials', 'retired', 0]],
  ['wrong allow entry type', { collections: { materials: { allow: [1] } } }, ['collections', 'materials', 'allow', 0]],
  ['names on a collection that is not renamable', { collections: { 'furniture-kinds': { labels: { wardrobe: 'Armoires' } } } },
    ['collections', 'furniture-kinds', 'labels']],
  ['markup in a name', { collections: { 'furniture-categories': { labels: { wardrobe: '<b>Armoires</b>' } } } },
    ['collections', 'furniture-categories', 'labels', 'wardrobe']],
  ['an empty name', { collections: { rooms: { labels: { bedroom: '' } } } }, ['collections', 'rooms', 'labels', 'bedroom']],
  ['a name over 40 characters', { collections: { rooms: { labels: { bedroom: 'x'.repeat(41) } } } }, ['collections', 'rooms', 'labels', 'bedroom']],
  ['a name that is not text', { collections: { rooms: { labels: { bedroom: 4 } } } }, ['collections', 'rooms', 'labels', 'bedroom']],
];
test('the codec refuses an inverted range at its path, and every default it leaves no room for', () => {
  assertRefused(() => parseBusinessProfile(completeProfile({ parameters: { plinthHeight: { min: 12, max: 8 } } })), [
    ['parameters', 'plinthHeight', 'max'], ['parameters', 'plinthHeight', 'defaults', 'wardrobe'], ['parameters', 'plinthHeight', 'defaults', 'kitchen'],
  ]);
});

for (const [description, invalid, path] of invalidProfiles) {
  test(`the codec refuses ${description} at its path`, () => {
    assertRefused(() => parseBusinessProfile(completeProfile({ ...invalid })), [path]);
  });
}

test('an unknown or missing profile version fails at schemaVersion', () => {
  for (const profile of [{ schemaVersion: 2 }, {}]) {
    assertRefused(() => parseBusinessProfile(profile), [['schemaVersion']], /unknown profile version/);
  }
});

test('the size limit counts UTF-8 bytes for input text and parsed objects', () => {
  const valid = JSON.stringify(completeProfile());
  assert.deepEqual(deserializeBusinessProfile(valid.padEnd(MAX_BUSINESS_PROFILE_BYTES)), completeProfile());
  assertRefused(() => deserializeBusinessProfile(valid.padEnd(MAX_BUSINESS_PROFILE_BYTES + 1)), [[]], /2 MB/);

  const profile = completeProfile({ collections: { materials: { allow: ['é'.repeat(MAX_BUSINESS_PROFILE_BYTES / 2)] } } });
  const raw = JSON.stringify(profile);
  assert.ok(raw.length < MAX_BUSINESS_PROFILE_BYTES);
  assertRefused(() => deserializeBusinessProfile(raw), [[]], /2 MB/);
  assertRefused(() => parseBusinessProfile(profile), [[]], /2 MB/);
});

test('the codec reports multiple field problems together', () => {
  assertRefused(() => parseBusinessProfile(completeProfile({ studio: { name: '<name>', accent: '#fff' },
    parameters: { plinthHeight: { defaults: { kitchen: 10.01 } } },
  })), [['studio', 'name'], ['studio', 'accent'], ['parameters', 'plinthHeight', 'defaults', 'kitchen']]);
});

test('collection selections can parse before the resolver checks their meaning', () => {
  const choice = { allow: ['matches-no-material'], defaults: { fronts: { kitchen: 'unknown' } }, retired: ['unknown'] };
  const profile = parseBusinessProfile(completeProfile({ collections: { materials: choice } }));
  const parsed = profile.collections!.materials!;
  assert.deepEqual([parsed.allow, parsed.defaults?.['fronts']?.['kitchen'], parsed.retired], [choice.allow, 'unknown', choice.retired]);
  const result = resolveCollection<unknown>(collection('materials'), choice, { business: 'fixture' }, PLATFORM_STUDIO);
  assert.ok(!result.ok);
  for (const path of ['allow[0]', 'defaults.fronts.kitchen', 'retired[0]']) {
    assert.ok(result.problems.some(problem => problem.path === path), path);
  }
});

test('a registered parameter and a collection with own fields and a slot extend the schema', () => {
  const testParameter = defineParameter({
    ...parameter('carcassThickness'), key: 'testStock', platform: { min: 15, max: 25, step: 2 },
  });
  const testCollection = defineCollection({
    key: 'test-laminate', label: 'Laminate',
    items: () => [],
    idOf: (item: { id: string }) => item.id,
    labelOf: item => item.id,
    slots: [{ key: 'counter', label: 'Counter', kinds: kind => kind === 'kitchen', platformDefault: () => undefined }],
    ownItem: {
      fields: [
        { key: 'label', label: 'Label', kind: 'text', maxLength: 20 },
        { key: 'width', label: 'Width', kind: 'number', unit: 'mm', min: 1, max: 10, step: 1 },
        { key: 'surface', label: 'Surface', kind: 'choice', from: { collection: 'materials', slot: 'fronts' } },
      ],
      build: (_, id) => ({ id }),
    },
  });
  const schema = businessProfileSchema({ parameters: [testParameter], collections: [testCollection] });
  const valid = completeProfile({
    parameters: { testStock: { min: 15, defaults: { wardrobe: 19 } } },
    collections: { 'test-laminate': {
      own: [{ id: 'oak', label: 'Oak', width: 3, surface: 'b:other:oak' }],
      defaults: { counter: { kitchen: 'b:fixture:oak' } },
    } },
  }, { parameters: [testParameter], collections: [testCollection] });
  assert.deepEqual(schema.parse(valid), valid);
  assertRefused(() => schema.parse({
    ...valid,
    parameters: { testStock: { ...valid.parameters['testStock'], defaults: { ...valid.parameters['testStock']!.defaults, wardrobe: 20 } } },
    collections: { 'test-laminate': {
      ...valid.collections['test-laminate'],
      own: [{ id: 'oak/board', label: '<oak>', width: 2.5, surface: 'future-item' }],
      defaults: { counter: { wardrobe: 'b:fixture:oak' } },
    } },
  }), [
    ['parameters', 'testStock', 'defaults', 'wardrobe'],
    ['collections', 'test-laminate', 'own', 0, 'id'],
    ['collections', 'test-laminate', 'own', 0, 'label'],
    ['collections', 'test-laminate', 'own', 0, 'width'],
    ['collections', 'test-laminate', 'defaults', 'counter', 'wardrobe'],
  ]);
});
