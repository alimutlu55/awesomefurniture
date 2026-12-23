import { BoxGeometry, Mesh, type Material, type Object3D } from 'three';
import { APPLIANCE_KIT_ENTRY, LIFT_FITTING_ENTRY } from '../../catalogue/domain/hardware/hardware-registry';

/**
 * The mechanisms the editor draws on fronts that are not hung on cup hinges, as a workshop fits them (front-mechanism.ts:
 * a front opens only on its mechanism): a lift-up flap's stays, a housing screwed to each upright beside it and an arm
 * to the flap's back that follows it up; an appliance's door on the appliance's fixing kit, brackets on the back of the
 * furniture front. Their sizes are the registry's own models (display.model3d), in centimetres.
 */

const BOX = new BoxGeometry(1, 1, 1);
const cm = (mm: number) => mm / 10;
const [HOUSING_MM = [22, 140, 180] as const] = LIFT_FITTING_ENTRY.display.model3d.primitives.map(p => p.sizeMm);
const [KIT_MM = [40, 40, 8] as const] = APPLIANCE_KIT_ENTRY.display.model3d.primitives.map(p => p.sizeMm);
/** The stay's arm: a flat steel bar, this thick and this wide. */
const ARM = { thick: .5, wide: 1.6 } as const;

function solid(w: number, h: number, d: number, material: Material): Mesh {
  const m = new Mesh(BOX, material);
  m.scale.set(w, h, d);
  m.castShadow = true;
  m.receiveShadow = true;
  m.userData.mechanism = true;
  return m;
}

/** A linkage that follows its front: moved to the front's angle as it opens (front-animation.ts). */
export interface FrontLinkage { update(angle: number): void }

/**
 * A lift-up flap's stays, one on each upright beside it. `faces`: the uprights' inner faces, in the cabinet group's x;
 * `top`: the flap's top edge, the y it tilts about; `carcassFront`: the uprights' front edge z; `pivot`: the flap's tilt
 * pivot (its y and z in the cabinet group), and where on its back the arm takes hold (`back`: z of its back face, in the
 * pivot's own frame, `low`: how far down it the arm reaches, centimetres). The housings are drawn in `cabinet`, fixed;
 * the arms follow the flap through the linkages returned.
 */
export function liftStays(cabinet: Object3D, faces: readonly [number, number], top: number, carcassFront: number,
  pivot: { readonly y: number; readonly z: number; readonly back: number; readonly low: number }, material: Material): FrontLinkage[] {
  const [w, h, d] = HOUSING_MM.map(cm) as [number, number, number];
  return faces.map((face, k) => {
    // Against the upright's inner face, its top just under the flap's top edge, its front just inside the carcass.
    const x = face + (k === 0 ? w / 2 : -w / 2), housing = solid(w, h, d, material);
    housing.position.set(x, top - 1 - h / 2, carcassFront - .5 - d / 2);
    cabinet.add(housing);
    // The arm's pivot in the housing, near its front and lower end; it takes hold of the flap's back.
    const from = { y: top - 1 - h * .8, z: carcassFront - .5 - d * .25 }, at = { y: -pivot.low, z: pivot.back - ARM.thick / 2 };
    const arm = solid(ARM.thick, 1, ARM.wide, material);
    arm.position.x = x;
    cabinet.add(arm);
    const linkage = { update(angle: number) {
      // The arm's hold on the flap, turned with it about the pivot (three.js turns +y towards +z about x).
      const c = Math.cos(angle), s = Math.sin(angle), y = pivot.y + at.y * c - at.z * s, z = pivot.z + at.y * s + at.z * c;
      const dy = y - from.y, dz = z - from.z, len = Math.max(.1, Math.hypot(dy, dz));
      arm.position.y = (y + from.y) / 2;
      arm.position.z = (z + from.z) / 2;
      arm.scale.y = len;
      arm.rotation.x = Math.atan2(dz, dy);
    } };
    linkage.update(0);
    return linkage;
  });
}

/**
 * The appliance's fixing kit on the back of the furniture front it carries: a bracket near each end of the edge it is
 * coupled along (`along`: x of that edge, `y0`/`y1`: the front's foot and top, `back`: z of its back face), in `on`, the
 * group the front is drawn on, so they move with it.
 */
export function applianceKit(on: Object3D, along: number, y0: number, y1: number, back: number, material: Material, inward: 1 | -1 = 1) {
  const [w, h, d] = KIT_MM.map(cm) as [number, number, number], inset = Math.min(8, (y1 - y0) / 4);
  for (const y of [y0 + inset, y1 - inset]) {
    const plate = solid(w, h, d, material);
    plate.position.set(along + inward * (w / 2 + 2), y, back - d / 2);
    on.add(plate);
  }
}
