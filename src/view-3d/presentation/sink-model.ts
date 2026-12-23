import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BOWL_DEPTH, type OwnRect, sinkBowl } from '../../layout/domain/kitchen/worktop-cutouts';
import { partMesh } from './furniture-parts';
import { flatSlab } from './worktop-cut-3d';

export interface SinkMaterials { readonly steel: THREE.Material; readonly basin: THREE.Material; readonly drain: THREE.Material }
/** A sink's rim and bowl as drawn: `fitBowl` draws the bowl again where the cabinet under it leaves less room for it
 * (null: whole), and does nothing where it is drawn so already. */
export type SinkBasin = THREE.Group & { userData: { fitBowl(bowl: OwnRect | null): void } };

/** How thick the rim lies on the worktop, and the steel of the bowl as it is drawn. */
const RIM = .3;
export const BOWL_STEEL = .3;

/** A rectangle with rounded corners, lying flat. */
function rounded<T extends THREE.Path>(path: T, { x0, x1, z0, z1 }: OwnRect, radius: number): T {
  const r = Math.min(radius, (x1 - x0) / 2, (z1 - z0) / 2), [y0, y1] = [-z1, -z0];
  path.moveTo(x0 + r, y0).lineTo(x1 - r, y0).absarc(x1 - r, y0 + r, r, -Math.PI / 2, 0, false);
  path.lineTo(x1, y1 - r).absarc(x1 - r, y1 - r, r, 0, Math.PI / 2, false);
  path.lineTo(x0 + r, y1).absarc(x0 + r, y1 - r, r, Math.PI / 2, Math.PI, false);
  path.lineTo(x0, y0 + r).absarc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5, false);
  return path;
}
const wider = ({ x0, x1, z0, z1 }: OwnRect, by: number): OwnRect => ({ x0: x0 - by, x1: x1 + by, z0: z0 - by, z1: z1 + by });
/** A plate or a wall round an opening; its rounded corners take the light as one curve. */
function ring(outer: OwnRect, inner: OwnRect, radii: readonly [number, number], h: number, edge = 0) {
  const shape = rounded(new THREE.Shape(), wider(outer, -edge), radii[0]);
  shape.holes = [rounded(new THREE.Path(), inner, radii[1])];
  return toCreasedNormals(flatSlab(shape, h, edge), Math.PI / 6);
}

/** A sink `w` × `d` set in from above in a worktop whose top is at `top`, its middle at x, z: a steel rim lying on the
 * worktop, a bowl hanging in the hole with its drain, and a tap on the strip behind the bowl. */
export function sinkWithTap(parent: THREE.Object3D, x: number, top: number, w: number, d: number, z: number, m: SinkMaterials): SinkBasin {
  const basin = new THREE.Group() as SinkBasin, whole = sinkBowl({ w, d });
  basin.position.set(x, top, z);
  parent.add(basin);
  let drawn = '';
  basin.userData.fitBowl = fitted => {
    const bowl = fitted ?? whole, key = JSON.stringify(bowl);
    if (key === drawn) return;
    drawn = key;
    for (const part of basin.children) (part as THREE.Mesh).geometry.dispose();
    basin.clear();
    const middle = { x: (bowl.x0 + bowl.x1) / 2, z: (bowl.z0 + bowl.z1) / 2 }, outside = wider(bowl, BOWL_STEEL);
    partMesh(ring({ x0: -w / 2, x1: w / 2, z0: -d / 2, z1: d / 2 }, bowl, [2, 3], RIM, .1), m.steel, basin, 0, RIM / 2, 0);
    partMesh(ring(outside, bowl, [3 + BOWL_STEEL, 3], BOWL_DEPTH), m.basin, basin, 0, -BOWL_DEPTH / 2, 0);
    partMesh(flatSlab(rounded(new THREE.Shape(), outside, 3 + BOWL_STEEL), BOWL_STEEL), m.basin, basin, 0, -BOWL_DEPTH - BOWL_STEEL / 2, 0);
    partMesh(new THREE.CylinderGeometry(4.4, 4.4, .3, 28), m.steel, basin, middle.x, -BOWL_DEPTH + .15, middle.z);
    partMesh(new THREE.CylinderGeometry(3.2, 3.2, .1, 24), m.drain, basin, middle.x, -BOWL_DEPTH + .35, middle.z);
  };
  basin.userData.fitBowl(null);
  // The tap: a column behind the bowl and a spout reaching over it.
  const tapZ = z + whole.z0 - 5, foot = top + RIM;
  partMesh(new THREE.CylinderGeometry(1.3, 1.6, 26, 18), m.steel, parent, x, foot + 13, tapZ);
  const spout = partMesh(new THREE.CylinderGeometry(1, 1, 16, 14), m.steel, parent, x, foot + 25.5, tapZ + 8);
  spout.rotation.x = Math.PI / 2;
  partMesh(new THREE.CylinderGeometry(1, 1, 4, 14), m.steel, parent, x, foot + 23.5, tapZ + 15.5);
  const lever = partMesh(new THREE.BoxGeometry(1.2, 1.2, 8), m.steel, parent, x + 3, foot + 21, tapZ - 1);
  lever.rotation.x = -.5;
  return basin;
}
