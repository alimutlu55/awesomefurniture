import { z } from 'zod';
import {
  businessParameters, checkCollectionShape, checkParameterChoice, checkStudioSettings, STUDIO_FIELDS,
  type BusinessProfile, type StudioSettings,
} from '../../domain/catalog/business-profile';
import type { AnyCollection } from '../../domain/catalog/collection-registry';
import { COLLECTIONS } from '../../domain/catalog/collections';
import { OWN_ID_FIELD } from '../../domain/catalog/resolve-collection';
import type { FieldDescriptor, FieldProblem } from '../../domain/construction/field-descriptors';
import type { Parameter } from '../../domain/construction/parameter-registry';
import { PARAMETERS } from '../../domain/construction/parameters';
import { FURNITURE, type FurnitureModule } from '../../domain/furniture/furniture';

interface ProfileRegistries {
  readonly parameters?: readonly Parameter[];
  readonly collections?: readonly AnyCollection[];
  readonly kinds?: readonly FurnitureModule[];
}

/** Profiles hold settings and ids. Item details and images are loaded separately (plan D11). */
export const MAX_BUSINESS_PROFILE_BYTES = 2_000_000;

function reportProblems(context: z.RefinementCtx, problems: readonly FieldProblem[]) {
  for (const { path, message } of problems) {
    const segments = path.split(/[.\[\]]+/).filter(Boolean).map(segment => /^\d+$/.test(segment) ? Number(segment) : segment);
    context.addIssue({ code: 'custom', path: segments, message });
  }
}

function fieldObject(fields: readonly FieldDescriptor[]) {
  return z.strictObject(Object.fromEntries(fields.map(field => {
    if (field.kind === 'number') return [field.key, z.number()];
    return [field.key, field.optional ? z.string().optional() : z.string()];
  })));
}

function studioSchema() {
  return fieldObject(STUDIO_FIELDS)
    .superRefine((values, context) => reportProblems(context, checkStudioSettings(values)))
    .transform((values): StudioSettings => values as typeof values & StudioSettings);
}

function optionalObject<T, S extends z.ZodType>(
  entries: readonly T[], keyOf: (entry: T) => string, schemaFor: (entry: T) => S,
) {
  const fields = Object.fromEntries(entries.map(entry => [keyOf(entry), schemaFor(entry).optional()]));
  return z.strictObject(fields).transform(values =>
    Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined)) as Record<string, z.output<S>>);
}

function parameterChoiceSchema(parameter: Parameter, kinds: readonly FurnitureModule[]) {
  const shape = z.strictObject({
    min: z.number().optional(),
    max: z.number().optional(),
    defaults: optionalObject(kinds, module => module.key, () => z.number()).optional(),
  });
  return shape.superRefine((choice, context) => reportProblems(context, checkParameterChoice(parameter, choice, kinds)));
}

function collectionChoiceSchema(collection: AnyCollection, kinds: readonly FurnitureModule[]) {
  const ownFields = [OWN_ID_FIELD, ...(collection.ownItem?.fields ?? [])];
  const perKind = optionalObject(kinds, module => module.key, () => z.string());
  return z.strictObject({
    allow: z.array(z.string()).optional(),
    own: z.array(fieldObject(ownFields)).optional(),
    defaults: optionalObject(collection.slots, slot => slot.key, () => perKind).optional(),
    retired: z.array(z.string()).optional(),
  }).superRefine((choice, context) => {
    reportProblems(context, checkCollectionShape(collection, choice, kinds));
  });
}

export function businessProfileSchema({
  parameters = PARAMETERS, collections = COLLECTIONS, kinds = FURNITURE,
}: ProfileRegistries = {}) {
  return z.strictObject({
    schemaVersion: z.literal(1, { error: 'unknown profile version' }),
    studio: studioSchema().optional(),
    parameters: optionalObject(businessParameters(parameters), parameter => parameter.key, parameter => parameterChoiceSchema(parameter, kinds)).optional(),
    collections: optionalObject(collections, collection => collection.key, collection => collectionChoiceSchema(collection, kinds)).optional(),
  });
}

const platformSchema = businessProfileSchema();

function checkSize(json: string) {
  if (new TextEncoder().encode(json).byteLength > MAX_BUSINESS_PROFILE_BYTES) {
    throw new z.ZodError([{ code: 'custom', path: [], message: 'profile exceeds the 2 MB size limit' }]);
  }
}

export function parseBusinessProfile(value: unknown): BusinessProfile {
  let json: string | undefined;
  try {
    json = JSON.stringify(value);
  } catch {
    // Let the schema report non-JSON values at their fields.
  }
  if (json !== undefined) checkSize(json);
  return parseProfileValue(value);
}

function parseProfileValue(value: unknown): BusinessProfile {
  const result = platformSchema.safeParse(value);
  if (result.success) return result.data;
  // Zod reports extra keys at their containing object. Give each key its own field path.
  throw new z.ZodError(result.error.issues.flatMap<z.ZodIssue>(issue => issue.code === 'unrecognized_keys'
    ? issue.keys.map(key => ({ code: 'custom' as const, path: [...issue.path, key], message: 'unknown key' }))
    : [issue]));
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
