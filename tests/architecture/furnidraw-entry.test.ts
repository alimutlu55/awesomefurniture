import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { appStudio } from '../../src/app/audience';
import { createEditorState } from '../../src/furniture/application/projects/editor-state';
import { pageCatalogOf, withStamp } from '../helpers/platform-catalog';
import { studioContext } from '../../src/catalogue/domain/studio-context';
import { COLLECTIONS } from '../../src/setup/domain/collections';
import { parameterLimits } from '../../src/catalogue/domain/parameter-limits-port';
import { PUBLIC_BUSINESS, platformCatalog } from '../../src/setup/domain/platform-catalog';
import { resolveCatalog } from '../../src/setup/domain/resolve-catalog';
import { FEATURES } from '../../src/setup/domain/features/feature-registry';
import { withHardwareVariant } from '../../src/catalogue/domain/hardware/piece-variants';
import { createKitchenDesign } from '../../src/furniture/domain/kitchen/kitchen-design';
import { KITCHEN_UNITS } from '../../src/design/domain/kitchen/kitchen-units';
import { stampNewPiece } from '../../src/furniture/domain/catalog/stamp';
import { BUSINESS_ASSETS_PREFIX } from '../../src/setup/infrastructure/business/file-business-directory';
import { deserializeBusinessProfile, parseBusinessProfile } from '../../src/setup/infrastructure/serialization/business-profile-codec';
import { siteEntry } from '../../scripts/lib/site-entry';
import { recordSource } from '../helpers/resolved-catalog-record';
import { createEditorMapper } from '../../src/saving/application/editor-mapper';
import { createProject } from '../../src/design/domain/project/project';
import { createProjectCodec } from '../../src/saving/infrastructure/serialization/project-codec';

/** B66, B86: FurniDraw is one configured studio, an entry in the business directory like any business. Its identity is
 * its profile file; since B91 the profile states every setting, each the registries' own, so the public app's catalog is
 * the registries' own and a new public design saves as before (D3). Own file: it installs a catalog for the whole process. */
/** The studio as the profile states it (B91: no accent, cm and no starting room, stated) and as the app reads it. */
const FURNIDRAW_STUDIO_CHOICE = { name: 'FurniDraw', title: 'FurniDraw Studio — Furniture Designer', accent: null, lengthUnit: 'cm', supportEmail: 'support@furnidraw.com', startingRoom: null };
const FURNIDRAW_STUDIO = { name: 'FurniDraw', title: 'FurniDraw Studio — Furniture Designer', lengthUnit: 'cm', supportEmail: 'support@furnidraw.com' };
const site = await siteEntry();

test('furnidraw is the directory record that holds the marketing site, out of the pilot, with its own profile file', () => {
  const directory = JSON.parse(readFileSync(new URL('../../businesses/directory.json', import.meta.url), 'utf8'));
  const record = directory.businesses.find((b: { id: string }) => b.id === PUBLIC_BUSINESS);
  assert.ok(record, 'businesses/directory.json holds furnidraw');
  assert.equal(record.pilot, false);
  assert.equal(record.status, 'active');
  assert.equal(record.assets, undefined, 'furnidraw has no assets folder');
  assert.equal(site.record.id, PUBLIC_BUSINESS);
  assert.equal(site.source.business, PUBLIC_BUSINESS);
  assert.equal(site.source.assets, BUSINESS_ASSETS_PREFIX);
  const json = JSON.parse(readFileSync(new URL('../../businesses/furnidraw/profile.json', import.meta.url), 'utf8'));
  const profile = parseBusinessProfile(json);
  // B91: it states every setting, as every studio's profile does.
  assert.deepEqual(Object.keys(profile).sort(), ['collections', 'features', 'methods', 'parameters', 'schemaVersion', 'studio']);
  assert.deepEqual(profile.studio, FURNIDRAW_STUDIO_CHOICE);
  assert.deepEqual(site.source.profile, profile);
  assert.equal(site.rawProfile, readFileSync(new URL('../../businesses/furnidraw/profile.json', import.meta.url), 'utf8'));
});

test('furnidraw resolves and creates exactly as the equality gate recorded it (B91)', async () => {
  const recorded = JSON.parse(JSON.stringify(await recordSource('furnidraw')));
  const expected = JSON.parse(readFileSync(new URL('../fixtures/resolved-catalogs/furnidraw.json', import.meta.url), 'utf8'));
  assert.deepEqual(recorded, expected);
});

test('the marketing site\'s origin is its entry\'s first host (B89)', () => {
  assert.deepEqual(site.record.hosts, ['furnidraw.com', 'www.furnidraw.com']);
  assert.equal(site.origin, 'https://furnidraw.com');
});

test('furnidraw\'s agreement lists every feature in registry order: a new feature makes the operator decide', () => {
  // Operator data, not a copy of the registry's meaning: when a feature is added, this fails until the operator lists it.
  assert.deepEqual(site.source.agreement, FEATURES.map(f => f.key));
  for (const { key } of FEATURES) assert.equal(site.catalog.features.get(key).agreed, true, key);
});

/** What furnidraw's profile declines: every drawer comes on the bottom-mounted runner, and the plywood boards are for the
 * thin drawer walls of the hidden ones alone. A piece saved with one keeps it. */
