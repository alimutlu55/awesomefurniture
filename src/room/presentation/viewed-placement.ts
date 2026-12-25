import type * as THREE from 'three';
import type { Studio } from '../../design/domain/studio/studio';
import { viewedSpot, type ViewedSpot } from '../domain/viewed-wall';

/** Where something added now should stand: against the wall the camera looks at, from the point straight ahead.
 * `focus` is the point the camera is focused on (its orbit target, or where a card is dropped): in a plan of several
 * rooms it says which room is in view. Empty without a room. */
export function viewedPlacement(studio: Studio | null | undefined, camera: THREE.Camera, direction?: THREE.Vector3,
  focus?: { readonly x: number; readonly z: number }): SpotPlacement {
  if (!studio) return {};
  return placementAt(viewedSpot(studio, camera.position, direction ?? camera.getWorldDirection(camera.position.clone()), focus));
}

export interface SpotPlacement { placementWall?: string; placementAlong?: number }
/** A place on a wall as the commands that add a piece take it. */
export function placementAt(spot: ViewedSpot | undefined): SpotPlacement {
  if (!spot) return {};
  return spot.along === undefined ? { placementWall: spot.wall } : { placementWall: spot.wall, placementAlong: spot.along };
}
