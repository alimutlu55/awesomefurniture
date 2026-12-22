import { FOOT_ROOM_CM, openFloorsOf, type OpenFloorDesign } from './open-floor';
import { plinthOf, type PlinthDesign } from './plinth-values';

/**
 * A piece's sides cut round the skirting board behind it (the `cut-round` method, construction/skirting-methods.ts): a
 * notch at the bottom back corner of each upright that stands on the floor, so the piece stands with its back on the wall
 * and the skirting stays. The design saves the skirting it is cut to (`skirtingCut`) only while one is behind it; what
 * keeps that true is application/projects/skirting-follow.ts, and the cut itself drawings/skirting-notch.ts. Centimetres.
 */
export interface SkirtingCut {
  /** The skirting's height over the floor. */
  readonly height: number;
  /** How far it reaches into the piece from its back: its thickness, less what the piece stands off the wall. */
  readonly reach: number;
}
export type SkirtingCutDesign = PlinthDesign & OpenFloorDesign & { readonly d: number; readonly skirtingCut?: SkirtingCut | undefined };

/** How much higher and deeper than the skirting its notch is cut: walls and skirtings are not straight. To confirm with a
 * workshop. */
export const SKIRTING_PLAY_CM = .5;

/** The shallowest piece whose sides can be cut round a skirting: in front of the notch its plinth frame needs room for the
 * screws from both its rails, in every joint system. To confirm with a workshop. */
export const SKIRTING_CUT_LEAST_DEPTH_CM = 23;

const EPS = 1e-6;

/** Why the sides cannot be cut round a skirting this high, and what helps; nothing when they can. Only the uprights are
 * ever cut: a skirting that would meet the bottom or the back is taken off instead. */
export function skirtingCutProblem(design: SkirtingCutDesign, { height }: SkirtingCut): string | null {
  const plinth = plinthOf(design);
  if (plinth <= 0) return 'Its bottom lies on the floor and would meet the skirting. Take the skirting off behind it, or stand the piece on a plinth.';
  if (plinth < height - EPS) return `The skirting is ${height} cm high and the plinth ${plinth} cm, so the bottom of the piece would meet it. Take the skirting off behind it: cutting round it needs a plinth at least ${height} cm high.`;
  if (openFloorsOf(design).size && height > FOOT_ROOM_CM + EPS) return `The back of a section with no floor board starts ${FOOT_ROOM_CM} cm up and would meet the skirting. `
    + 'Take the skirting off behind it, or give that section its floor board.';
  if (design.d < SKIRTING_CUT_LEAST_DEPTH_CM - EPS) return `A piece less than ${SKIRTING_CUT_LEAST_DEPTH_CM} cm deep has no room for its plinth in front of the cut. Take the skirting off behind it.`;
  return null;
}

/** The notch the piece's uprights are cut with at their bottom back corner, or nothing: how high from the floor, and how
 * deep from the back. */
export function skirtingNotchOf(design: SkirtingCutDesign): { readonly height: number; readonly depth: number } | undefined {
  const cut = design.skirtingCut;
  return cut && !skirtingCutProblem(design, cut) ? { height: cut.height + SKIRTING_PLAY_CM, depth: cut.reach + SKIRTING_PLAY_CM } : undefined;
}
