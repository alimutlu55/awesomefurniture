/**
 * The curves a corner is rounded to (docs/handoffs/rounded-corners.md, D1). Two things are rounded with them: a carcass
 * corner, where a side meets the top or the base and a board formed to the curve joins them, bent about the depth of the
 * piece; and a flat board's own corner (a door, a shelf, a top), cut to the curve on a CNC.
 *
 * A corner is measured in its own frame from the square corner the curve replaces: `u` along one edge, `v` along the
 * other (for a top corner, `u` along the top from the piece's outer face and `v` down the side from its top). Its leg
 * `r` is how far along each edge it starts; the curve runs from (0, r) to (r, 0) and leaves both edges square, so a
 * formed board's two ends are the end faces of the boards it meets. Centimetres. Every curve is one entry of
 * `CORNER_CURVES`: nothing branches on its key.
 */
export interface CornerPoint { readonly u: number; readonly v: number; /** The unit normal into the piece. */ readonly nu: number; readonly nv: number }

export interface CornerCurve {
  readonly key: string;
  readonly label: string;
  /** One plain sentence: what the curve looks like. */
  readonly help: string;
  /** The outer line at `s`, 0 on the side to 1 on the top, for a leg `r`. */
  readonly at: (r: number, s: number) => CornerPoint;
  /** The tightest radius of curvature on the outer line of a leg `r`. */
  readonly tightest: (r: number) => number;
  /** The leg whose outer line is nowhere tighter than `radius`. */
  readonly legFor: (radius: number) => number;
  /** Its line is part of a circle: a production file keeps it as a true arc. */
  readonly circular: boolean;
}

const HALF_PI = Math.PI / 2;

export const CORNER_CURVES: readonly CornerCurve[] = Object.freeze([
  {
    key: 'parabola', label: 'Parabola',
    help: 'Leaves each board gently and turns tightest in the middle.',
    // The quadratic Bézier from (0, r) to (r, 0) with its control point on the square corner: a parabola.
    at: (r, s) => {
      const tu = s, tv = -(1 - s), length = Math.hypot(tu, tv);
      return { u: s * s * r, v: (1 - s) * (1 - s) * r, nu: -tv / length, nv: tu / length };
    },
    tightest: r => r / Math.SQRT2,
    legFor: radius => radius * Math.SQRT2,
    circular: false,
  },
  {
    key: 'arc', label: 'Round',
    help: 'A quarter circle: the same radius all the way round.',
    at: (r, s) => {
      const a = s * HALF_PI, c = Math.cos(a), n = Math.sin(a);
      return { u: r - r * c, v: r - r * n, nu: c, nv: n };
    },
    tightest: r => r,
    legFor: radius => radius,
    circular: true,
  },
]);

/** The curve of `key`; the first entry for a key the registry does not know (a design saved with a curve since removed). */
export const cornerCurve = (key: string | undefined): CornerCurve => CORNER_CURVES.find(curve => curve.key === key) ?? CORNER_CURVES[0]!;
export const isCornerCurve = (key: unknown): key is string => CORNER_CURVES.some(curve => curve.key === key);

/** One corner as built: its leg and its curve. */
export interface ShapeCorner { readonly r: number; readonly curve: string }
/** How many straight pieces a corner is drawn and cut in: fine enough to read as a curve at any size the editor shows. */
export const CORNER_STEPS = 24;

/** The corner's line moved `inset` into the piece, from the side (s = 0) to the top (s = 1), in the corner's own frame. */
export function cornerLine(corner: ShapeCorner, inset = 0, steps = CORNER_STEPS): { u: number; v: number }[] {
  const curve = cornerCurve(corner.curve);
  // Both ends exactly where the boards they meet end: square to them, so no rounding leaves a hair between the two.
  return Array.from({ length: steps + 1 }, (_, k) => {
    if (k === 0) return { u: inset, v: corner.r };
    if (k === steps) return { u: corner.r, v: inset };
    const p = curve.at(corner.r, k / steps);
    return { u: p.u + p.nu * inset, v: p.v + p.nv * inset };
  });
}

/** The length of the corner's line `inset` into the piece: at half the board's thickness, the length the board is cut to
 * before it is formed. */
export function cornerLength(corner: ShapeCorner, inset = 0, steps = CORNER_STEPS * 4): number {
  const line = cornerLine(corner, inset, steps);
  return line.slice(1).reduce((sum, p, k) => sum + Math.hypot(p.u - line[k]!.u, p.v - line[k]!.v), 0);
}

/** The tightest radius on the corner's inner face, a board `thickness` thick: what a workshop's former has to reach. */
export const cornerInnerBend = (corner: ShapeCorner, thickness: number): number => cornerCurve(corner.curve).tightest(corner.r) - thickness;

/** The least leg a board `thickness` thick can be formed to on `curve`: its inner face bent no tighter than its own
 * thickness. Whole millimetres, rounded up. */
export const leastCornerLeg = (curve: string, thickness: number): number => Math.ceil(cornerCurve(curve).legFor(2 * thickness) * 10 - 1e-9) / 10;
