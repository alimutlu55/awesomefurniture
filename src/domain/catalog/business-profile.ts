import { checkField, numberField, type FieldDescriptor, type FieldProblem } from '../construction/field-descriptors';
import type { Parameter } from '../construction/parameter-registry';
import { PARAMETERS } from '../construction/parameters';
import { FURNITURE, type FurnitureModule } from '../furniture/furniture';
import { LENGTH_UNITS, type LengthUnit } from '../geometry/length-units';
import { APP_LANGUAGES, type AppLanguage } from '../language/app-languages';
import type { AnyCollection } from './collection-registry';
import { OWN_ID_FIELD, type CollectionChoice } from './resolve-collection';

export interface BusinessProfile {
  readonly schemaVersion: 1;
  readonly studio?: StudioSettings | undefined;
  readonly parameters?: Readonly<Record<string, ParameterChoice>> | undefined;
  readonly collections?: Readonly<Record<string, CollectionChoice>> | undefined;
}

export interface StudioSettings {
  readonly name: string;
  readonly logo?: string | undefined;
  readonly accent?: string | undefined;
  readonly lengthUnit?: LengthUnit | undefined;
  readonly language?: AppLanguage | undefined;
}

export interface ParameterChoice {
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly defaults?: Readonly<Record<string, number>> | undefined;
}

export const STUDIO_FIELDS: readonly FieldDescriptor[] = [
  { key: 'name', kind: 'text', label: 'Studio name', maxLength: 80 },
  { key: 'logo', kind: 'asset', label: 'Logo', optional: true },
  { key: 'accent', kind: 'colour', label: 'Accent colour', optional: true },
  {
    key: 'lengthUnit', kind: 'choice', label: 'Length unit', optional: true,
    from: { options: LENGTH_UNITS.map(({ key, name }) => ({ value: key, label: name })) },
  },
  {
    key: 'language', kind: 'choice', label: 'Language', optional: true,
    from: { options: APP_LANGUAGES.map(({ code, name }) => ({ value: code, label: name })) },
  },
];

/** The codec checks field values. Collection references are resolved by the catalog, with its own items already known. */
const deferCollectionLookup = () => true;

export function checkStudioSettings(values: Readonly<Record<string, unknown>>): FieldProblem[] {
  return STUDIO_FIELDS.flatMap(field => checkField(field, values[field.key], deferCollectionLookup));
}

export function businessParameters(list: readonly Parameter[] = PARAMETERS): readonly Parameter[] {
  return list.filter(parameter => parameter.levels.includes('business'));
}

export function checkParameterChoice(
  parameter: Parameter, choice: ParameterChoice, kinds: readonly FurnitureModule[] = FURNITURE,
): FieldProblem[] {
  const { min, max, defaults } = choice;
  const field = numberField(parameter);
  const problems: FieldProblem[] = [];
  if (min !== undefined) problems.push(...checkField(field, min, deferCollectionLookup, 'min'));
  if (max !== undefined) problems.push(...checkField(field, max, deferCollectionLookup, 'max'));
  if (min !== undefined && max !== undefined && min > max) {
    problems.push({ path: 'max', message: 'must be at least the minimum' });
  }
  for (const [kind, value] of Object.entries(defaults ?? {})) {
    const path = `defaults.${kind}`;
    const module = kinds.find(module => module.key === kind);
    if (!module) problems.push({ path, message: 'is not a kind of furniture' });
    else if (!parameter.appliesTo(module.newDesign())) problems.push({ path, message: 'this parameter does not apply to this kind' });

    const fieldProblems = checkField(field, value, deferCollectionLookup, path);
    problems.push(...fieldProblems);
    if (fieldProblems.length === 0 && ((min !== undefined && value < min) || (max !== undefined && value > max))) {
      problems.push({ path, message: 'must be inside the business range' });
    }
  }
  return problems;
}

export function checkCollectionShape(
  collection: AnyCollection, choice: CollectionChoice, kinds: readonly FurnitureModule[] = FURNITURE,
): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const key of ['allow', 'retired'] as const) {
    choice[key]?.forEach((value, index) => {
      if (typeof value !== 'string' || value.trim() === '') {
        problems.push({ path: `${key}[${index}]`, message: 'must be a non-empty string' });
      }
    });
  }

  const ownItem = collection.ownItem;
  if (choice.own !== undefined && !ownItem) {
    problems.push({ path: 'own', message: 'this collection takes no items of its own' });
  }
  if (ownItem) {
    const fields = [OWN_ID_FIELD, ...ownItem.fields];
    choice.own?.forEach((item, index) => {
      for (const field of fields) {
        problems.push(...checkField(field, item[field.key], deferCollectionLookup, `own[${index}].${field.key}`));
      }
    });
  }

  for (const [slotKey, perKind] of Object.entries(choice.defaults ?? {})) {
    const slot = collection.slots.find(slot => slot.key === slotKey);
    if (!slot) {
      problems.push({ path: `defaults.${slotKey}`, message: 'no such slot in this collection' });
      continue;
    }
    for (const kind of Object.keys(perKind)) {
      const path = `defaults.${slotKey}.${kind}`;
      const module = kinds.find(module => module.key === kind);
      if (!module) problems.push({ path, message: 'is not a kind of furniture' });
      else if (!slot.kinds(module.key)) problems.push({ path, message: `the ${slotKey} slot does not apply to ${kind}` });
    }
  }
  return problems;
}
