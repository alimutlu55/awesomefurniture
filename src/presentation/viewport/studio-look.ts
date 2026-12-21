import * as THREE from 'three';
import { CASING_WIDTH } from '../../domain/studio/opening-fit';

/** Colours of the room (sRGB). Plain, light finishes so the wardrobe stays the subject. */
export const LOOK = Object.freeze({
  cut: '#857a6b', skirting: '#f6f3ee', frame: '#eee9e1', door: '#f3efe7', handle: '#9d978e', glass: '#bcd5df',
  select: '#2f2a22',
});
/** Height of a wall lowered because it stands between the camera and the room: low enough to see over,
 * tall enough to still read as the room's outline. A camera near eye level would see a stub as a band
 * across the floor, so there it lowers to a line on the floor. */
const STUB = 14;
/** Stub height for how steeply the camera looks down: a line on the floor near eye level, the full stub from above. */
export const stubFor = (downward: number) => Math.max(1, Math.min(STUB, STUB * (downward - .1) / .3));
export const SKIRTING = { height: 8, depth: 1.5 }, CASING = { width: CASING_WIDTH, depth: 2 }, LEAF = 4;
export const linear = (hex: string) => new THREE.Color(hex).convertSRGBToLinear();
