import * as THREE from 'three';
import { hardware, PLINTH_CLIP_ENTRY } from '../../domain/hardware/hardware-registry';
import { legFinish } from '../../domain/hardware/leg-finishes';
import { standsUpOnLegs } from '../../domain/make/assembly-plan';
import type { Fitting } from '../../domain/make/make-joints';
import type { MakePiece } from '../../domain/make/make-parts';
import type { PlacedLeg } from '../../domain/make/leg-places';
import { furnitureLegModel } from '../viewport/furniture-leg-3d';
import { cabinetLegMesh } from '../viewport/hardware';
import { buildEntryPrimitivesGroup, cableGrommetMesh } from '../viewport/hardware-models';

interface SmallPartShapes { readonly bar: THREE.BufferGeometry; readonly rod: THREE.BufferGeometry; readonly round: THREE.BufferGeometry;
  readonly metal: THREE.Material; readonly darkMetal: THREE.Material; readonly hole: THREE.Material }

/** What rides on the board it is fitted to, wherever that is carried: a handle, a drawer's locking device, a cable grommet, and legs screwed on while the
 * piece lies down, which stand up with it. */
export const ridesOnBoard = (piece: MakePiece, f: Fitting): boolean => f.kind === 'handle' || f.kind === 'drawerCatch' || f.kind === 'cableGrommet'
  || hardware(f.kind)?.category === 'leg' && standsUpOnLegs(piece);

/** Hardware set in place whole, in Make: legs plain and in sight, plinth clips, cable grommets. Legs in sight are the editor's
 * own model, a wooden one in its plain colour as Make draws the boards. */
export function createSmallParts({ bar, rod, round, metal, darkMetal, hole }: SmallPartShapes) {
  const woods = new Map<string, THREE.MeshLambertMaterial>();
  const woodOf = (key: NonNullable<PlacedLeg['finish']>) => {
    const made = woods.get(key) ?? new THREE.MeshLambertMaterial({ color: new THREE.Color(legFinish(key).colour).convertSRGBToLinear() });
    woods.set(key, made);
    return made;
  };
  function built(f: Fitting, size: number, axis: THREE.Vector3): THREE.Object3D | undefined {
    if (f.leg) return furnitureLegModel(f.leg, { leg: f.leg.finish ? woodOf(f.leg.finish) : metal, plate: metal, glide: darkMetal });
    if (f.kind === 'plinthClip') return buildEntryPrimitivesGroup(PLINTH_CLIP_ENTRY, 'make', bar, rod, rod, metal);
    if (f.kind === 'cableGrommet') return cableGrommetMesh(size * 10, axis, round, darkMetal, hole);
    return undefined;
  }
  return {
    /** The part at its place, or nothing where it is not one of these. `size` in centimetres. */
    mesh(f: Fitting, at: THREE.Vector3, size: number, axis: THREE.Vector3): THREE.Object3D | undefined {
      if (f.kind === 'leg') return cabinetLegMesh(at, size, rod, metal);
      const part = built(f, size, axis);
      part?.position.copy(at);
      return part;
    },
    dispose() { for (const wood of woods.values()) wood.dispose(); },
  };
}
