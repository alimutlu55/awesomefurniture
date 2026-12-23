import * as THREE from 'three';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import type { MakePiece } from '../../build/domain/make-parts';
import { boardBox } from './board-geometry';
import { profiledBoardGeometry } from './profiled-board-3d';

/** A board's solid in the piece group's frame (centred across and through the piece, up from the floor). */
export function boardGeometry(b: Board, size: MakePiece['size']) {
  if (b.outline) {
    const shape = new THREE.Shape(b.outline.map(p => new THREE.Vector2(p.x - size.w / 2, p.y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: b.z1 - b.z0, bevelEnabled: false });
    g.translate(0, 0, b.z0 - size.d / 2);
    return { geometry: g, centre: new THREE.Vector3() };
  }
  if (b.sideOutline) {
    // Cut to a front-to-back slope: its side profile (z, y) drawn across its thickness (x), turned a quarter about y.
    const shape = new THREE.Shape(b.sideOutline.map(p => new THREE.Vector2(p.x - size.d / 2, p.y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: b.x1 - b.x0, bevelEnabled: false });
    g.rotateY(-Math.PI / 2);
    g.translate(b.x1 - size.w / 2, 0, 0);
    return { geometry: g, centre: new THREE.Vector3() };
  }
  const g = b.profile ? profiledBoardGeometry(b) : boardBox(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0);
  return { geometry: g, centre: new THREE.Vector3((b.x0 + b.x1) / 2 - size.w / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2 - size.d / 2) };
}
