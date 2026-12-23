import { depthForFitting } from '../../../../furniture/domain/wardrobe/carcass';
import { minHangingDepthOf } from '../../../../furniture/domain/wardrobe/interior-values';
import { fittingDepthOf, frontInside } from '../../../../furniture/domain/wardrobe/door-fit';
import { hasTrait } from '../../../../design/domain/wardrobe/fittings';
import { isKitchen } from '../../../../design/domain/furniture/furniture-traits';
import { mm } from '../../../../basics/domain/drawings/drawing';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * Hanging depth (D3): a side-facing hanging rail needs the piece's hanging depth (interior-values.ts minHangingDepthOf)
 * of clear fitting depth, or hangers catch the doors. Behind doors that stops them closing (critical); an open wardrobe only shows the sleeves (a warning). A rail
 * that can face front clears it that way; one that cannot needs a deeper wardrobe.
 */
export const hangingDepth: Rule = (studioCtx: StudioContext, _input, pieces) => {
  const out: ManufacturingFinding[] = [];
  for (const p of pieces) {
    if (p.fixture || isKitchen(p.design)) continue;
    const need = minHangingDepthOf(p.design), measured = mm(fittingDepthOf(studioCtx, p.design).depth), limit = mm(need);
    if (measured >= limit) continue;
    const doors = p.design.doors !== 'none';
    p.design.secs.slice(0, p.design.n).forEach((items, bay) => items.forEach((it, j) => {
      if (!hasTrait(it.k, 'hanging') || it.front) return;
      const deep = Math.ceil(depthForFitting(studioCtx, need, p.design) + frontInside(studioCtx, p.design)), fixed = hasTrait(it.k, 'fixedRail');
      const fix = fixed ? 'Use a front-facing rail' : 'Make it ' + deep + ' cm deep';
      out.push({ id: 'hanging-depth:' + p.mark + ':' + bay + ':' + j, severity: doors ? 'critical' : 'warning', area: 'assembly', marks: [p.mark],
        message: p.mark + ' section ' + (bay + 1) + ': hangers need ' + limit + ' mm, the fitting depth is ' + measured + ' mm',
        rule: 'A side-facing rail needs ' + limit + ' mm of clear depth', limit, measured, fix, at: { mark: p.mark }, ...(fixed ? {} : { resize: { d: deep } }) });
    }));
  }
  return out;
};
