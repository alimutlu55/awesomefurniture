import { fixtureNoun } from '../../../design/domain/studio/fixtures/fixture-kinds';
import { boxesOf, type Collidable } from '../../../room/domain/collidable';
import { fixturePiece, furnishingPiece } from '../../../layout/domain/pieces/pieces';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { furnishingNoun } from '../../../layout/domain/studio/furnishings/furnishing-validation';
import type { Studio } from '../../../design/domain/studio/studio';
import type { Footing } from '../../../room/domain/wall-place';

/** Something in the room that is no cabinet: what it is called, its number in its own list (from 1), and the box a cabinet stops at. */
export interface RoomSolid extends Footing { readonly ref: { readonly fixture: number } | { readonly furnishing: number }; readonly what: string; readonly y: number; readonly h: number }

/** Every fixture (a toilet, a rail of coat hooks) and every piece of loose furniture but a rug, as the solids cabinets
 * are kept out of, so a wall is never told to be free where one of them stands. */
export function roomSolids(studioCtx: StudioContext, studio: Studio): RoomSolid[] {
  const solids = (ref: RoomSolid['ref'], what: string, thing: Collidable) => boxesOf([thing], studio).map(({ x, y, z, angle, state }): RoomSolid => ({ ref, what, x, y, z, angle, ...state }));
  return [...(studio.fixtures ?? []).flatMap((f, i) => solids({ fixture: i + 1 }, fixtureNoun(f), fixturePiece(studioCtx, f))),
    ...(studio.furnishings ?? []).flatMap((f, i) => solids({ furnishing: i + 1 }, furnishingNoun(f), furnishingPiece(studioCtx, f)))];
}
