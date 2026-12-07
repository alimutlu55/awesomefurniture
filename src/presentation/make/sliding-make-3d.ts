import * as THREE from 'three';
import type { Fitting } from '../../domain/make/make-joints';
import type { MakePiece } from '../../domain/make/make-parts';
import { FRAME } from '../../domain/wardrobe/sliding-doors';

const AXES = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
/** A metal box of `size` (its length along y) centred at `at`, its y along `axis`; in the piece's frame. */
type Block = (size: THREE.Vector3, at: THREE.Vector3, axis?: THREE.Vector3) => THREE.Object3D;

/**
 * The sliding doors' hardware in Make (make-sliding.ts): each track in its groove under the top and in the base, flush
 * (its length drawn where Make routes its groove); a soft-close damper clipped into the head track; and an aluminium
 * leaf's frame: the handle profiles up its edges, its rails, and a transom between two of its infill panels. Null for any
 * other fitting.
 */
export function slidingFittingMesh(piece: MakePiece, f: Fitting, at: THREE.Vector3, block: Block, toPiece: (p: readonly number[]) => THREE.Vector3): THREE.Object3D | null {
  if (f.kind === 'slidingProfile') {
    const panels = f.boards.map(i => piece.boards[i]!), y = f.at[1]!, length = Number(f.size) / 10;
    const transom = f.axis === 0 && panels.some(b => b.y1 < y) && panels.some(b => b.y0 > y);
    const face = f.axis === 1 ? FRAME.stile : transom ? FRAME.transom : FRAME.rail;
    return block(new THREE.Vector3(face, length, FRAME.depth), at, AXES[f.axis]!);
  }
  if (f.kind === 'slidingTrack') {
    // The track's lengths, each where its groove is routed; drawn about the fitting's own point so it comes in as one.
    const group = new THREE.Group(), tracks = piece.grooves.filter(g => f.boards.includes(g.board)
      && ['Top', 'Base'].includes(piece.boards[g.board]!.name) && g.lo[2]! > piece.size.d / 2);
    group.position.copy(at);
    for (const g of tracks) {
      const lo = toPiece(g.lo), hi = toPiece(g.hi), centre = lo.clone().add(hi).multiplyScalar(.5).sub(at);
      group.add(block(new THREE.Vector3(hi.y - lo.y, hi.x - lo.x, hi.z - lo.z), centre, AXES[0]!));
    }
    return group;
  }
  if (f.kind === 'slidingDamper') return block(new THREE.Vector3(1.4, 12, 1.6), at.clone().setY(at.y - .7), AXES[0]!);
  return null;
}
