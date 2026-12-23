import { CORNER_STEPS, cornerCurve, cornerInnerBend, cornerLength } from '../../../basics/domain/geometry/corners';
import type { BoardPolygon } from '../wardrobe/shape/wardrobe-shape';
import type { MountedBoard } from './cabinet-boards';
import type { P } from '../../../basics/domain/drawings/drawing';

/** A rounded corner's formed board: its band as its outline, its form, and its cut the length along the line it bends about
 * (`neutralInset`: a kerfed board's skin, else its middle) by the depth. */
export function formedCorner(b: Pick<BoardPolygon, 'points' | 'corner' | 'side'>, at: 'top' | 'bottom', stock: number, d: number, box: MountedBoard, inset: number): MountedBoard {
  const corner = b.corner!, n = CORNER_STEPS, line = b.points.slice(0, n + 1), developed = cornerLength(corner, inset);
  return { ...box, outline: b.points, cut: { length: developed, width: d, thickness: stock }, note: `formed, ${cornerCurve(corner.curve).label.toLowerCase()} corner`,
    form: { ...corner, corner: `${at}${b.side === 'left' ? 'Left' : 'Right'}`, line, developed, innerBend: cornerInnerBend(corner, stock) } };
}
/** A formed board's box: the extent of its band. */
export function bandBox(points: readonly P[]) {
  const xs = points.map(p => p.x), ys = points.map(p => p.y);
  return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
}
