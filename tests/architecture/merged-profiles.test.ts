// Business profiles written before C4 merged the cutlery and pan drawers into the drawer and the open shelf into the
// shelf: each profile as it was on develop reads, through the profile migration (catalog/profile-merges.ts), as the
// profile file is now, and resolves to the same catalog. A clash is a problem, never a silent choice.
import '../helpers/install-platform';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolveCatalog } from '../../src/domain/catalog/resolve-catalog';
import { mergeCollectionIds, mergeParameterKeys } from '../../src/domain/catalog/profile-merges';
import { PARAMETERS } from '../../src/domain/construction/parameters';
import { migrateBusinessProfile } from '../../src/infrastructure/serialization/business-profile-migrations';
import { parseBusinessProfile } from '../../src/infrastructure/serialization/business-profile-codec';

type Json = Record<string, any>;
const BEFORE = JSON.parse(readFileSync('tests/fixtures/profiles-before-c4.json', 'utf8')) as
  { profiles: Record<string, { sha256: string; parameters: Record<string, unknown>; fittings: unknown;
    later?: { methods?: Record<string, unknown>; collections?: Record<string, unknown>; parameters?: Record<string, unknown>; features?: Record<string, unknown> } }> };
const canon = (v: unknown): string => Array.isArray(v) ? `[${v.map(canon).join(',')}]`
  : v && typeof v === 'object' ? `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon((v as Json)[k])}`).join(',')}}` : JSON.stringify(v);
/** The profile as it was on develop: today's file with its old parameters and fittings collection. */
function before(file: string): { old: Json; now: Json } {
  const now = JSON.parse(readFileSync(file, 'utf8')) as Json, overlay = BEFORE.profiles[file]!;
  const parameters = { ...now['parameters'] };
  for (const [key, value] of Object.entries(overlay.parameters)) if (value === null) delete parameters[key]; else parameters[key] = value;
  const old: Json = { ...now, parameters, collections: { ...now['collections'], fittings: overlay.fittings } };
  // A family, collection or setting changed since is as the old file had it (null: none) for the hash; the migration reads today's
  // choice, which a profile kept complete states (B91).
  const set = (into: Json, values: Record<string, unknown> = {}) => {
    const out = { ...into };
    for (const [key, value] of Object.entries(values)) if (value === null) delete out[key]; else out[key] = value;
    return out;
  };
  const develop = { ...old, parameters: set(old['parameters'], overlay.later?.parameters), methods: set(old['methods'], overlay.later?.methods), collections: set(old['collections'], overlay.later?.collections),
    ...(overlay.later?.features ? { features: set(old['features'], overlay.later.features) } : {}) };
  assert.equal(createHash('sha256').update(canon(develop)).digest('hex'), overlay.sha256, `${file}: the overlay gives back the profile as on develop`);
  return { old, now };
}
for (const file of Object.keys(BEFORE.profiles)) {
  test(`${file} as written before C4 reads as the file now, and resolves to the same catalog`, () => {
    const { old, now } = before(file);
    const business = file.split('/').at(-1) === 'profile.json' ? file.split('/').at(-2)! : file.split('/').at(-1)!.replace('.json', '');
    const options = { business, assets: `https://assets.example/${business}/` };
    const migrated = migrateBusinessProfile(old);
    assert.ok(migrated.ok, JSON.stringify(!migrated.ok && migrated.problems));
    assert.deepEqual(migrated.value, now);
    const was = resolveCatalog(parseBusinessProfile(old), options), is = resolveCatalog(parseBusinessProfile(now), options);
    if (!was.ok || !is.ok) assert.fail(JSON.stringify(!was.ok && was.problems));
    const wasCatalog = was.catalog, isCatalog = is.catalog;
    for (const key of ['drawerMinHeight', 'drawerMaxHeight', 'shelfMinHeight', 'shelfMaxHeight', 'basketMinHeight', 'basketMaxHeight'] as const) {
      const a = wasCatalog.parameters.get(key), b = isCatalog.parameters.get(key);
      assert.deepEqual(a.limit, b.limit, `${file} ${key}: limit`);
      for (const kind of ['wardrobe', 'kitchen']) assert.equal(a.defaultFor(kind), b.defaultFor(kind), `${file} ${key}: ${kind} default`);
    }
    const fittings = (c: typeof wasCatalog) => ({ offered: c.collections.get('fittings').offered.map(e => e.id), retired: c.collections.get('fittings').retired.map(e => e.id) });
    assert.deepEqual(fittings(wasCatalog), fittings(isCatalog), `${file}: fittings offered and retired`);
  });
}

test('a merged key folds into its parameter: ranges join, a kitchen default is the merged kinds\' least or most, a wardrobe default stays', () => {
  const { value, problems } = mergeParameterKeys({
    drawerMinHeight: { min: 150, max: 300, defaults: { wardrobe: 180 } }, cutleryMinHeight: { min: 100, max: 220, defaults: { kitchen: 120 } },
    panMinHeight: { min: 180, max: 400, defaults: { kitchen: 180 } }, panMaxHeight: { min: 180, max: 400, defaults: { kitchen: 400 } },
  }, PARAMETERS);
  assert.deepEqual(problems, []);
  assert.deepEqual(value, {
    drawerMinHeight: { min: 100, max: 400, defaults: { wardrobe: 180, kitchen: 120 } },
    drawerMaxHeight: { min: 180, max: 400, defaults: { kitchen: 400 } },
  });
});

test('a real clash is a problem: two kitchen defaults for one kind, a list merged with a range, an item offered and declined', () => {
  assert.match(mergeParameterKeys({ drawerMinHeight: { min: 100, max: 300, defaults: { wardrobe: 180, kitchen: 150 } }, cutleryMinHeight: { min: 100, max: 220, defaults: { kitchen: 120 } } }, PARAMETERS)
    .problems.map(p => p.message).join(), /states its own kitchen default; keep one/);
  assert.match(mergeParameterKeys({ drawerMinHeight: { values: [150, 200], defaults: { wardrobe: 150 } }, panMinHeight: { min: 180, max: 400, defaults: { kitchen: 180 } } }, PARAMETERS)
    .problems.map(p => p.message).join(), /a list and a range cannot join/);
  const renamed = new Map([['cutlery', 'drawer'], ['pan', 'drawer']]);
  assert.match(mergeCollectionIds('fittings', { allow: ['cutlery'], declined: ['pan'] }, renamed).problems.map(p => p.message).join(), /are drawer now but are listed in allow and declined/);
  // The item's own place wins: a wardrobe drawer offered, the kitchen ones declined, offers drawers.
  assert.deepEqual(mergeCollectionIds('fittings', { allow: ['drawer'], declined: ['cutlery', 'pan', 'sink'], labels: { pan: 'Pan drawer' }, retired: ['pan'] }, renamed),
    { value: { allow: ['drawer'], declined: ['sink'], labels: { drawer: 'Pan drawer' }, retired: ['drawer'] }, problems: [] });
});
