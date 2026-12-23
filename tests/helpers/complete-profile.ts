/**
 * A complete profile for a test (B91): the registries' own (`registryProfile`), overlaid with `changes` as a profile
 * written before B91 would have meant them. A collection's `allow` makes the rest of its items `declined`; a slot,
 * parameter or method default it does not state is the registries' (dropped from an optional slot where the item is not
 * offered); a feature it does not state is the registries', and off wherever a feature it requires is off. A studio gets
 * the fields every studio states, as none (`cm`, no accent, no starting room), where `changes` leaves them out.
 *
 *   resolveCatalog(completeProfile({ parameters: { plinthHeight: { min: 10, max: 16 } } }), { business: 'biz' })
 *
 * Tests only: a studio's profile is a file that states each setting itself. Runs inside `withRegistryItems`.
 */
import { PLATFORM_STUDIO } from './platform-catalog';
import { businessParameters, CURRENT_PROFILE_VERSION, type BusinessProfile, type ParameterChoice } from '../../src/setup/domain/business-profile';
import { platformEntries, type AnyCollection } from '../../src/catalogue/domain/collection-registry';
import { profileRegistries, type ProfileRegistries } from '../../src/setup/domain/profile-sections';
import { hasOffer, registryParameter, registrySlotDefaults } from '../../src/setup/domain/registry-profile';
import { withRegistryItems } from '../../src/setup/domain/registry-items';
import type { CollectionChoice } from '../../src/setup/domain/resolve-collection';
import { familyDefault } from '../../src/catalogue/domain/construction/method-registry';

type Json = Record<string, unknown>;
type Registries = Required<ProfileRegistries>;
const record = (value: unknown): Json => value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {};
const list = (value: unknown): readonly string[] | undefined => Array.isArray(value) ? value as string[] : undefined;

