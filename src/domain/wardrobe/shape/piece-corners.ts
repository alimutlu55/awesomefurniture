import { cornerCurve, type ShapeCorner } from './corners';

/**
 * What a design saves of its rounded carcass corners (docs/handoffs/rounded-corners.md, D5): one leg and one curve for
 * the piece, and a flag per corner. Absent: every corner square, as every design saved before. How each corner is made is
 * the piece's method of the `corner` family (construction/corner-methods.ts).
 */
export type CarcassCorner = 'topLeft' | 'topRight' | 'bottomLeft' | 'bottomRight';
export const CARCASS_CORNERS: readonly CarcassCorner[] = ['topLeft', 'topRight', 'bottomLeft', 'bottomRight'];
export interface PieceCorners {
  /** The leg, cm: how far along each board the curve starts. Absent: `DEFAULT_CORNER_CM`. */
  readonly r?: number | undefined;
  /** A key of `CORNER_CURVES`; absent: the first. */
  readonly curve?: string | undefined;
  readonly topLeft?: boolean | undefined;
  readonly topRight?: boolean | undefined;
  readonly bottomLeft?: boolean | undefined;
  readonly bottomRight?: boolean | undefined;
}
export interface CorneredDesign { readonly corners?: PieceCorners | undefined }

/** The leg a corner starts at when a piece saves none, cm: the platform's starting value of `cornerRadius`. */
export const DEFAULT_CORNER_CM = 12;

export const cornerRadiusOf = (design: CorneredDesign): number => design.corners?.r ?? DEFAULT_CORNER_CM;
export const cornerCurveOf = (design: CorneredDesign): string => cornerCurve(design.corners?.curve).key;
/** The corners a piece asks to round, in `CARCASS_CORNERS` order. */
export const roundedCorners = (design: CorneredDesign): CarcassCorner[] => CARCASS_CORNERS.filter(at => design.corners?.[at] === true);
export const hasRoundedCorner = (design: CorneredDesign): boolean => roundedCorners(design).length > 0;

/** The corners of the piece's top (left, right) and of its bottom, each present only where it is asked for. */
export interface ShapeCorners {
  readonly left?: ShapeCorner | undefined; readonly right?: ShapeCorner | undefined;
  readonly bottomLeft?: ShapeCorner | undefined; readonly bottomRight?: ShapeCorner | undefined;
}
export type CornerSide = 'left' | 'right';
export const CORNER_SIDES: readonly CornerSide[] = ['left', 'right'];

/** The corners a design asks for, as its shape reads them; undefined when it rounds none. */
export function shapeCornersOf(design: CorneredDesign): ShapeCorners | undefined {
  if (!hasRoundedCorner(design)) return undefined;
  const corner: ShapeCorner = { r: cornerRadiusOf(design), curve: cornerCurveOf(design) }, c = design.corners!;
  return { ...(c.topLeft ? { left: corner } : {}), ...(c.topRight ? { right: corner } : {}),
    ...(c.bottomLeft ? { bottomLeft: corner } : {}), ...(c.bottomRight ? { bottomRight: corner } : {}) };
}
