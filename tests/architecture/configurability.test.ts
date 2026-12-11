import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { businessCodeIssues, hostRuleIssues, publicBusinessId } from '../../scripts/architecture/business-code.mjs';
import { activeCatalogIssues, moduleReferences, workerCatalogIssues } from '../../scripts/architecture/catalog-boundary.mjs';
import { constantUseIssues, constantUseLines } from '../../scripts/architecture/constant-uses.mjs';
import { PLATFORM_DEFAULT_FOLDERS, platformDefaultIssues } from '../../scripts/architecture/platform-defaults.mjs';
import {
  closedLists, constantClassificationIssues, domainPath, isConstructionFile, listClassificationIssues, numericExports, serializationPath,
} from '../../scripts/architecture/configurability';
import { parseSource, sourceFiles } from '../../scripts/architecture/source.mjs';
import { platformEntries, type AnyCollection } from '../../src/domain/catalog/collection-registry';
import { COLLECTIONS } from '../../src/domain/catalog/collections';
import { PARAMETERS } from '../../src/domain/construction/parameters';
import baseline from '../../scripts/architecture-baseline.json';
import fixedConstants from '../../scripts/fixed-constants.json';
import closedListEntries from '../../scripts/closed-lists.json';

const publicId = publicBusinessId();
const parameterKeys = new Set<string>(PARAMETERS.map(({ key }) => key));
const collectionIds = new Map<string, ReadonlySet<string>>(COLLECTIONS.map((collection: AnyCollection) => [
  collection.key, new Set(platformEntries(collection).map(({ id }) => id)),
]));
const plan = readFileSync('docs/multi-tenant-tasks.md', 'utf8');
const taskIds = new Set([...plan.matchAll(/^### (B\d\d)\b/gm)].map(match => match[1]!));

const catalogFile = 'src/domain/catalog/stamp.ts';
const carcassFile = 'src/domain/wardrobe/carcass.ts';
const schemaFile = 'src/infrastructure/serialization/fronts-schema.ts';

test('business comparisons and own item IDs need to use the catalog', () => {
  for (const snippet of [
    'catalog.business === PUBLIC_BUSINESS',
    "catalog['business'] !== 'another-company'",
    "studio.business === 'minimal'",
    `studioId === '${publicId}'`,
    "switch (catalog.business) { case 'acme': break; }",
    "switch (PUBLIC_BUSINESS) { case studioId: break; }",
  ]) {
    assert.match(businessCodeIssues(parseSource(catalogFile, snippet), publicId).join('\n'), /Use profile data/);
  }
  for (const snippet of ["'b:acme:oak'", '`b:${business}:oak`']) {
    assert.match(businessCodeIssues(parseSource('src/domain/materials/decor-types.ts', snippet), publicId).join('\n'), /ownItemId/);
    assert.deepEqual(businessCodeIssues(parseSource(catalogFile, snippet), publicId), []);
  }
  for (const snippet of [
    'business === undefined', "problem.path !== 'business'", 'design.catalog.business !== catalog.business',
    "mode === 'minimal'", "switch (mode) { case 'minimal': break; }",
    "// catalog.business === 'acme'",
  ]) {
    assert.deepEqual(businessCodeIssues(parseSource(catalogFile, snippet), publicId), []);
  }
});

test('only app and design worker entry points can install the catalog', () => {
  const installation = 'installCatalog(source);';
  assert.match(businessCodeIssues(parseSource('src/presentation/editor/picker.ts', installation), publicId).join('\n'), /Install in src\/app/);
  for (const file of ['src/app/editor.ts', 'src/presentation/editor/planner-worker.ts', 'src/presentation/experience/spec-worker.ts']) {
    assert.deepEqual(businessCodeIssues(parseSource(file, installation), publicId), []);
  }
});

test('the server Worker cannot reach the active catalog', () => {
  const worker = 'src/app/worker.ts';
  const router = 'src/infrastructure/api/router.ts';
  const stamp = 'src/domain/catalog/stamp.ts';
  const catalog = 'src/domain/catalog/active-catalog.ts';
  const references = (file: string, text: string) => moduleReferences(parseSource(file, text), () => assert.fail('Unexpected computed import'));
  const graph = new Map([
    [worker, references(worker, "import '../infrastructure/api/router.js';")],
    [router, references(router, "export { stamp } from '../../domain/catalog/stamp';")],
    [stamp, references(stamp, "import { activeCatalog } from './active-catalog.ts';")],
    [catalog, []],
  ]);
  assert.match(workerCatalogIssues(graph).join('\n'),
    /worker\.ts -> .*router\.ts -> .*stamp\.ts -> .*active-catalog\.ts.*Pass the catalog as a parameter/);
  for (const text of [
    "import type { Catalog } from './active-catalog';",
    "import { type Catalog } from './active-catalog';",
    "export { type Catalog } from './active-catalog';",
  ]) {
    graph.set(stamp, references(stamp, text));
    assert.deepEqual(workerCatalogIssues(graph), []);
  }
});

test('only src/app and src/domain/catalog read the active catalog (B79)', () => {
  for (const file of ['src/presentation/experience/spec-worker.ts', 'src/application/commands/scene-commands.ts', 'src/infrastructure/api/router.ts']) {
    const found = activeCatalogIssues(parseSource(file, 'const offer = specOffer(activeCatalog());'));
    assert.equal(found.length, 1, file);
    assert.equal(found[0], `${file}:1 reads the active catalog. Pass the catalog as a parameter.`);
  }
  for (const file of ['src/app/editor.ts', 'src/domain/catalog/stamp.ts']) {
    assert.deepEqual(activeCatalogIssues(parseSource(file, 'const offer = specOffer(activeCatalog());')), [], file);
  }
});

test('no platform studio identity: isPlatform, PLATFORM_STUDIO and StudioIdentity are refused by exact name (B66)', () => {
  const issues = (file: string, text: string) => businessCodeIssues(parseSource(file, text), publicId);
  for (const [file, text, name] of [
    ['src/app/editor.ts', 'setDocumentTitle(studio.isPlatform ? null : studio.name);', 'isPlatform'],
    ['src/domain/catalog/platform-catalog.ts', 'export interface Studio { readonly isPlatform: boolean }', 'isPlatform'],
    ['src/app/audience.ts', 'const studio = { name: "x", isPlatform: true };', 'isPlatform'],
    ['src/app/audience.ts', "const studio = { name: 'x', 'isPlatform': true };", 'isPlatform'],
    ['src/presentation/editor/mount-editor.ts', 'class Studio { #isPlatform = true; }', 'isPlatform'],
    ['src/domain/catalog/platform-catalog.ts', "export const PLATFORM_STUDIO = { name: 'FurniDraw' };", 'PLATFORM_STUDIO'],
    ['scripts/lib/platform-mount.mjs', 'const studio = catalog.PLATFORM_STUDIO;', 'PLATFORM_STUDIO'],
    ['src/presentation/editor/mount-editor.ts', 'function mount(studio: StudioIdentity) {}', 'StudioIdentity'],
    ['src/domain/catalog/platform-catalog.ts', 'export interface StudioIdentity extends StudioSettings {}', 'StudioIdentity'],
  ] as const) {
    const found = issues(file, text);
    assert.equal(found.length, 1, text);
    assert.match(found[0]!, new RegExp(`^${file}:1 Platform studio identity ${name}\\. Read the studio from the installed profile \\(B66\\)\\.$`));
  }
  // Platform items, not the platform studio: other names stay.
  for (const text of ['isPlatformFamily(family);', 'const unit = isPlatformUnit(key);', 'if (isPlatformFrontDecor(decor)) {}', 'const isPlatformy = 1;']) {
    assert.deepEqual(issues('src/domain/materials/material-collections.ts', text), [], text);
  }
});

test('no page signal: platformOnly and hasBusinessScript are refused by exact name (B88)', () => {
  const issues = (file: string, text: string) => businessCodeIssues(parseSource(file, text), publicId);
  for (const [file, text, name] of [
    ['src/domain/features/feature-registry.ts', 'export interface Feature { readonly platformOnly?: true }', 'platformOnly'],
    ['src/domain/features/features-section.ts', 'const keys = features.filter(entry => !entry.platformOnly);', 'platformOnly'],
    ['src/domain/features/feature-registry.ts', "const entry = { key: 'price-estimates', 'platformOnly': true };", 'platformOnly'],
    ['src/app/editor.ts', "const hasBusinessScript = !!document.getElementById('fd-business');", 'hasBusinessScript'],
    ['scripts/lib/platform-mount.mjs', 'if (page.hasBusinessScript) skip();', 'hasBusinessScript'],
  ] as const) {
    const found = issues(file, text);
    assert.equal(found.length, 1, text);
    assert.equal(found[0], `${file}:1 Page signal ${name}. Ask the installed catalog's agreement (appAgrees) (B88).`);
  }
  for (const text of ['const grant = entry.operatorGrant;', 'appAgrees(\'analytics\');', 'const hasBusinessScripts = 1;']) {
    assert.deepEqual(issues('src/app/editor.ts', text), [], text);
  }
});

test('no platform host kind and no fixed host list: every host is served from its entry (B89)', () => {
  const issues = (file: string, text: string) => hostRuleIssues(parseSource(file, text));
  const KIND = "A 'platform' kind. Serve every host from its directory entry, by its agreement (B89).";
  const LIST = "Fixed host list. Hosts come from the directory: a record's hosts or the development mapping (B89).";
  for (const [file, text, fix] of [
    ['src/app/worker.ts', "if (answer.kind === 'platform') serve();", KIND],
    ['src/app/worker.ts', "const reportCsp = 'platform' !== match.kind;", KIND],
    ['scripts/business-directory.ts', "if (answer['kind'] == 'platform') next();", KIND],
    ['src/infrastructure/business/file-business-directory.ts', "if ((matched.kind as string) === 'platform') return;", KIND],
    ['src/domain/business/business-host.ts', "const platform = kind === 'platform';", KIND],
    ['src/app/worker.ts', "switch (answer.kind) { case 'platform': break; }", KIND],
    ['src/domain/business/business-host.ts', 'export const PLATFORM_HOSTS = new Set<string>();', 'Host list PLATFORM_HOSTS. Hosts come from the directory: a record\'s hosts or the development mapping (B89).'],
    ['scripts/business-directory.ts', 'if (hosts.PLATFORM_HOSTS.has(host)) next();', 'Host list PLATFORM_HOSTS. Hosts come from the directory: a record\'s hosts or the development mapping (B89).'],
    ['src/domain/business/business-host.ts', "const own = new Set(['furnidraw.com', 'www.furnidraw.com']);", LIST],
    ['src/domain/business/business-host.ts', "const local = ['localhost', '127.0.0.1', '[::1]'];", LIST],
    ['scripts/business-directory.ts', "const dev = ['localhost'];", LIST],
  ] as const) {
    const found = issues(file, text);
    assert.equal(found.length, 1, text);
    assert.equal(found[0], `${file}:1 ${fix}`, text);
  }
  // Near misses: a kind that is not 'platform', 'platform' that is not a kind, a host list built from data, other lists.
  for (const text of [
    "if (answer.kind === 'entry') serve();",
    "const layer = entry.layer === 'platform';",
    "switch (entry.layer) { case 'platform': break; }",
    "const context = { business: 'platform' };",
    'const suffixes = base ? [LOCAL_LABEL_SUFFIX, base] : [LOCAL_LABEL_SUFFIX];',
    "const pages = ['index.html', 'editor.html'];",
    "const mixed = ['localhost', 'joinery'];",
    'const none = [];',
    'const PLATFORM_HOSTNAME = 1;',
  ]) {
    assert.deepEqual(issues('src/app/worker.ts', text), [], text);
  }
});

test('infrastructure and the app take no platform default', () => {
  const codec = 'src/infrastructure/serialization/project-codec.ts';
  const link = 'src/app/design-link.ts';
  const issues = (file: string, text: string) => platformDefaultIssues(parseSource(file, text));
  for (const [text, name] of [
    ['function parse(value: unknown, known = platformKnownItems()) {}', 'platformKnownItems'],
    ['function link({ known = knownItems(activeCatalog()) }: Options) {}', 'activeCatalog'],
    ["const ports = given ?? featuresPort(platformCatalog(), 'clients');", 'platformCatalog'],
    ['const known = given ?? platformKnownItems;', 'platformKnownItems'],
    ["const ports = given || featuresPort(platformCatalog(), 'clients');", 'platformCatalog'],
    ['let catalog; catalog ||= activeCatalog();', 'activeCatalog'],
    ['function offer(materials = decorCatalog) {}', 'decorCatalog'],
    ['class Repo { constructor(private readonly catalog = catalogPort(platformCatalog())) {} }', 'platformCatalog'],
    ['const run = (catalog = platformCatalog) => catalog;', 'platformCatalog'],
    ['function from(hash: string, known = knownItems(activeCatalog())) {}', 'activeCatalog'],
  ] as const) {
    for (const file of [codec, link]) {
      const found = issues(file, text);
      assert.equal(found.length, 1, text);
      assert.match(found[0]!, new RegExp(`^${file}:1 .*${name}\\. Pass it in: the caller holds the business's\\.$`));
    }
  }
  assert.deepEqual(issues('src/app/main.ts', 'const offer = furnitureOffer(catalogPort(platformCatalog()));'), []);
  assert.deepEqual(issues(link, 'function link(known: KnownItems, name = "Shared design") {}'), []);
  assert.deepEqual(PLATFORM_DEFAULT_FOLDERS, ['src/']);
});

test('the domain and the application take no platform default (B78)', () => {
  const stamp = 'src/domain/catalog/stamp.ts';
  const scene = 'src/application/commands/scene-commands.ts';
  const issues = (file: string, text: string) => platformDefaultIssues(parseSource(file, text));
  for (const [file, text, name] of [
    [stamp, 'export function stampNewPiece(design: EditorDesign, catalog = activeCatalog()) {}', 'activeCatalog'],
    [scene, 'function createSceneCommands(getScene: () => Scene, { catalog = catalogPort(platformCatalog()) } = {}) {}', 'platformCatalog'],
    ['src/domain/sketch/sketch-design.ts', 'function sketchToDesign(sketch: Sketch, materials = decorCatalog) {}', 'decorCatalog'],
    ['src/application/commands/kitchen-commands.ts', 'function createKitchenCommands({ presetOf = kitchenPreset }: Options) {}', 'kitchenPreset'],
    ['src/domain/kitchen/kitchen-design.ts', 'const preset = given ?? kitchenPreset;', 'kitchenPreset'],
  ] as const) {
    const found = issues(file, text);
    assert.equal(found.length, 1, text);
    assert.match(found[0]!, new RegExp(`^${file}:1 .*${name}\\. Pass it in: the caller holds the business's\\.$`));
  }
  // The memoized platform names are definitions, and a value that names the platform is not a default.
  assert.deepEqual(issues('src/domain/catalog/platform-catalog.ts', 'export function platformCatalog(): Catalog { return cached ?? resolveCatalog(); }'), []);
  // B87: activeCatalog and the B19 lookups are no longer definitions: a platform fallback in them is reported.
  assert.equal(issues('src/domain/catalog/active-catalog.ts', 'export function activeCatalog(): Catalog { return installed?.catalog ?? platformCatalog(); }').length, 1);
  assert.equal(issues('src/domain/materials/decor-catalog.ts', 'export function decors() { return installedItems().all("materials") ?? decorCatalog; }').length, 1);
  // The same definitions anywhere else are checked like any function.
  assert.equal(issues('src/domain/catalog/stamp.ts', 'export function activeCatalog(): Catalog { return installed?.catalog ?? platformCatalog(); }').length, 1);
  assert.deepEqual(issues(scene, 'const platform = catalogPort(platformCatalog());'), []);
  assert.deepEqual(issues(stamp, 'export function stampNewPiece(design: EditorDesign, catalog: StampCatalog) {}'), []);
});

test('no lookup falls back to a registry, and installedItems() is never optional (B87)', () => {
  const issues = (file: string, text: string) => platformDefaultIssues(parseSource(file, text));
  const optional = /treats installedItems\(\) as optional\. It throws when nothing is installed \(B87\)/;
  const fallback = (name: string) => new RegExp(`falls back to the registry's ${name} after an item lookup`);
  for (const text of [
    'const hinge = installedItems()?.get("hinges", key)?.item;',
    'if (installedItems()) read();',
    'const known = installedItems() ?? platform;',
    'const known = installedItems() || platform;',
    'const has = !installedItems();',
    'const style = installedItems() ? installedItems().get("front-styles", key) : undefined;',
  ]) {
    const found = issues('src/domain/wardrobe/hinges.ts', text);
    assert.equal(found.length, 1, text);
    assert.match(found[0]!, optional, text);
  }
  for (const [text, name] of [
    ['const def = known.get("handles", key)?.item ?? HANDLES[0];', 'HANDLES'],
    ['const def = installedItems().get("hinges", key)?.item || HINGES.find(h => h.key === key);', 'HINGES'],
    ['const style = known ? known.get("front-styles", key)?.item : FRONT_STYLES.find(s => s.key === key);', 'FRONT_STYLES'],
    ['const style = !known ? FRONT_STYLES[0] : known.get("front-styles", key)?.item;', 'FRONT_STYLES'],
    ['const finish = known.get("handle-finishes", key)?.item ?? HANDLE_FINISH_DEFS[0];', 'HANDLE_FINISH_DEFS'],
    ['const finish = known.get("accessory-finishes", key)?.item ?? ACCESSORY_FINISH_CATALOG[0];', 'ACCESSORY_FINISH_CATALOG'],
    ['const preset = known.get("piece-presets", id)?.item ?? PIECE_PRESETS[0];', 'PIECE_PRESETS'],
  ] as const) {
    const found = issues('src/domain/wardrobe/handles.ts', text);
    assert.ok(found.some(issue => fallback(name).test(issue)), text);
  }
  // The lookup the code keeps, the draw defaults after a lookup function, and plain registry reads are not fallbacks.
  for (const text of [
    'const hinge = (known ?? installedItems()).get("hinges", key)?.item;',
    'const known = installedItems();',
    'const def = findHandleFinish(key, known) ?? HANDLE_FINISH_DEFS[0];',
    'const def = HANDLES.find(h => raw.startsWith(h.name)) ?? handleKind("bar");',
    'const own = map.get(key) ?? other;',
  ]) assert.deepEqual(issues('src/domain/wardrobe/handles.ts', text), [], text);
});

test('the presentation takes no platform default (B79)', () => {
  const issues = (file: string, text: string) => platformDefaultIssues(parseSource(file, text));
  for (const [file, text, name] of [
    ['src/presentation/editor/mount-editor.ts', "export function mountEditor({ root, features = featuresPort(platformCatalog(), 'clients') }: Options) {}", 'platformCatalog'],
    ['src/presentation/editor/decor-picker.ts', 'function bindDecorPicker(dom: Dom, catalog = catalogPort(platformCatalog())) {}', 'platformCatalog'],
    ['src/presentation/editor/material-panel.ts', 'const materials = ports.materials ?? decorCatalog;', 'decorCatalog'],
    ['src/presentation/editor/editor-runtime.ts', 'function startEditor(features: FeaturesPort, offer = specOffer(platformCatalog())) {}', 'platformCatalog'],
    ['src/presentation/editor/add-menu-presenter.js', 'function createAddMenuPresenter({ offer = furnitureOffer(catalogPort(platformCatalog())) }) {}', 'platformCatalog'],
  ] as const) {
    const found = issues(file, text);
    assert.equal(found.length, 1, text);
    assert.match(found[0]!, new RegExp(`^${file}:1 .*${name}\\. Pass it in: the caller holds the business's\\.$`));
  }
  assert.deepEqual(issues('src/presentation/editor/decor-picker.ts', 'function bindDecorPicker(dom: Dom, catalog: CatalogPort) {}'), []);
});

test('the constant ratchet counts distinct identifier lines and excludes comments, strings and import/export declarations', () => {
  const source = parseSource(carcassFile, [
    'import {',
    '  RAIL_DROP,',
    "} from './catalog'; const x = RAIL_DROP + RAIL_DROP;",
    "export { RAIL_DROP } from './catalog';",
    '// RAIL_DROP',
    "const label = 'RAIL_DROP';",
    'const regex = /RAIL_DROP/;',
    'const template = `RAIL_DROP ${RAIL_DROP} RAIL_DROP`;',
  ].join('\n'));
  const uses = constantUseLines(source);
  assert.deepEqual([...uses], [['RAIL_DROP', new Set([3, 8])]]);
  const aliased = parseSource(carcassFile, [
    "import { RAIL_DROP as T } from './catalog';",
    'const x = T;',
    'function f(T: number) { return T + obj.T; }',
  ].join('\n'));
  assert.deepEqual([...constantUseLines(aliased)], [['RAIL_DROP', new Set([2])]]);
  assert.match(constantUseIssues(carcassFile, uses, { RAIL_DROP: 1 }).join('\n'), /RAIL_DROP occurs on 2 lines, limit 1.*B55/);
  assert.deepEqual(constantUseIssues(carcassFile, uses, { RAIL_DROP: 2 }), []);
});

test('numeric exports require classification and planned entries cannot be added', () => {
  const source = parseSource(carcassFile, [
    'export const NEW_GAP = 3, X = OTHER;',
    'export const DEPTH = (hardware.depth ?? 60) / 10;',
    'export const RANGE = Object.freeze({ min: -2, values: [1, 2 * 3] });',
    'export const MIXED = { min: 2, label: "mm" };',
    'const LOCALLY_EXPORTED = 5, PRIVATE = 6;',
    'export { LOCALLY_EXPORTED as EXPORTED };',
  ].join('\n'));
  assert.ok(isConstructionFile(carcassFile));
  const exports = numericExports(source);
  assert.deepEqual(exports, ['NEW_GAP', 'DEPTH', 'RANGE', 'LOCALLY_EXPORTED']);
  assert.match(constantClassificationIssues(carcassFile, exports, {}, [], parameterKeys, taskIds).join('\n'),
    /NEW_GAP: register a parameter or classify this export with a reason/);
  assert.match(constantClassificationIssues(carcassFile, ['NEW_GAP'], {
    NEW_GAP: { reason: { planned: 'B12' }, note: 'Fitting gap.' },
  }, [], parameterKeys, taskIds).join('\n'), /planned constant added/);
});

test('closed schemas and lists of registered IDs require classification and collection entries cannot be added', () => {
  const source = parseSource(schemaFile, [
    "const schema = { style: z.enum(['slab', 'shaker']), side: z.union([z.literal('left'), z.literal('right')]) };",
    'const tracks = z.union(TRACKS.map(t => z.literal(t)) as unknown as Tuple);',
    "const options = ['full', 'inset'] as const;",
    "type Layout = 'full' | 'inset';",
  ].join('\n'));
  const lists = closedLists(source, collectionIds);
  assert.deepEqual(lists.map(({ key }) => key), ['style', 'side', 'tracks', 'options', 'Layout']);
  assert.deepEqual(lists.filter(({ collections }) => collections.includes('front-overlays')).map(({ key }) => key), ['options', 'Layout']);
  assert.match(listClassificationIssues(schemaFile, lists, {}, [], taskIds, collectionIds).join('\n'),
    /style: use a registered collection or classify the list/);
  assert.match(listClassificationIssues(schemaFile, lists, { style: { collection: 'front-styles', opens: 'B20' } }, [], taskIds, collectionIds).join('\n'),
    /style: closed collection list added/);
});

test('a closed list must name a registered collection or its specific migration owner', () => {
  const lists = closedLists(parseSource(schemaFile, "const options = z.enum(['slab', 'micro_shaker']);"), collectionIds);
  const check = (collection: string, opens: string) =>
    listClassificationIssues(schemaFile, lists, { options: { collection, opens } }, ['options'], taskIds, collectionIds);

  assert.deepEqual(check('front-styles', 'B20'), []);
  assert.deepEqual(check('cargo-baskets', 'B21'), []);
  assert.match(check('cargo-baskets', 'B20').join('\n'), /Set opens to B21/);
  assert.match(check('cargo-basket', 'B21').join('\n'), /unknown collection "cargo-basket"/);
  assert.match(check('front-style', 'B20').join('\n'), /unknown collection "front-style"/);
});

test('construction exports and closed lists match the checked-in classifications', () => {
  const files = new Set([
    ...sourceFiles('src').filter(file => isConstructionFile(file) || file.startsWith(domainPath) || file.startsWith(serializationPath)),
    ...Object.keys(fixedConstants), ...Object.keys(closedListEntries),
  ]);
  const errors = [];
  for (const file of files) {
    const source = parseSource(file, readFileSync(file, 'utf8'));
    const exports = isConstructionFile(file) ? numericExports(source) : [];
    errors.push(...constantClassificationIssues(file, exports, fixedConstants[file as keyof typeof fixedConstants] ?? {},
      baseline.plannedConstants[file as keyof typeof baseline.plannedConstants] ?? [], parameterKeys, taskIds));
    errors.push(...listClassificationIssues(file, closedLists(source, collectionIds), closedListEntries[file as keyof typeof closedListEntries] ?? {},
      baseline.collectionLists[file as keyof typeof baseline.collectionLists] ?? [], taskIds, collectionIds));
  }
  assert.deepEqual(errors, [], errors.join('\n'));
});
