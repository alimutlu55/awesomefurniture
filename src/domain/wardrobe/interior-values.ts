import { RAIL_ENTRY } from '../hardware/rails-supports-hardware';
import { constructionOf, type Construction } from '../make/make-construction';
import { fittingDepthOf } from './door-layout';
import { hasTrait } from './fittings';

/**
 * Inside a wardrobe or storage piece (B14): where its hanging rail hangs and how deep a side-facing rail needs the piece.
 * One source for the parameters, the wardrobe rules, Add item, the drawings, Make, the manufacturing check and the 3D
 * view. Saved on `Construction` in whole millimetres (`railDropMm`, `minHangingDepthMm`); the readers answer in
 * centimetres, falling back to the rail entry's own numbers. Kept free of the parameter registry (like back-values.ts).
 */

/** The narrowest design these readers depend on. */
export interface InteriorDesign {
  readonly construction?: Partial<Construction> | undefined;
}

/** The rail entry's rail drop and hanging depth: the platform values when a piece saves none. Millimetres. */
export const railDropFallbackMm = (): number => RAIL_ENTRY.rules.clearanceMm.topDrop ?? 60;
export const minHangingDepthFallbackMm = (): number => RAIL_ENTRY.rules.minCarcassDepthMm ?? 530;

/** How far a hanging rail's centre sits below the top of its fitting's clear space, so hanger hooks clear the board
 * above: saved, else the rail entry's. Centimetres. */
export const railDropOf = (d: InteriorDesign): number => (constructionOf(d).railDropMm ?? railDropFallbackMm()) / 10;
/** The clear fitting depth a side-facing hanging rail needs for clothes on hangers (decision D3): saved, else the rail
 * entry's. Centimetres. */
export const minHangingDepthOf = (d: InteriorDesign): number => (constructionOf(d).minHangingDepthMm ?? minHangingDepthFallbackMm()) / 10;

/** The rail's own radius, from the rail entry's 3D model: its size, never a setting. Centimetres. */
export const railRadius = (): number => RAIL_ENTRY.display.model3d.primitives[0]!.sizeMm[0] / 20;

/** What a rail hung facing the front needs: a space this wide and a piece this deep (outer depth). The rail entry's,
 * so a business's own rail brings its own. Centimetres. */
export function frontRailNeeds(): { readonly width: number; readonly depth: number } {
  const needs = RAIL_ENTRY.rules.frontFacingMm ?? { minWidth: 550, minDepth: 350 };
  return { width: needs.minWidth / 10, depth: needs.minDepth / 10 };
}

/** Whether a fitting of `kind` hangs its rail facing the front in this piece: a fixed rail where the clear fitting depth
 * is short of what a side-facing rail needs (bug 1 of B14: it was the outer depth under 55 cm). */
export const railFacesFront = (d: Parameters<typeof fittingDepthOf>[0], kind: string | undefined): boolean =>
  hasTrait(kind, 'fixedRail') && fittingDepthOf(d).depth < minHangingDepthOf(d) - 1e-9;

/** The outer depth a fitting of `kind` needs in this piece. A fixed rail facing front (`front`, as hung; as Add item would
 * hang it when not given) needs what a front-facing rail needs; one hung side-facing needs the clear depth hangers need,
 * which railFacesFront already measured (none more where it has it, never enough where it has not). Any other fitting
 * needs its own minimum depth (`minDepth`, the fitting entry's). Centimetres. */
export function fittingDepthNeed(d: Parameters<typeof fittingDepthOf>[0], kind: string | undefined, minDepth: number,
  front = railFacesFront(d, kind)): number {
  if (!hasTrait(kind, 'fixedRail')) return minDepth;
  if (front) return frontRailNeeds().depth;
  return railFacesFront(d, kind) ? Infinity : 0;
}
