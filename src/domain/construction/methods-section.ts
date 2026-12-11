import type { FieldProblem } from './field-descriptors';
import type { ProfileSectionContext, SectionResult } from '../catalog/profile-sections';
import { isProfileRecord, objectProblem, prefixProblems, unexpectedKeys } from '../catalog/profile-shape';
import { familyDefault, type Method, type MethodFamily, type MethodRegistry } from './method-registry';
import { pieceMethods, withMethod, type MethodDesign } from './piece-methods';

/** A business's choice in one method family: the methods it allows and those it declines (B91: with `allow`, every method
 * of the family once), and its default per kind. */
export interface MethodChoice {
  readonly allow?: readonly string[] | undefined;
  readonly declined?: readonly string[] | undefined;
  readonly defaults?: Readonly<Record<string, string>> | undefined;
}

export type MethodChoices = Readonly<Record<string, MethodChoice>>;

/** The `methods` section resolved: what a business offers in each family and what a new piece of a kind starts with. */
export interface ResolvedMethods {
  readonly registry: MethodRegistry;
  /** The methods offered in `family`, in registry order. */
  offered(family: string): readonly Method[];
  /** The method a new piece of `kind` gets in `family`: the business's default, else the family's (when it is offered). */
  defaultFor(family: string, kind: string): string | undefined;
  /** Whether the business set the default for `kind` itself; only then does the stamp write it (D3). */
  hasBusinessDefault(family: string, kind: string): boolean;
}

/** Checks the section: known families and methods, defaults for kinds the family applies to and among the allowed, and
 * an allow list that drops a family's default for a kind only where the business gives that kind its own. */
export function checkMethods(choices: MethodChoices, { registries }: ProfileSectionContext): readonly FieldProblem[] {
  if (!isProfileRecord(choices)) return [objectProblem()];
  const { methods: registry, kinds } = registries;
  return Object.entries(choices).flatMap(([key, choice]) => {
    if (!registry.isFamily(key)) return [{ path: key, message: 'unknown method family' }];
    if (!isProfileRecord(choice)) return [objectProblem(key)];
    return prefixProblems(key, checkFamily(registry.family(key), choice, registry, kinds));
  });
}

function checkFamily(
  family: MethodFamily, choice: MethodChoice, registry: MethodRegistry, kinds: ProfileSectionContext['registries']['kinds'],
): FieldProblem[] {
  const problems = unexpectedKeys(choice, ['allow', 'declined', 'defaults']);
  const { allow, declined, defaults } = choice;
  const known = (method: unknown) => typeof method === 'string' && registry.isMethod(family.key, method);
  const listed = new Map<unknown, string>();
  for (const [key, list] of [['allow', allow], ['declined', declined]] as const) {
    if (list === undefined) continue;
    if (!Array.isArray(list)) { problems.push({ path: key, message: 'must be a list of methods' }); continue; }
    if (key === 'allow' && !list.length) problems.push({ path: 'allow', message: 'must allow at least one method' });
    list.forEach((method, i) => {
      const at = `${key}[${i}]`, earlier = listed.get(method);
      if (!known(method)) problems.push({ path: at, message: `unknown method ${String(method)}` });
      else if (earlier !== undefined) problems.push({ path: at, message: `${String(method)} is already listed at ${earlier}` });
      else listed.set(method, at);
    });
  }
  if (defaults !== undefined && !isProfileRecord(defaults)) problems.push(objectProblem('defaults'));
  if (problems.length) return problems;

  const allowed = (method: string) => allow === undefined ? !declined?.includes(method) : allow.includes(method);
  for (const [kind, method] of Object.entries(defaults ?? {})) {
    const path = `defaults.${kind}`, module = kinds.find(entry => entry.key === kind);
    if (!module) problems.push({ path, message: 'is not a kind of furniture' });
    else if (!family.appliesTo(module)) problems.push({ path, message: 'this family does not apply to this kind' });
    else if (!known(method)) problems.push({ path, message: `unknown method ${String(method)}` });
    else if (!registry.applies(registry.method(family.key, method), module)) problems.push({ path, message: `${method} does not apply to ${module.label}` });
    else if (!allowed(method)) problems.push({ path, message: `${method} is not allowed` });
  }
  // The same rule as a collection's slot (resolve-collection.ts): leaving out the platform default needs the business's.
  for (const module of allow === undefined && declined === undefined ? [] : kinds) {
    if (!family.appliesTo(module) || Object.hasOwn(defaults ?? {}, module.key)) continue;
    const platform = familyDefault(family, module.key);
    if (platform !== undefined && !allowed(platform)) {
      problems.push({ path: `defaults.${module.key}`, message: `the platform default ${platform} is not allowed; choose one` });
    }
  }
  return problems;
}

export function resolveMethods(
  choices: MethodChoices | undefined, { registries }: ProfileSectionContext,
): SectionResult<ResolvedMethods> {
  const registry = registries.methods;
  const choiceOf = (family: string) => choices && Object.hasOwn(choices, family) ? choices[family] : undefined;
  const offered = new Map(registry.families.map(family => {
    const { allow, declined } = choiceOf(family.key) ?? {};
    const allowed = (key: string) => allow === undefined ? !declined?.includes(key) : allow.includes(key);
    return [family.key, Object.freeze(registry.methodsOf(family.key).filter(method => allowed(method.key)))];
  }));
  const businessDefault = (family: string, kind: string) => {
    const defaults = choiceOf(family)?.defaults;
    return defaults && Object.hasOwn(defaults, kind) ? defaults[kind] : undefined;
  };
  const offeredIn = (family: string) => {
    const list = offered.get(family);
    if (!list) throw new Error(`Unknown method family ${family}`);
    return list;
  };
  return {
    ok: true,
    value: Object.freeze({
      registry,
      offered: offeredIn,
      defaultFor(family: string, kind: string) {
        const entry = registry.family(family), module = registries.kinds.find(candidate => candidate.key === kind);
        if (!module || !entry.appliesTo(module)) return undefined;
        const own = businessDefault(family, kind);
        if (own !== undefined) return own;
        const platform = familyDefault(entry, kind);
        return platform !== undefined && offeredIn(family).some(method => method.key === platform) ? platform : undefined;
      },
      hasBusinessDefault: (family: string, kind: string) => businessDefault(family, kind) !== undefined,
    }),
  };
}

/** The stamp's part (D3): each family's default method for `kind`, written only where the piece would not already read
 * it, so a piece that already reads the stated method saves nothing new. */
export function stampMethods<Design extends MethodDesign>(design: Design, methods: ResolvedMethods, kind: string): Design {
  let stamped = design;
  for (const family of methods.registry.families) {
    const method = methods.defaultFor(family.key, kind);
    if (method !== undefined && pieceMethods(stamped, methods.registry)[family.key] !== method) stamped = withMethod(stamped, family.key, method);
  }
  return stamped;
}
