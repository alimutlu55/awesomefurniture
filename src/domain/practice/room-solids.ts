import { fixtureNoun } from '../studio/fixtures/fixture-kinds';
import { fixturePlace } from '../studio/fixtures/fixture-place';
import { furnishingSolid, isFlat } from '../studio/furnishings/furnishing-place';
import { furnishingNoun } from '../studio/furnishings/furnishing-validation';
import type { Studio } from '../studio/studio';
import type { Obstacle } from '../studio/studio-obstacles';
import type { Footing } from './wall-place';

/** Something in the room that is no cabinet: what it is called, and the box a cabinet stops at. */
export interface RoomSolid extends Footing { readonly what: string; readonly y: number; readonly h: number }

/** Every fixture (a toilet, a rail of coat hooks) and every piece of loose furniture but a rug, as the solids cabinets
 * are kept out of (studio-obstacles.ts), so a wall is never told to be free where one of them stands. */
export function roomSolids(studio: Studio): RoomSolid[] {
  const solid = (what: string, o: Obstacle): RoomSolid => ({ what, x: o.x, y: o.y, z: o.z, angle: o.angle, ...o.state });
  return [...(studio.fixtures ?? []).flatMap(f => { const at = fixturePlace(studio, f); return at ? [solid(fixtureNoun(f), at.solid)] : []; }),
    ...(studio.furnishings ?? []).filter(f => !isFlat(f)).map(f => solid(furnishingNoun(f), furnishingSolid(f)))];
}
