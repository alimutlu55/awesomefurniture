import type { FieldProblem } from '../construction/field-descriptors';
import type { MethodRegistry } from '../construction/method-registry';
import type { Parameter } from '../construction/parameter-registry';
import type { FurnitureModule } from '../furniture/furniture';
import { businessParameters } from './business-profile';
import { platformEntries, type AnyCollection } from './collection-registry';
import type { KnownItems } from './known-items';
import { firstNewDesignFor, newDesignOf } from './new-designs';
import { NOT_STATED, prefixProblems, isProfileRecord } from './profile-shape';
import { profileRegistries, type ProfileRegistries } from './profile-sections';
import { registryItems, withRegistryItems } from './registry-items';
import { resolvingContext } from './resolving-context';

/**
 * Every profile is complete (B91): it states every setting its sections cover, and nothing is taken from code by
 * omission. `profileGaps` returns every setting a profile leaves out and every platform item or method it neither allows
 * nor declines, at its full path. The codec and `resolveCatalog` both run it, so an absent setting is an error wherever a
 * profile is read. What counts:
 * - parameters: every business-level parameter's limit (`min` and `max`, or `values`) and its default for every kind it
 *   applies to (with any of the kind's methods);
 * - collections: `allow` and `declined` of every collection with an offer, together every platform id once, and a slot
 *   default for every kind whose new piece has one there (an optional slot's only where the business offers an item the
 *   slot accepts);
 * - features: `clients` and `staff` of every feature;
 * - methods: `allow` and `declined` of every family, together every method once, and a default for every kind it applies to.
 * The studio's own required fields are its field descriptors' (`STUDIO_FIELDS`).
 */

const newItem = (id: string) => `"${id}" is a new platform item; add it to allow or declined`;
const newMethod = (method: string) => `"${method}" is a new method; add it to allow or declined`;

type Registries = Required<ProfileRegistries>;
type Record_ = Readonly<Record<string, unknown>>;
const recordOf = (value: unknown): Record_ | undefined => isProfileRecord(value) ? value : undefined;
const stringsOf = (value: unknown): readonly unknown[] => Array.isArray(value) ? value : [];

/** Whether `parameter` applies to some new piece of `module`, with any of its methods. */
export function appliesToKind(parameter: Parameter, module: FurnitureModule, methods: MethodRegistry, known: KnownItems): boolean {
  return firstNewDesignFor(parameter, module, methods, known) !== undefined;
}

export function parameterGaps(choices: unknown, registries: Registries, business = 'platform'): FieldProblem[] {
  const all = recordOf(choices) ?? {}, known = registryItems(business, registries.collections);
  return businessParameters(registries.parameters).flatMap(parameter => {
    const choice = recordOf(all[parameter.key]);
    if (!choice) return Object.hasOwn(all, parameter.key) ? [] : [{ path: parameter.key, message: NOT_STATED }];
    const limit = Object.hasOwn(choice, 'values') ? [] : (['min', 'max'] as const).filter(end => choice[end] === undefined);
    const defaults = recordOf(choice['defaults']) ?? {};
    const kinds = registries.kinds.filter(module => !Object.hasOwn(defaults, module.key) && appliesToKind(parameter, module, registries.methods, known));
    return [
      ...limit.map(end => ({ path: `${parameter.key}.${end}`, message: NOT_STATED })),
      ...kinds.map(module => ({ path: `${parameter.key}.defaults.${module.key}`, message: NOT_STATED })),
    ];
  });
}

/** One collection's gaps, at paths relative to it: its offer lists, the platform items neither lists, its slot defaults.
 * `known`: the items a slot's platform default is read with. */
