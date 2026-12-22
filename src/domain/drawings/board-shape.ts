import { CORNER_STEPS, cornerCurve, type ShapeCorner } from '../wardrobe/shape/corners';
import type { P } from './drawing';

/**
 * What a board is beyond its box. Every reader asks the board, never its note.
 *
 * - A **contour**: the board's own face (the two axes it is not thin along) is a rectangle with some of its four corners
 *   rounded. It is cut on a CNC; its blank is its bounding rectangle, its tape runs along its outline.
 * - A **form**: the board is bent to a curve about the depth of the piece (a rounded carcass corner). Its front-view
 *   `outline` is its band, its `cut` is its developed length × depth × thickness.
 *
 * Centimetres, the piece's frame (x from its left face, y up, z from its back).
 */

/** A corner of a board's face: low or high along the face's first axis, then along its second (`10`: the high end of
 * the first axis, the low end of the second). For a board in the front plane, x then y: `00` bottom left, `11` top right. */
export type FaceCorner = '00' | '10' | '11' | '01';
export const FACE_CORNERS: readonly FaceCorner[] = ['00', '10', '11', '01'];
export interface ContourCorner extends ShapeCorner { readonly at: FaceCorner }
export interface BoardContour { readonly corners: readonly ContourCorner[] }

/** A board formed to a curve: the corner it rounds and the line it follows, seen from the front. */
export interface BoardForm extends ShapeCorner {
  /** The carcass corner it rounds. */
  readonly corner: 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
  /** Its outer line, from the end on the side to the end on the top or base, in the front plane. */
  readonly line: readonly P[];
  /** Its length half a board in, cut flat before it is formed. */
  readonly developed: number;
  /** The tightest radius on its inner face. */
  readonly innerBend: number;
}

export type Axis3 = 'x' | 'y' | 'z';
/** The parts of a board its face is read from: its box, its front outline, its contour and its form. */
export interface ShapedBoard {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number; readonly z0: number; readonly z1: number;
  readonly outline?: readonly P[] | undefined;
  readonly contour?: BoardContour | undefined;
  readonly form?: BoardForm | undefined;
}

const lowHigh = (b: ShapedBoard, axis: Axis3): [number, number] => [b[`${axis}0`], b[`${axis}1`]];

/** The board's face outline: points in its two face axes (`x` the first, `y` the second, piece coordinates), anticlockwise
 * from its low corner. From its contour, else its outline where it lies in the front plane, else its rectangle. */
export function faceOutline(b: ShapedBoard, thin: Axis3): { axes: [Axis3, Axis3]; points: P[] } {
  const axes = (['x', 'y', 'z'] as const).filter(axis => axis !== thin) as [Axis3, Axis3];
  if (b.outline && thin === 'z' && !b.contour) return { axes, points: [...b.outline] };
  const [a0, a1] = lowHigh(b, axes[0]), [b0, b1] = lowHigh(b, axes[1]);
  return { axes, points: roundedRectangle(a0, a1, b0, b1, b.contour?.corners ?? []) };
}

/** A rectangle with the corners given rounded, anticlockwise from (a0, b0). A corner wider than half a side is held to it. */
export function roundedRectangle(a0: number, a1: number, b0: number, b1: number, corners: readonly ContourCorner[]): P[] {
  const box: Record<FaceCorner, { x: number; y: number; dx: number; dy: number }> = {
    '00': { x: a0, y: b0, dx: 1, dy: 1 }, '10': { x: a1, y: b0, dx: -1, dy: 1 }, '11': { x: a1, y: b1, dx: -1, dy: -1 }, '01': { x: a0, y: b1, dx: 1, dy: -1 },
  };
  const most = Math.min(a1 - a0, b1 - b0) / 2;
  // Each corner is walked from the edge that comes before it anticlockwise to the edge after it.
  const before: Record<FaceCorner, 'x' | 'y'> = { '00': 'y', '10': 'x', '11': 'y', '01': 'x' };
  return FACE_CORNERS.flatMap(at => {
    const c = box[at], corner = corners.find(k => k.at === at);
    if (!corner || corner.r <= 0) return [{ x: c.x, y: c.y }];
    const r = Math.min(corner.r, most), curve = cornerCurve(corner.curve);
    return Array.from({ length: CORNER_STEPS + 1 }, (_, k) => {
      const p = curve.at(r, k / CORNER_STEPS);
      // The curve runs from (0, r) to (r, 0): `v` along the edge before, `u` along the edge after.
      const [along, across] = before[at] === 'y' ? [p.u, p.v] : [p.v, p.u];
      return { x: c.x + c.dx * along, y: c.y + c.dy * across };
    });
  });
}

