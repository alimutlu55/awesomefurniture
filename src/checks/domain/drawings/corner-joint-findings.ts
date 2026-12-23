import { kitchenFrontThickness } from '../../../furniture/domain/kitchen/installation-parts';
import { mm } from '../../../basics/domain/drawings/drawing';
import { fittedStrip, installedCorners } from '../../../build/domain/drawings/corner-joints';
import type { ManufacturingFinding } from './manufacturing-validation';
import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** Geometry checks, not a hardware approval: a closed corner must contain real stock and close its joint. */
export function cornerJointFindings(studioCtx: StudioContext, pieces: readonly PlacedPiece[]): ManufacturingFinding[] {
  return installedCorners(studioCtx, pieces).flatMap(j => {
    const marks = [j.other.mark, j.owner.mark], id = 'corner:' + marks.join(':') + ':' + j.side;
    const rule = j.blind ? 'Gross corner allowance includes the overlapping front thickness'
      : 'Open corners reserve both full strips and the adjoining front thickness';
    if (j.stripWidth < .1) return [{ id, marks, rule, severity: 'critical', area: 'assembly',
      message: marks.join(' / ') + ': ' + mm(j.requiredGap) + ' mm corner allowance leaves no usable return strip after the '
        + mm(j.frontProjection) + ' mm front thickness.' }];
    const delta = j.bodyGap - j.requiredGap;
    if (Math.abs(delta) <= .05) {
      const strip = fittedStrip(j, pieces);
      const bottom = Math.max(j.owner.y, j.other.y), top = Math.min(j.owner.y + j.owner.design.h, j.other.y + j.other.design.h);
      if (!strip || Math.abs(strip.design.w - j.stripWidth) > .05 || strip.y > bottom + .05
        || strip.y + strip.design.h < top - .05
        || Math.abs(kitchenFrontThickness(studioCtx, strip.design) - kitchenFrontThickness(studioCtx, j.owner.design)) > .05)
        return [{ id: id + ':stock', marks, rule, severity: 'critical', area: 'assembly',
          message: marks.join(' / ') + ': fit one ' + mm(j.stripWidth) + ' mm return strip with matching front stock over the joint height.' }];
      return [];
    }
    return [{ id, marks, rule, severity: 'critical', area: 'assembly',
      message: marks.join(' / ') + ': actual corner spacing ' + mm(j.bodyGap) + ' mm; required ' + mm(j.requiredGap)
        + ' mm from the carcass front. ' + (delta > 0 ? mm(delta) + ' mm remains unfilled.' : mm(-delta) + ' mm is missing.') }];
  });
}
