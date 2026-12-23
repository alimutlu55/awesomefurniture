import type { PlacedPiece } from '../../../furniture/domain/placed-piece';
import { local } from '../../../basics/domain/drawings/plan-point';
import type { P } from '../../../basics/domain/drawings/drawing';
import { overallSize } from './overall-size';
import { topReach } from '../../../furniture/domain/wardrobe/top-reach';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** How a piece takes up the floor plan, its middle at 0: to its top's ends and front where they stand out, else its
 * carcass's own (`stands` false). Across from the middle each way, and from its back to its front. */
export interface PlanExtent { readonly half: number; readonly back: number; readonly front: number; readonly stands: boolean }

export function planExtent(studioCtx: StudioContext, design: EditorDesign): PlanExtent {
  const reach = topReach(studioCtx, design), stands = reach.front !== undefined || !!reach.side, back = -design.d / 2;
  const { w, d } = stands ? overallSize(studioCtx, design) : design;
  return { half: w / 2, back, front: back + d, stands };
}

/** Its corners on the plan: back left, back right, front right, front left. */
export const extentCorners = (p: PlacedPiece, { half, back, front }: PlanExtent): [P, P, P, P] =>
  [local(p, -half, back), local(p, half, back), local(p, half, front), local(p, -half, front)];
