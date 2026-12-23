import { checkField, numberField, type FieldDescriptor, type FieldProblem } from '../../catalogue/domain/construction/field-descriptors';
import type { Parameter } from '../../furniture/domain/construction/parameter-registry';
import { PARAMETERS } from '../../furniture/domain/construction/parameters';
import { FURNITURE, type FurnitureModule } from '../../furniture/domain/furniture';
import type { MethodRegistry } from '../../catalogue/domain/construction/method-registry';
import { METHODS } from '../../furniture/domain/construction/methods';
import { LENGTH_UNITS, type LengthUnit } from '../../basics/domain/geometry/length-units';
import { APP_LANGUAGES, type AppLanguage } from '../../basics/domain/language/app-languages';
import type { AnyCollection } from '../../catalogue/domain/collection-registry';
import { checkOwnItem, LABEL_FIELD, type CollectionChoice } from './resolve-collection';

import type { ProfileChoices } from './profile-sections';
import { STUDIO_TEMPLATES, type BuiltInStudioId } from '../../design/domain/studio/studio-templates';
import { firstNewDesignFor, newDesignsOf } from '../../furniture/domain/catalog/new-designs';

import type { KnownItems } from '../../catalogue/domain/known-items';
import { resolvingContext } from '../../catalogue/domain/resolving-context';
export const CURRENT_PROFILE_VERSION = 1;

export type BusinessProfile = { readonly schemaVersion: typeof CURRENT_PROFILE_VERSION } & ProfileChoices;

/** The studio as the app reads it: a choice stated as none (`null`) is left out, so it reads as before B91. */
export interface StudioSettings {
  readonly name: string;
  /** The page title (B66): translated when it is one of the app's messages. Absent: the studio's name. */
  readonly title?: string | undefined;
  readonly logo?: string | undefined;
  readonly accent?: string | undefined;
  readonly lengthUnit?: LengthUnit | undefined;
  readonly language?: AppLanguage | undefined;
  readonly supportEmail?: string | undefined;
  /** The built-in room a session with nothing in it starts in, its first piece against the room's wardrobe wall, and the
   * room Reset, an empty project and a starter link start in (B81). Absent: as the platform (no room for a wardrobe, the
   * bedroom for a kitchen). How a session looks when it starts, like `lengthUnit`: not a collection, as no piece takes it. */
  readonly startingRoom?: BuiltInStudioId | undefined;
}

/** The stated default of a parameter whose unsaved piece follows a rule of its own (`Parameter.unsaved`, B91): a new piece
 * saves no value and follows its material, carcass or grille rule. */
export const UNSAVED = 'unsaved';
export type ParameterDefault = number | typeof UNSAVED;

/** The studio as a profile states it (B91): its name, length unit, accent and starting room always; `null` for no accent
 * (the app's own colours) and no starting room (a wardrobe with no room, a kitchen in the bedroom). */
export type StudioChoice = Omit<StudioSettings, 'accent' | 'lengthUnit' | 'startingRoom'> & {
  readonly accent: string | null;
  readonly lengthUnit: LengthUnit;
  readonly startingRoom: BuiltInStudioId | null;
};

/** The studio as the app reads it: what the profile states, a choice stated as none (`null`) left out. */
export function studioSettings(choice: StudioChoice): StudioSettings {
  return Object.fromEntries(Object.entries(choice).filter(([, value]) => value !== null)) as unknown as StudioSettings;
}

/** A business's limit on a setting: a range (`min`, `max`) or a list of allowed values (`values`, rising), never both
 * (B69); and what a new piece of each kind starts at (`defaults`): a number, or `"unsaved"`. */
export interface ParameterChoice {
  readonly min?: number | undefined;
  readonly max?: number | undefined;
  readonly values?: readonly number[] | undefined;
  readonly defaults?: Readonly<Record<string, ParameterDefault>> | undefined;
}

export const STUDIO_FIELDS: readonly FieldDescriptor[] = [
  { key: 'name', kind: 'text', label: 'Studio name', maxLength: 80 },
  { key: 'title', kind: 'text', label: 'Page title', maxLength: 80, optional: true },
  { key: 'logo', kind: 'asset', label: 'Logo', optional: true },
  { key: 'accent', kind: 'colour', label: 'Accent colour', nullable: true, help: 'null: the app\'s own colours.' },
  {
    key: 'lengthUnit', kind: 'choice', label: 'Length unit',
    from: { options: LENGTH_UNITS.map(({ key, name }) => ({ value: key, label: name })) },
  },
  {
    key: 'language', kind: 'choice', label: 'Language', optional: true,
    from: { options: APP_LANGUAGES.map(({ code, name }) => ({ value: code, label: name })) },
  },
  { key: 'supportEmail', kind: 'text', label: 'Support email', maxLength: 120, optional: true },
  {
    key: 'startingRoom', kind: 'choice', label: 'Starting room', nullable: true,
    help: 'null: a session starts with no room for a wardrobe, and in the bedroom for a kitchen.',
    from: { options: STUDIO_TEMPLATES.map(({ id, name, description }) => ({ value: id, label: `${name}: ${description}` })) },
  },
];

const EMAIL_PATTERN = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

/** The codec checks field values. Collection references are resolved by the catalog, with its own items already known. */
const deferCollectionLookup = () => true;

export function checkStudioSettings(values: Readonly<Record<string, unknown>>): FieldProblem[] {
  const problems = STUDIO_FIELDS.flatMap(field => checkField(field, values[field.key], deferCollectionLookup));
  const email = values['supportEmail'];
  if (typeof email === 'string' && !problems.some(p => p.path === 'supportEmail') && !EMAIL_PATTERN.test(email)) {
    problems.push({ path: 'supportEmail', message: 'must be a valid email address' });
  }
  return problems;
}

