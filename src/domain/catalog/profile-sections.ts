import type { FieldProblem } from '../construction/field-descriptors';
import type { Parameter } from '../construction/parameter-registry';
import { PARAMETERS } from '../construction/parameters';
import { FURNITURE, type FurnitureModule } from '../furniture/furniture';
import {
  businessParameters, checkCollectionShape, checkParameterChoice, checkStudioSettings, STUDIO_FIELDS,
  type ParameterChoice, type StudioSettings,
} from './business-profile';
import type { AnyCollection } from './collection-registry';
import { COLLECTIONS } from './collections';
import { OWN_ID_FIELD, type CollectionChoice } from './resolve-collection';

export interface ProfileRegistries {
  readonly parameters?: readonly Parameter[];
  readonly collections?: readonly AnyCollection[];
  readonly kinds?: readonly FurnitureModule[];
}

export function profileRegistries({
  parameters = PARAMETERS, collections = COLLECTIONS, kinds = FURNITURE,
}: ProfileRegistries = {}): Required<ProfileRegistries> {
  return { parameters, collections, kinds };
}

export interface ProfileSectionContext {
  readonly business: string;
  readonly registries: Required<ProfileRegistries>;
}

export interface ProfileSection<Key extends string, Choice> {
  readonly key: Key;
  readonly label: string;
  check(choice: Choice, context: ProfileSectionContext): readonly FieldProblem[];
}

export function defineProfileSection<const Key extends string, Choice>(section: ProfileSection<Key, Choice>) {
  return Object.freeze(section);
}

// The list can hold sections with different choices. Walkers pair each entry with its own choice.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyProfileSection = ProfileSection<string, any>;

export function profileSectionRegistry<const List extends readonly AnyProfileSection[]>(list: List) {
  const keys = new Set(['schemaVersion', 'business']);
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

export function prefixProblems(prefix: string, problems: readonly FieldProblem[]): FieldProblem[] {
  return problems.map(({ path, message }) => ({
    path: path ? `${prefix}${path.startsWith('[') ? '' : '.'}${path}` : prefix,
    message,
  }));
}

const unknownKeys = (values: object, keys: readonly string[]): FieldProblem[] =>
  Object.keys(values).filter(key => !keys.includes(key)).map(path => ({ path, message: 'unknown key' }));

const studioSection = defineProfileSection({
  key: 'studio', label: 'Studio',
  check(choice: StudioSettings) {
    return [
      ...unknownKeys(choice, STUDIO_FIELDS.map(field => field.key)),
      ...checkStudioSettings({ ...choice }),
    ];
  },
});

const parametersSection = defineProfileSection({
  key: 'parameters', label: 'Parameters',
  check(choices: Readonly<Record<string, ParameterChoice>>, { registries }) {
    const parameters = businessParameters(registries.parameters);
    return Object.entries(choices).flatMap(([key, choice]) => {
      const parameter = parameters.find(parameter => parameter.key === key);
      if (!parameter) return [{ path: key, message: 'unknown key' }];
      return prefixProblems(key, [
        ...unknownKeys(choice, ['min', 'max', 'defaults']),
        ...checkParameterChoice(parameter, choice, registries.kinds),
      ]);
    });
  },
});

const collectionsSection = defineProfileSection({
  key: 'collections', label: 'Collections',
  check(choices: Readonly<Record<string, CollectionChoice>>, { registries }) {
    return Object.entries(choices).flatMap(([key, choice]) => {
      const collection = registries.collections.find(collection => collection.key === key);
      if (!collection) return [{ path: key, message: 'unknown key' }];
      const fields = [OWN_ID_FIELD, ...(collection.ownItem?.fields ?? [])];
      return prefixProblems(key, [
        ...unknownKeys(choice, ['allow', 'own', 'defaults', 'retired']),
        ...(choice.own ?? []).flatMap((item, index) => prefixProblems(`own[${index}]`, unknownKeys(item, fields.map(field => field.key)))),
        ...checkCollectionShape(collection, choice, registries.kinds),
      ]);
    });
  },
});

export const { PROFILE_SECTIONS, profileSection } = profileSectionRegistry([
  studioSection, parametersSection, collectionsSection,
]);
export type ProfileSectionKey = typeof PROFILE_SECTIONS[number]['key'];

export type ProfileChoices<Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS> = {
  readonly [Section in Sections[number] as Section['key']]?: Parameters<Section['check']>[0] | undefined;
};
