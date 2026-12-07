import type { FieldProblem } from '../construction/field-descriptors';
import {
  PROFILE_SECTIONS, profileRegistries,
  type AnyProfileSection, type ProfileChoices, type ProfileRegistries, type SectionResult,
} from './profile-sections';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from './profile-shape';
import { checkBusinessId } from './resolve-collection';

type SectionValue<Section extends AnyProfileSection> =
  ReturnType<Section['resolve']> extends SectionResult<infer Value> ? Value : never;

export type Catalog<Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS> =
  { readonly business: string } & {
    readonly [Section in Sections[number] as Section['key']]: SectionValue<Section>;
  };

export type CatalogResult<Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS> =
  | { readonly ok: true; readonly catalog: Catalog<Sections> }
  | { readonly ok: false; readonly problems: readonly FieldProblem[] };

interface ResolveCatalogOptions<Sections extends readonly AnyProfileSection[]> {
  readonly business: string;
  readonly registries?: ProfileRegistries;
  readonly sections?: Sections;
}

export function resolveCatalog<const Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS>(
  profile: { readonly schemaVersion: number } & NoInfer<ProfileChoices<Sections>>,
  { business, registries, sections }: ResolveCatalogOptions<Sections>,
): CatalogResult<Sections> {
  const list = sections ?? PROFILE_SECTIONS;
  const context = { business, registries: profileRegistries(registries) };
  const problems = checkBusinessId(business);
  const values: unknown = profile;
  if (!isProfileRecord(values)) return { ok: false, problems: [...problems, objectProblem()] };
  problems.push(...unexpectedKeys(values, ['schemaVersion', ...list.map(section => section.key)]));

  const parts: [string, unknown][] = [['business', business]];
  for (const section of list) {
    const choice = Object.hasOwn(values, section.key) ? values[section.key] : undefined;
    const issues = choice === undefined ? [] : section.check(choice, context);
    if (issues.length) {
      problems.push(...prefixProblems(section.key, issues));
      continue;
    }
    const result = section.resolve(choice, context);
    if (result.ok) parts.push([section.key, result.value]);
    else problems.push(...prefixProblems(section.key, result.problems));
  }

  if (problems.length) return { ok: false, problems };
  return { ok: true, catalog: Object.freeze(Object.fromEntries(parts)) as Catalog<Sections> };
}
