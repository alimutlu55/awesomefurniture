import { z } from 'zod';
import { businessParameters, STUDIO_FIELDS, UNSAVED, type BusinessProfile } from '../../domain/catalog/business-profile';
import { checkParameterPairs } from '../../domain/catalog/parameters-section';
import type { AnyCollection } from '../../domain/catalog/collection-registry';
import {
  PROFILE_SECTIONS, profileRegistries,
  type AnyProfileSection, type ProfileChoices, type ProfileRegistries, type ProfileSectionKey,
} from '../../domain/catalog/profile-sections';
import { OWN_ID_FIELD } from '../../domain/catalog/resolve-collection';
import { withRegistryItems } from '../../domain/catalog/registry-items';
import { withNewDesigns } from '../../domain/catalog/new-designs';
import { profileGaps } from '../../domain/catalog/profile-completeness';
import { NOT_STATED } from '../../domain/catalog/profile-shape';
import type { FieldDescriptor, FieldProblem } from '../../domain/construction/field-descriptors';
import type { FurnitureModule } from '../../domain/furniture/furniture';
import { CURRENT_PROFILE_VERSION, migrateBusinessProfile } from './business-profile-migrations';

/** Profiles hold settings and ids. Item details and images are loaded separately (plan D11). */
export const MAX_BUSINESS_PROFILE_BYTES = 2_000_000;

function problemIssue({ path, message }: FieldProblem) {
  const segments = path.split(/[.\[\]]+/).filter(Boolean).map(segment => /^\d+$/.test(segment) ? Number(segment) : segment);
  return { code: 'custom' as const, path: segments, message };
}

function reportProblems(context: z.RefinementCtx, problems: readonly FieldProblem[]) {
  for (const problem of problems) context.addIssue(problemIssue(problem));
}

/** `missingIsChecked`: a required field left out is the section check's to tell (the studio's, B91), not zod's. */
function fieldObject(fields: readonly FieldDescriptor[], missingIsChecked = false) {
  return z.strictObject(Object.fromEntries(fields.map(field => {
    // A field that belongs only to some values of another (`when`) may be absent here: checkField says when it is needed.
    const optional = missingIsChecked || field.optional || field.when !== undefined;
    // A list's rows, their fields, how many and which repeat are checkField's (checkRows), reported through superRefine.
    if (field.kind === 'list') {
      const rows = z.array(z.record(z.string(), z.unknown()));
      return [field.key, optional ? rows.optional() : rows];
    }
    if (field.kind === 'number') return [field.key, optional ? z.number().optional() : z.number()];
    // A required field stated as none (B91: an accent of null): checkField says which values it takes.
    if (field.nullable) return [field.key, optional ? z.string().nullable().optional() : z.string().nullable()];
    // A layout's shape is checkField's (sketchNodeShapeProblems), reported through superRefine: no rule restated here.
    if (field.kind === 'sketch' || field.kind === 'set-legs') return [field.key, optional ? z.unknown().optional() : z.unknown()];
    if (field.kind === 'choice' && field.multiple) {
      return [field.key, optional ? z.array(z.string()).optional() : z.array(z.string())];
    }
    return [field.key, optional ? z.string().optional() : z.string()];
  })));
}

function optionalObject<T, S extends z.ZodType>(
  entries: readonly T[], keyOf: (entry: T) => string, schemaFor: (entry: T) => S,
) {
  const fields = Object.fromEntries(entries.map(entry => [keyOf(entry), schemaFor(entry).optional()]));
  return z.strictObject(fields).transform(values =>
    Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Record<string, z.output<S>>);
}

function parameterChoiceSchema(kinds: readonly FurnitureModule[]) {
  return z.strictObject({
    min: z.number().optional(),
    max: z.number().optional(),
    values: z.array(z.number()).optional(),
    // A number, or "unsaved" where the entry's unsaved piece follows a rule of its own (B91: checkParameterChoice).
    defaults: optionalObject(kinds, module => module.key, () => z.union([z.number(), z.literal(UNSAVED)])).optional(),
  });
}

