import { parameterHardwareLimits, rangeForParameter, thicknessLimitText } from '../../furniture/domain/construction/parameter-limits';
import type { ParameterLimit } from '../../catalogue/domain/construction/parameter-limit';
import type { Parameter, ParameterDesign } from '../../furniture/domain/construction/parameter-registry';
import { businessParameters, checkParameterChoice, type ParameterChoice, type ParameterDefault } from './business-profile';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from './profile-shape';
import type { ProfileSectionContext } from './profile-sections';
import { newDesignOf } from '../../furniture/domain/catalog/new-designs';

import type { KnownItems } from '../../catalogue/domain/known-items';
import { resolvingContext } from '../../catalogue/domain/resolving-context';
export type ParameterChoices = Readonly<Record<string, ParameterChoice>>;

export interface ResolvedParameter<Key extends string = string> {
  readonly key: Key;
  readonly parameter: Parameter<Key>;
  /** The business's choice within the platform, before a piece is chosen: a range or a list (B69). */
  readonly limit: ParameterLimit;
  /** On this piece: the business's choice within `rangeForParameter` (the entry's rule, the methods, the hardware). */
  limitFor(design: ParameterDesign, known: KnownItems): ParameterLimit;
  /** What this piece can be built with (`rangeForParameter`, with the catalog's method registry). */
  pieceRange(design: ParameterDesign, known: KnownItems): ReturnType<typeof rangeForParameter>;
  /** The number a new piece of `kind` is stamped with; undefined for `"unsaved"` (the piece follows its own rule) and where
   * the parameter does not apply. */
  defaultFor(kind: string): number | undefined;
  /** The default as the profile states it: a number, `"unsaved"`, or undefined where it states none. */
  stated(kind: string): ParameterDefault | undefined;
}

export interface ResolvedParameters<Keys extends string = string> {
  get<const Key extends Keys>(key: Key): ResolvedParameter<Key>;
  /** Every parameter of the registry the catalog was resolved with, in registry order (the order the stamp applies them). */
  readonly list: readonly ResolvedParameter<Keys>[];
}

/** A parameter that may not exceed another (`atMost`, a lowest height under its highest): its defaults for the same kind
 * of furniture and its limit's minimum may not lie above the partner's maximum. A list's first value is its minimum and
 * its last its maximum (B69). */
export function checkParameterPairs(choices: ParameterChoices, parameters: readonly Parameter[]) {
  // Only the pairs whose lower member the choices hold, in registry order: the codec checks one entry at a time.
  const lower = pairsOf(parameters);
  const held = Object.keys(choices).length < lower.length ? lower.filter(({ key }) => Object.hasOwn(choices, key)) : lower;
  return held.flatMap(({ key, atMost }) => {
    const choice = atMost && Object.hasOwn(choices, key) ? choices[key] : undefined;
    const partner = atMost && Object.hasOwn(choices, atMost) ? choices[atMost] : undefined;
    if (!atMost || !isProfileRecord(choice) || !isProfileRecord(partner)) return [];
    const above = (low: unknown, high: unknown) => typeof low === 'number' && typeof high === 'number' && low > high;
    const defaults = isProfileRecord(choice.defaults) ? choice.defaults : {};
    const partnerDefaults = isProfileRecord(partner.defaults) ? partner.defaults : {};
    return [
      ...Object.keys(defaults).filter(kind => above(defaults[kind], partnerDefaults[kind])).map(kind => ({
        path: `${key}.defaults.${kind}`,
        message: `${defaults[kind]} is above ${atMost}'s default ${partnerDefaults[kind]}: ${key} may not exceed ${atMost}`,
      })),
      ...above(lowest(choice), highest(partner)) ? [{
        path: `${key}.${Array.isArray(choice.values) ? 'values[0]' : 'min'}`,
        message: `${lowest(choice)} is above ${atMost}'s maximum ${highest(partner)}: ${key} may not exceed ${atMost}`,
      }] : [],
    ];
  });
}

const pairLists = new WeakMap<readonly Parameter[], readonly Parameter[]>();
/** The parameters that may not exceed another, in registry order. */
function pairsOf(parameters: readonly Parameter[]): readonly Parameter[] {
  let found = pairLists.get(parameters);
  if (!found) pairLists.set(parameters, found = parameters.filter(parameter => parameter.atMost));
  return found;
}

/** A choice's lowest and highest allowed value as written: a range's ends, or a list's first and last value. */
const lowest = (choice: Record<string, unknown>) => Array.isArray(choice.values) ? choice.values[0] : choice.min;
const highest = (choice: Record<string, unknown>) => Array.isArray(choice.values) ? choice.values.at(-1) : choice.max;

export function checkParameters(choices: ParameterChoices, { registries, studioCtx }: ProfileSectionContext) {
  if (!isProfileRecord(choices)) return [objectProblem()];
  const parameters = businessParameters(registries.parameters);
  return [...checkEach(choices, parameters, registries, studioCtx), ...checkParameterPairs(choices, parameters)];
}

