import type { Parameter, ParameterRange } from '../construction/parameter-registry';
import { businessParameters, checkParameterChoice, type ParameterChoice } from './business-profile';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from './profile-shape';
import type { ProfileSectionContext } from './profile-sections';

export type ParameterChoices = Readonly<Record<string, ParameterChoice>>;

export interface ResolvedParameter<Key extends string = string> {
  readonly key: Key;
  readonly parameter: Parameter<Key>;
  readonly range: ParameterRange;
  defaultFor(kind: string): number | undefined;
}

export interface ResolvedParameters<Keys extends string = string> {
  get<const Key extends Keys>(key: Key): ResolvedParameter<Key>;
}

export function checkParameters(choices: ParameterChoices, { registries }: ProfileSectionContext) {
  if (!isProfileRecord(choices)) return [objectProblem()];
  const parameters = businessParameters(registries.parameters);
  return Object.entries(choices).flatMap(([key, choice]) => {
    const parameter = parameters.find(parameter => parameter.key === key);
    if (!parameter) return [{ path: key, message: 'unknown key' }];
    if (!isProfileRecord(choice)) return [objectProblem(key)];
    const problems = unexpectedKeys(choice, ['min', 'max', 'defaults']);
    const { defaults } = choice;
    if (defaults !== undefined && !isProfileRecord(defaults)) problems.push(objectProblem('defaults'));
    else problems.push(...checkParameterChoice(parameter, choice, registries.kinds));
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
      defaultFor: (kind: string) => Object.hasOwn(defaults, kind) ? defaults[kind] : undefined,
    });
    return [key, value] as const;
  }));
  return Object.freeze({
    get<Key extends string>(key: Key): ResolvedParameter<Key> {
      const value = resolved.get(key);
      if (!value) throw new Error(`Unknown parameter ${key}`);
      return value as ResolvedParameter<Key>;
    },
  });
}