function collectionChoiceSchema(collection: AnyCollection, kinds: readonly FurnitureModule[]) {
  const ownFields = [OWN_ID_FIELD, ...(collection.ownItem?.fields ?? [])];
  const perKind = optionalObject(kinds, module => module.key, () => z.string());
  return z.strictObject({
    allow: z.array(z.string()).optional(),
    declined: z.array(z.string()).optional(),
    own: z.array(fieldObject(ownFields)).optional(),
    defaults: optionalObject(collection.slots, slot => slot.key, () => perKind).optional(),
    retired: z.array(z.string()).optional(),
    // Only a renamable collection takes names; elsewhere the key is refused as unknown.
    ...(collection.renamable ? { labels: z.record(z.string(), z.string()).optional() } : {}),
  });
}

function featureChoiceSchema() {
  return z.strictObject({
    clients: z.boolean().optional(),
    staff: z.boolean().optional(),
  });
}

function methodChoiceSchema() {
  return z.strictObject({
    allow: z.array(z.string()).optional(),
    declined: z.array(z.string()).optional(),
    defaults: z.record(z.string(), z.string()).optional(),
  });
}

type CheckChoice = (choice: unknown) => readonly FieldProblem[];

type SectionSchema = z.ZodType | { readonly checkedEntries: z.ZodType };
type SectionSchemas<Key extends string> = {
  readonly [K in Key]: (registries: Required<ProfileRegistries>, check: CheckChoice) => SectionSchema;
};

// Check each record entry independently, so a malformed choice does not hide a sibling's value problems.
function checkEntry(key: string, choice: unknown, check: CheckChoice, context: z.RefinementCtx) {
  reportProblems(context, check({ [key]: choice }).map(problem => ({
    ...problem,
    path: problem.path.slice(key.length + 1),
  })));
}

export const PROFILE_SECTION_SCHEMAS = {
  studio: () => fieldObject(STUDIO_FIELDS, true),
  parameters: ({ parameters, kinds }, check) => ({
    // Each entry alone, then the pairs one may not exceed (a lowest height under its highest).
    checkedEntries: optionalObject(businessParameters(parameters), parameter => parameter.key,
      parameter => parameterChoiceSchema(kinds).superRefine((choice, context) => checkEntry(parameter.key, choice, check, context)))
      .superRefine((choices, context) => reportProblems(context, checkParameterPairs(choices, businessParameters(parameters)))),
  }),
  collections: ({ collections, kinds }, check) => ({
    checkedEntries: optionalObject(collections, collection => collection.key,
      collection => collectionChoiceSchema(collection, kinds)
        .superRefine((choice, context) => checkEntry(collection.key, choice, check, context))),
  }),
  features: ({ features }) => optionalObject(features, feature => feature.key, () => featureChoiceSchema()),
  // Family and method keys are the registry's, checked by checkMethods: never an enum here.
  methods: ({ methods }) => optionalObject(methods.families, family => family.key, () => methodChoiceSchema()),
} satisfies SectionSchemas<ProfileSectionKey>;

type ProfileSchema<Profile> = z.ZodType<Profile> & Pick<z.ZodObject, 'shape'>;

