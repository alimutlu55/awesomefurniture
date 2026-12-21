import type { LimitRefusal, ParameterLimits } from '../../domain/catalog/parameter-limits-port';
import type { ParameterDesign } from '../../domain/construction/parameter-registry';
import { applies, param, PARAMETERS } from '../../domain/construction/parameters';
import { cutFromBoardStock } from '../../domain/make/stock-role-material';
import type { KnownItems } from '../../domain/catalog/known-items';

const TOLERANCE = 1e-9;

/** The parameters whose value is a material's stock (D4): asked of PARAMETERS by their `stock` role, never listed. */
const STOCK_THICKNESSES = PARAMETERS.filter(entry => entry.stock);

/**
 * Why choosing a material that turns `before` into `after` is refused by the business (B77): the first parameter with a
 * material `stock` role that applies to `after`, whose boards there are cut from board stock (not glass, which keeps its
 * own thickness: `cutFromBoardStock`) and whose value changed (or that applies to `after` and not to `before`), refused
 * by `limits.refusal(key, after, value)`. Undefined when every changed stock thickness is allowed.
 *
 * Only the business's refusal counts (`not-offered`): a value the piece cannot be built with is the stock selection's to
 * refuse, with its own messages (`applyBoardMaterial`, `keepFrontStock`), so the public app, whose limit is the piece's
 * range, takes every choice it takes today. A choice that keeps every thickness (a refinish) is never asked about, so a
 * piece saved outside the business's current limit still takes a new finish (D3).
 */
export function stockLimitRefusal(
  limits: Pick<ParameterLimits, 'refusal'>, before: ParameterDesign, after: ParameterDesign, known: KnownItems,
): LimitRefusal | undefined {
  for (const { key, stock } of STOCK_THICKNESSES) {
    if (!applies(after, key, known) || !cutFromBoardStock(after, stock!, known)) continue;
    const value = param(after, key, known);
    if (applies(before, key, known) && Math.abs(value - param(before, key, known)) <= TOLERANCE) continue;
    const refusal = limits.refusal(key, after, value, known);
    if (refusal?.reason === 'not-offered') return refusal;
  }
  return undefined;
}
