import * as THREE from 'three';
import { slotsCut } from '../../domain/drawings/board-shape';
import type { Board } from '../../domain/drawings/cabinet-boards';
import type { MakePiece } from '../../domain/make/make-parts';
import { boardBox } from './board-geometry';
import { profiledBoardGeometry } from './profiled-board-3d';
import { edgeRounding } from './thick-tape-3d';
import { twoViewGeometry } from './two-view-geometry';

/** Whether a board's solid is drawn from an outline, in place, and not as a box about its middle. */
export const isCutOut = (b: Board) => { const cut = slotsCut(b); return !!(cut.outline || cut.sideOutline); };
/** A board's solid in the piece group's frame (centred across and through the piece, up from the floor). */
export function boardGeometry(board: Board, size: MakePiece['size']) {
  const b = slotsCut(board);
  if (b.notch) {
    // Cut round the skirting: what its front and its side profile both allow, a sloped top and the notch in one solid.
    const front = b.outline ?? [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }];
    return { geometry: twoViewGeometry([front.map(p => ({ x: p.x - size.w / 2, y: p.y }))], b.sideOutline!.map(p => ({ x: p.x - size.d / 2, y: p.y }))), centre: new THREE.Vector3() };
  }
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
  const g = b.profile ? profiledBoardGeometry(b) : boardBox(b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0, edgeRounding(b));
  return { geometry: g, centre: new THREE.Vector3((b.x0 + b.x1) / 2 - size.w / 2, (b.y0 + b.y1) / 2, (b.z0 + b.z1) / 2 - size.d / 2) };
}