export function collectionGaps(collection: AnyCollection, value: unknown, kinds: readonly FurnitureModule[], known: KnownItems): FieldProblem[] {
  const choice = recordOf(value);
  const offer = collection.offer !== false;
  if (!choice) return value === undefined && (offer || collection.slots.length) ? [{ path: '', message: NOT_STATED }] : [];
  const problems: FieldProblem[] = [];
  const platform = platformEntries(collection);
  if (offer) {
    for (const list of ['allow', 'declined'] as const) if (choice[list] === undefined) problems.push({ path: list, message: NOT_STATED });
    const listed = new Set([...stringsOf(choice['allow']), ...stringsOf(choice['declined'])]);
    for (const { id } of platform) if (!listed.has(id)) problems.push({ path: '', message: newItem(id) });
  }
  const allowed = new Set(stringsOf(choice['allow'])), retired = new Set(stringsOf(choice['retired']));
  const ownOffered = stringsOf(choice['own']).length > 0;
  const defaults = recordOf(choice['defaults']) ?? {};
  // Only a slot that can take a default: one stamped on a piece, or read when one is made.
  for (const slot of collection.slots.filter(slot => slot.assign || slot.readAtCreation)) {
    const perKind = recordOf(defaults[slot.key]) ?? {};
    // An optional slot needs a default only where the business offers an item it accepts (an own item may be one).
    const needed = !slot.optional || ownOffered
      || platform.some(entry => allowed.has(entry.id) && !retired.has(entry.id) && (slot.accepts?.(entry.item) ?? true));
    for (const module of needed ? kinds : []) {
      if (!slot.kinds(module.key) || Object.hasOwn(perKind, module.key)) continue;
      if (slot.platformDefault(newDesignOf(module, known), resolvingContext(known)) === undefined) continue;
      problems.push({ path: `defaults.${slot.key}.${module.key}`, message: NOT_STATED });
    }
  }
  return problems;
}

export function collectionsGaps(choices: unknown, registries: Registries, business = 'platform'): FieldProblem[] {
  const all = recordOf(choices) ?? {}, known = registryItems(business, registries.collections);
  return registries.collections.flatMap(collection => {
    const value = Object.hasOwn(all, collection.key) ? all[collection.key] : undefined;
    return collectionGaps(collection, value, registries.kinds, known)
      .map(problem => ({ path: problem.path ? `${collection.key}.${problem.path}` : collection.key, message: problem.message }));
  });
}

export function featureGaps(choices: unknown, registries: Registries): FieldProblem[] {
  const all = recordOf(choices) ?? {};
  return registries.features.flatMap(({ key }) => {
    const choice = recordOf(all[key]);
    if (!choice) return Object.hasOwn(all, key) ? [] : [{ path: key, message: NOT_STATED }];
    return (['clients', 'staff'] as const).filter(audience => choice[audience] === undefined).map(audience => ({ path: `${key}.${audience}`, message: NOT_STATED }));
  });
}

export function methodGaps(choices: unknown, registries: Registries): FieldProblem[] {
  const all = recordOf(choices) ?? {}, { methods, kinds } = registries;
  return methods.families.flatMap(family => {
    const choice = recordOf(all[family.key]);
    if (!choice) return Object.hasOwn(all, family.key) ? [] : [{ path: family.key, message: NOT_STATED }];
    const problems: FieldProblem[] = [];
    for (const list of ['allow', 'declined'] as const) if (choice[list] === undefined) problems.push({ path: `${family.key}.${list}`, message: NOT_STATED });
    const listed = new Set([...stringsOf(choice['allow']), ...stringsOf(choice['declined'])]);
    for (const { key } of methods.methodsOf(family.key)) if (!listed.has(key)) problems.push({ path: family.key, message: newMethod(key) });
    const defaults = recordOf(choice['defaults']) ?? {};
    for (const module of kinds) {
      if (family.appliesTo(module) && !Object.hasOwn(defaults, module.key)) problems.push({ path: `${family.key}.defaults.${module.key}`, message: NOT_STATED });
    }
    return problems;
  });
}

/** Each section's gaps, by section key, at paths relative to the section. The studio has none here: its fields say what
 * it needs, and only a directory business needs one. */
export const SECTION_GAPS: Readonly<Record<string, (choice: unknown, registries: Registries, business?: string) => FieldProblem[]>> = {
  parameters: parameterGaps,
  collections: collectionsGaps,
  features: featureGaps,
  methods: methodGaps,
};

/** A section's gaps: one at the section when it is left out, else each setting it leaves out. */
export function sectionGaps(key: string, choice: unknown, registries: Registries, business?: string): FieldProblem[] {
  const gaps = SECTION_GAPS[key];
  if (!gaps) return [];
  if (choice === undefined) return [{ path: '', message: NOT_STATED }];
  return isProfileRecord(choice) ? gaps(choice, registries, business) : [];
}

/** Every setting `profile` leaves out, at its full path (`collections.hinges.defaults.hinge.wardrobe`), and every platform
 * item or method it neither allows nor declines. Empty for a complete profile. */
export function profileGaps(profile: unknown, registries?: ProfileRegistries, sections: readonly string[] = Object.keys(SECTION_GAPS)): FieldProblem[] {
  const all = profileRegistries(registries), values = recordOf(profile) ?? {};
  return withRegistryItems('platform', all.collections, () => sections.flatMap(key =>
    prefixProblems(key, sectionGaps(key, Object.hasOwn(values, key) ? values[key] : undefined, all))));
}
