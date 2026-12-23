import type { FrontStyleDef } from '../../../catalogue/domain/wardrobe/front-style-items';
import type { DesignFronts, FrontStyle, LeafHandleOverride } from '../../../design/domain/wardrobe/front-settings';
import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
/**
 * The style each front of a piece is made in, on its own leaf: the one rule the 3D view, Make, the hardware list, the
 * piece's hardware and door facts share (madeStyle with the front's decor, its own style and its leaf, so a leaf too
 * small for its style is its fallback everywhere). Centimetres.
 */
import { resolveMaterials } from '../../../catalogue/domain/materials/configured-materials';
import { frontGeometry, frontLeafOf, type FrontLeaf, type FrontManufacturingSpec } from './front-geometries';
export type { FrontFaceOp, FrontManufacturingSpec, FrontStyleHardware, FrontSubPart } from './front-geometries';
import { doorLeafOutline } from './door-leaf';

import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { BoardContour } from '../drawings/board-shape';
import { DEFAULT_FRONT, madeStyle, styleGrips } from './front-styles';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** A front as its readers have it: its box, and its outline where its top is not square (a sloped door). */
export interface MadeFront {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly outline?: readonly { readonly x: number; readonly y: number }[] | undefined;
  /** Its own decor and style, where it has them (a leaf's override). */
  readonly decorId?: string | undefined;
  readonly style?: FrontStyle | undefined;
}

/** What a front has that its piece's do not: its own style and handle. A cut front board carries them (cabinetBoards), so
 * every reader of the board makes and fits the same front. */
export interface FrontOwn {
  readonly style?: FrontStyle | undefined;
  readonly handle?: LeafHandleOverride | undefined;
}
export const frontOwn = (front: FrontOwn): FrontOwn => ({ ...(front.style ? { style: front.style } : {}), ...(front.handle ? { handle: front.handle } : {}) });

type StyledDesign = Parameters<typeof madeStyle>[1] & { fin?: string | undefined };

/** The leaf a front is: its outline's, or its box's. */
export const madeFrontLeaf = (front: MadeFront): FrontLeaf => frontLeafOf(front.outline ?? [
  { x: front.x0, y: front.y0 }, { x: front.x1, y: front.y0 }, { x: front.x1, y: front.y1 }, { x: front.x0, y: front.y1 }]);

/** The style this front is made in. */
export function frontMadeStyle(studioCtx: StudioContext, design: StyledDesign & { fronts?: DesignFronts | undefined }, front: MadeFront): FrontStyleDef {
  return madeStyle(studioCtx, { ...design, materials: resolveMaterials(design as never) }, front.decorId, front.style, madeFrontLeaf(front));
}

/** A front of a piece as made-fronts reads it: a hinged leaf has its outline under the piece's top (a slope). A kitchen
 * fitting's own side-hung front (a fridge's) is its rectangle; a kitchen door reaching the top is a leaf like any other. */
export function pieceFront<F extends MadeFront & { readonly opens?: string | undefined }>(studioCtx: StudioContext, design: EditorDesign, front: F): F {
  const leaf = front.opens === 'side' && !front.outline && (!fittingsShowFronts(design) || !Number.isFinite(front.y1));
  return leaf ? { ...front, outline: doorLeafOutline(studioCtx, design, front) } : front;
}

/** The front is its own grip in the style it is made in (a handle rail): no handle on it in 3D, Make or the lists. */
export const frontGrips = (studioCtx: StudioContext, design: Parameters<typeof frontMadeStyle>[1], front: MadeFront): boolean => styleGrips(frontMadeStyle(studioCtx, design, front));

/** A style as Make and the cut list name it: its name and its geometry's short numbers (Shaker 65/6, Slatted 30/10; a plain
 * slab has none), once: a name that already ends in them (a business's Shaker 80/8) is not given them again. */
export function styleLabel(style: FrontStyleDef): string {
  const numbers = frontGeometry(style.geometry)?.label(style.numbers) ?? '';
  return !numbers || style.name.endsWith(numbers) ? style.name : `${style.name} ${numbers}`;
}

/** Complete manufacturing decomposition of a front leaf (sub-parts, CNC face operations, and style profiles/brackets).
 *  Every downstream factory module reads this instead of inspecting front style keys or numbers directly. */
export function frontManufacturingSpec(
  studioCtx: StudioContext,
  design: Parameters<typeof frontMadeStyle>[1],
  front: MadeFront,
  thicknessCm: number, offsetMm = 0,
): { readonly style: FrontStyleDef; readonly spec: FrontManufacturingSpec } {
  const style = frontMadeStyle(studioCtx, design, front);
  const leaf = madeFrontLeaf(front);
  const thicknessMm = Math.round(thicknessCm * 10);
  const spec = frontGeometry(style.geometry)?.manufacture?.(leaf, style.numbers, thicknessMm, offsetMm)
    ?? { buildMode: 'slab', subParts: [], faceOps: [], hardware: [] };
  return { style, spec };
}

/** What a front board carries of the style it is made in, for Make, the cut list and the material schedule: the style's id
 * and label; nothing for the platform's plain slab, every piece's default front. And its own style and handle, if any. */
export function frontStyleMark(studioCtx: StudioContext, design: Parameters<typeof frontMadeStyle>[1], front: MadeFront & FrontOwn):
  FrontOwn & { styleKey?: string; styleLabel?: string; contour?: BoardContour } {
  const style = frontMadeStyle(studioCtx, design, front);
  if (style.key === DEFAULT_FRONT.style) return frontOwn(front);
  // A style whose geometry rounds the leaf's corners cuts its board to them (cabinetBoards gives it its outline).
  const corners = frontGeometry(style.geometry)?.contour?.(style.numbers) ?? [];
  return { ...frontOwn(front), styleKey: style.key, styleLabel: styleLabel(style), ...(corners.length ? { contour: { corners } } : {}) };
}
