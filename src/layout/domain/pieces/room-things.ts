import type { Studio } from '../../../design/domain/studio/studio';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { boxesOf, type Collidable } from '../../../room/domain/collidable';
import { type FABRIC, roomFabric } from '../../../room/domain/room-fabric';
import { openingAccess, type Obstacle } from '../../../room/domain/studio-obstacles';
import { Fixture } from './fixture-piece';
import { furnishingPiece } from './furnishing-piece';

/** What a room keeps beside its own parts (room-fabric.ts), each list with the pieces it holds. A new list in the room's data
 * does not compile until it says here or there what of it is hard. */
const PIECES: { readonly [K in Exclude<keyof Studio, keyof typeof FABRIC | 'template'>]-?: (studioCtx: StudioContext, studio: Studio) => readonly Collidable[] } = {
  fixtures: (studioCtx, studio) => (studio.fixtures ?? []).map(f => new Fixture(studioCtx, f)),
  furnishings: (studioCtx, studio) => (studio.furnishings ?? []).map(f => furnishingPiece(studioCtx, f)),
};

/** Every hard thing of the room itself: what it is made of and what stands in it. The furniture designed for it is added by
 * who has it (layout/domain/drawings/obstacles.ts, layout/domain/geometry/cabinet-geometry.js). */
export const roomThings = (studioCtx: StudioContext, studio: Studio | undefined): Collidable[] =>
  studio ? [...roomFabric(studio), ...Object.values(PIECES).flatMap(pieces => pieces(studioCtx, studio))] : [];

/** All of it as the boxes a cabinet is kept out of. */
export const studioObstacles = (studioCtx: StudioContext, studio: Studio | undefined): Obstacle[] => boxesOf(roomThings(studioCtx, studio), studio);
/** New wardrobes leave access to openings. These reservations are placement
 * constraints; the physical wall remains solid for movement and collision. */
export const studioPlacementObstacles = (studioCtx: StudioContext, studio: Studio | undefined): Obstacle[] =>
  studio ? [...studioObstacles(studioCtx, studio), ...openingAccess(studio)] : [];
