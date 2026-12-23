import type { WardrobeShape } from '../../../../design/domain/wardrobe/shape/outline';
import { cornerLine, leastCornerLeg, type ShapeCorner } from '../../../../basics/domain/geometry/corners';
import { CORNER_SIDES, type CornerSide, type ShapeCorners } from '../../../../design/domain/wardrobe/shape/piece-corners';
import type { BoardPolygon, CeilingPiece } from './wardrobe-shape';

/**
 * A rounded carcass corner in the piece's top: `resolveShape` carries the corners a
 * design asks for, `shapeBoards` stops the top board at each built corner's leg and adds its formed board, `ceilingPieces`
 * gives the underside it leaves (the side's end, then its inner face) and `outerPolyline` follows its curve. Every reader
 * of the top profile follows without a rule of its own. Centimetres, the piece's front plane.
 */
const EPS = 1e-6, FLAT = .05;
/** The shortest top board left beside a corner (wardrobe-shape.ts MIN_SEGMENT). */
const LEAST_TOP = 5;

/** The corners of a shape that are built: each asked for, on a flat end of the top long enough to leave a top board
 * beside it, with a leg its board can be formed to. A top whose rear differs from its front builds none. */
export function builtCorners(shape: WardrobeShape, thickness: number): Pick<ShapeCorners, CornerSide> {
  const asked = shape.corners, pts = shape.top;
  if (!asked || shape.back || pts.length < 2) return {};
  const flatRun = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.y - b.y) < FLAT ? b.x - a.x : 0;
  const first = flatRun(pts[0]!, pts[1]!), last = flatRun(pts[pts.length - 2]!, pts[pts.length - 1]!), one = pts.length === 2;
  const fits = (corner: ShapeCorner | undefined, run: number, other: ShapeCorner | undefined) =>
    !!corner && corner.r >= leastCornerLeg(corner.curve, thickness) - EPS && corner.r + (one && other ? other.r : 0) + LEAST_TOP <= run + EPS;
  const left = fits(asked.left, first, asked.right) ? asked.left : undefined;
  const right = fits(asked.right, last, left) ? asked.right : undefined;
  return { ...(left ? { left } : {}), ...(right ? { right } : {}) };
}

const place = (side: CornerSide, w: number, h: number) => (p: { u: number; v: number }) => ({ x: side === 'left' ? p.u : w - p.u, y: h - p.v });

/** The top boards with each built corner's board added and the top board beside it stopped at the corner's leg. A corner
 * board's `points` are its band, outer line first; `under` is the underside it leaves, left to right: the end of the
 * side it stands on, then its inner face up to the top board. */
export function withCornerBoards(shape: WardrobeShape, boards: BoardPolygon[], thickness: number): BoardPolygon[] {
  const built = builtCorners(shape, thickness), pts = shape.top, w = pts[pts.length - 1]!.x;
  if (!built.left && !built.right) return boards;
  const out = boards.map(board => ({ ...board, points: board.points.map(p => ({ ...p })) }));
  for (const side of CORNER_SIDES) {
    const corner = built[side];
    if (!corner) continue;
    const h = (side === 'left' ? pts[0]! : pts[pts.length - 1]!).y, segment = side === 'left' ? 0 : pts.length - 2, at = place(side, w, h);
    const top = out.find(board => board.kind === 'top' && board.segment === segment)!;
    // A top board's points: its underside left to right, then its upper face right to left.
    const [low, high] = side === 'left' ? [0, 3] : [1, 2];
    top.points[low]!.x = top.points[high]!.x = at({ u: corner.r, v: 0 }).x;
    const outer = cornerLine(corner).map(at), inner = cornerLine(corner, thickness).map(at);
    const end = at({ u: 0, v: corner.r }), under = [end, ...inner];
    out.push({ kind: 'corner', segment, side, corner, points: [...outer, ...inner.reverse()], under: side === 'left' ? under : under.reverse() });
  }
  return out;
}

/** The underside a corner board leaves, as the linear pieces the clear interior lies below. */
export function cornerCeiling(under: readonly { x: number; y: number }[]): CeilingPiece[] {
  return under.slice(1).flatMap((b, k) => {
    const a = under[k]!;
    return b.x - a.x > EPS ? [{ x0: a.x, x1: b.x, y0: a.y, y1: b.y }] : [];
  });
}

/** An outer profile between `x0` and `x1` with each built corner's curve in place of the square corner it replaces. */
export function withCornerOutline(shape: WardrobeShape, thickness: number, x0: number, x1: number, outline: { x: number; y: number }[]): { x: number; y: number }[] {
  const built = builtCorners(shape, thickness), pts = shape.top, w = pts[pts.length - 1]!.x;
  let out = outline;
  for (const side of CORNER_SIDES) {
    const corner = built[side];
    if (!corner) continue;
    const h = (side === 'left' ? pts[0]! : pts[pts.length - 1]!).y, line = cornerLine(corner).map(place(side, w, h)).sort((a, b) => a.x - b.x);
    const from = line[0]!.x, to = line[line.length - 1]!.x;
    if (x1 <= from + EPS || x0 >= to - EPS) continue;
    // The height of the curve straight up from `x`.
    const yAt = (x: number) => {
      const k = Math.max(1, line.findIndex(p => p.x >= x - EPS)), a = line[k - 1]!, b = line[k]!;
      return b.x - a.x < EPS ? Math.max(a.y, b.y) : a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
    };
    const lo = Math.max(x0, from), hi = Math.min(x1, to);
    const curve = [{ x: lo, y: yAt(lo) }, ...line.filter(p => p.x > lo + EPS && p.x < hi - EPS), { x: hi, y: yAt(hi) }];
    out = [...out.filter(p => p.x < lo - EPS), ...curve, ...out.filter(p => p.x > hi + EPS)];
  }
  return out;
}
