import { rangeForParameter, type LimitedParameterRange } from '../../../furniture/domain/construction/parameter-limits';
import type { Parameter, ParameterDesign, ParameterMeasure, ParameterUnit } from '../../../furniture/domain/construction/parameter-registry';
import { onStep } from '../../../basics/domain/construction/step-grid';
import { sketchNodeShapeProblems } from '../../../design/domain/sketch/sketch-shape';
import { SET_PIECE_COLLECTIONS, setLegsShapeProblems } from '../../../spec/domain/sets/set-shape';

import type { StudioContext } from '../studio-context';
/** Units a number field can carry: parameter lengths (`cm` | `mm`), hardware datasheet units (`deg` | `kg`) and euros (`eur`). */
export type FieldUnit = ParameterUnit | 'deg' | 'kg' | '%' | 'eur';

/** A field that belongs only to some values of another field of the same item (a geometry's numbers, only for that
 * geometry): `key` names the other field, `values` the values it applies to (on a multiple choice: any of them chosen). */
export interface FieldCondition { readonly key: string; readonly values: readonly string[] }

/** What a number field needs to be drawn: the editor builds the control, the admin builds its form, from this alone. */
export interface NumberFieldDescriptor {
  readonly kind: 'number';
  readonly key: string;
  readonly label: string;
  readonly unit: FieldUnit;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly help?: string | undefined;
  readonly optional?: boolean | undefined;
  readonly limitedBy?: LimitedParameterRange['limitedBy'];
  /** How a parameter's value is shown: in the studio's length unit, or as board stock in whole millimetres. */
  readonly measure?: ParameterMeasure | undefined;
  /** It is a field of the item only when another of its fields has one of these values (see FieldCondition). */
  readonly when?: FieldCondition | undefined;
}

/** The number field for a parameter: its platform range, or the range this piece offers when a design and the entry's
 * narrowing are given. */
export function numberField(parameter: Parameter, range?: LimitedParameterRange): NumberFieldDescriptor {
  const { min, max } = range ?? parameter.platform;
  const { key, label, unit, help, measure } = parameter;
  return { kind: 'number', key, label, unit, min, max, step: parameter.platform.step, help, measure, ...(range?.limitedBy ? { limitedBy: range.limitedBy } : {}) };
}

export const pieceNumberField = (studioCtx: StudioContext, parameter: Parameter, design: ParameterDesign): NumberFieldDescriptor =>
  numberField(parameter, rangeForParameter(studioCtx, parameter, design));

/**
 * The other kinds of field a business enters: text, a code, a choice, a colour, a picture, a layout, a list of rows. Each is checked by
 * `checkField`, the only place these rules live. The domain imports no packages, so the profile codec (zod, in
 * infrastructure) calls `checkField` and never restates a rule.
 */
interface FieldBase {
  readonly key: string;
  readonly label: string;
  readonly help?: string | undefined;
  /** A missing value is fine (a texture a material may do without). Default: the field is required. */
  readonly optional?: boolean | undefined;
  /** The value may be `null`: a required field stated as none (B91: an accent of null keeps the app's own colours). */
  readonly nullable?: boolean | undefined;
  /** It is a field of the item only when another of its fields has one of these values: a value is refused otherwise,
   * and a required field is required only then. The admin hides it otherwise. */
  readonly when?: FieldCondition | undefined;
}

/** Plain text a person reads: a name, a description. No markup, no control characters. */
export interface TextFieldDescriptor extends FieldBase { readonly kind: 'text'; readonly maxLength: number }
/** A product code or an item's own id: letters, digits, `.`, `_` and `-`. */
export interface CodeFieldDescriptor extends FieldBase { readonly kind: 'code'; readonly maxLength: number }
/**
 * One of a list. `from` is either the ids of another collection (optionally the ones a slot accepts), or a fixed list
 * of values for platform geometry only (a grain direction). A list a business could extend is a collection, never a
 * fixed choice.
 */
export interface ChoiceFieldDescriptor extends FieldBase {
  readonly kind: 'choice';
  readonly multiple?: true | undefined;
  readonly from: { readonly collection: string; readonly slot?: string | undefined }
    | { readonly options: readonly { readonly value: string; readonly label: string }[] };
}
/** A colour as `#rrggbb`. */
export interface ColourFieldDescriptor extends FieldBase { readonly kind: 'colour' }
/** A picture or texture, as an `asset:` reference to a stored file (never a URL). */
export interface AssetFieldDescriptor extends FieldBase { readonly kind: 'asset' }
/** A piece's boards, fills and fronts as a sketch's tree (`SketchNode`), in the design spec's `layout` form (B74). Its
 * shape is `sketchNodeShapeProblems`, the spec's own rule; whether it fits a piece is the item's own check. */
