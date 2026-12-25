/**
 * How a cabinet's door leaves fit it, and what one leaf is: its decor, thickness and weight, the gaps its fronts leave
 * and the depth they take from inside. Apart from where the doors stand (door-layout.ts), so the fittings and the plan
 * rules ask a piece's depth without its openings. Centimetres.
 */
import { getDecor } from '../../../catalogue/domain/materials/decor-catalog';
import { boardMass, isPane, substrateOf } from '../../../catalogue/domain/materials/substrate';
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { hasLegacyWholePieceStock } from '../../../catalogue/domain/make/board-values';
import { depthForFitting, fittingDepth, fittingSetbackOf, backFaceOf, wardrobePanelThickness, type PanelStockDesign } from './carcass';
import { frontOverlay, resolveFronts } from './front-styles';
import { slides, slidingDepth } from './sliding-doors';
import { topReach } from './top-reach';
import { minHangingDepthOf } from './interior-values';
import { doorStandoff, frontThicknessFallback, frontThicknessOf } from './front-values';
import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';

/** A leaf's front decor: its own (set per leaf), else the cabinet's. */
export const leafDecorId = (design: Pick<EditorDesign, 'materials'>, leaf: { readonly decorId?: string | undefined }) =>
  leaf.decorId ?? resolveMaterials(design).frontDecorId;
/** A glass or mirror leaf: one in a glass decor, or every leaf of a cabinet whose doors are glass. Its face is glass:
 * no handle is screwed through it. */
export const leafGlass = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors'>, leaf: { readonly decorId?: string | undefined }) =>
  design.doors === 'glass' || getDecor(studioCtx, leafDecorId(design, leaf)).category === 'glass_mirror';
/** A leaf that hangs on clamp hinges with nothing bored in it: glass through and through (substrate.ts isPane), or every
 * leaf of a cabinet whose doors are glass over a wooden front. A mirror on its carrier board is a board door: it hangs
 * on cup hinges bored in the carrier. */
export const leafClamped = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors'>, leaf: { readonly decorId?: string | undefined }) => {
  const decor = getDecor(studioCtx, leafDecorId(design, leaf));
  return decor.category === 'glass_mirror' ? isPane(studioCtx, decor.id) : design.doors === 'glass';
};
type DoorStock = Pick<EditorDesign, 'materials' | 'doors' | 'frontThickness'> & PanelStockDesign;
/** A leaf's thickness. Glass keeps the thickness of the glazing stock (a new piece's door for glass doors over a wooden
 * front); an old whole-piece stock's wooden leaves follow its carcass; a leaf with its own decor takes that decor's;
 * every other leaf is the piece's front thickness (front-values.ts), saved or not. Centimetres. */
export function leafThickness(studioCtx: StudioContext, design: DoorStock, leaf: { readonly decorId?: string | undefined }): number {
  if (leafGlass(studioCtx, design, leaf)) {
    if (leaf.decorId) return getDecor(studioCtx, leaf.decorId).thicknessMm / 10;
    const front = design.materials ? getDecor(studioCtx, design.materials.frontDecorId) : undefined;
    return front?.category === 'glass_mirror' ? front.thicknessMm / 10 : frontThicknessFallback(studioCtx, {});
  }
  if (hasLegacyWholePieceStock(studioCtx, design)) return wardrobePanelThickness(studioCtx, design);
  return leaf.decorId ? getDecor(studioCtx, leaf.decorId).thicknessMm / 10 : frontThicknessOf(studioCtx, design);
}
export const doorThickness = (studioCtx: StudioContext, design: DoorStock) => leafThickness(studioCtx, design, {});
/** A leaf's weight, kilograms: its board, its glass, or its mirror on its carrier (substrate.ts), `height` cm tall. */
export function leafKg(studioCtx: StudioContext, design: DoorStock, leaf: { readonly decorId?: string | undefined; readonly x0: number; readonly x1: number }, height: number): number {
  const t = leafThickness(studioCtx, design, leaf);
  return boardMass(substrateOf(studioCtx, leafDecorId(design, leaf), t), (leaf.x1 - leaf.x0) * height * t);
}

