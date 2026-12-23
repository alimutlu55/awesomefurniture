import type { FieldProblem } from '../../../catalogue/domain/construction/field-descriptors';
import type { ProfileSectionContext, SectionResult } from '../profile-sections';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from '../profile-shape';
import { FEATURES, type Feature } from './feature-registry';

export interface FeatureChoice {
  readonly clients?: boolean | undefined;
  readonly staff?: boolean | undefined;
}

export type FeatureChoices = Readonly<Record<string, FeatureChoice>>;

export interface ResolvedFeature<Key extends string = string> {
  readonly key: Key;
  readonly feature: Feature<Key>;
  readonly agreed: boolean;
  readonly clients: boolean;
  readonly staff: boolean;
}

export interface ResolvedFeatures<Keys extends string = string> {
  readonly agreement: ReadonlySet<Keys>;
  get<const Key extends Keys>(key: Key): ResolvedFeature<Key>;
}

const AUDIENCES = ['clients', 'staff'] as const;

/**
 * Checks a pilot record's agreement against the feature registry: rejects features (directly or through `requires`)
 * that need per-business credits (`credits`, so also `drawings` and `ai-images`, until B61), and features only the
 * operator grants, which the pilot directory cannot agree (until B61). Since B38 `sharing`, `account` and `analytics`
 * may be agreed.
 */
export function checkPilotAgreement(
  agreement: readonly string[],
  features: readonly Feature[] = FEATURES,
): readonly FieldProblem[] {
  const byKey = new Map(features.map(entry => [entry.key, entry]));
  const needsBusinessId = (entry: Feature, seen = new Set<string>()): Feature | null => {
    if (entry.requiresBusinessId) return entry;
    if (seen.has(entry.key)) return null;
    seen.add(entry.key);
    for (const reqKey of entry.requires) {
      const req = byKey.get(reqKey);
      const blocker = req && needsBusinessId(req, seen);
      if (blocker) return blocker;
    }
    return null;
  };
  const problems: FieldProblem[] = [];
  for (const key of agreement) {
    const entry = byKey.get(key);
    if (!entry) continue;
    if (entry.operatorGrant) {
      problems.push({ path: 'agreement', message: `${entry.label} is granted by the operator only and cannot be agreed in the pilot directory (B61)` });
      continue;
    }
    const blocker = needsBusinessId(entry);
    if (blocker) {
      const detail = blocker.key === entry.key
        ? `${entry.label} requires per-business credits (B61) and cannot be agreed yet`
        : `${entry.label} requires ${blocker.label}, which requires per-business credits (B61) and cannot be agreed yet`;
      problems.push({ path: 'agreement', message: detail });
    }
  }
  return problems;
}

export function checkFeatures(choices: FeatureChoices, { registries }: ProfileSectionContext): readonly FieldProblem[] {
  if (!isProfileRecord(choices)) return [objectProblem()];
  const byKey = new Map(registries.features.map(entry => [entry.key, entry]));
  const problems: FieldProblem[] = [];

  for (const [key, choice] of Object.entries(choices)) {
    const entry = byKey.get(key);
    if (!entry) {
      problems.push({ path: key, message: 'unknown key' });
      continue;
    }
    if (!isProfileRecord(choice)) {
      problems.push(objectProblem(key));
      continue;
    }
    const entryProblems = unexpectedKeys(choice, AUDIENCES);
    for (const audience of AUDIENCES) {
      const value = choice[audience];
      if (value !== undefined && typeof value !== 'boolean') {
        entryProblems.push({ path: audience, message: 'must be a boolean' });
      }
    }
    problems.push(...prefixProblems(key, entryProblems));
  }

  if (problems.length) return problems;

  // A choice left out is a gap of its own (profile-completeness.ts), never the registry's defaultFor (B91): only a stated
  // false keeps what requires it off here.
  const chosen = (entry: Feature, audience: typeof AUDIENCES[number]): boolean => {
    const choice = Object.hasOwn(choices, entry.key) ? choices[entry.key] : undefined;
    return choice?.[audience] !== false;
  };

  for (const [key, choice] of Object.entries(choices)) {
    const entry = byKey.get(key);
    if (!entry || !isProfileRecord(choice)) continue;
    for (const audience of AUDIENCES) {
      if (choice[audience] !== true) continue;
      for (const reqKey of entry.requires) {
        const req = byKey.get(reqKey);
        if (req && !chosen(req, audience)) {
          problems.push({ path: `${key}.${audience}`, message: `${key} needs ${reqKey}` });
        }
      }
    }
  }

  return problems;
}

export function resolveFeatures(
  choices: FeatureChoices | undefined,
  { registries, agreement }: ProfileSectionContext,
): SectionResult<ResolvedFeatures> {
  if (agreement !== undefined) {
    const byKey = new Map(registries.features.map(entry => [entry.key, entry]));
    const problems: FieldProblem[] = [];
    for (const key of agreement) {
      const entry = byKey.get(key);
      if (!entry) problems.push({ path: 'agreement', message: `unknown feature "${key}"` });
    }
    if (problems.length > 0) return { ok: false, problems };
  }

  const agreedKeys = new Set(
    agreement !== undefined
      ? registries.features.filter(entry => agreement.includes(entry.key)).map(entry => entry.key)
      : registries.features.map(entry => entry.key),
  );
  const notes: FieldProblem[] = [];

  const resolved = new Map(registries.features.map(entry => {
    const choice = choices && Object.hasOwn(choices, entry.key) ? choices[entry.key] : undefined;
    const agreed = agreedKeys.has(entry.key);
    for (const audience of AUDIENCES) {
      if (!agreed && choice?.[audience] === true) {
        notes.push({ path: `features.${entry.key}.${audience}`, message: `${entry.label} is not in the agreement and stays off` });
      }
    }
    const value: ResolvedFeature = Object.freeze({
      key: entry.key,
      feature: entry,
      agreed,
      clients: agreed && choice?.clients === true,
      staff: agreed && choice?.staff === true,
    });
    return [entry.key, value] as const;
  }));

  return {
    ok: true,
    notes: Object.freeze(notes),
    value: Object.freeze({
      agreement: agreedKeys,
      get<Key extends string>(key: Key): ResolvedFeature<Key> {
        const value = resolved.get(key);
        if (!value) throw new Error(`Unknown feature ${key}`);
        return value as ResolvedFeature<Key>;
      },
    }),
  };
}
