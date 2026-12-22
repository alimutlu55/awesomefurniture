import { BufferAttribute, type BufferGeometry, type Mesh, type Object3D } from 'three';
import type { Board } from '../../domain/drawings/cabinet-boards';
import { ownTape } from '../../domain/factory/part-edges';
import { BOARD_EDGE } from './board-geometry';

/** How far a board's edges are rounded, cm: a tape of the piece's own (drawings/edge-tape.ts) by its whole thickness, as a
 * thick tape is trimmed; every other board as sanded (BOARD_EDGE). */
export function edgeRounding(b: Pick<Board, 'banding'>): number {
  return Math.max(BOARD_EDGE, ...Object.values(b.banding ?? {}).map(s => (ownTape(s) ?? 0) / 10));
}

/** The same board with its edges rounded by `to` instead of `from`: every point of a rounded box stands off its corner by its
 * normal times the rounding (RoundedBoxGeometry), so its size, its faces and where its grain lies stay. */
function rounded(geometry: BufferGeometry, from: number, to: number): BufferGeometry {
  const out = geometry.clone(), p = (geometry.attributes.position as BufferAttribute).clone(), n = geometry.attributes.normal as BufferAttribute;
  const move = (at: number, normal: number) => at + (normal - Math.sign(at)) * (to - from);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, move(p.getX(i), n.getX(i)), move(p.getY(i), n.getY(i)), move(p.getZ(i), n.getZ(i)));
  out.setAttribute('position', p);
  return out;
}

/** Shows the piece's own tape on what is drawn of it: the boards of the sizes it goes on, wherever they hang and however far
 * they stand open. Their figures and everything else about them stay; nothing is touched on a piece without one. */
export function showThickTape(group: Object3D, boards: readonly Board[]): void {
  const thick = boards.flatMap(b => edgeRounding(b) > BOARD_EDGE ? [{ size: [b.x1 - b.x0, b.y1 - b.y0, b.z1 - b.z0], to: edgeRounding(b) }] : []);
  if (!thick.length) return;
  group.traverse(object => {
    const { geometry } = object as Mesh, box = (geometry as { parameters?: { width: number; height: number; depth: number; radius?: number } } | undefined)?.parameters;
    if (!geometry || box?.radius !== BOARD_EDGE) return;
    const drawn = [box.width, box.height, box.depth], own = thick.find(({ size }) => size.every((s, i) => Math.abs(s - drawn[i]!) < .05));
    if (own) (object as Mesh).geometry = rounded(geometry, BOARD_EDGE, own.to);
  });
}
