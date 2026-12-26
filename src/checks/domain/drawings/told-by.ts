import type { HardFamily } from '../../../room/domain/collidable';
import type { Obstacle } from '../../../layout/domain/drawings/obstacles';

/** Which rule of Design check says that a front meets a thing on its way open, one for each kind of hard thing, so it is
 * never said twice: a door against walls and furniture (manufacturing-rules/swing.ts), any front against what stands loose in
 * the room (rules/clearance-pack.ts) and against what is over and under it (manufacturing-rules/overhead.ts). A new kind does not
 * compile until one of them answers for it, so a front that cannot open is never passed over. */
type Teller = 'swing' | 'clearance' | 'overhead';
const TOLD_BY: Readonly<Record<HardFamily, Teller>> = {
  wall: 'swing', utility: 'swing', cabinet: 'swing', worktop: 'swing', backsplash: 'swing', plinth: 'swing',
  fixture: 'clearance', furnishing: 'clearance',
  ceiling: 'overhead', floor: 'overhead',
};
export const toldBy = (teller: Teller, obstacles: readonly Obstacle[]): Obstacle[] => obstacles.filter(o => TOLD_BY[o.of.family] === teller);
