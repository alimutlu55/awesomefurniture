import { rangeForParameter, type LimitedParameterRange } from './parameter-limits';
import type { Parameter, ParameterDesign, ParameterMeasure, ParameterUnit } from './parameter-registry';
import { onStep } from './step-grid';
import { sketchNodeShapeProblems } from '../sketch/sketch-shape';

/** Units a number field can carry: parameter lengths (`cm` | `mm`) plus hardware datasheet units (`deg` | `kg`). */
export type FieldUnit = ParameterUnit | 'deg' | 'kg';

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
}

/** The number field for a parameter: its platform range, or the range this piece offers when a design and the entry's
 * narrowing are given. */
export function numberField(parameter: Parameter, range?: LimitedParameterRange): NumberFieldDescriptor {
  const { min, max } = range ?? parameter.platform;
  const { key, label, unit, help, measure } = parameter;
  return { kind: 'number', key, label, unit, min, max, step: parameter.platform.step, help, measure, ...(range?.limitedBy ? { limitedBy: range.limitedBy } : {}) };
}

export const pieceNumberField = (parameter: Parameter, design: ParameterDesign): NumberFieldDescriptor =>
  numberField(parameter, rangeForParameter(parameter, design));

/**
 * The other kinds of field a business enters: text, a code, a choice, a colour, a picture, a layout. Each is checked by
 * `checkField`, the only place these rules live. The domain imports no packages, so the profile codec (zod, in
 * infrastructure) calls `checkField` and never restates a rule. See docs/adding-a-collection.md.
 */
interface FieldBase {
  readonly key: string;
  readonly label: string;
  readonly help?: string | undefined;
  /** A missing value is fine (a texture a material may do without). Default: the field is required. */
  readonly optional?: boolean | undefined;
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

export type FieldDescriptor = NumberFieldDescriptor | TextFieldDescriptor | CodeFieldDescriptor | ChoiceFieldDescriptor
  | ColourFieldDescriptor | AssetFieldDescriptor | SketchFieldDescriptor;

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
