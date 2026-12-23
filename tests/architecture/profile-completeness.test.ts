import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { ZodError } from 'zod';
import { defineCollection } from '../../src/catalogue/domain/collection-registry';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { platformCatalog } from '../../src/setup/domain/platform-catalog';
import { profileGaps } from '../../src/setup/domain/profile-completeness';
import { registryProfile } from '../../src/setup/domain/registry-profile';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { defineParameter } from '../../src/furniture/domain/construction/parameter-registry';
import { PARAMETERS, parameter } from '../../src/furniture/domain/construction/parameters';
import { FEATURES } from '../../src/setup/domain/features/feature-registry';
import { HINGES_COLLECTION } from '../../src/furniture/domain/wardrobe/front-collections';
import { HINGES } from '../../src/furniture/domain/wardrobe/hinge-rules';
import { parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { buildBusinessDirectory } from '../../scripts/business-directory';
import { adoptIn, declineIn, declineMethodIn, newProfile, profileFiles, repoGaps } from '../../scripts/business-profile';
import { METHODS } from '../../src/furniture/domain/construction/methods';
import { defineMethod, methodRegistry } from '../../src/catalogue/domain/construction/method-registry';
import { businessCodeIssues, publicBusinessId } from '../../scripts/architecture/business-code.mjs';
import { savedFieldIssues } from '../../scripts/architecture/saved-fields.mjs';
import { parseSource, sourceFiles } from '../../scripts/architecture/source.mjs';

/**
 * B91: every profile is complete. A setting left out is refused at its path by the codec and the directory build; a new
 * platform item fails every profile, named, until each states it (`npm run profile -- decline` or `adopt`); the
 * registries' own profile is the tests' standard and stays out of src/.
 */

type Json = Record<string, unknown>;
const FURNIDRAW_FILE = resolve('businesses/furnidraw/profile.json');
const furnidraw = (): Json => JSON.parse(readFileSync(FURNIDRAW_FILE, 'utf8'));
const profiles = () => profileFiles().map(({ file, businesses }) => ({ businesses, profile: JSON.parse(readFileSync(file, 'utf8')) as Json }));

/** `value` without the setting at `path` (a dotted path; a list's id by value). */
function without(value: Json, path: readonly string[]): Json {
  const copy = structuredClone(value);
  let inner: Record<string, unknown> = copy;
  for (const key of path.slice(0, -1)) inner = inner[key] as Record<string, unknown>;
  delete inner[path.at(-1)!];
  return copy;
}

const issuePath = (error: unknown) => error instanceof ZodError ? error.issues.map(issue => issue.path.join('.')) : [];

/** Builds a directory of the given businesses (furnidraw's record, each under its own id) and returns its error. */
async function buildError(businesses: readonly { id: string; profile: Json }[]): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'b91-directory-'));
  try {
    const source = join(dir, 'src');
    mkdirSync(source);
    const records = businesses.map(({ id, profile }) => {
      writeFileSync(join(source, `${id}.json`), JSON.stringify(profile, null, 2));
      return { id, status: 'active', name: id, pilot: false, agreement: FEATURES.map(f => f.key).filter(key => key !== 'marketing-site'), profile: `${id}.json` };
    });
    writeFileSync(join(source, 'directory.json'), JSON.stringify({ businesses: records }));
    await buildBusinessDirectory({ sourceDirs: [source], outputDir: join(dir, 'out') });
    return '';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('every profile in the repo states every setting (npm run profile -- gaps)', () => {
  assert.ok(profileFiles().length >= 4, 'furnidraw and the three fixture profiles');
  for (const { file, gaps } of repoGaps()) assert.deepEqual(gaps, [], file);
});

const REMOVED: readonly (readonly string[])[] = [
  ['collections', 'materials', 'declined'],
  ['collections', 'materials', 'defaults', 'carcass', 'wardrobe'],
  ['parameters', 'plinthHeight', 'max'],
  ['parameters', 'plinthHeight', 'defaults', 'kitchen'],
  ['features', 'make', 'staff'],
  ['methods', 'base', 'defaults', 'kitchen'],
  ['collections', 'kitchen-presets', 'defaults', 'starting', 'kitchen'],
  ['studio', 'startingRoom'],
  ['studio', 'accent'],
];

for (const path of REMOVED) {
  test(`furnidraw without ${path.join('.')} fails the codec and the directory build with that path`, async () => {
    const profile = without(furnidraw(), path);
    assert.throws(() => parseBusinessProfile(profile), (error: unknown) => {
      assert.ok(issuePath(error).includes(path.join('.')), JSON.stringify(issuePath(error)));
      return true;
    });
    const message = await buildError([{ id: 'furnidraw', profile }]);
    assert.match(message, new RegExp(`${path.join('.').replace(/[.[\]]/g, '\\$&')}: `), message);
  });
}

test('the directory build lists every business\'s gaps at once', async () => {
  const message = await buildError([
    { id: 'first', profile: without(furnidraw(), ['parameters', 'plinthHeight', 'max']) },
    { id: 'second', profile: without(furnidraw(), ['features', 'make', 'staff']) },
  ]);
  assert.match(message, /Business "first".*parameters\.plinthHeight\.max: is not stated/);
  assert.match(message, /Business "second".*features\.make\.staff: is not stated/);
});

test('an allow entry with a glob or a layer is refused by the codec', () => {
  for (const pattern of ['egger-*', 'layer:platform']) {
    const profile = furnidraw() as { collections: { materials: { allow: string[] } } };
    profile.collections.materials.allow.push(pattern);
    assert.throws(() => parseBusinessProfile(profile), /must be an exact id/, pattern);
  }
});

test('an id in both allow and declined is refused by the codec and by resolve, at the same path', () => {
  const profile = furnidraw() as { collections: { hinges: { allow: string[]; declined: string[] } } };
  const id = profile.collections.hinges.allow[0]!;
  profile.collections.hinges.declined.push(id);
  const expected = { path: 'collections.hinges.declined[0]', message: `"${id}" is already listed at allow[0]` };
  assert.throws(() => parseBusinessProfile(profile), (error: unknown) => error instanceof ZodError
    && error.issues.some(issue => issue.path.map((part, i) => typeof part === 'number' ? `[${part}]` : `${i ? '.' : ''}${String(part)}`).join('') === expected.path
      && issue.message === expected.message));
  const resolved = resolveCatalog(profile as never, { business: 'furnidraw' });
  assert.deepEqual(!resolved.ok && resolved.problems, [expected]);
});

test('a profile written before B91 is told every setting it leaves out in one parse', () => {
  assert.throws(() => parseBusinessProfile({ schemaVersion: 1, studio: { name: 'Before' } }), (error: unknown) => {
    assert.ok(error instanceof ZodError);
    assert.deepEqual(error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`), [
      'studio.accent', 'studio.lengthUnit', 'studio.startingRoom', 'parameters', 'collections', 'features', 'methods',
    ].map(path => `${path}: is not stated: a profile states every setting`));
    return true;
  });
});

// A test registry with a platform item added: the hinges collection gives one more hinge.
const TEST_HINGE = { ...HINGES[0]!, key: 'test-hinge', name: 'Test hinge' };
const withTestHinge = { collections: COLLECTIONS.map(entry => entry.key === 'hinges'
  ? defineCollection({ ...HINGES_COLLECTION, items: () => [...HINGES, TEST_HINGE] }) : entry) };
const offeredBy = (profile: Json, business: string, registries = withTestHinge) => {
  const result = resolveCatalog(parseBusinessProfile(profile, registries), { business, registries, assets: `/businesses/${business}/` });
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  return Object.fromEntries(result.catalog.collections.keys.map(key => [key, result.catalog.collections.get(key).offered.map(entry => entry.id)]));
};

test('a new platform item fails every profile, named, until each declines or adopts it', () => {
  for (const { businesses, profile } of profiles()) {
    assert.deepEqual(profileGaps(profile, withTestHinge), [{
      path: 'collections.hinges', message: '"test-hinge" is a new platform item; add it to allow or declined',
    }], businesses.join(', '));
    assert.throws(() => parseBusinessProfile(profile, withTestHinge), (error: unknown) => error instanceof ZodError
      && error.issues.some(issue => issue.path.join('.') === 'collections.hinges' && issue.message === '"test-hinge" is a new platform item; add it to allow or declined'));
  }
  // decline --all: every profile states it, and none offers anything differently.
  for (const { businesses, profile } of profiles()) {
    const declined = declineIn(profile, 'hinges', 'test-hinge', withTestHinge);
    assert.deepEqual(profileGaps(declined, withTestHinge), [], businesses.join(', '));
    assert.deepEqual(offeredBy(declined, businesses[0]!), offeredBy(profile, businesses[0]!, {} as typeof withTestHinge), businesses.join(', '));
  }
  // adopt --into furnidraw: only furnidraw offers it.
  const adopted = offeredBy(adoptIn(furnidraw(), 'collections.hinges.test-hinge', withTestHinge), 'furnidraw');
  assert.deepEqual(adopted['hinges'], [...offeredBy(furnidraw(), 'furnidraw', {} as typeof withTestHinge)['hinges']!, 'test-hinge']);
  for (const { businesses, profile } of profiles().filter(entry => !entry.businesses.includes('furnidraw'))) {
    assert.ok(!offeredBy(declineIn(profile, 'hinges', 'test-hinge', withTestHinge), businesses[0]!)['hinges']!.includes('test-hinge'));
  }
});

test('a new method fails every profile, named, until each declines or adopts it', () => {
  const pins = defineMethod({ family: 'joints', key: 'test-pins', label: 'Test pins', model3d: 'joint-connectors' });
  const registries = { methods: methodRegistry(METHODS.families, [...METHODS.methods, pins]) };
  for (const { businesses, profile } of profiles()) {
    assert.ok(profileGaps(profile, registries).some(gap => gap.path === 'methods.joints' && /test-pins/.test(gap.message)), businesses.join(', '));
    const declined = declineMethodIn(profile, 'joints', 'test-pins', registries);
    assert.deepEqual(profileGaps(declined, registries), [], businesses.join(', '));
    assert.deepEqual((declined['methods'] as Json)['joints'], { ...(profile['methods'] as Json)['joints'] as Json,
      declined: [...((profile['methods'] as Record<string, Json>)['joints']!['declined'] as string[]), 'test-pins'] }, 'only the new method is stated');
  }
  const adopted = adoptIn(furnidraw(), 'methods.joints.test-pins', registries);
  assert.deepEqual(profileGaps(adopted, registries), []);
  assert.ok(((adopted['methods'] as Record<string, Json>)['joints']!['allow'] as string[]).includes('test-pins'));
  // A method the profile builds a kind with by default is not declined: the profile chooses another default first.
  assert.throws(() => declineMethodIn(furnidraw(), 'joints', 'confirmat'), /joints\/confirmat is the profile's default for wardrobe, kitchen: choose another default first/);
  assert.throws(() => declineMethodIn(furnidraw(), 'joints', 'glue-air'), /"glue-air" is not a method of joints/);
});

test('a new parameter fails every profile, named, until each adopts it from the registries', () => {
  const extra = defineParameter({ ...parameter('plinthHeight'), key: 'testReach', label: 'Test reach' });
  const registries = { parameters: [...PARAMETERS, extra] };
  for (const { businesses, profile } of profiles()) {
    assert.deepEqual(profileGaps(profile, registries), [{ path: 'parameters.testReach', message: 'is not stated: a profile states every setting' }], businesses.join(', '));
    const adopted = adoptIn(profile, 'parameters.testReach', registries);
    assert.deepEqual(profileGaps(adopted, registries), [], businesses.join(', '));
    assert.deepEqual((adopted['parameters'] as Json)['testReach'], (registryProfile(registries).parameters as Json)['testReach']);
  }
});

test('platformCatalog() is the registries\' own profile resolved', () => {
  const resolved = resolveCatalog(registryProfile(), { business: platformCatalog().business });
  assert.ok(resolved.ok);
  const own = studioContext(resolved.catalog), platform = studioContext(platformCatalog());
  for (const { key } of COLLECTIONS) {
    assert.deepEqual(own.all(key), platform.all(key), key);
    assert.deepEqual(own.offered(key), platform.offered(key), key);
  }
  for (const { key } of PARAMETERS) {
    assert.deepEqual(resolved.catalog.parameters.get(key).limit, platformCatalog().parameters.get(key).limit, key);
  }
});

test('a new business starts from furnidraw\'s profile without its identity, every feature outside its agreement off', () => {
  const profile = newProfile(furnidraw(), 'Test Joinery', ['auto-design', 'make', 'studio']);
  assert.deepEqual(profile['studio'], { name: 'Test Joinery', accent: null, lengthUnit: 'cm', startingRoom: null });
  assert.deepEqual(profileGaps(profile), []);
  const features = profile['features'] as Record<string, { clients: boolean; staff: boolean }>;
  assert.deepEqual(features['make'], (furnidraw()['features'] as Json)['make']);
  assert.deepEqual(features['credits'], { clients: false, staff: false });
  // assembly is outside the agreement; drawings requires credits, which is off.
  assert.deepEqual([features['assembly'], features['drawings']], [{ clients: false, staff: false }, { clients: false, staff: false }]);
  const resolved = resolveCatalog(parseBusinessProfile(profile), { business: 'test-joinery', agreement: ['auto-design', 'make', 'studio'] });
  assert.ok(resolved.ok, JSON.stringify(!resolved.ok && resolved.problems));
  assert.deepEqual(resolved.catalog.notes, []);
});

test('only platform-catalog.ts imports the registries\' profile in src/ (business-code.mjs)', () => {
  const publicId = publicBusinessId();
  const importing = (file: string) => parseSource(file, `import { registryProfile } from './registry-profile';\nexport const p = registryProfile();\n`);
  assert.match(businessCodeIssues(importing('src/furniture/domain/catalog/stamp.ts'), publicId).join('\n'), /registries' profile outside platform-catalog\.ts/);
  assert.deepEqual(businessCodeIssues(importing('src/setup/domain/platform-catalog.ts'), publicId), []);
  const src = sourceFiles('src').filter(file => readFileSync(file, 'utf8').includes('registry-profile'));
  assert.deepEqual(src.filter(file => file !== 'src/setup/domain/registry-profile.ts'), ['src/setup/domain/platform-catalog.ts']);
});

test('the saved-field guard reports a new reader on an entry without unsaved, and nothing on the branch', () => {
  const sources = new Map(sourceFiles('src').map(file => [file, parseSource(file, readFileSync(file, 'utf8'))]));
  assert.deepEqual(savedFieldIssues(sources), []);
  const definition = parseSource('src/domain/test/test-parameters.ts', `
    export const TEST = defineParameter({ key: 'testDepth', saved: savedField('testDepthMm', always), fallback: () => 4 });
    export const MARKED = defineParameter({ key: 'testMarked', saved: savedField('testMarkedMm', always), unsaved: 'Its own rule.', fallback: () => 4 });
  `);
  const reader = parseSource('src/domain/test/test-reader.ts', `
    const depthMm = savedField('testDepthMm', always);
    const markedMm = savedField('testMarkedMm', always);
    const strayMm = savedField('testStrayMm', always);
  `);
  const issues = savedFieldIssues(new Map([[definition.fileName, definition], [reader.fileName, reader]]));
  assert.equal(issues.length, 2, issues.join('\n'));
  assert.match(issues[0]!, /test-reader\.ts:2 reads the saved field testDepthMm without its fallback: its parameter testDepth must declare unsaved/);
  assert.match(issues[1]!, /test-reader\.ts:4 reads the saved field testStrayMm.*no parameter saves it/);
});