/** A parameter's platform default reads the platform's items, whatever collections a test registers. */
function fillParameters(written: Json, registries: Registries): Json {
  return Object.fromEntries(businessParameters(registries.parameters).map(parameter => {
    const base = registryParameter(parameter, registries, PLATFORM_STUDIO), choice = record(written[parameter.key]);
    // A list stays a list (with a range beside it only where written, so a test of that still meets it).
    const limit = choice['values'] !== undefined
      ? { ...choice['min'] !== undefined ? { min: choice['min'] } : {}, ...choice['max'] !== undefined ? { max: choice['max'] } : {}, values: choice['values'] }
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
  const entries = platformEntries(collection), ids = entries.map(entry => entry.id);
  // Left out: every platform item, as before B91 (a supplier's only when asked for). Written: kept as written, so a test of
  // a wrong entry still meets it.
  const written = list(choice['allow']), allowed = new Set(written ?? entries.filter(entry => entry.layer === 'platform').map(entry => entry.id));
  // A written allow decides alone: what it leaves out is declined, whatever a copied declined says.
  if (!written) for (const id of list(choice['declined']) ?? []) allowed.delete(id);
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
  // A slot the collection does not have stays as written, so a test of it still meets it.
  for (const [key, perKind] of Object.entries(chosen)) if (!collection.slots.some(slot => slot.key === key)) defaults[key] = perKind as Json;
  const { own, retired: retiredList, labels } = rest;
  return {
    allow: written ?? ids.filter(id => allowed.has(id)),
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

/** Each feature's choice for both audiences: the written one, else the registry's, then off wherever a feature it requires
 * is off; a written choice stays as written (a test of a refused one still meets it). */
function fillFeatures(written: Json, registries: Registries): Json {
  const chosen = Object.fromEntries(registries.features.map(({ key, defaultFor }) => {
    const choice = record(written[key]);
    return [key, { clients: choice['clients'] ?? defaultFor.clients, staff: choice['staff'] ?? defaultFor.staff }];
  })) as Record<string, { clients: boolean; staff: boolean }>;
  for (let changed = true; changed;) {
    changed = false;
    for (const { key, requires } of registries.features) {
      for (const audience of ['clients', 'staff'] as const) {
        if (record(written[key])[audience] !== undefined) continue;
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
    return [family.key, { ...choice, allow: writtenAllow ?? keys.filter(allowed), declined: keys.filter(key => !allowed(key)), defaults: { ...base, ...record(choice['defaults']) } }];
  }));
}

const STUDIO_AS_NONE = { accent: null, lengthUnit: 'cm', startingRoom: null } as const;

/** The registries' complete profile overlaid with `changes` (any profile sections, written as before B91). */
/** A profile with every section stated. */
export type CompleteProfile = BusinessProfile & Required<Pick<BusinessProfile, 'parameters' | 'collections' | 'features' | 'methods'>>;

/** A section filled, with what `written` gives that no registry entry has (an unknown key, a piece-only parameter) kept as
 * written, and a section that is no object kept as it is: so a test of a wrong entry still meets it. */
function keepWritten(filled: Json, written: unknown): unknown {
  if (written === undefined) return filled;
  if (!written || typeof written !== 'object' || Array.isArray(written)) return written;
  return { ...filled, ...Object.fromEntries(Object.entries(written).filter(([key]) => !Object.hasOwn(filled, key))) };
}

export function completeProfile<Changes extends object = Record<never, never>>(changes: Changes = {} as Changes, registries: ProfileRegistries = {}): CompleteProfile & Changes {
  const written = changes as Json, all = profileRegistries(registries);
  const { schemaVersion: _version, studio, parameters, collections, features, methods, ...others } = written;
  return withRegistryItems('platform', all.collections, () => ({
    schemaVersion: CURRENT_PROFILE_VERSION,
    ...studio !== undefined ? { studio: studio && typeof studio === 'object' ? { ...STUDIO_AS_NONE, ...studio } : studio } : {},
    parameters: keepWritten(fillParameters(record(parameters), all), parameters),
    collections: keepWritten(fillCollections(record(collections), all), collections),
    features: keepWritten(fillFeatures(record(features), all), features),
    methods: keepWritten(fillMethods(record(methods), all), methods),
    ...others,
  }) as CompleteProfile & Changes);
}


/** One collection's choice made complete as `completeProfile` makes it (B91): for a test that resolves a collection alone. */
export function completeCollection(collection: AnyCollection, changes: CollectionChoice = {}, registries: ProfileRegistries = {}): CollectionChoice {
  const all = profileRegistries({ ...registries, collections: [collection, ...registries.collections ?? []] });
  return withRegistryItems('platform', all.collections, () => fillCollection(collection, changes as Json, all) as CollectionChoice ?? {});
}

/** `profile` with some collections' choices changed, each made complete again (B91): a change overlays the collection's
 * choice and what it no longer allows is declined; `undefined` gives the collection back its registries' choice. */
export function changeCollections<Profile extends BusinessProfile>(
  profile: Profile, changes: Readonly<Record<string, CollectionChoice | undefined>>, registries: ProfileRegistries = {},
): Profile {
  const all = profileRegistries(registries);
  const collections = { ...profile.collections } as Record<string, CollectionChoice>;
  for (const [key, change] of Object.entries(changes)) {
    const collection = all.collections.find(entry => entry.key === key);
    if (!collection) throw new Error(`changeCollections: unknown collection ${key}`);
    const { declined: _declined, ...kept } = change === undefined ? {} : collections[key] ?? {};
    collections[key] = completeCollection(collection, { ...kept, ...change }, registries);
  }
  return { ...profile, collections };
}

/** `profile` with some parameters' choices changed, still complete (B91): a change overlays the parameter's choice (a list
 * or a range replaces its limit, its defaults overlay the stated ones); `undefined` gives it back its registries' choice. */
export function changeParameters<Profile extends BusinessProfile>(
  profile: Profile, changes: Readonly<Record<string, ParameterChoice | undefined>>, registries: ProfileRegistries = {},
): Profile {
  const all = profileRegistries(registries);
  const parameters = { ...profile.parameters } as Record<string, ParameterChoice>;
  withRegistryItems('platform', all.collections, () => {
    for (const [key, change] of Object.entries(changes)) {
      const parameter = all.parameters.find(entry => entry.key === key);
      if (!parameter) throw new Error(`changeParameters: unknown parameter ${key}`);
      const base = parameters[key] ?? registryParameter(parameter, all, PLATFORM_STUDIO);
      if (change === undefined) { parameters[key] = registryParameter(parameter, all, PLATFORM_STUDIO); continue; }
      const limit = change.values ? { values: change.values }
        : change.min !== undefined || change.max !== undefined ? { min: change.min ?? base.min ?? parameter.platform.min, max: change.max ?? base.max ?? parameter.platform.max }
        : base.values ? { values: base.values } : { min: base.min, max: base.max };
      parameters[key] = { ...limit, defaults: { ...base.defaults, ...change.defaults } };
    }
  });
  return { ...profile, parameters };
}
