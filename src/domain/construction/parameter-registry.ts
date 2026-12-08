import type { HardwareEntry, MountTarget } from '../hardware/hardware-types';
import { rangeForParameter } from './parameter-limits';
import { checkFormerKeys } from './former-keys';
import type { EditorDesign } from '../wardrobe/editor-design';

/**
 * The parameter registry: every construction dimension a woodwork business could set differently, declared once.
 * The saved design, the editor field, the codec and (from later tasks) the business profile, the admin and
 * certification all follow from the declaration. This file holds the types and the lookups; the entries live next to
 * what they describe (`kitchen/kitchen-parameters.ts`, `make/board-parameters.ts`) and are gathered in `parameters.ts`.
 * See docs/adding-a-parameter.md.
 */

/** The unit a value is SAVED in. Kitchen settings are centimetres, board stock whole millimetres. */
export type ParameterUnit = 'cm' | 'mm';
/** Where a value may be set: a business's default, one piece, one part (a shelf or divider). */
export type ParameterLevel = 'business' | 'piece' | 'part';
export interface ParameterRange { readonly min: number; readonly max: number }
export interface PlatformRange extends ParameterRange { readonly step: number }
/** What a parameter reads: a piece's design. */
export type ParameterDesign = EditorDesign;

export interface ParameterDefinition<Key extends string = string> {
  readonly key: Key;
  readonly formerKeys?: readonly string[];
  readonly unit: ParameterUnit;
  /** What the saved format and the domain accept. A business may only choose inside it. */
  readonly platform: PlatformRange;
  readonly levels: readonly ParameterLevel[];
  /** Hardware fixing into these board roles can narrow the range. */
  readonly boards?: readonly MountTarget[];
  /** The value the design saved, read where it is saved today; undefined when it saved none. */
  readonly saved: (design: ParameterDesign) => number | undefined;
  /** The value when nothing is saved: today's own function, never a retyped number. */
  readonly fallback: (design: ParameterDesign) => number;
  /** Apply the piece-level edit without mutating its input. Null means the piece cannot take it. */
  readonly assign?: (design: ParameterDesign, value: number) => ParameterDesign | null;
  /** Narrows the platform range for one piece (a grille no wider than the unit, the heights a unit is made in). */
  readonly range?: (design: ParameterDesign, platform: ParameterRange) => ParameterRange;
  /** Whether the setting exists for this piece. Ask the unit, the module or a trait, never a list of kinds. */
  readonly appliesTo: (design: ParameterDesign) => boolean;
  readonly group: 'kitchen' | 'boards';
  /** The editor field's label, word for word. */
  readonly label: string;
  /** False for a saved setting that has no editor field. */
  readonly field?: boolean;
  readonly help?: string;
  /** The saved format raises an older value below the platform minimum to it ('raise'), or refuses the file ('reject', the default). */
  readonly belowMin?: 'reject' | 'raise';
  /** A saved 0 means "not set" and stays 0 when the format raises values below the minimum. */
  readonly zeroMeansUnset?: boolean;
}

export type Parameter<Key extends string = string> = Readonly<Omit<ParameterDefinition<Key>, 'field' | 'belowMin'>>
  & { readonly field: boolean; readonly belowMin: 'reject' | 'raise' };

export function defineParameter<const Key extends string>(definition: ParameterDefinition<Key>): Parameter<Key> {
  const { min, max, step } = definition.platform;
  if (!(min < max) || !(step > 0)) throw new Error(`Parameter ${definition.key}: its platform range must run from a lower to a higher value`);
  if (definition.levels.includes('business') && !definition.assign) {
    throw new Error(`Parameter ${definition.key}: the business level requires assign`);
  }
  const { assign, boards } = definition;
  const checkedAssign = assign && boards?.length ? (design: ParameterDesign, value: number) => {
    const { min, max } = rangeForParameter(definition, design);
    return value >= min && value <= max ? assign(design, value) : null;
  } : assign;
  return Object.freeze({ ...definition, ...(checkedAssign ? { assign: checkedAssign } : {}), field: definition.field ?? true, belowMin: definition.belowMin ?? 'reject' });
}

export const toMillimetres = (value: number, unit: ParameterUnit) => unit === 'mm' ? value : Math.round(value * 100) / 10;
export const fromMillimetres = (mm: number, unit: ParameterUnit) => unit === 'mm' ? mm : Math.round(mm * 10) / 100;

/** Lookups over a list of entries. `parameters.ts` binds the platform's list; a test binds its own. */
export function parameterRegistry<const List extends readonly Parameter[]>(
  list: List, hardwareFor?: (design: ParameterDesign) => readonly HardwareEntry[],
) {
  const keys = list.map(p => p.key);
  if (new Set(keys).size !== keys.length) throw new Error('Two parameters share a key');
  checkFormerKeys('Parameters', list);
  type Key = List[number]['key'];
  const parameter = (key: Key): Parameter<Key> => {
    const found = list.find(p => p.key === key);
    if (!found) throw new Error('Unknown parameter ' + key);
    return found as Parameter<Key>;
  };
  /** The value of a setting on this piece: what it saved, else today's fallback. */
  const param = (design: ParameterDesign, key: Key): number => {
    const entry = parameter(key);
    return entry.saved(design) ?? entry.fallback(design);
  };
  /** The range this piece's field offers, after the entry rule and hardware limits. */
  const parameterRange = (design: ParameterDesign, key: Key) => rangeForParameter(parameter(key), design, hardwareFor);
  const applies = (design: ParameterDesign, key: Key) => parameter(key).appliesTo(design);
  return { PARAMETERS: list, parameter, param, parameterRange, applies };
}
