import { parameterHardwareLimits, rangeForParameter, thicknessLimitText, type LimitedParameterRange } from '../construction/parameter-limits';
import type { Parameter, ParameterDesign, ParameterRange } from '../construction/parameter-registry';
import { businessParameters, checkParameterChoice, type ParameterChoice } from './business-profile';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from './profile-shape';
import type { ProfileSectionContext } from './profile-sections';

export type ParameterChoices = Readonly<Record<string, ParameterChoice>>;

export interface ResolvedParameter<Key extends string = string> {
  readonly key: Key;
  readonly parameter: Parameter<Key>;
  /** The business choice within platform bounds, before a piece is selected. */
  readonly range: ParameterRange;
  rangeFor(design: ParameterDesign): LimitedParameterRange;
  defaultFor(kind: string): number | undefined;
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
  return parameters.flatMap(({ key, atMost }) => {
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

/** A choice's lowest and highest allowed value as written: a range's ends, or a list's first and last value. */
const lowest = (choice: Record<string, unknown>) => Array.isArray(choice.values) ? choice.values[0] : choice.min;
const highest = (choice: Record<string, unknown>) => Array.isArray(choice.values) ? choice.values.at(-1) : choice.max;

export function checkParameters(choices: ParameterChoices, { registries }: ProfileSectionContext) {
  if (!isProfileRecord(choices)) return [objectProblem()];
  const parameters = businessParameters(registries.parameters);
  return [...checkEach(choices, parameters, registries), ...checkParameterPairs(choices, parameters)];
}

function checkEach(choices: ParameterChoices, parameters: readonly Parameter[], registries: ProfileSectionContext['registries']) {
  return Object.entries(choices).flatMap(([key, choice]) => {
    const parameter = parameters.find(parameter => parameter.key === key);
    if (!parameter) return [{ path: key, message: 'unknown key' }];
    if (!isProfileRecord(choice)) return [objectProblem(key)];
    const problems = unexpectedKeys(choice, ['min', 'max', 'values', 'defaults']);
    const { defaults } = choice;
    if (defaults !== undefined && !isProfileRecord(defaults)) problems.push(objectProblem('defaults'));
    else {
      problems.push(...checkParameterChoice(parameter, choice, registries.kinds));
      if (!problems.length && parameter.boards?.length) {
        for (const [kind, value] of Object.entries(defaults ?? {})) {
          if (typeof value !== 'number') continue;
          const design = registries.kinds.find(module => module.key === kind)!.newDesign();
          const range = rangeForParameter(parameter, design);
          if (value >= range.min && value <= range.max) continue;
          const { lower, upper } = parameterHardwareLimits(parameter, design);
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

export function resolveParameters(choices: ParameterChoices | undefined, { registries }: ProfileSectionContext): ResolvedParameters {
  const resolved = new Map(registries.parameters.map(parameter => {
    const { key, platform } = parameter;
    const choice = choices && Object.hasOwn(choices, key) ? choices[key] : undefined;
    const range = Object.freeze({ min: choice?.min ?? platform.min, max: choice?.max ?? platform.max });
    const defaults = Object.freeze({ ...choice?.defaults });
    const value: ResolvedParameter = Object.freeze({
      key, parameter, range,
      rangeFor: (design: ParameterDesign) => {
        const piece = rangeForParameter(parameter, design);
        const min = piece.min >= range.min ? piece.limitedBy?.min : undefined;
        const max = piece.max <= range.max ? piece.limitedBy?.max : undefined;
        return {
          min: Math.max(range.min, piece.min), max: Math.min(range.max, piece.max),
          ...(min || max ? { limitedBy: { ...(min ? { min } : {}), ...(max ? { max } : {}) } } : {}),
        };
      },
      defaultFor: (kind: string) => Object.hasOwn(defaults, kind) ? defaults[kind] : undefined,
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
