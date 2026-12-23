import type { Parameter } from '../construction/parameter-registry';
import { sizeKindOf, type SizeKind } from './size-kinds';

type Rule = Pick<Parameter, 'appliesTo'>;
const OF_KIND = new WeakMap<SizeKind, Rule>();
/** What a parameter of a size kind applies to: the pieces of that kind. One rule for each kind, whichever of its dozen
 * parameters has it (size-limit-parameters.ts, starting-size-parameters.ts), so the first new piece they apply to is
 * looked for once for all of them (catalog/new-designs.ts). */
export function appliesToSizeKind(kind: SizeKind): Rule['appliesTo'] {
  const rule: Rule = OF_KIND.get(kind) ?? { appliesTo: (design, studioCtx) => sizeKindOf(studioCtx, design)?.key === kind.key };
  OF_KIND.set(kind, rule);
  return rule.appliesTo;
}
