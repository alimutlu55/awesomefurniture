import { Group } from 'three';
import type { Object3D } from 'three';

/** The name of the part of a fitting's front that swings open on its hinges (a kitchen cupboard's door leaf). */
export const FRONT_SWING = 'front-swing';

/** How a moving front opens: about its hinge edge, the side its hinges are on (`dir` 1: left, -1: right), or about a
 * horizontal edge (`tilt`: its top for a lift-up flap, its bottom for a drop-down door); its widest opening in radians
 * and which leaf of its fitting it is (a split fridge's two doors). */
export type FrontSwing = { readonly dir: 1 | -1; readonly angle: number; readonly part: number; readonly tilt?: undefined }
  | { readonly tilt: 'top' | 'bottom'; readonly angle: number; readonly part: number };

/**
 * A door leaf hung on `parent` by its hinge edge: a pivot at the hinge edge `x` on the front's outer face `z`, which the
 * editor turns to open it (door-renderer registers it), round a group in the parent's own coordinates that the leaf and
 * its handle are drawn on. Returns that group.
 */
export function hingedFront(parent: Object3D, x: number, z: number, swing: FrontSwing): Group {
  const pivot = new Group(), leaf = new Group();
  pivot.name = FRONT_SWING;
  pivot.position.set(x, 0, z);
  pivot.userData.swing = swing;
  leaf.position.set(-x, 0, -z);
  pivot.add(leaf);
  parent.add(pivot);
  return leaf;
}

/**
 * A front hung on `parent` by a horizontal edge (a lift-up flap by its top, a drop-down door by its bottom): a pivot at
 * that edge's height `y` on the front's outer face `z`, which the editor tilts to open it, round a group in the parent's
 * own coordinates that the front and its handle are drawn on. Returns that group.
 */
export function tiltedFront(parent: Object3D, y: number, z: number, swing: Extract<FrontSwing, { tilt: 'top' | 'bottom' }>): Group {
  const pivot = new Group(), leaf = new Group();
  pivot.name = FRONT_SWING;
  pivot.position.set(0, y, z);
  pivot.userData.swing = swing;
  leaf.position.set(0, -y, -z);
  pivot.add(leaf);
  parent.add(pivot);
  return leaf;
}

/** A fitting's moving fronts (swinging or tilting), with how each opens. */
export function swingingFronts(fitting: Object3D): { pivot: Object3D; swing: FrontSwing }[] {
  const out: { pivot: Object3D; swing: FrontSwing }[] = [];
  fitting.traverse(o => { if (o.name === FRONT_SWING) out.push({ pivot: o, swing: o.userData.swing as FrontSwing }); });
  return out;
}
