import type { Fitting } from '../../../furniture/domain/boards/joinery';
import * as THREE from 'three';
import type { Box3D } from '../../../furniture/domain/kitchen/cargo-pullout';
import type { MakePiece } from '../../../build/domain/make-parts';

/** A pull-out frame's runners as Make sets them out (`f.cargo`, the geometry the fit proof checks): the member screwed to
 * each board stays on it, and the one that rides in it travels with the front. */
export function cargoRunnerMeshes(piece: MakePiece, f: Fitting, geometry: THREE.BufferGeometry, metal: THREE.Material) {
  const { still, moving } = f.cargo!.runners, { w, d } = piece.size;
  const middle = (b: Box3D) => new THREE.Vector3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2);
  // The board a runner lies against, of the ones it is screwed to.
  const apart = (a: Box3D, i: number) => { const b = piece.boards[i]!; return Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1, 0); };
  return still.flatMap((member, n) => {
    const fixed = f.runner!.fixed, k = fixed.reduce((best, _, i) => apart(member, fixed[i]!) < apart(member, fixed[best]!) ? i : best, 0);
    if (fixed[k] === undefined) return [];
    return [[member, 0], [moving[n]!, 1]].map(([box, ratio]) => {
      const b = box as Box3D, mesh = new THREE.Group(), bar = new THREE.Mesh(geometry, metal);
      mesh.position.copy(middle(b)).sub(new THREE.Vector3(w / 2, 0, d / 2));
      bar.scale.set(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
      mesh.add(bar);
      return { mesh, board: fixed[k]!, moving: f.runner!.moving[k]!, ratio: ratio as number };
    });
  });
}
