import { limitValues, type ParameterLimit } from '../../../catalogue/domain/construction/parameter-limit';
import { shareMillimetres } from '../../../basics/domain/geometry/millimetres';
import { tallestToStandUp } from '../make/stand-up';

/**
 * How a piece is fitted into the space it stands in: a carcass made to slide in, and a filler strip in the gap left at
 * each wall and under the ceiling (wall-strips.ts), cut on site to follow it. Beside another piece there is no strip: the
 * carcass goes up to it. This is the one rule for it, in whole millimetres that add up to the space: the Size panel's
 * buttons, the suggestion over the toolbar, the Design check's fix and a design an agent describes all read it
 * (layout/application/commands/wall-fit.ts).
 */

/** A strip that can close the gap at one side. */
export interface FitStrip {
  /** How wide it is wanted: what the person gave it, else the business's usual width. */
  readonly width: number;
  /** The person gave it: it stays as wide as it is. */
  readonly kept: boolean;
  /** The narrowest that will do: a handle's room beside a door hung at that end, a wall that leans in. */
  readonly least: number;
  /** The widths a strip may have here. */
  readonly offered: ParameterLimit;
}
/** One side of the space, all in millimetres. */
export interface FitSide {
  /** From the carcass to what stands there. */
  readonly space: number;
  /** What the carcass keeps off it where no strip closes the gap: nothing beside a neighbour. */
  readonly off: number;
  readonly strip?: FitStrip | undefined;
}
export interface AcrossFit {
  readonly width: number;
  /** What is left at either side, and whether a strip closes it. */
  readonly left: number; readonly right: number;
  readonly strips: { readonly left?: number; readonly right?: number };
  /** The space is wider than the piece can be made: a second one goes beside it. */
  readonly second: boolean;
}
export type Refused = { readonly refused: string };

/** The narrowest strip offered that is at least this wide; none where there is no such strip. */
const stripFrom = (offered: ParameterLimit, least: number): number | undefined => limitValues(offered).find(mm => mm >= least - 1e-6);
const cm = (mm: number) => String(Math.round(mm) / 10);
/** The width a side's strip takes; undefined where no strip there closes the gap. */
function stripWidth({ strip }: FitSide): number | undefined {
  if (!strip) return undefined;
  if (strip.kept) return strip.width;
  // Where even the widest leaves a handle too little room it is still the best there is; a wall leaning in by more is not closed by one.
  return stripFrom(strip.offered, Math.max(strip.width, strip.least)) ?? limitValues(strip.offered).at(-1);
}

/** The width of the carcass between what stands at its two sides, and the strips beside it. */
export function fitAcross(piece: { readonly width: number; readonly min: number; readonly max: number }, left: FitSide, right: FitSide): AcrossFit | Refused {
  const sides = [left, right], space = Math.floor(left.space + piece.width + right.space + 1e-6);
  let strips = sides.map(stripWidth);
  const taken = () => sides.map((side, k) => strips[k] ?? side.off), rest = () => space - taken().reduce((a, b) => a + b, 0);
  if (rest() < piece.min) return { refused: `This space is too narrow: it is ${cm(space)} cm wide, and this piece takes at least ${cm(space - rest() + piece.min)} cm.` };
  let second = rest() > piece.max;
  if (second) {
    // A little too wide for the widest piece: wider strips close it, those the person did not set.
    const free = sides.map((side, k) => strips[k] !== undefined && !side.strip!.kept), more = shareMillimetres(rest() - piece.max, free.map(Number));
    const wider = strips.map((mm, k) => free[k] ? stripFrom(sides[k]!.strip!.offered, mm! + more[k]!) : mm);
    if (free.some(Boolean) && free.every((is, k) => !is || wider[k] !== undefined)) { strips = wider; second = rest() > piece.max; }
  }
  if (!second) {
    const [l, r] = taken() as [number, number];
    return { width: rest(), left: l, right: r, strips: { ...(strips[0] !== undefined ? { left: l } : {}), ...(strips[1] !== undefined ? { right: r } : {}) }, second };
  }
  // The widest piece, at the strip the person put on, else in the middle; no new strip closes what is left.
  const over = space - piece.max, kept = sides.map(side => side.strip?.kept ? side.strip.width : undefined);
  const l = kept[0] ?? (kept[1] !== undefined ? over - kept[1] : over / 2);
  return { width: piece.max, left: l, right: over - l, strips: { ...(kept[0] !== undefined ? { left: kept[0] } : {}), ...(kept[1] !== undefined ? { right: kept[1] } : {}) }, second };
}

/** The height of the carcass under a level ceiling: the tallest that can be built lying down and stood up there
 * (make/stand-up.ts), and the strip that closes what is left over it. */
export function fitUnder(piece: { readonly depth: number; readonly min: number; readonly max: number }, ceiling: number, strip: Omit<FitStrip, 'least'>): { readonly height: number; readonly strip: number } | Refused {
  const tallest = Math.min(piece.max, Math.floor(tallestToStandUp(ceiling / 10, piece.depth / 10) * 10 + 1e-6)), whole = Math.floor(ceiling + 1e-6);
  const low = { refused: `The ceiling is too low for this piece: it is at least ${cm(piece.min)} cm high.` };
  if (tallest < piece.min) return low;
  const closing = strip.kept && whole - strip.width <= tallest ? strip.width : stripFrom(strip.offered, whole - tallest);
  if (closing === undefined) return { refused: `The ceiling is too high for this piece: at its tallest, ${cm(tallest)} cm, a filler strip does not reach it.` };
  return whole - closing < piece.min ? low : { height: whole - closing, strip: closing };
}