/** The length round a closed outline: the tape a board's edge takes all round. */
export function perimeter(points: readonly P[]): number {
  return points.reduce((sum, p, k) => { const q = points[(k + 1) % points.length]!; return sum + Math.hypot(q.x - p.x, q.y - p.y); }, 0);
}
/** The area inside a closed outline. */
export function polygonArea(points: readonly P[]): number {
  return Math.abs(points.reduce((sum, p, k) => { const q = points[(k + 1) % points.length]!; return sum + p.x * q.y - q.x * p.y; }, 0)) / 2;
}
/** The tightest radius a contour's outline turns at, Infinity for a rectangle. */
export const contourTightest = (contour: BoardContour | undefined): number =>
  Math.min(Infinity, ...(contour?.corners ?? []).map(c => cornerCurve(c.curve).tightest(c.r)));
/** Whether a board is cut to a shape a beam saw cannot follow: a contour, or a front outline that is not its rectangle. */
export const routedOnCnc = (b: { readonly contour?: BoardContour | undefined }): boolean => !!b.contour?.corners.length;

/** A board given a contour. One in the front plane (a door, a drawer front) also takes the contour as its front
 * `outline`, so every reader of a front outline (the 3D, the drawings, Make) follows it unchanged. */
export function withContour<B extends ShapedBoard>(board: B, contour: BoardContour, thin: Axis3): B {
  if (!contour.corners.length) return board;
  const shaped = { ...board, contour };
  return thin === 'z' ? { ...shaped, outline: faceOutline({ ...shaped, outline: undefined }, thin).points } : shaped;
}

/** A board whose upper or lower edge is slotted, with the slots cut out of its outline: what is cut, drawn and routed. Any
 * other board as it is. */
export function slotsCut<B extends ShapedBoard & { readonly sideOutline?: readonly P[] | undefined;
  readonly machining?: readonly { readonly outline: readonly P[]; readonly z0: number; readonly z1: number; readonly kind: string }[] | undefined }>(b: B): B {
  const slots = (b.machining ?? []).filter(m => m.kind === 'slot');
  if (!slots.length) return b;
  // It runs front to back where it is thinner across; its outline then is (z, y).
  const deep = b.x1 - b.x0 < b.z1 - b.z0, [a0, a1] = deep ? [b.z0, b.z1] : [b.x0, b.x1], y0 = b.y0, y1 = b.y1, near = (p: number, q: number) => Math.abs(p - q) < 1e-6;
  const cuts = slots.map(({ outline, z0, z1 }) => {
    const xs = outline.map(p => p.x), ys = outline.map(p => p.y);
    return { from: deep ? z0 : Math.min(...xs), to: deep ? z1 : Math.max(...xs), low: Math.min(...ys), up: Math.max(...ys) };
  }).sort((p, q) => p.from - q.from);
  const points = [{ x: a0, y: y0 }, ...cuts.filter(s => near(s.low, y0)).flatMap(s => [{ x: s.from, y: y0 }, { x: s.from, y: s.up }, { x: s.to, y: s.up }, { x: s.to, y: y0 }]),
    { x: a1, y: y0 }, { x: a1, y: y1 }, ...cuts.filter(s => near(s.up, y1)).reverse().flatMap(s => [{ x: s.to, y: y1 }, { x: s.to, y: s.low }, { x: s.from, y: s.low }, { x: s.from, y: y1 }]),
    { x: a0, y: y1 }];
  return { ...b, ...(deep ? { sideOutline: points } : { outline: points }) };
}