/** How a cabinet's door leaves sit on it, from its fronts' overlay and reveal (front-styles.ts). Centimetres. */
export interface DoorFit {
    /** The gap between neighbouring leaves. */
    readonly reveal: number;
    /** The gap between a leaf and the plinth or the top: the piece's module's share of the reveal (FurnitureModule.doorFit). */
    readonly ends: number;
    /** Leaves sit between the carcass faces, their faces flush with its front edges. */
    readonly inset: boolean;
    /** How much of an outer board's front edge shows beside a leaf: none under a full overlay, half a board under half. */
    readonly showing: number;
    /** How far a leaf's middle stands in front of the carcass's front edges (behind them when negative). */
    readonly standoff: number;
    /** Depth the closed leaves take from inside the carcass: shelves, fittings and drawer fronts stop this much further
     * back. Inset leaves take their thickness; sliding doors their tracks (sliding-doors.ts slidingDepth). */
    readonly inside: number;
    /** Depth partitions between bays stop short of the front: sliding doors run past them. */
    readonly partitions: number;
    /** The fronts reaching the top end under it: it stands out over them (top-reach.ts). */
    readonly underTop: boolean;
}
/** What the fit reads; whether the fronts end under the top is read of a whole piece (its top's shape and its carcass). */
type FitDesign = Pick<EditorDesign, 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> 
    & { readonly [K in 'w' | 'h' | 'd' | 'n' | 'shape' | 'corners']?: EditorDesign[K] | undefined };
export function doorFit(studioCtx: StudioContext, design: FitDesign): DoorFit {
    const fronts = resolveFronts(studioCtx, design), overlay = frontOverlay(fronts.overlay)!, t = doorThickness(studioCtx, design);
    if (slides(design)) {
        const track = slidingDepth(studioCtx, { ...design, w: design.w ?? 200 });
        return { reveal: fronts.reveal / 10, ends: fronts.reveal / 10, inset: false, showing: 0, standoff: -track / 2, inside: track, partitions: track, underTop: false };
    }
    const module = furnitureTraits(design).doorFit, inset = overlay.inset && design.doors !== 'none' && !module.onEdge;
    const stock = wardrobePanelThickness(studioCtx, design);
    return { reveal: fronts.reveal / 10, ends: fronts.reveal / 10 * module.ends, inset, showing: inset ? stock : stock * (1 - overlay.cover),
        standoff: module.onEdge ? t / 2 : doorStandoff(t, inset), inside: inset ? t : 0, partitions: 0,
        underTop: !inset && design.construction?.topFrontReachMm !== undefined && topReach(studioCtx, design as EditorDesign).front !== undefined };
}
/** Depth a design's closed doors take from inside its carcass (see DoorFit.inside). */
export const frontInside = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> & { w?: number | undefined }) => doorFit(studioCtx, design).inside;
/** Depth partitions between bays stop behind the front: a sliding door's tracks (see DoorFit.partitions). */
export const partitionInside = (studioCtx: StudioContext, design: Pick<EditorDesign, 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> & { w?: number | undefined }) => doorFit(studioCtx, design).partitions;
/** The depth shelves and fittings may use in a design: behind the carcass front, and behind inset doors. */
export const fittingDepthOf = (studioCtx: StudioContext, design: Pick<EditorDesign, 'd' | 'materials' | 'doors' | 'fronts' | 'product' | 'construction'> & { w?: number | undefined }) =>
  fittingDepth(design.d, frontInside(studioCtx, design), backFaceOf(studioCtx, design), fittingSetbackOf(design));
/** How deep a piece has to be for its hangers to clear its closed doors. Whole centimetres. */
export const depthForHangers = (studioCtx: StudioContext, design: EditorDesign) =>
  Math.ceil(depthForFitting(studioCtx, minHangingDepthOf(design), design) + frontInside(studioCtx, design));
