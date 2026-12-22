import type * as THREE from 'three';
import type { MountedBoard } from '../../domain/drawings/cabinet-boards';
import { boardSeed, boardUVs } from './board-geometry';
import { twoViewGeometry } from './two-view-geometry';

/**
 * An upright cut round the skirting board (domain/drawings/skirting-notch.ts) as built: the frame draws the whole board as
 * any other; this gives its mesh the board's true solid, its bottom back corner gone, with the grain where it was. A board
 * that is whole, or none, leaves what is drawn as it is. `w` and `d` are the piece's: the mesh stands in the cabinet's
 * frame, centred across and through it. Centimetres.
 */
export function notchBoard(drawn: THREE.Object3D, b: MountedBoard | null | undefined, { w, d }: { readonly w: number; readonly d: number }): void {
  if (!b?.notch) return;
  const mesh = drawn as THREE.Mesh;
  const { x, y, z } = mesh.position, front = b.outline ?? [{ x: b.x0, y: b.y0 }, { x: b.x1, y: b.y0 }, { x: b.x1, y: b.y1 }, { x: b.x0, y: b.y1 }];
  const geometry = twoViewGeometry([front.map(p => ({ x: p.x - w / 2 - x, y: p.y - y }))], b.sideOutline!.map(p => ({ x: p.x - d / 2 - z, y: p.y - y })));
  const { board, grainDirection, boardMapping } = (mesh.material as THREE.Material).userData;
  if (board) boardUVs(geometry, boardSeed(x, y, z), grainDirection, boardMapping);
  mesh.geometry = geometry;
}
