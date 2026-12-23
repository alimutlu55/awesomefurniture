import { CURRENT_PROFILE_VERSION } from './business-profile';
import type { COLLECTIONS } from './collections';
import { withRegistryItems } from './registry-items';
import type { ResolvedCollections } from './collections-section';
import type { FeatureKey } from './features/feature-registry';
import type { ResolvedFeatures } from './features/features-section';
import type { ResolvedParameters } from './parameters-section';
import type { ParameterKey } from '../../furniture/domain/construction/parameters';
import type { FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import {
  PROFILE_SECTIONS, profileRegistries,
  type AnyProfileSection, type ProfileChoices, type ProfileRegistries, type SectionResult,
} from './profile-sections';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from './profile-shape';
import { checkBusinessId } from './resolve-collection';
import { CATALOG_CHECKS, type CatalogSections } from './catalog-checks';
import { sectionGaps } from './profile-completeness';

import type { KnownItems } from '../../catalogue/domain/known-items';
type SectionValue<Section extends AnyProfileSection> =
  ReturnType<Section['resolve']> extends SectionResult<infer Value> ? Value : never;

export type Catalog<
  Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS,
  Registries extends ProfileRegistries = Record<never, never>,
> =
  { readonly business: string; readonly notes: readonly FieldProblem[] } & {
    readonly [Section in Sections[number] as Section['key']]:
      Section['key'] extends 'parameters' ? ResolvedParameters<'parameters' extends keyof Registries ? string : ParameterKey>
      : Section['key'] extends 'collections' ? ResolvedCollections<'collections' extends keyof Registries ? string : typeof COLLECTIONS[number]['key']>
      : Section['key'] extends 'features' ? ResolvedFeatures<'features' extends keyof Registries ? string : FeatureKey>
      : SectionValue<Section>;
  };

export type CatalogResult<
  Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS,
  Registries extends ProfileRegistries = Record<never, never>,
> =
  | { readonly ok: true; readonly catalog: Catalog<Sections, Registries> }
  | { readonly ok: false; readonly problems: readonly FieldProblem[] };

interface ResolveCatalogOptions<Sections extends readonly AnyProfileSection[], Registries extends ProfileRegistries> {
  readonly business: string;
  readonly registries?: Registries;
  readonly sections?: Sections;
  readonly agreement?: readonly string[] | undefined;
  readonly assets?: string | undefined;
}

/**
 * Resolves a complete profile against the registries (B91: a setting it leaves out is a problem, `profileGaps`). Never
 * reads another catalog (B87): every lookup the sections and
 * checks reach is passed the registries' own items (`registryItems`),
 * as `catalogFromSource` and the server's `entryCatalog` do; nothing it reads is shared between runtimes.
 */
export function resolveCatalog<
  const Sections extends readonly AnyProfileSection[] = typeof PROFILE_SECTIONS,
  const Registries extends ProfileRegistries = Record<never, never>,
>(
  profile: { readonly schemaVersion: number } & NoInfer<ProfileChoices<Sections>>,
  options: ResolveCatalogOptions<Sections, Registries>,
): CatalogResult<Sections, Registries> {
  const registries = profileRegistries(options.registries);
  return withRegistryItems(options.business, registries.collections, known => resolveWith(profile, options, registries, known));
}

function resolveWith<
  const Sections extends readonly AnyProfileSection[],
  const Registries extends ProfileRegistries,
>(
  profile: { readonly schemaVersion: number } & NoInfer<ProfileChoices<Sections>>,
  { business, sections, agreement, assets }: ResolveCatalogOptions<Sections, Registries>,
  registries: Required<ProfileRegistries>, known: KnownItems,
): CatalogResult<Sections, Registries> {
  const list = sections ?? PROFILE_SECTIONS;
  const context = { business, registries, agreement, assets, resolving: true, studioCtx: known };
  const problems = checkBusinessId(business);
  const values: unknown = profile;
  if (!isProfileRecord(values)) return { ok: false, problems: [...problems, objectProblem()] };
  if (values['schemaVersion'] !== CURRENT_PROFILE_VERSION) {
    problems.push({ path: 'schemaVersion', message: `must be ${CURRENT_PROFILE_VERSION}` });
  }
  problems.push(...unexpectedKeys(values, ['schemaVersion', ...list.map(section => section.key)]));

  const notes: FieldProblem[] = [];
  const parts: [string, unknown][] = [['business', business]];
  for (const section of list) {
    const choice = Object.hasOwn(values, section.key) ? values[section.key] : undefined;
    // B91: every setting is stated; an absent one is a problem, never the platform's (profile-completeness.ts). A section
    // whose shape is wrong is told that first.
    const checked = choice === undefined ? [] : section.check(choice, context);
    const issues = checked.length ? checked : sectionGaps(section.key, choice, registries, business);
    if (issues.length) {
      problems.push(...prefixProblems(section.key, issues));
      continue;
    }
    const result = section.resolve(choice, context);
    if (result.ok === true) {
      parts.push([section.key, result.value]);
      if (result.notes?.length) notes.push(...result.notes);
    } else problems.push(...prefixProblems(section.key, result.problems));
  }
  parts.push(['notes', Object.freeze(notes)]);

  if (problems.length) return { ok: false, problems };
  const catalog = Object.freeze(Object.fromEntries(parts));
  // What one section offers must agree with what another sets (catalog-checks.ts), once every section has resolved.
  const across = CATALOG_CHECKS.flatMap(check => check(catalog as CatalogSections, context.registries, known));
  if (across.length) return { ok: false, problems: across };
  return { ok: true, catalog: catalog as Catalog<Sections, Registries> };
}
