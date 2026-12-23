import type { EditorDesign } from '../../../../design/domain/wardrobe/editor-design';
import { wardrobePanelThickness } from '../carcass';
import { plinthOf } from '../plinth-values';
import { cornerLine, leastCornerLeg, type ShapeCorner } from '../../../../basics/domain/geometry/corners';
import { CORNER_SIDES, type CornerSide, shapeCornersOf } from '../../../../design/domain/wardrobe/shape/piece-corners';

import type { StudioContext } from '../../../../catalogue/domain/studio-context';
/**
 * The bottom of a piece as one profile, the mirror of the top's: where each side
 * starts, what the base spans, the formed board at each rounded bottom corner, the floor inside and the underside
 * outside. Read by the base board, the sides (`cabinetBoards`), the back's lower edge (`backBoards`), a front's lower
 * edge, the legs and the plinth board (`method-parts.ts`): never a rule per reader. With no bottom corner every answer is
 * the square piece's. Centimetres, the front plane: x from the left face, y up from the floor.
 *
 * A bottom corner is built only where the sides start at the base's underside (on legs, on the floor, on the wall):
 * `sidesFrom` is where the piece's methods start them (`pieceSidesFrom`), which a caller passes so this leaf reads no
 * method. On a plinth frame the sides run to the floor past the base, and the bottom corners stay square.
 */

const EPS = 1e-6, LEAST_BASE = 5;
type Pt = { x: number; y: number };

/** The bottom corners built, by side. */
export function bottomCorners(studioCtx: StudioContext, design: EditorDesign, sidesFrom: number): Partial<Record<CornerSide, ShapeCorner>> {
  const asked = shapeCornersOf(design), lift = plinthOf(design), t = wardrobePanelThickness(studioCtx, design);
  if (!asked || sidesFrom < lift - EPS) return {};
  const fits = (c: ShapeCorner | undefined) => !!c && c.r >= leastCornerLeg(c.curve, t) - EPS;
  const left = fits(asked.bottomLeft) ? asked.bottomLeft : undefined, right = fits(asked.bottomRight) ? asked.bottomRight : undefined;
  // The base left between them: at least a short board.
  if (left && right && left.r + right.r + LEAST_BASE > design.w + EPS) return {};
  return { ...(left ? { left } : {}), ...(right ? { right } : {}) };
}

/** Where the side on `side` starts: where the methods start it, or a leg above it at a rounded corner. */
export const sideFrom = (studioCtx: StudioContext, design: EditorDesign, sidesFrom: number, side: CornerSide): number =>
  sidesFrom + (bottomCorners(studioCtx, design, sidesFrom)[side]?.r ?? 0);

/** What the base board spans: between the sides, or from each rounded corner's leg. */
export function baseSpan(studioCtx: StudioContext, design: EditorDesign, sidesFrom: number): { x0: number; x1: number } {
  const built = bottomCorners(studioCtx, design, sidesFrom), t = wardrobePanelThickness(studioCtx, design);
  return { x0: built.left?.r ?? t, x1: design.w - (built.right?.r ?? t) };
}

/** Where the underside is flat: the whole width, or between the rounded corners' legs (legs and a plinth board stand
 * under it). */
export function flatBottom(studioCtx: StudioContext, design: EditorDesign, sidesFrom: number): { x0: number; x1: number } {
  const built = bottomCorners(studioCtx, design, sidesFrom);
  return { x0: built.left?.r ?? 0, x1: design.w - (built.right?.r ?? 0) };
}

/** A bottom corner's line `inset` in, in the front plane, from the side's end to the base's end. */
function line(design: EditorDesign, side: CornerSide, corner: ShapeCorner, inset: number): Pt[] {
  const lift = plinthOf(design), w = design.w;
  return cornerLine(corner, inset).map(p => ({ x: side === 'left' ? p.u : w - p.u, y: lift + p.v }));
}

/** Each rounded bottom corner's formed board: its band (outer line from the side to the base, then the inner line back)
 * and the corner it rounds. */
export function bottomCornerBands(studioCtx: StudioContext, design: EditorDesign, sidesFrom: number): { side: CornerSide; corner: ShapeCorner; points: Pt[] }[] {
  const built = bottomCorners(studioCtx, design, sidesFrom), t = wardrobePanelThickness(studioCtx, design);
  return CORNER_SIDES.flatMap(side => {
    const corner = built[side];
    return corner ? [{ side, corner, points: [...line(design, side, corner, 0), ...line(design, side, corner, t).reverse()] }] : [];
  });
}

/** A profile across [x0, x1] following `flat` where no corner curves and each rounded corner's line `inset` in where
 * one does, left to right. */
function profile(studioCtx: StudioContext, design: EditorDesign, sidesFrom: number, x0: number, x1: number, flat: number, inset: number): Pt[] {
  const built = bottomCorners(studioCtx, design, sidesFrom);
  let out: Pt[] = [{ x: x0, y: flat }, { x: x1, y: flat }];
  for (const side of CORNER_SIDES) {
    const corner = built[side];
    if (!corner) continue;
    const curve = line(design, side, corner, inset).sort((a, b) => a.x - b.x), from = curve[0]!.x, to = curve[curve.length - 1]!.x;
    const yAt = (x: number) => {
      if (x <= from + EPS) return curve[0]!.y;
      if (x >= to - EPS) return curve[curve.length - 1]!.y;
      const k = Math.max(1, curve.findIndex(p => p.x >= x - EPS)), a = curve[k - 1]!, b = curve[k]!;
      return b.x - a.x < EPS ? Math.max(a.y, b.y) : a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x);
    };
    const lo = Math.max(x0, side === 'left' ? 0 : from), hi = Math.min(x1, side === 'left' ? to : design.w);
    if (hi <= lo + EPS) continue;
    const mid = curve.filter(p => p.x > lo + EPS && p.x < hi - EPS).map(p => ({ x: p.x, y: Math.max(flat, p.y) }));
    const ends = [{ x: lo, y: Math.max(flat, yAt(lo)) }, ...mid, { x: hi, y: Math.max(flat, yAt(hi)) }];
    out = [...out.filter(p => p.x < lo - EPS), ...ends, ...out.filter(p => p.x > hi + EPS)];
  }
  return out;
}

/** The floor inside across [x0, x1]: the base's upper face, up each rounded corner's inner face beside it. */
export const floorPolyline = (studioCtx: StudioContext, design: EditorDesign, sidesFrom: number, x0: number, x1: number): Pt[] =>
  profile(studioCtx, design, sidesFrom, x0, x1, plinthOf(design) + wardrobePanelThickness(studioCtx, design), wardrobePanelThickness(studioCtx, design));
/** The underside outside across [x0, x1]: the base's lower face, up each rounded corner's outer line beside it. */
export const outerBottomPolyline = (studioCtx: StudioContext, design: EditorDesign, sidesFrom: number, x0: number, x1: number): Pt[] =>
  profile(studioCtx, design, sidesFrom, x0, x1, plinthOf(design), 0);
