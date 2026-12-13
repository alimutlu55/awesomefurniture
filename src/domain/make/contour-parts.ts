import type { Board } from '../drawings/cabinet-boards';
import { type BoardContour, type ContourCorner, type FaceCorner, contourTightest, faceOutline, roundedRectangle } from '../drawings/board-shape';
import type { P } from '../drawings/drawing';
import { cornerCurve, cornerLength } from '../wardrobe/shape/corners';
import { bandedEdges } from './make-parts';
import { thinAxis } from './make-measures';
import { findDecor } from '../materials/decor-catalog';

/**
 * A board with rounded corners as a workshop makes it (docs/handoffs/rounded-corners.md, D3): routed on a CNC, its blank
 * its bounding rectangle, its tape run along its outline, its radius held to what the client's contour edgebander can
 * take. Centimetres unless named.
 */

/** A side of a board's face: the low or high end of its first face axis (`a0`, `a1`), or of its second (`b0`, `b1`). */
export type FaceSide = 'a0' | 'a1' | 'b0' | 'b1';
/** The two sides each corner joins. */
const CORNER_SIDES: Record<FaceCorner, readonly [FaceSide, FaceSide]> = { '00': ['a0', 'b0'], '10': ['a1', 'b0'], '11': ['a1', 'b1'], '01': ['a0', 'b1'] };

/** How a part is cut: on the beam saw, or routed on a CNC (a contour). */
export type PartRoute = 'saw' | 'cnc';
export const partRoute = (b: Pick<Board, 'contour'>): PartRoute => b.contour?.corners.length ? 'cnc' : 'saw';

/**
 * The sides of a board's face its tape is on, from its edge code (`L1`, `L2 W2`): the long sides run along the face's
 * longer axis. One taped long side is the one at the high end of the other axis (a shelf's front, a side's front edge);
 * one taped short side the one at the high end of its own axis.
 */
export function tapedSides(b: Board): Set<FaceSide> {
  const face = faceOutline({ ...b, contour: undefined }, thinAxis(b)), [a, c] = face.axes;
  const spanA = b[`${a}1`] - b[`${a}0`], spanB = b[`${c}1`] - b[`${c}0`], e = bandedEdges(b.edges);
  // The sides running along the longer axis are its long sides; a long side along `a` sits at an end of `b`.
  const [long, short]: [[FaceSide, FaceSide], [FaceSide, FaceSide]] = spanA >= spanB ? [['b1', 'b0'], ['a1', 'a0']] : [['a1', 'a0'], ['b1', 'b0']];
  return new Set([...long.slice(0, e.long), ...short.slice(0, e.short)]);
}

/** Whether the tape runs round the corner `at`: it is next to a taped side. */
export const cornerTaped = (at: FaceCorner, taped: Set<FaceSide>): boolean => CORNER_SIDES[at].some(side => taped.has(side));
/** A contour's corners the tape follows round: each next to a taped side. */
const tapedCorners = (contour: BoardContour | undefined, taped: Set<FaceSide>): ContourCorner[] =>
  (contour?.corners ?? []).filter(c => CORNER_SIDES[c.at].some(side => taped.has(side)));

/** The tape a board takes, centimetres: each taped side less the legs of the rounded corners at its ends, and every
 * rounded corner beside a taped side along its curve. A rectangle's is its taped sides. */
export function tapeLength(b: Board): number {
  const taped = tapedSides(b), [a, c] = faceOutline(b, thinAxis(b)).axes, corners = b.contour?.corners ?? [];
  const span: Record<FaceSide, number> = { a0: b[`${c}1`] - b[`${c}0`], a1: b[`${c}1`] - b[`${c}0`], b0: b[`${a}1`] - b[`${a}0`], b1: b[`${a}1`] - b[`${a}0`] };
  const sides = [...taped].reduce((sum, side) => sum + span[side] - corners.filter(k => CORNER_SIDES[k.at].includes(side)).reduce((s, k) => s + k.r, 0), 0);
  return sides + tapedCorners(b.contour, taped).reduce((sum, k) => sum + cornerLength(k), 0);
}

/**
 * The outline the CNC cuts, before the part is edged: its face outline with each taped side moved in by the tape, and a
 * corner the tape goes round cut tighter by it. In the face's axes, piece coordinates.
 */
export function blankOutline(b: Board, tapeCm: number): P[] {
  const thin = thinAxis(b), face = faceOutline(b, thin), [a, c] = face.axes;
  if (!b.contour && b.outline && thin === 'z') return face.points;
  const taped = tapedSides(b), t = (side: FaceSide) => taped.has(side) ? tapeCm : 0;
  const corners = (b.contour?.corners ?? []).map(k => ({ ...k, r: Math.max(0, k.r - (CORNER_SIDES[k.at].some(s => taped.has(s)) ? tapeCm : 0)) }));
  return roundedRectangle(b[`${a}0`] + t('a0'), b[`${a}1`] - t('a1'), b[`${c}0`] + t('b0'), b[`${c}1`] - t('b1'), corners);
}

/** The platform's least radius a contour edgebander tapes, millimetres, for tape up to 1 mm thick; for thicker tape it
 * grows with the tape (2 mm tape: 20 mm; 3 mm: 30 mm). From used Biesse Rover A Edge listings (2026-12-13); a client
 * states its own in its profile (`contourLeastRadius`). */
export const CONTOUR_LEAST_RADIUS_MM = 10;
/** The least radius a contour taped with `tapeMm` tape can take, millimetres, for a client whose 1 mm tape goes round
 * `perMm`. Untaped (painted MDF, a compact edge): only the cutter limits an outside corner, so nothing here does. */
export const leastTapedRadiusMm = (tapeMm: number, perMm = CONTOUR_LEAST_RADIUS_MM): number => tapeMm > 0 ? perMm * Math.max(1, tapeMm) : 0;

/** The tape a decor is edged with, millimetres (its catalog entry); 0 for one that is not taped or not known. */
export const tapeMmOf = (decorId: string): number => findDecor(decorId)?.edgeBand.thicknessMm ?? 0;

/** Drop the corners a straight-line edgebander rounds on its own: no wider than the tape is thick, they are not a contour
 * (D3) and change nothing about the part. */
export function contourBeyondTape(contour: BoardContour, tapeMm: number): BoardContour {
  return { corners: contour.corners.filter(k => k.r * 10 > tapeMm + 1e-9) };
}

/** Why a board's contour cannot be made on a client's edgebander: its tightest corner tighter than the tape goes round,
 * on a taped corner. Empty when it can, or has no contour. */
export function contourProblems(b: Board, tapeMm: number, perMm = CONTOUR_LEAST_RADIUS_MM): string[] {
  const least = leastTapedRadiusMm(tapeMm, perMm), corners = tapedCorners(b.contour, tapedSides(b));
  if (!least || !corners.length) return [];
  const tightest = contourTightest({ corners }) * 10;
  if (tightest >= least - 1e-6) return [];
  const curve = cornerCurve(corners.find(k => cornerCurve(k.curve).tightest(k.r) * 10 < least)?.curve).label.toLowerCase();
  return [`${b.name}: its ${curve} corner turns at ${Math.round(tightest)} mm; ${tapeMm} mm tape goes round no tighter than ${Math.round(least)} mm.`];
}
