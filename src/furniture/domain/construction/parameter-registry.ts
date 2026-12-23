import type { Parameter, ParameterAssignContext, ParameterDefinition, ParameterDesign, ParameterMeasure } from '../../../catalogue/domain/construction/parameter-types';
export { toMillimetres, fromMillimetres, type ParameterUnit } from '../../../basics/domain/construction/parameter-units';
import type { HardwareEntry } from '../../../catalogue/domain/hardware/hardware-types';
import type { HardwareThicknessRecord } from '../hardware/piece-hardware';
import { rangeForParameter } from './parameter-limits';
import { checkFormerKeys } from '../../../catalogue/domain/construction/former-keys';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
export type {
  Parameter, ParameterAssignContext, ParameterAssignRejectReason, ParameterDefinition, ParameterDesign,
  ParameterLevel, ParameterMeasure, ParameterRange, PlatformRange,
} from '../../../catalogue/domain/construction/parameter-types';

/**
 * The parameter registry: every construction dimension a woodwork business could set differently, declared once.
 * The saved design, the editor field, the codec and (from later tasks) the business profile, the admin and
 * certification all follow from the declaration. This file holds the types and the lookups; the entries live next to
 * what they describe (`kitchen/kitchen-parameters.ts`, `make/board-parameters.ts`) and are gathered in `parameters.ts`.
 */

export function defineParameter<const Key extends string>(definition: ParameterDefinition<Key>): Parameter<Key> {
  const { min, max, step } = definition.platform;
  if (!definition.label.trim()) throw new Error(`Parameter ${definition.key}: it needs a label`);
  if (!definition.help.trim()) throw new Error(`Parameter ${definition.key}: it needs help, one plain sentence`);
  if (!(min < max) || !(step > 0)) throw new Error(`Parameter ${definition.key}: its platform range must run from a lower to a higher value`);
  if (definition.readAtCreation) checkReadAtCreation(definition);
  else if (definition.levels.includes('business') && !definition.assign) {
    throw new Error(`Parameter ${definition.key}: the business level requires assign or readAtCreation`);
  }
  const { assign, boards } = definition;
  // Where hardware fixes into its boards, a value outside the range that hardware allows is refused before it is assigned.
  const checked = assign && boards?.length ? { assign: (design: ParameterDesign, value: number, studioCtx: StudioContext, context?: ParameterAssignContext) => {
    const { min, max } = rangeForParameter(studioCtx, definition, design);
    if (value < min || value > max) {
      context?.onReject?.('outside-range', `${definition.key} ${value} ${definition.unit} is outside ${min}–${max} ${definition.unit}`);
      return null;
    }
    return assign(design, value, studioCtx, context);
  } } : {};
  return Object.freeze({ ...definition, ...checked, field: definition.field ?? true, measure: measureOf(definition), belowMin: definition.belowMin ?? 'reject' });
}

/** A board stock thickness saved in whole millimetres is shown in whole millimetres in every unit; everything else is a
 * length in the studio's unit. */
const measureOf = (definition: ParameterDefinition): ParameterMeasure =>
  definition.measure ?? (definition.stock && definition.unit === 'mm' ? 'stock' : 'length');

/** A value read at creation is a business's only: no other level, nothing to assign, no editor field. */
function checkReadAtCreation(definition: ParameterDefinition) {
  const { key, levels, assign, field } = definition;
  if (levels.length !== 1 || levels[0] !== 'business') throw new Error(`Parameter ${key}: a value read at creation has only the business level`);
  if (assign) throw new Error(`Parameter ${key}: a value read at creation is never assigned`);
  if (field !== false) throw new Error(`Parameter ${key}: a value read at creation has no editor field (field: false)`);
}

/** A registry name inside a sentence of help: "Base cabinet" → "base cabinet"; "TV unit" keeps its capitals. */
export const nameInSentence = (name: string) => /^[A-Z][a-z]/.test(name) ? name[0]!.toLowerCase() + name.slice(1) : name;

/** Lookups over a list of entries. `parameters.ts` binds the platform's list; a test binds its own. */
export function parameterRegistry<const List extends readonly Parameter[]>(
  list: List, hardwareFor?: (studioCtx: StudioContext, design: ParameterDesign) => readonly (HardwareThicknessRecord | HardwareEntry)[],
) {
  const keys = list.map(p => p.key);
  if (new Set(keys).size !== keys.length) throw new Error('Two parameters share a key');
  checkFormerKeys('Parameters', list);
  // A merged key stays reserved, as a former key does.
  checkFormerKeys('Parameter merges', list.map(p => ({ key: p.key, formerKeys: [...p.formerKeys ?? [], ...p.merges?.keys ?? []] })));
  type Key = List[number]['key'];
  const parameter = (key: Key): Parameter<Key> => {
    const found = list.find(p => p.key === key);
    if (!found) throw new Error('Unknown parameter ' + key);
    return found as Parameter<Key>;
  };
  /** The value of a setting on this piece: what it saved, else today's fallback. */
  const param = (studioCtx: StudioContext, design: ParameterDesign, key: Key): number => {
    const entry = parameter(key);
    return entry.saved(design, studioCtx) ?? entry.fallback(design, studioCtx);
  };
  /** The range this piece's field offers, after the entry rule and hardware limits. */
  const parameterRange = (studioCtx: StudioContext, design: ParameterDesign, key: Key) => rangeForParameter(studioCtx, parameter(key), design, hardwareFor);
  const applies = (studioCtx: StudioContext, design: ParameterDesign, key: Key) => parameter(key).appliesTo(design, studioCtx);
  return { PARAMETERS: list, parameter, param, parameterRange, applies };
}
