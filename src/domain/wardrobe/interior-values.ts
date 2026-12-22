import { RAIL_ENTRY } from '../hardware/rails-supports-hardware';
import { constructionOf, type Construction } from '../make/make-construction';
import { fittingDepthOf } from './door-layout';
import type { EditorDesign } from './editor-design';
import { hasTrait } from './fittings';

import type { StudioContext } from '../catalog/studio-context';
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

/** The hanging fittings of a piece whose rail runs side to side in less clear depth, to the millimetre, than clothes on hangers need: each by its
 * bay and its place in it. */
export const shortHangers = (studioCtx: StudioContext, d: Parameters<typeof fittingDepthOf>[1] & Pick<EditorDesign, 'n' | 'secs'>): readonly { readonly bay: number; readonly at: number }[] =>
  Math.round(fittingDepthOf(studioCtx, d).depth * 10) >= Math.round(minHangingDepthOf(d) * 10) ? []
    : d.secs.slice(0, d.n).flatMap((items, bay) => items.flatMap((it, at) => hasTrait(it.k, 'hanging') && !it.front ? [{ bay, at }] : []));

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
export const railFacesFront = (studioCtx: StudioContext, d: Parameters<typeof fittingDepthOf>[1], kind: string | undefined): boolean =>
  hasTrait(kind, 'fixedRail') && fittingDepthOf(studioCtx, d).depth < minHangingDepthOf(d) - 1e-9;

/** How a fixed rail `width` wide hangs in this piece once it is there (a resize, a new hanging depth): facing front where
 * railFacesFront says so and it is as wide as a front-facing rail needs; else side-facing, even where the clear depth is
 * short (the manufacturing check reports that, and behind sliding doors the piece is offered a deeper size). Re-facing
 * never removes a rail. False for any other fitting. */
export const railFacing = (studioCtx: StudioContext, d: Parameters<typeof fittingDepthOf>[1], kind: string | undefined, width: number): boolean =>
  railFacesFront(studioCtx, d, kind) && width >= frontRailNeeds().width - .01;

/** The width a fitting takes in a bay `bayWidth` wide: its own when narrower, else the bay's. Centimetres. */
export const itemWidthIn = (it: { readonly w?: number | undefined }, bayWidth: number): number =>
  it.w ? Math.min(it.w, bayWidth) : bayWidth;

/** Faces every fixed rail among one bay's `items` as railFacing says (in place). */
export function faceRails(studioCtx: StudioContext, d: Parameters<typeof fittingDepthOf>[1], items: readonly { readonly k: string; w?: number | undefined; front?: boolean | undefined }[], bayWidth: number): void {
  for (const it of items) if (hasTrait(it.k, 'fixedRail')) it.front = railFacing(studioCtx, d, it.k, itemWidthIn(it, bayWidth));
}

/** The outer depth a fitting of `kind` needs in this piece. A fixed rail facing front (`front`, as hung; as Add item would
 * hang it when not given) needs what a front-facing rail needs; one hung side-facing needs nothing more where the clear
 * depth takes hangers (railFacesFront), and where it does not, the fitting entry's own minimum depth, as before B14 (a
 * rail kept side-facing in a bay too narrow to face front). Any other fitting needs its own minimum depth (`minDepth`,
 * the fitting entry's). Centimetres. */
export function fittingDepthNeed(studioCtx: StudioContext, d: Parameters<typeof fittingDepthOf>[1], kind: string | undefined,
  minDepth: number, front = railFacesFront(studioCtx, d, kind)): number {
  if (!hasTrait(kind, 'fixedRail')) return minDepth;
  if (front) return frontRailNeeds().depth;
  return railFacesFront(studioCtx, d, kind) ? minDepth : 0;
}
