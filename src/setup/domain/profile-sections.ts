import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import type { Parameter } from '../../furniture/domain/construction/parameter-registry';
import { PARAMETERS } from '../../furniture/domain/construction/parameters';
import { FURNITURE, type FurnitureModule } from '../../furniture/domain/furniture';
import { checkStudioSettings, STUDIO_FIELDS, studioSettings, type StudioChoice, type StudioSettings } from './business-profile';
import type { AnyCollection } from '../../catalogue/domain/collection-registry';
import { COLLECTIONS } from './collections';
import { checkCollections, renameCollections, resolveCollections } from './collections-section';
import { checkParameters, resolveParameters, type ParameterChoices } from './parameters-section';
import { checkFeatures, resolveFeatures, type FeatureChoices } from './features/features-section';
import { FEATURES, type Feature } from './features/feature-registry';
import { METHODS } from '../../furniture/domain/construction/methods';
import type { MethodRegistry } from '../../catalogue/domain/construction/method-registry';
import { checkMethods, resolveMethods, type MethodChoices } from './construction/methods-section';
import { renameKeys, type ProfileRenames } from './profile-renames';
import { mergeParameterKeys } from './profile-merges';
import { withoutRetiredItems, withoutRetiredParameters } from './retired-profile-items';
import { isProfileRecord, NOT_STATED, objectProblem, unexpectedKeys } from './profile-shape';
import { resolveAssetRef } from './resolve-asset';
import type { KnownItems } from '../../catalogue/domain/known-items';

export interface ProfileRegistries {
  readonly parameters?: readonly Parameter[];
  readonly collections?: readonly AnyCollection[];
  readonly kinds?: readonly FurnitureModule[];
  readonly features?: readonly Feature[];
  readonly methods?: MethodRegistry;
}

export function profileRegistries({
  parameters = PARAMETERS, collections = COLLECTIONS, kinds = FURNITURE, features = FEATURES, methods = METHODS,
}: ProfileRegistries = {}): Required<ProfileRegistries> {
  return { parameters, collections, kinds, features, methods };
}

export interface ProfileSectionContext {
  readonly business: string;
  readonly registries: Required<ProfileRegistries>;
  readonly agreement?: readonly string[] | undefined;
  readonly assets?: string | undefined;
  /** True during `resolveCatalog`, which runs `section.resolve` right after `section.check`. */
  readonly resolving?: boolean | undefined;
  /** The items a check or resolve reads: the registries' own (`withRegistryItems`), for the new pieces it stamps (B87). */
  readonly studioCtx: KnownItems;
}

export type SectionResult<Value> =
  | { readonly ok: true; readonly value: Value; readonly notes?: readonly FieldProblem[] }
  | { readonly ok: false; readonly problems: readonly FieldProblem[] };

export interface ProfileSection<Key extends string, Choice, Value> {
  readonly key: Key;
  readonly label: string;
  check(choice: Choice, context: ProfileSectionContext): readonly FieldProblem[];
  resolve(choice: Choice | undefined, context: ProfileSectionContext): SectionResult<Value>;
  renames?(choice: unknown, context: ProfileSectionContext): ProfileRenames;
}

export function defineProfileSection<const Key extends string, Choice, Value>(section: ProfileSection<Key, Choice, Value>) {
  return Object.freeze(section);
}

// The list can hold sections with different choices. Walkers pair each entry with its own choice.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyProfileSection = ProfileSection<string, any, unknown>;

export function profileSectionRegistry<const List extends readonly AnyProfileSection[]>(list: List) {
  const keys = new Set(['schemaVersion', 'business', 'notes']);
  for (const { key } of list) {
    if (keys.has(key)) throw new Error(`Duplicate or reserved profile section key: ${key}`);
    keys.add(key);
  }
  return {
    PROFILE_SECTIONS: list,
    profileSection<Key extends List[number]['key']>(key: Key): Extract<List[number], { key: Key }> {
      const section = list.find(section => section.key === key);
      if (!section) throw new Error(`Unknown profile section ${key}`);
      return section as Extract<List[number], { key: Key }>;
    },
  };
}

