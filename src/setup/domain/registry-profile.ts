import type { Parameter } from '../../furniture/domain/construction/parameter-registry';
import { familyDefault } from '../../catalogue/domain/construction/method-registry';
import type { FurnitureModule } from '../../furniture/domain/furniture';
import { businessParameters, CURRENT_PROFILE_VERSION, UNSAVED, type BusinessProfile, type ParameterChoice, type ParameterDefault } from './business-profile';
import { platformEntries, type AnyCollection } from '../../catalogue/domain/collection-registry';
import type { CollectionChoice } from './resolve-collection';
import { profileRegistries, type ProfileRegistries } from './profile-sections';
import { firstNewDesignFor, newDesignOf } from '../../furniture/domain/catalog/new-designs';
import { registryItems, withRegistryItems } from './registry-items';

import type { KnownItems } from '../../catalogue/domain/known-items';
import { resolvingContext } from '../../catalogue/domain/resolving-context';
/**
 * The registries' own complete profile (B91): every setting a profile states, as the registries describe what the app can
 * build. Every platform item allowed and none declined, each slot's `platformDefault`, each parameter's platform range
 * and the value the kind's new piece starts at (`"unsaved"` where its unsaved piece follows a rule of its own), each
 * feature's `defaultFor`, each method family's methods and defaults. It is the tests' and scripts' standard, which
 * `platformCatalog()` resolves: never a studio's profile (a studio's is a file in `businesses/`, written once by the
 * generator, `npm run profile`). Only `platform-catalog.ts`, the test helpers and `scripts/` import it
 * (`business-code.mjs`). Builds inside `withRegistryItems`, as a resolve does.
 */

/** Whether a collection has an offer a profile states in `allow` and `declined` (material families have none). */
export const hasOffer = (collection: Pick<AnyCollection, 'offer'>) => collection.offer !== false;

/** The value a new piece of `module` reads for `parameter` when nothing is stated: the first of its new pieces (with any of
 * its methods) the parameter applies to; undefined when it applies to none. */
export function registryStart(parameter: Parameter, module: FurnitureModule, registries: Required<ProfileRegistries>, known: KnownItems): number | undefined {
  const piece = firstNewDesignFor(parameter, module, registries.methods, known);
  return piece === undefined ? undefined : parameter.saved(piece, resolvingContext(known)) ?? parameter.fallback(piece, resolvingContext(known));
}

/** What a new piece of `module` starts with for `parameter` when nothing is stated: its start, or `"unsaved"`. */
export function registryDefault(parameter: Parameter, module: FurnitureModule, registries: Required<ProfileRegistries>, known: KnownItems): ParameterDefault | undefined {
  const start = registryStart(parameter, module, registries, known);
  return start === undefined ? undefined : parameter.unsaved ? UNSAVED : start;
}

/** The registries' choice for one parameter: its platform range and a default for every kind it applies to. */
export function registryParameter(parameter: Parameter, registries: Required<ProfileRegistries>, known: KnownItems): ParameterChoice {
  const defaults = Object.fromEntries(registries.kinds.flatMap(module => {
    const value = registryDefault(parameter, module, registries, known);
    return value === undefined ? [] : [[module.key, value]];
  }));
  return { min: parameter.platform.min, max: parameter.platform.max, defaults };
}

/** Each slot's platform default for every kind it applies to and names one for, read from the kind's new piece. */
export function registrySlotDefaults(collection: AnyCollection, registries: Required<ProfileRegistries>, business = 'platform'): NonNullable<CollectionChoice['defaults']> {
  const known = registryItems(business, registries.collections);
  return Object.fromEntries(collection.slots.filter(slot => slot.assign || slot.readAtCreation).flatMap(slot => {
    const perKind = Object.fromEntries(registries.kinds.flatMap(module => {
      const id = slot.kinds(module.key) ? slot.platformDefault(newDesignOf(module, known), resolvingContext(known)) : undefined;
      return id === undefined ? [] : [[module.key, id]];
    }));
    return Object.keys(perKind).length ? [[slot.key, perKind]] : [];
  }));
}

/** The registries' choice for one collection: every platform item allowed, none declined, and each slot's platform default. */
export function registryCollection(collection: AnyCollection, registries: Required<ProfileRegistries>): CollectionChoice {
  const defaults = registrySlotDefaults(collection, registries);
  return {
    ...hasOffer(collection) ? { allow: platformEntries(collection).map(entry => entry.id), declined: [] } : {},
    ...Object.keys(defaults).length ? { defaults } : {},
  };
}

export function registryProfile(registries?: ProfileRegistries): BusinessProfile {
  const all = profileRegistries(registries);
  return withRegistryItems('platform', all.collections, known => {
    const parameters = Object.fromEntries(businessParameters(all.parameters).map(parameter => [parameter.key, registryParameter(parameter, all, known)]));
    const collections = Object.fromEntries(all.collections.flatMap(collection => {
      const choice = registryCollection(collection, all);
      return Object.keys(choice).length ? [[collection.key, choice]] : [];
    }));
    const features = Object.fromEntries(all.features.map(({ key, defaultFor }) => [key, { clients: defaultFor.clients, staff: defaultFor.staff }]));
    const methods = Object.fromEntries(all.methods.families.map(family => [family.key, {
      allow: all.methods.methodsOf(family.key).map(method => method.key),
      declined: [],
      defaults: Object.fromEntries(all.kinds.flatMap(module => {
        const method = family.appliesTo(module) ? familyDefault(family, module.key) : undefined;
        return method === undefined ? [] : [[module.key, method]];
      })),
    }]));
    return { schemaVersion: CURRENT_PROFILE_VERSION, parameters, collections, features, methods } as BusinessProfile;
  });
}
