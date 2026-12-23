import { constructionOf } from '../../../catalogue/domain/make/saved-construction';
import { hasLevelTop } from '../../../catalogue/domain/construction/carcass-methods';
import { carcassThicknessMm, isCabinetPiece, type PanelStockDesign } from '../../../catalogue/domain/make/board-values';
import { type Construction } from '../../../design/domain/make/make-construction';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * A piece's own top (make/top-parameters.ts): a wardrobe's or storage piece's top board may be cut from a thicker board
 * than its sides, stand out past its fronts and its sides (top-reach.ts) and have a shaped edge (top-edge.ts). The outer
 * height stays: what a thicker top takes comes off the carcass under it. Kept free of the parameter registry, the methods
 * and the shape code, which all read it.
 *
 * Only one level board can be any of this: a sloped, stepped or rounded top is its shape's (`hasLevelTop`), and a kitchen
 * unit's top is under its run's worktop. A piece that loses its level top keeps what it saved, and builds it again once
 * its top is level.
 */
export type TopDesign = PanelStockDesign & Pick<EditorDesign, 'shape' | 'corners'>;

/** Whether the piece's top is a board of its own to choose. */
export const hasOwnTop = (design: TopDesign): boolean => isCabinetPiece(design) && hasLevelTop(design);

type TopField = 'topThicknessMm' | 'topFrontReachMm' | 'topSideReachMm' | 'topEdgeRadiusMm' | 'topSlantEdgeMm';
/** What the piece saved of its top, where its top can be chosen. */
export const savedTop = (design: TopDesign, field: TopField): number | undefined =>
  design.construction?.[field] === undefined || !hasOwnTop(design) ? undefined : (constructionOf(design) as Construction)[field];

/** The top board's thickness, whole millimetres: its own, else the carcass's. */
export const topThicknessMm = (studioCtx: StudioContext, design: TopDesign): number =>
  savedTop(design, 'topThicknessMm') ?? carcassThicknessMm(studioCtx, design);
/** The top board's thickness, centimetres. */
export const topThickness = (studioCtx: StudioContext, design: TopDesign): number => topThicknessMm(studioCtx, design) / 10;