export interface SketchFieldDescriptor extends FieldBase { readonly kind: 'sketch' }
/** A furniture set's legs and the pieces along them (`SetLeg[]`, furniture-set.ts), as a business writes an own set. Its
 * shape, and that each piece's item is one the business has, is `setLegsShapeProblems`; how it lays out is `layoutSet`'s. */
export interface SetLegsFieldDescriptor extends FieldBase { readonly kind: 'set-legs' }

/** Any field a row of a list may hold: every kind but a list (rows do not nest). */
export type RowFieldDescriptor = NumberFieldDescriptor | TextFieldDescriptor | CodeFieldDescriptor | ChoiceFieldDescriptor
  | ColourFieldDescriptor | AssetFieldDescriptor | SketchFieldDescriptor;
/**
 * A list of rows, each an object of its own fields (a material's stocks, B84). The admin draws one form per row from
 * `fields`; `checkField` checks every row field by field, refuses keys that are not fields, needs at least `minRows` rows
 * (default 1) and, where `unique` names a field, refuses a row that repeats another row's value of it.
 */
export interface ListFieldDescriptor extends FieldBase {
  readonly kind: 'list';
  readonly fields: readonly RowFieldDescriptor[];
  readonly minRows?: number | undefined;
  readonly unique?: string | undefined;
}

export type FieldDescriptor = RowFieldDescriptor | ListFieldDescriptor | SetLegsFieldDescriptor;

/** The collections a field names items of, which are resolved before the collection whose own items have it (and are the
 * ones its build may read): a choice's, a list's rows', a set's pieces'. */
export function fieldCollections(field: FieldDescriptor): readonly string[] {
  if (field.kind === 'list') return field.fields.flatMap(fieldCollections);
  if (field.kind === 'choice') return 'collection' in field.from ? [field.from.collection] : [];
  return field.kind === 'set-legs' ? SET_PIECE_COLLECTIONS : [];
}

/** Something wrong with a value, and where: a path such as `own[0].colour`. */
export interface FieldProblem { readonly path: string; readonly message: string }

/** Whether `id` is a known item of a collection (and, when a slot is named, one that slot accepts). */
export type CollectionLookup = (collection: string, id: string, slot?: string) => boolean;

export const CODE_PATTERN = /^[A-Za-z0-9._-]+$/;
const COLOUR_PATTERN = /^#[0-9a-fA-F]{6}$/;
const ASSET_PATTERN = /^asset:[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/;
const MAX_ASSET_LENGTH = 200;
// Control characters, and the ones that reverse or isolate text direction (a name must display as typed).
// eslint-disable-next-line no-control-regex
const HIDDEN_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

/** The problems with `value` for this field; none when it is good. `path` names the value in messages (default: the field's key). */
export function checkField(descriptor: FieldDescriptor, value: unknown, lookup: CollectionLookup, path: string = descriptor.key): FieldProblem[] {
  const problem = (message: string): FieldProblem[] => [{ path, message }];
  if (value === null && 'nullable' in descriptor && descriptor.nullable) return [];
  if (value === undefined || value === null) {
    return descriptor.optional ? [] : problem('is required');
  }
  switch (descriptor.kind) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return problem('must be a number');
      if (value < descriptor.min || value > descriptor.max) return problem(`must be between ${descriptor.min} and ${descriptor.max}`);
      // On the step's grid from the minimum, with room for the rounding of 0.1 cm steps.
      return !onStep(value, descriptor.min, descriptor.step)
        ? problem(`must be a multiple of ${descriptor.step} from ${descriptor.min}`) : [];
    case 'text':
      if (typeof value !== 'string') return problem('must be text');
      if (value.trim() === '') return problem('must not be empty');
      if (value.length > descriptor.maxLength) return problem(`must be at most ${descriptor.maxLength} characters`);
      if (/[<>]/.test(value)) return problem('must be plain text: no < or >');
      return HIDDEN_CHARACTERS.test(value) ? problem('must not contain control or text-direction characters') : [];
    case 'code':
      if (typeof value !== 'string' || value === '') return problem('must be a code of letters, digits, . _ and -');
      if (value.length > descriptor.maxLength) return problem(`must be at most ${descriptor.maxLength} characters`);
      return CODE_PATTERN.test(value) ? [] : problem('may only contain letters, digits, . _ and -');
    case 'colour':
      return typeof value === 'string' && COLOUR_PATTERN.test(value) ? [] : problem('must be a colour like #1a2b3c');
    case 'asset':
      if (typeof value !== 'string' || !value.startsWith('asset:')) return problem('must be an asset: reference, never a URL');
      if (value.length > MAX_ASSET_LENGTH) return problem(`must be at most ${MAX_ASSET_LENGTH} characters`);
      return ASSET_PATTERN.test(value) && !value.includes('..') ? [] : problem('must be asset: and a relative path of a-z, 0-9, / _ . -');
    case 'sketch':
      return sketchNodeShapeProblems(value, path);
    case 'set-legs':
      return setLegsShapeProblems(value, path, lookup);
    case 'list':
      return checkRows(descriptor, value, lookup, path);
    case 'choice': {
      const from = descriptor.from;
      const checkOne = (item: unknown): string | undefined => {
        if (typeof item !== 'string') return 'must be one of the choices';
        if ('options' in from) return from.options.some(option => option.value === item) ? undefined : `must be one of: ${from.options.map(o => o.value).join(', ')}`;
        return lookup(from.collection, item, from.slot) ? undefined : `is not ${from.slot ? `an accepted ${from.slot} item` : 'an item'} of ${from.collection}`;
      };
      if (descriptor.multiple) {
        if (!Array.isArray(value)) return problem('must be a list of choices');
        if (value.length === 0) return problem('must select at least one choice');
        const problems: FieldProblem[] = [];
        const seen = new Set<string>();
        value.forEach((item, index) => {
          const message = checkOne(item);
          if (message) { problems.push({ path: `${path}[${index}]`, message }); return; }
          if (seen.has(item as string)) problems.push({ path: `${path}[${index}]`, message: `duplicate choice "${item as string}"` });
          else seen.add(item as string);
        });
        return problems;
      }
      const message = checkOne(value);
      return message ? problem(message) : [];
    }
  }
}

