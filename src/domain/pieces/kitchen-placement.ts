import { besidePanel, isKitchenUnit, runOf, stackedPose, type Pose } from '../kitchen/kitchen-runs';
import { worktopTopAt } from '../kitchen/worktop-solids';
import type { CabinetData } from './cabinet-piece';
import { pieceMobility } from './piece-kinds';
import type { Room } from './piece-model';

import type { StudioContext } from '../catalog/studio-context';
/** A kitchen unit beside the run of `anchor`, or stacked over or under it, at the height the unit was given (a new unit
 * its starting height, a duplicate its original's). A sink or hob stands on the worktop under each spot instead, where
 * there is one (B52). */
export function placeNearKitchenRun<T extends CabinetData>(studioCtx: StudioContext, room: Room, cabinet: T, anchor: CabinetData, fits: (candidate: T) => boolean): T | null {
  const cabinets = room.cabinets ?? [];
  const y = cabinet.y ?? 0, spots: Pose[] = [];
  const besideRun = (unit: CabinetData) => {
    const run = runOf(studioCtx, cabinets, unit);
    return [besidePanel(studioCtx, run[run.length - 1]!, cabinet, 1, y), besidePanel(studioCtx, run[0]!, cabinet, -1, y)];
  };
  if (Math.abs((anchor.y || 0) - y) > .5) {
    for (const other of [anchor, ...runOf(studioCtx, cabinets, anchor)]) spots.push(stackedPose(other, cabinet.state.d, y));
    const units = cabinets.filter(c => isKitchenUnit(c) && (y < .5 ? Math.abs(c.y || 0) < .5 : (c.y || 0) >= .5));
    for (const unit of units.reverse()) spots.push(...besideRun(unit));
  } else spots.push(...besideRun(anchor));
  const onWorktop = pieceMobility(cabinet.state) === 'on-worktop';
  for (const spot of spots) {
    const pose = onWorktop ? { ...spot, y: worktopTopAt(studioCtx, cabinets, spot) ?? spot.y } : spot;
    const candidate = { ...cabinet, ...pose };
    if (fits(candidate)) return candidate;
  }
  return null;
}