const NOT_OFFERED: Readonly<Record<string, readonly string[]>> = {
  'drawer-runners': ['hidden-mount', 'hidden-mount-60'], materials: ['riga-wood-riga-lacquer', 'riga-wood-riga-lacquer-board-12'],
};

test('furnidraw resolves with its studio and the registries\' own items, as platformCatalog()', async () => {
  const { business, profile, agreement, assets } = site.source;
  const resolved = resolveCatalog(profile, { business, agreement, assets });
  assert.ok(resolved.ok);
  assert.deepEqual(resolved.catalog.studio, FURNIDRAW_STUDIO);
  // The one resolution the marketing site and its build read, resolved once.
  assert.deepEqual(site.catalog.studio, FURNIDRAW_STUDIO);
  assert.strictEqual(await siteEntry(), site);
  assert.equal(platformCatalog().studio, undefined);
  const own = studioContext(resolved.catalog), platform = studioContext(platformCatalog());
  assert.equal(own.business, platform.business);
  for (const { key } of COLLECTIONS) {
    assert.deepEqual(own.all(key), platform.all(key), key);
    assert.deepEqual(own.offered(key), platform.offered(key).filter(entry => !NOT_OFFERED[key]?.includes(entry.id)), key);
  }
});

test("D3: on furnidraw's page, a new public wardrobe and kitchen unit are the platform catalog's", () => {
  const page = pageCatalogOf(site.source), entry = page.catalog, known = page.studioCtx;
  assert.deepEqual(entry.studio, FURNIDRAW_STUDIO);
  const port = studioContext(entry), platform = studioContext(platformCatalog());
  assert.deepEqual(createEditorState(port), createEditorState(platform));
  for (const { key } of KITCHEN_UNITS) {
    assert.deepEqual(stampNewPiece(withStamp(known, port.stamp), createKitchenDesign(known, key)), stampNewPiece(withStamp(known, platform.stamp), createKitchenDesign(known, key)), key);
  }
});

test('on furnidraw\'s page, the app\'s studio is furnidraw\'s profile, and a business\'s refusal is named "FurniDraw: "', () => {
  const page = pageCatalogOf(site.source), entry = page.catalog, known = page.studioCtx;
  assert.deepEqual(appStudio(page), FURNIDRAW_STUDIO);
  // furnidraw limits nothing, so no refusal of its own reaches a client; its studio names a limit's refusal as a
  // business's does. Joinery's plinth range (10–16 cm) under furnidraw's studio, and under the registries' catalog.
  const joinery = resolveCatalog(deserializeBusinessProfile(readFileSync(new URL('../fixtures/businesses/joinery.json', import.meta.url), 'utf8')),
    { business: 'joinery', assets: '/businesses/joinery/' });
  assert.ok(joinery.ok);
  const onLegs = withHardwareVariant(known, createKitchenDesign(known, 'base'), 'leg', 'adjustable-leg');
  const named = parameterLimits({ parameters: joinery.catalog.parameters, studio: entry.studio });
  assert.equal(named.refusal(known, 'plinthHeight', onLegs, 20)?.message, 'FurniDraw: Plinth height is 10–16 cm here.');
  const plain = parameterLimits({ parameters: joinery.catalog.parameters, studio: platformCatalog().studio });
  assert.equal(plain.refusal(known, 'plinthHeight', onLegs, 20)?.message, 'Plinth height is 10–16 cm here.');
  // Every refusal furnidraw gives on its own pieces is the piece's, in today's words: none is the business's.
  const limits = parameterLimits(entry);
  assert.equal(limits.refusal(known, 'plinthHeight', onLegs, 20), undefined);
});

test('D3: on furnidraw\'s entry page, a new public wardrobe and kitchen unit save the same document as on the base', () => {
  const page = pageCatalogOf(site.source), entry = page.catalog, known = page.studioCtx;
  // The base installed furnidraw's profile with no agreement and no assets prefix (furnidrawSource(), B66).
  const base = resolveCatalog(site.source.profile, { business: PUBLIC_BUSINESS });
  assert.ok(base.ok);
  const save = (state: object, known: ReturnType<typeof studioContext>) => createProjectCodec({ studioCtx: known }).serializeProject(createEditorMapper({ studioCtx: known }).sceneToProject(createProject('d3', 'D3'), {
    activeWardrobe: 1, nextWardrobeId: 2, wardrobes: [{ id: 1, name: 'W1', x: 0, y: 0, z: 0, angle: 0, state }],
  } as never));
  const entryPort = studioContext(entry), basePort = studioContext(base.catalog);
  const entryKnown = studioContext(entry), baseKnown = studioContext(base.catalog);
  assert.equal(save(createEditorState(entryPort), entryKnown), save(createEditorState(basePort), baseKnown), 'wardrobe');
  const kitchen = (stamp: typeof entryPort.stamp) => stampNewPiece(withStamp(known, stamp), createKitchenDesign(known, 'base'));
  assert.equal(save({ ...createEditorState(entryPort), ...kitchen(entryPort.stamp) }, entryKnown),
    save({ ...createEditorState(basePort), ...kitchen(basePort.stamp) }, baseKnown), 'kitchen unit');
});