const studioSection = defineProfileSection({
  key: 'studio', label: 'Studio',
  check(choice: StudioChoice) {
    if (!isProfileRecord(choice)) return [objectProblem()];
    const values = choice as Readonly<Record<string, unknown>>;
    const problems = unexpectedKeys(choice, STUDIO_FIELDS.map(field => field.key));
    for (const field of STUDIO_FIELDS) {
      if (values[field.key] === null && field.kind !== 'number' && field.optional) {
        problems.push({ path: field.key, message: 'must be text' });
      }
    }
    // A required field left out is a gap, told as every other (B91), and not again as "is required".
    const missing = new Set(STUDIO_FIELDS.filter(field => !field.optional && values[field.key] === undefined).map(field => field.key));
    problems.push(...[...missing].map(path => ({ path, message: NOT_STATED })));
    return [...problems, ...checkStudioSettings(choice).filter(problem => !missing.has(problem.path))];
  },
  resolve(choice, context): SectionResult<StudioSettings | undefined> {
    if (!choice) return { ok: true, value: undefined };
    // A choice stated as none reads as left out: the app's own colours, no starting room (B91).
    const studio = studioSettings(choice);
    if (studio.logo !== undefined) {
      const resolvedLogo = resolveAssetRef(studio.logo, context.assets, 'logo');
      if (resolvedLogo.ok === false) return { ok: false, problems: [resolvedLogo.problem] };
      return { ok: true, value: Object.freeze({ ...studio, logo: resolvedLogo.url }) };
    }
    return { ok: true, value: Object.freeze({ ...studio }) };
  },
});

/** A profile written before a parameter was added (`addedLater`) states the registries' choice for it, as read. */
function withLaterParameters(raw: unknown, registries: Required<ProfileRegistries>): unknown {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return raw;
  const values = raw as Record<string, unknown>, later = registries.parameters.filter(p => p.addedLater && !Object.hasOwn(values, p.key));
  return later.length ? { ...values, ...Object.fromEntries(later.map(p => [p.key, { min: p.platform.min, max: p.platform.max, defaults: { ...p.addedLater!.defaults } }])) } : raw;
}

const parametersSection = defineProfileSection({
  key: 'parameters', label: 'Parameters',
  check: checkParameters,
  renames: (choice, { registries }) => {
    const renamed = renameKeys(withoutRetiredParameters(choice), registries.parameters), merged = mergeParameterKeys(renamed.value, registries.parameters);
    return { value: withLaterParameters(merged.value, registries), problems: [...renamed.problems, ...merged.problems] };
  },
  resolve(choices: ParameterChoices | undefined, context) {
    return { ok: true, value: resolveParameters(choices, context) };
  },
});

const collectionsSection = defineProfileSection({
  key: 'collections', label: 'Collections',
  check: checkCollections,
  renames: (choice, context) => renameCollections(withoutRetiredItems(choice), context),
  resolve: resolveCollections,
});

const featuresSection = defineProfileSection({
  key: 'features', label: 'Features',
  check: (choice: FeatureChoices, context) => checkFeatures(choice, context),
  resolve: resolveFeatures,
});

const methodsSection = defineProfileSection({
  key: 'methods', label: 'Construction methods',
  check: (choice: MethodChoices, context) => checkMethods(choice, context),
  resolve: resolveMethods,
});

export const { PROFILE_SECTIONS, profileSection } = profileSectionRegistry([
  studioSection, parametersSection, collectionsSection, featuresSection, methodsSection,
]);
export type ProfileSectionKey = typeof PROFILE_SECTIONS[number]['key'];

export type ProfileChoices<Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS> = {
  readonly [Section in Sections[number] as Section['key']]?: Parameters<Section['check']>[0] | undefined;
};