export function businessProfileSchema(registries?: ProfileRegistries): ProfileSchema<BusinessProfile>;
export function businessProfileSchema<const Sections extends readonly AnyProfileSection[]>(
  registries: ProfileRegistries, sections: Sections, schemas: SectionSchemas<Sections[number]['key']>,
): ProfileSchema<{ readonly schemaVersion: typeof CURRENT_PROFILE_VERSION } & ProfileChoices<Sections>>;
export function businessProfileSchema(
  registries: ProfileRegistries = {},
  sections: readonly AnyProfileSection[] = PROFILE_SECTIONS,
  schemas: SectionSchemas<string> = PROFILE_SECTION_SCHEMAS,
) {
  const context = { business: 'platform', registries: profileRegistries(registries) };
  const fields = Object.fromEntries(sections.map(section => {
    const schema = schemas[section.key];
    if (!schema) throw new Error(`Missing schema for profile section ${section.key}`);
    // A check stamps new pieces (hardware limits, own presets): its lookups read the registries, never the installed catalog.
    const check: CheckChoice = choice => withRegistryItems(context.business, context.registries.collections, items => section.check(choice, { ...context, studioCtx: items }));
    const built = schema(context.registries, check);
    const checked = 'checkedEntries' in built ? built.checkedEntries
      : built.superRefine((choice, refinement) => reportProblems(refinement, check(choice)));
    return [section.key, checked.optional()];
  }));
  // B91: every setting is stated; one left out is reported at its path (profile-completeness.ts), once the profile's
  // shape and values pass, as resolveCatalog tells a section's shape first.
  const sectionKeys = sections.map(section => section.key);
  return z.strictObject({ schemaVersion: z.literal(CURRENT_PROFILE_VERSION, { error: 'unknown profile version' }), ...fields })
    .superRefine((profile, refinement) => {
      // Gaps are told with each other in one parse; a malformed value is told first, on its own.
      // (The studio's own gaps are its section check's; profileGaps covers the other sections.)
      if (refinement.issues.every(issue => issue.message === NOT_STATED)) reportProblems(refinement, profileGaps(profile, context.registries, sectionKeys));
    });
}

const platformSchema = businessProfileSchema();

function checkSize(json: string) {
  if (new TextEncoder().encode(json).byteLength > MAX_BUSINESS_PROFILE_BYTES) {
    throw new z.ZodError([{ code: 'custom', path: [], message: 'profile exceeds the 2 MB size limit' }]);
  }
}

export function parseBusinessProfile(value: unknown, registries?: ProfileRegistries): BusinessProfile {
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    // Let the schema report non-JSON values at their fields.
  }
  if (json !== undefined) checkSize(json);
  return parseProfileValue(value, registries);
}

function parseProfileValue(value: unknown, registries?: ProfileRegistries): BusinessProfile {
  const migrated = migrateBusinessProfile(value, registries && { registries });
  const issues: z.ZodIssue[] = migrated.ok ? [] : migrated.problems.map(problemIssue);
  if (!('value' in migrated)) throw new z.ZodError(issues);

  const schema = registries ? businessProfileSchema(registries) : platformSchema;
  // Every entry's check makes the same new pieces: once for the whole profile (B91).
  const result = withNewDesigns(() => schema.safeParse(migrated.value));
  if (!result.success) {
    // A profile whose keys did not migrate is told that first: not what it leaves out under the keys it has (B91).
    const gaps = migrated.ok ? new Set<string>()
      : new Set(profileGaps(migrated.value, registries).map(({ path, message }) => `${problemIssue({ path, message }).path.join('.')}|${message}`));
    // Zod reports extra keys at their containing object. Give each key its own field path.
    for (const issue of result.error.issues) {
      if (gaps.has(`${issue.path.join('.')}|${issue.message}`)) continue;
      if (issue.code === 'unrecognized_keys') {
        for (const key of issue.keys) issues.push({ code: 'custom', path: [...issue.path, key], message: 'unknown key' });
      } else {
        issues.push(issue);
      }
    }
  }
  if (!migrated.ok || !result.success) throw new z.ZodError(issues);
  return result.data;
}

export function serializeBusinessProfile(profile: BusinessProfile): string {
  const json = JSON.stringify(parseProfileValue(profile), null, 2);
  checkSize(json);
  return json;
}

export function deserializeBusinessProfile(json: string): BusinessProfile {
  checkSize(json);
  return parseProfileValue(JSON.parse(json) as unknown);
}
