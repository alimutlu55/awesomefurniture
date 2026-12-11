/**
 * The business profile generator (B91): every profile states every setting, and this writes them. Each write is a
 * reviewed diff in a repo file.
 *
 *   npm run profile -- fill <file>    one-time: the registries' profile overlaid with the file's own choices
 *
 * See docs/business-studios.md#the-profile.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { businessParameters, CURRENT_PROFILE_VERSION } from '../src/domain/catalog/business-profile';
import { platformEntries, type AnyCollection } from '../src/domain/catalog/collection-registry';
import { profileRegistries, type ProfileRegistries } from '../src/domain/catalog/profile-sections';
import { hasOffer, registryParameter, registrySlotDefaults } from '../src/domain/catalog/registry-profile';
import { withRegistryItems } from '../src/domain/catalog/registry-items';
import { familyDefault } from '../src/domain/construction/method-registry';

type Json = Record<string, unknown>;
type Registries = Required<ProfileRegistries>;
const record = (value: unknown): Json => value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {};
const list = (value: unknown): readonly string[] | undefined => Array.isArray(value) ? value as string[] : undefined;

/** Ids a written `allow` names, globs and layers expanded (fill reads profiles written before B91). */
function expandAllow(collection: AnyCollection, allow: readonly string[]): Set<string> {
  const entries = platformEntries(collection);
  const matches = (pattern: string) => {
    if (pattern.startsWith('layer:')) return entries.filter(entry => entry.layer === pattern.slice('layer:'.length));
    const expression = new RegExp(`^${pattern.split('*').map(part => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
    return entries.filter(entry => expression.test(entry.id));
  };
  return new Set(allow.flatMap(pattern => matches(pattern).map(entry => entry.id)));
}

function fillParameters(written: Json, registries: Registries): Json {
  return Object.fromEntries(businessParameters(registries.parameters).map(parameter => {
    const base = registryParameter(parameter, registries), choice = record(written[parameter.key]);
    const limit = Array.isArray(choice['values']) ? { values: choice['values'] }
      : { min: choice['min'] ?? base.min, max: choice['max'] ?? base.max };
    return [parameter.key, { ...limit, defaults: { ...base.defaults, ...record(choice['defaults']) } }];
  }));
}

function fillCollection(collection: AnyCollection, choice: Json, registries: Registries): Json | undefined {
  const { allow: _allow, declined: _declined, defaults: writtenDefaults, ...rest } = choice;
  const base = registrySlotDefaults(collection, registries);
  if (!hasOffer(collection)) {
    const defaults = { ...base, ...record(writtenDefaults) };
    return Object.keys(choice).length || Object.keys(defaults).length ? { ...rest, ...Object.keys(defaults).length ? { defaults } : {} } : undefined;
  }
  const ids = platformEntries(collection).map(entry => entry.id);
  const written = list(choice['allow']), allowed = written ? expandAllow(collection, written) : new Set(ids);
  for (const id of list(choice['declined']) ?? []) allowed.delete(id);
  const retired = new Set(list(choice['retired']) ?? []);
  const offered = (id: string) => allowed.has(id) && !retired.has(id);
  const chosen = record(writtenDefaults);
  const defaults = Object.fromEntries(collection.slots.flatMap(slot => {
    const own = record(chosen[slot.key]);
    // A platform default the business does not offer stays only where it is required: an optional slot may go without.
    const inherited = Object.entries(base[slot.key] ?? {}).filter(([, id]) => !slot.optional || offered(id));
    const perKind = { ...Object.fromEntries(inherited), ...own };
    return Object.keys(perKind).length ? [[slot.key, perKind]] : [];
  }));
  const { own, retired: retiredList, labels } = rest;
  return {
    allow: ids.filter(id => allowed.has(id)),
    declined: ids.filter(id => !allowed.has(id)),
    ...own !== undefined ? { own } : {},
    ...Object.keys(defaults).length ? { defaults } : {},
    ...retiredList !== undefined ? { retired: retiredList } : {},
    ...labels !== undefined ? { labels } : {},
  };
}

function fillCollections(written: Json, registries: Registries): Json {
  return Object.fromEntries(registries.collections.flatMap(collection => {
    const filled = fillCollection(collection, record(written[collection.key]), registries);
    return filled ? [[collection.key, filled]] : [];
  }));
}

/** Each feature's choice for both audiences: the file's, else the registry's; then off wherever a feature it requires is off. */
function fillFeatures(written: Json, registries: Registries): Json {
  const chosen = Object.fromEntries(registries.features.map(({ key, defaultFor }) => {
    const choice = record(written[key]);
    return [key, { clients: choice['clients'] ?? defaultFor.clients, staff: choice['staff'] ?? defaultFor.staff }];
  })) as Record<string, { clients: boolean; staff: boolean }>;
  for (let changed = true; changed;) {
    changed = false;
    for (const { key, requires } of registries.features) {
      for (const audience of ['clients', 'staff'] as const) {
        if (chosen[key]![audience] && requires.some(required => chosen[required]?.[audience] === false)) {
          chosen[key]![audience] = false;
          changed = true;
        }
      }
    }
  }
  return chosen;
}

function fillMethods(written: Json, registries: Registries): Json {
  const { methods, kinds } = registries;
  return Object.fromEntries(methods.families.map(family => {
    const choice = record(written[family.key]), keys = methods.methodsOf(family.key).map(method => method.key);
    const writtenAllow = list(choice['allow']), declined = new Set(list(choice['declined']) ?? []);
    const allowed = (key: string) => writtenAllow ? writtenAllow.includes(key) : !declined.has(key);
    const base = Object.fromEntries(kinds.flatMap(module => {
      const method = family.appliesTo(module) ? familyDefault(family, module.key) : undefined;
      return method === undefined || !allowed(method) ? [] : [[module.key, method]];
    }));
    return [family.key, { allow: keys.filter(allowed), declined: keys.filter(key => !allowed(key)), defaults: { ...base, ...record(choice['defaults']) } }];
  }));
}

/** The registries' complete profile overlaid with a written profile's own choices (B91 Decision 7). */
export function fillProfile(written: Json, registries: ProfileRegistries = {}): Json {
  const all = profileRegistries(registries);
  return withRegistryItems('platform', all.collections, () => ({
    schemaVersion: CURRENT_PROFILE_VERSION,
    ...written['studio'] !== undefined ? { studio: written['studio'] } : {},
    parameters: fillParameters(record(written['parameters']), all),
    collections: fillCollections(record(written['collections']), all),
    features: fillFeatures(record(written['features']), all),
    methods: fillMethods(record(written['methods']), all),
  }));
}

/** A profile as the repo keeps it: two-space JSON, ending as the file it replaces ended (with or without a newline). */
export function profileText(profile: Json, before = ''): string {
  return JSON.stringify(profile, null, 2) + (before.endsWith('\n') ? '\n' : '');
}

const USAGE = 'Usage: npm run profile -- fill <file>';

function main([mode, ...args]: readonly string[]) {
  if (mode === 'fill') {
    const [file] = args;
    if (!file) throw new Error(USAGE);
    const text = readFileSync(file, 'utf8');
    writeFileSync(file, profileText(fillProfile(JSON.parse(text) as Json), text));
    console.log(`Filled ${file}`);
    return;
  }
  throw new Error(USAGE);
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
