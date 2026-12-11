import { Group } from 'three';
import type { Object3D } from 'three';

/** The name of the part of a fitting's front that swings open on its hinges (a kitchen cupboard's door leaf). */
export const FRONT_SWING = 'front-swing';

/** How a swinging front opens: the side its hinges are on (1: left, -1: right), its widest opening in radians and which
 * leaf of its fitting it is (a wide cupboard's pair). */
export interface FrontSwing { readonly dir: 1 | -1; readonly angle: number; readonly part: number }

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

/** A fitting's swinging fronts, with how each opens. */
export function swingingFronts(fitting: Object3D): { pivot: Object3D; swing: FrontSwing }[] {
  const out: { pivot: Object3D; swing: FrontSwing }[] = [];
  fitting.traverse(o => { if (o.name === FRONT_SWING) out.push({ pivot: o, swing: o.userData.swing as FrontSwing }); });
  return out;
}
