import { type KitchenSpan, kitchenSpans, type UnitPose } from '../../../furniture/domain/kitchen/kitchen-runs';
import { boxSolid, type Collidable, type Mover, type Solid } from '../../../room/domain/collidable';
import { unitAxes } from '../../../basics/domain/geometry/turned';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** What each slab along a run is in the way of. A piece is hung over a splashback and its board is cut round it; a plinth
 * stands under its own units, inside what they take up already. */
const STOPS: Readonly<Record<KitchenSpan['kind'], readonly Mover[]>> = { worktop: ['piece', 'front', 'person'], backsplash: ['front'], plinth: [] };

/** A slab along a kitchen run, over its units or under them: none of them has it alone, so it is a hard thing of its own. A
 * worktop is as thick as it is above the carcasses and stands out in front of them as it does. */
export class RunSlab implements Collidable {
  /** `row`: what its units stand in a row with, for who walks past them. */
  constructor(readonly span: KitchenSpan, private readonly row?: Pick<Solid, 'row' | 'endsAtWall'>) {}
  get key() { return { family: this.span.kind, id: this.span.units.join('+') } as const; }
  get noun() { return this.span.kind; }

  solids(mover: Mover): readonly Solid[] {
    const { x, y, z, angle, length, height, depth, kind, units } = this.span;
    if (!STOPS[kind].includes(mover)) return [];
    return [boxSolid({ id: kind + ':' + units.join('+'), x, y, z, angle, state: { w: length, h: height, d: depth } }, { facing: unitAxes(angle).v, ...this.row })];
  }
}

/** Every slab over and under these units. */
export const runSlabs = (studioCtx: StudioContext, poses: readonly UnitPose[]): RunSlab[] => kitchenSpans(studioCtx, poses).map(span => new RunSlab(span));

/** The worktops over these units, as what else moves among the pieces meets them (cabinet-geometry.js): a wall unit lowered
 * onto the carcasses stops on the worktop's top, not inside it. Worktops of two runs meet at a corner joint, so they never
 * block each other. */
export const worktopSolids = (studioCtx: StudioContext, poses: readonly UnitPose[]) => runSlabs(studioCtx, poses)
  .flatMap(slab => slab.solids('piece').flatMap(({ box }) => box ? [{ ...box, units: slab.span.units, worktop: true as const }] : []));
