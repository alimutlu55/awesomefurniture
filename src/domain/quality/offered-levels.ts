import type { StudioContext } from '../catalog/studio-context';
import { BACK } from '../construction/back-methods';
import { DRAWER_BOX } from '../construction/drawer-box-methods';
import { allows } from '../construction/parameter-limit';
import { offeredRunners } from '../hardware/piece-runner';
import { soldForBoxes } from '../make/drawer-stock';
import type { QualityLevel } from './quality-levels';

/** A level as a business shows it: its own name for it. */
export interface OfferedLevel { readonly id: string; readonly label: string; readonly level: QualityLevel }

/** Whether the business can build a level as it is stated: it offers the runner, the methods, a board for the boxes and the tape. */
function buildable(studioCtx: StudioContext, { runners, boxes, edgeTapeMm, back }: QualityLevel): boolean {
  const offers = (family: string, key: string) => studioCtx.offeredMethods(family).some(method => method.key === key);
  return offeredRunners(studioCtx).some(runner => runner.key === runners[0]) && offers(DRAWER_BOX.key, boxes.method) && offers(BACK.key, back)
    && (boxes.board === 'usual' || studioCtx.offered('materials').some(({ item }) => soldForBoxes(item))) && allows(studioCtx.stamp.parameters.get('edgeTape').limit, edgeTapeMm);
}

/** The levels a person chooses among, in the business's order. */
export const offeredLevels = (studioCtx: StudioContext): readonly OfferedLevel[] =>
  studioCtx.offered('quality-levels').flatMap(({ id, label, item }) => buildable(studioCtx, item) ? [{ id, label, level: item }] : []);

/** Whether there is a level to choose: one alone is no choice. */
export const choosesQuality = (studioCtx: StudioContext): boolean => offeredLevels(studioCtx).length > 1;
