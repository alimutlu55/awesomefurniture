import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { HobKindDef } from '../../design/domain/kitchen/hob-kinds';
import { hob, partMesh } from './furniture-parts';

interface HobMaterials { readonly glass: THREE.Material; readonly ring: THREE.Material; readonly steel: THREE.Material }
type HobModel = (parent: THREE.Object3D, x: number, top: number, w: number, depth: number, z: number, m: HobMaterials) => void;

/** Where the four burners stand on the plate, as shares of it, and how wide each is (cm). */
const BURNERS = [[-.25, -.22, 4.6], [.25, -.22, 3.6], [-.25, .22, 3.6], [.25, .22, 4.6]] as const;
/** How high the pan supports stand over the plate, and how thick their bars are (cm). */
const SUPPORT = 4, BAR = 1.1;

const box = (w: number, h: number, d: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

/** A gas hob: a steel plate with four burners, a cast-iron pan support over each side, and its knobs along the front. */
const gasHob: HobModel = (parent, x, top, w, depth, z, m) => {
  const hw = Math.max(20, w - 4), hd = Math.max(30, Math.min(depth - 8, 52)), back = -hd / 2 + 2, front = hd / 2 - 7;
  partMesh(new THREE.BoxGeometry(hw, .6, hd), m.steel, parent, x, top + .3, z);
  const iron: THREE.BufferGeometry[] = [], middle = (back + front) / 2, long = front - back;
  for (const [dx, dz, r] of BURNERS) {
    const bz = middle + dz / .22 * long / 4;
    iron.push(new THREE.CylinderGeometry(r, r + .6, 1.6, 28).translate(dx * hw, 1.4, bz));
    // Four fingers of the support, from its frame in over the burner.
    for (const side of [-1, 1]) {
      iron.push(box(hw / 4 - r * .6, BAR, BAR, dx * hw + side * (hw / 8 + r * .3), SUPPORT, bz), box(BAR, BAR, long / 4 - r * .6, dx * hw, SUPPORT, bz + side * (long / 8 + r * .3)));
    }
  }
  for (const side of [-1, 1]) {
    const sx = side * hw / 4, half = hw / 4 - 1;
    iron.push(...[-1, 1].map(s => box(BAR, BAR, long, sx + s * half, SUPPORT, middle)), ...[-1, 0, 1].map(s => box(2 * half + BAR, BAR, BAR, sx, SUPPORT, middle + s * long / 2)));
    for (const s of [-1, 1]) for (const t of [-1, 1]) iron.push(box(BAR, SUPPORT, BAR, sx + s * half, SUPPORT / 2 + .3, middle + t * long / 2));
  }
  for (const s of [-1.5, -.5, .5, 1.5]) iron.push(new THREE.CylinderGeometry(1.6, 1.8, 2, 20).translate(s * 6, 1.6, hd / 2 - 3));
  // One mesh: a hob's iron is one part to draw. A cylinder and a box differ only in how they are indexed.
  const merged = mergeGeometries(iron.map(part => part.toNonIndexed()))!;
  iron.forEach(part => { part.dispose(); });
  partMesh(merged, m.glass, parent, x, top, z);
};

/** How each look of a hob (hob-kinds.ts) is drawn: set in a worktop whose top is at `top`, centred on x over a space `w`
 * wide. */
export const HOB_MODELS: Readonly<Record<HobKindDef['look'], HobModel>> = { rings: hob, burners: gasHob };