const businessLists = new WeakMap<readonly Parameter[], readonly Parameter[]>();

export function businessParameters(list: readonly Parameter[] = PARAMETERS): readonly Parameter[] {
  let found = businessLists.get(list);
  if (!found) businessLists.set(list, found = Object.freeze(list.filter(parameter => parameter.levels.includes('business'))));
  return found;
}

export function checkParameterChoice(
  parameter: Parameter, choice: ParameterChoice, known: KnownItems, kinds: readonly FurnitureModule[] = FURNITURE, methods: MethodRegistry = METHODS,
): FieldProblem[] {
  const { min, max, values, defaults } = choice;
  const field = numberField(parameter);
  const problems: FieldProblem[] = [];
  if (min !== undefined) problems.push(...checkField(field, min, deferCollectionLookup, 'min'));
  if (max !== undefined) problems.push(...checkField(field, max, deferCollectionLookup, 'max'));
  if (min !== undefined && max !== undefined && min > max) {
    problems.push({ path: 'max', message: 'must be at least the minimum' });
  }
  if (values !== undefined) problems.push(...checkValues(parameter, choice));
  /** Whether a value lies outside the business's limit: below or above its range, or not among its values. A `values`
   * that is not a list is already refused by checkValues, so nothing is outside it here. */
  const outsideLimit = (value: number) => values !== undefined
    ? Array.isArray(values) && !values.includes(value)
    : (min !== undefined && value < min) || (max !== undefined && value > max);
  for (const [kind, value] of Object.entries(defaults ?? {})) {
    const path = `defaults.${kind}`;
    const module = kinds.find(module => module.key === kind);
    if (!module) problems.push({ path, message: 'is not a kind of furniture' });
    // A method's own parameter applies to a kind when a new piece of it applies with one of the kind's methods (B26).
    else if (firstNewDesignFor(parameter, module, methods, known) === undefined) {
      problems.push({ path, message: 'this parameter does not apply to this kind' });
    }
    if (value === UNSAVED) {
      if (!parameter.unsaved) problems.push({ path, message: 'only a parameter whose new piece follows a rule of its own takes "unsaved"; state a number' });
      continue;
    }

    const fieldProblems = checkField(field, value, deferCollectionLookup, path);
    problems.push(...fieldProblems);
    if (fieldProblems.length === 0 && outsideLimit(value)) {
      problems.push({ path, message: values !== undefined ? 'must be one of the listed values' : 'must be inside the business range' });
    }
  }
  // A limit that leaves out what the platform would give a new piece must say what that piece gets instead.
  const limitProblems = problems.some(problem => problem.path === 'min' || problem.path === 'max' || problem.path.startsWith('values'));
  // Every piece a new one of the kind can start as (each kitchen unit) is checked; the first left out is named.
  for (const module of limitProblems ? [] : kinds) {
    // "unsaved" is no number: the piece follows its own rule, which must then fit the limit as an absent default does.
    if (typeof defaults?.[module.key] === 'number') continue;
    const outside = newDesignsOf(module, known).filter(piece => parameter.appliesTo(piece, resolvingContext(known)))
      .map(piece => parameter.saved(piece, resolvingContext(known)) ?? parameter.fallback(piece, resolvingContext(known)))
      .find(outsideLimit);
    if (outside !== undefined) {
      problems.push({
        path: `defaults.${module.key}`,
        message: `needs a default: a new ${module.key} starts at ${outside} ${parameter.unit}, outside the business ${values !== undefined ? 'values' : 'range'}`,
      });
    }
  }
  return problems;
}

/** A list of allowed values: never beside a range, never on a value read at creation, at least one, each on the platform's
 * range and step, rising. */
function checkValues(parameter: Parameter, { min, max, values = [] }: ParameterChoice): FieldProblem[] {
  if (min !== undefined || max !== undefined) return [{ path: 'values', message: 'a limit is a range (min, max) or a list (values), not both' }];
  if (parameter.readAtCreation) return [{ path: 'values', message: 'a value read at creation takes a range' }];
  if (!Array.isArray(values)) return [{ path: 'values', message: 'must be a list of numbers' }];
  if (values.length === 0) return [{ path: 'values', message: 'needs at least one value' }];
  const field = numberField(parameter);
  return values.flatMap((value, i) => {
    const path = `values[${i}]`, fieldProblems = checkField(field, value, deferCollectionLookup, path);
    if (fieldProblems.length) return fieldProblems;
    const before = values[i - 1];
    return i > 0 && typeof before === 'number' && value <= before ? [{ path, message: 'must be above the value before it' }] : [];
  });
}

export function checkCollectionShape(
  collection: AnyCollection, choice: CollectionChoice, known: KnownItems, kinds: readonly FurnitureModule[] = FURNITURE,
): FieldProblem[] {
  const problems: FieldProblem[] = [];

  const ownItem = collection.ownItem;
  if (choice.own !== undefined && !ownItem) {
    problems.push({ path: 'own', message: 'this collection takes no items of its own' });
  }
  if (ownItem) {
    choice.own?.forEach((item, index) => {
      const checked = checkOwnItem(collection, item, {
        business: 'platform', lookup: deferCollectionLookup, path: `own[${index}]`, assets: 'defer',
      }, known);
      if (checked.ok === false) problems.push(...checked.problems);
    });
  }

  // A name's text is checked here; whether its id is an item is the resolver's question, as for `allow`.
  if (collection.renamable) {
    for (const [id, text] of Object.entries(choice.labels ?? {})) problems.push(...checkField(LABEL_FIELD, text, deferCollectionLookup, `labels.${id}`));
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
