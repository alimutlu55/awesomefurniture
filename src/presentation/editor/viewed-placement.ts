import type * as THREE from 'three';
import type { Studio } from '../../domain/studio/studio';
import { viewedSpot } from '../../domain/studio/viewed-wall';

/** Where something added now should stand: against the wall the camera looks at, from the point straight ahead.
 * `focus` is the point the camera is focused on (its orbit target, or where a card is dropped): in a plan of several
 * rooms it says which room is in view. Empty without a room. */
export function viewedPlacement(studio: Studio | null | undefined, camera: THREE.Camera, direction?: THREE.Vector3,
  focus?: { readonly x: number; readonly z: number }): { placementWall?: string; placementAlong?: number } {
  if (!studio) return {};
  const spot = viewedSpot(studio, camera.position, direction ?? camera.getWorldDirection(camera.position.clone()), focus);
  if (!spot) return {};
  return spot.along === undefined ? { placementWall: spot.wall } : { placementWall: spot.wall, placementAlong: spot.along };
}
