import { fixtureNoun } from '../../../design/domain/studio/fixtures/fixture-kinds';
import { fixturePlace } from '../../../room/domain/fixtures/fixture-place';
import { furnishingSolid, isFlat } from '../../../room/domain/furnishings/furnishing-place';
import { furnishingNoun } from '../../../layout/domain/studio/furnishings/furnishing-validation';
import type { Studio } from '../../../design/domain/studio/studio';
import type { Obstacle } from '../../../room/domain/studio-obstacles';
import type { Footing } from '../../../room/domain/wall-place';

/** Something in the room that is no cabinet: what it is called, its number in its own list (from 1), and the box a cabinet stops at. */
export interface RoomSolid extends Footing { readonly ref: { readonly fixture: number } | { readonly furnishing: number }; readonly what: string; readonly y: number; readonly h: number }

/** Every fixture (a toilet, a rail of coat hooks) and every piece of loose furniture but a rug, as the solids cabinets
 * are kept out of (studio-obstacles.ts), so a wall is never told to be free where one of them stands. */
export function roomSolids(studio: Studio): RoomSolid[] {
  const solid = (ref: RoomSolid['ref'], what: string, o: Obstacle): RoomSolid => ({ ref, what, x: o.x, y: o.y, z: o.z, angle: o.angle, ...o.state });
  return [...(studio.fixtures ?? []).flatMap((f, i) => { const at = fixturePlace(studio, f); return at ? [solid({ fixture: i + 1 }, fixtureNoun(f), at.solid)] : []; }),
    ...(studio.furnishings ?? []).flatMap((f, i) => isFlat(f) ? [] : [solid({ furnishing: i + 1 }, furnishingNoun(f), furnishingSolid(f))])];
}