function checkEach(choices: ParameterChoices, parameters: readonly Parameter[], registries: ProfileSectionContext['registries'], known: KnownItems) {
  return Object.entries(choices).flatMap(([key, choice]) => {
    const parameter = parameters.find(parameter => parameter.key === key);
    if (!parameter) return [{ path: key, message: 'unknown key' }];
    if (!isProfileRecord(choice)) return [objectProblem(key)];
    const problems = unexpectedKeys(choice, ['min', 'max', 'values', 'defaults']);
    const { defaults } = choice;
    if (defaults !== undefined && !isProfileRecord(defaults)) problems.push(objectProblem('defaults'));
    else {
      problems.push(...checkParameterChoice(parameter, choice, known, registries.kinds, registries.methods));
      if (!problems.length && parameter.boards?.length) {
        for (const [kind, value] of Object.entries(defaults ?? {})) {
          if (typeof value !== 'number') continue;
          const design = newDesignOf(registries.kinds.find(module => module.key === kind)!, known);
          const range = rangeForParameter(resolvingContext(known), parameter, design);
          if (value >= range.min && value <= range.max) continue;
          const { lower, upper } = parameterHardwareLimits(resolvingContext(known), parameter, design);
          const limiting = [value < range.min && range.limitedBy?.min ? lower : undefined,
            value > range.max && range.limitedBy?.max ? upper : undefined];
          const detail = [...new Set(limiting)].flatMap(limit => limit
            ? [`${limit.key} (${thicknessLimitText(limit)})`] : []).join(' and ');
          problems.push({ path: `defaults.${kind}`, message: `${value} ${parameter.unit} cannot be built `
            + (detail ? `with ${detail}` : `within the piece's range (${range.min}–${range.max} ${parameter.unit})`) });
        }
      }
    }
    return prefixProblems(key, problems);
  });
}

/** A business's limit on one piece: inside the piece's own range (its entry's rule and hardware). A range is cut to it,
 * naming the hardware at an end the piece set; a list keeps the values inside it, naming the hardware at an end that
 * removed one. */
function narrowLimit(limit: ParameterLimit, piece: ReturnType<typeof rangeForParameter>): ParameterLimit {
  const named = (min: string | undefined, max: string | undefined) =>
    min || max ? { limitedBy: { ...(min ? { min } : {}), ...(max ? { max } : {}) } } : {};
  if (limit.kind === 'range') {
    return {
      kind: 'range', min: Math.max(limit.min, piece.min), max: Math.min(limit.max, piece.max), step: limit.step,
      ...named(piece.min >= limit.min ? piece.limitedBy?.min : undefined, piece.max <= limit.max ? piece.limitedBy?.max : undefined),
    };
  }
  const below = limit.values.some(value => value < piece.min - 1e-9), above = limit.values.some(value => value > piece.max + 1e-9);
  return {
    kind: 'list', values: limit.values.filter(value => value >= piece.min - 1e-9 && value <= piece.max + 1e-9),
    ...named(below ? piece.limitedBy?.min : undefined, above ? piece.limitedBy?.max : undefined),
  };
}

export function resolveParameters(choices: ParameterChoices | undefined, { registries }: ProfileSectionContext): ResolvedParameters {
  const resolved = new Map(registries.parameters.map(parameter => {
    const { key, platform } = parameter;
    const choice = choices && Object.hasOwn(choices, key) ? choices[key] : undefined;
    // A business parameter's limit is the profile's (B91: profile-completeness.ts refuses one left out); a piece-only one,
    // which no business sets, has the platform range, the outer limit of what can be built.
    const business = parameter.levels.includes('business');
    if (business && (!choice || (!choice.values && (choice.min === undefined || choice.max === undefined)))) {
      throw new Error(`parameters.${key}: its limit is not stated`);
    }
    const limit: ParameterLimit = Object.freeze(!business ? { kind: 'range' as const, min: platform.min, max: platform.max, step: platform.step }
      : choice!.values ? { kind: 'list' as const, values: Object.freeze([...choice!.values]) }
      : { kind: 'range' as const, min: choice!.min!, max: choice!.max!, step: platform.step });
    const defaults = Object.freeze({ ...choice?.defaults });
    const pieceRange = (design: ParameterDesign, known: KnownItems) => rangeForParameter(resolvingContext(known), parameter, design, undefined, registries.methods);
    const value: ResolvedParameter = Object.freeze({
      key, parameter, limit, pieceRange,
      limitFor: (design: ParameterDesign, known: KnownItems) => narrowLimit(limit, pieceRange(design, known)),
      defaultFor: (kind: string) => Object.hasOwn(defaults, kind) && typeof defaults[kind] === 'number' ? defaults[kind] : undefined,
      stated: (kind: string) => Object.hasOwn(defaults, kind) ? defaults[kind] : undefined,
    });
    return [key, value] as const;
  }));
  return Object.freeze({
    list: Object.freeze([...resolved.values()]),
    get<Key extends string>(key: Key): ResolvedParameter<Key> {
      const value = resolved.get(key);
      if (!value) throw new Error(`Unknown parameter ${key}`);
      return value as ResolvedParameter<Key>;
    },
  });
}
