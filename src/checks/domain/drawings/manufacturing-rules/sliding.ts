import { pulloutNotice, slidingAccess, slidingRemedies } from '../../../../furniture/domain/geometry/wardrobe-rules/sliding-access';
import { leafKg, slides, slidingLeaves, slidingProblem, slidingSetup } from '../../../../furniture/domain/wardrobe/sliding-doors';
import { mm } from '../../../../basics/domain/drawings/drawing';
import type { ManufacturingFinding } from '../manufacturing-validation';
import type { Rule } from './index';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * Sliding doors: whether the gear fits the piece (a flat top, depth for the tracks, a track long enough, leaves within its
 * sizes), whether each leaf is within the weight its gear carries, and whether every drawer and pull-out behind the
 * doors opens all the way (sliding-access.ts): one the leaves always stand in front of cannot be used (critical), one
 * whose front would catch the bottom track as it comes out has to be raised (a warning). Each finding about a pull-out
 * carries the changes that free it, checked on the changed design, for the editor to apply in one tap.
 */
export const sliding: Rule = (studioCtx: StudioContext, _input, pieces) => {
  const out: ManufacturingFinding[] = [];
  for (const p of pieces) {
    if (p.fixture || !slides(p.design)) continue;
    const problem = slidingProblem(studioCtx, p.design);
    if (problem) {
      out.push({ id: 'sliding-fit:' + p.mark, severity: 'critical', area: 'assembly', marks: [p.mark], message: p.mark + ' sliding doors: ' + problem,
        rule: 'Sliding doors need a flat top, a track no longer than the gear is made, and leaves within its sizes', fix: 'Change the doors or the piece', at: { mark: p.mark } });
      continue;
    }
    const { system } = slidingSetup(studioCtx, p.design);
    for (const leaf of slidingLeaves(studioCtx, p.design)) {
      const kg = Math.round(leafKg(studioCtx, leaf) * 10) / 10;
      if (kg > system.loadKg) out.push({ id: 'sliding-weight:' + p.mark + ':' + leaf.index, severity: 'critical', area: 'assembly', marks: [p.mark],
        message: `${p.mark} sliding leaf ${leaf.index + 1} weighs ${kg} kg`, rule: `${system.name} carries ${system.loadKg} kg a leaf`,
        fix: 'Use more, narrower leaves, a lighter infill, or a bottom-running gear', at: { mark: p.mark } });
    }
    const access = slidingAccess(studioCtx, p.design);
    for (const q of access?.pullouts ?? []) {
      if (q.opens) continue;
      const remedies = slidingRemedies(studioCtx, p.design, q), blocked = q.blocked >= .05;
      out.push({ id: (blocked ? 'sliding-blocked:' : 'sliding-track:') + p.mark + ':' + q.bay + ':' + q.item, severity: blocked ? 'critical' : 'warning', area: 'assembly', marks: [p.mark],
        message: `${p.mark} section ${q.bay + 1}: ${pulloutNotice(q)}`,
        rule: blocked ? 'Behind sliding doors a drawer or pull-out must fit one opening the doors leave' : 'A front coming out passes over the bottom track',
        limit: 0, measured: mm(blocked ? q.blocked : q.overTrack), ...(remedies[0] ? { fix: remedies[0].label } : {}),
        at: { mark: p.mark }, ...(remedies.length ? { sliding: { bay: q.bay, item: q.item, remedies } } : {}) });
    }
  }
  return out;
};
