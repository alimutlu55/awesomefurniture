import type { LimitRefusal, ParameterLimits } from '../../../catalogue/domain/parameter-limits-port';
import type { ParameterDesign } from '../../domain/construction/parameter-registry';
import { applies, param, PARAMETERS } from '../../domain/construction/parameters';
import { cutFromBoardStock } from '../../../catalogue/domain/make/stock-role-material';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

const TOLERANCE = 1e-9;

/** The parameters whose value is a material's stock (D4): asked of PARAMETERS by their `stock` role, never listed. */
const STOCK_THICKNESSES = PARAMETERS.filter(entry => entry.stock);

/** A new finish held to the business's limit on each stock thickness, under the studio's items. */
export function createStockLimits({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createStockLimits');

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
  function stockLimitRefusal(
    limits: Pick<ParameterLimits, 'refusal'>, before: ParameterDesign, after: ParameterDesign,
  ): LimitRefusal | undefined {
    for (const { key, stock } of STOCK_THICKNESSES) {
      if (!applies(studioCtx, after, key) || !cutFromBoardStock(studioCtx, after, stock!)) continue;
      const value = param(studioCtx, after, key);
      if (applies(studioCtx, before, key) && Math.abs(value - param(studioCtx, before, key)) <= TOLERANCE) continue;
      const refusal = limits.refusal(studioCtx, key, after, value);
      if (refusal?.reason === 'not-offered') return refusal;
    }
    return undefined;
  }
  return { stockLimitRefusal };
}