/**
 * The problems with an item's values (an own item, or a list's row): every field checked by `checkField`, and a field
 * whose `when` does not hold refused if it has a value and not required. Keys that are not fields are the caller's.
 */
export function checkFieldValues(fields: readonly FieldDescriptor[], record: Readonly<Record<string, unknown>>, lookup: CollectionLookup, at: string): FieldProblem[] {
  return fields.flatMap(field => {
    const path = `${at}.${field.key}`, when = field.when, other = record[when?.key ?? ''];
    // On a multiple choice, the condition holds when any chosen value is one of `values`.
    const holds = !when || (Array.isArray(other) ? other.some(value => when.values.includes(value as string)) : when.values.includes(other as string));
    if (holds) return checkField(field, record[field.key], lookup, path);
    if (record[field.key] === undefined) return [];
    const chosen = Array.isArray(other) ? other.join(' or ') : String(other);
    return [{ path, message: `is not a field of ${/^[aeiou]/i.test(chosen) ? 'an' : 'a'} ${chosen} ${when.key}` }];
  });
}

/** A list field's rows: at least `minRows`, each an object of the row's fields only, `unique` never repeated. */
function checkRows(descriptor: ListFieldDescriptor, value: unknown, lookup: CollectionLookup, path: string): FieldProblem[] {
  const minRows = descriptor.minRows ?? 1;
  if (!Array.isArray(value)) return [{ path, message: 'must be a list of rows' }];
  if (value.length < minRows) return [{ path, message: `needs at least ${minRows} ${minRows === 1 ? 'row' : 'rows'}` }];
  const keys = new Set(descriptor.fields.map(field => field.key));
  const unique = descriptor.fields.find(field => field.key === descriptor.unique);
  const seen = new Map<unknown, number>();
  return value.flatMap((row: unknown, index): FieldProblem[] => {
    const at = `${path}[${index}]`;
    if (row === null || typeof row !== 'object' || Array.isArray(row)) return [{ path: at, message: 'must be an object of values' }];
    const record = row as Readonly<Record<string, unknown>>;
    const problems: FieldProblem[] = Object.keys(record).filter(key => !keys.has(key))
      .map(key => ({ path: `${at}.${key}`, message: 'is not a field of this row' }));
    problems.push(...checkFieldValues(descriptor.fields, record, lookup, at));
    if (unique && problems.length === 0 && record[unique.key] !== undefined) {
      const earlier = seen.get(record[unique.key]);
      if (earlier === undefined) seen.set(record[unique.key], index);
      else problems.push({ path: `${at}.${unique.key}`, message: `repeats ${String(record[unique.key])} from ${path}[${earlier}]: each ${unique.label.toLowerCase()} appears once` });
    }
    return problems;
  });
}
