import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { interiorFloorOf, wardrobePanelThickness } from '../wardrobe/carcass';
import { createWardrobeGeometry } from '../geometry/wardrobe-geometry.js';
import { fullHeightFridgeHousing } from './kitchen-fronts';
import { doorFit } from '../wardrobe/door-fit';
import { frontRect, type FrontEdge } from '../wardrobe/front-rect';
import { hangsOnWall } from '../../../design/domain/furniture/piece-stand';
import { fittingsShowFronts } from '../../../design/domain/furniture/furniture-traits';
import { ownsFront } from '../../../design/domain/wardrobe/fittings';
import { HINGE_LEAST_EDGE } from '../wardrobe/hinge-rules';
import { sectionWidths } from '../wardrobe/shape/wardrobe-shape';
import type { FaceWidth } from './corner-widths';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Where a kitchen unit's fittings show their fronts, centimetres from the unit's left outer face and the floor: the one
 * place the drawings (`piecefronts`) and the door spaces (door-layout.ts) read them, so the two never disagree.
 */
interface Rect { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** A fitting's place in its bay as the geometry lays it out (`computeLayout`): its offset and width in the bay, its bottom. */
interface Laid { readonly off: number; readonly w: number; readonly y0: number }

/** The front rectangle of a kitchen fitting `h` high laid at `pos` in the bay whose inside starts `bayLeft` from the
 * unit's left face, by the one front geometry (front-rect.ts frontRect) with a kitchen unit's overlay, its kind's default:
 * over the whole side panel at the unit's edge, to a partition's centre line (where a fitting narrower than its bay stops,
 * half a board past its edge), over the bottom board (a wall unit's down to its lower edge) and the top board where it is
 * the lowest or the highest, else to its own edge where it meets the next fitting's front. A full-height fridge housing's
 * front runs to the top. Equal to kitchen-fronts.ts kitchenFrontRect (cabinet-openings.test.ts). */
export function kitchenItemFrontRect(studioCtx: StudioContext, design: EditorDesign, bayLeft: number, pos: Laid, h: number): Rect {
  const stock = wardrobePanelThickness(studioCtx, design), fit = doorFit(studioCtx, design), cx = bayLeft + pos.off + pos.w / 2;
  const x0 = cx - pos.w / 2, x1 = cx + pos.w / 2, bottom = interiorFloorOf(studioCtx, design), top = design.h - stock;
  // Over the whole side panel at the unit's edge, else over half the board there (a partition's centre line).
  const side = (x: number, face: number): FrontEdge => ({ over: x, by: Math.abs(x - face) < stock + .01 ? stock : stock / 2 });
  const lowest = Math.abs(pos.y0 - bottom) < .05, highest = Math.abs(pos.y0 + h - top) < .05;
  return frontRect(design, fit, {
    left: side(x0, stock), right: side(x1, design.w - stock),
    // Over the bottom board on a unit standing on its plinth or the floor; a hung unit's front runs down to its lower edge.
    bottom: !lowest ? { seam: pos.y0 } : hangsOnWall(design) ? { outer: true } : { over: pos.y0, by: stock },
    top: fullHeightFridgeHousing(studioCtx, design) ? { over: top, by: stock } : highest ? { over: pos.y0 + h, by: stock } : { seam: pos.y0 + h },
  });
}

/** Every fitting's front rectangle in a kitchen unit, with its bay and its index there. */
export function kitchenItemFrontRects(studioCtx: StudioContext, design: EditorDesign): (Rect & { readonly bay: number; readonly index: number })[] {
  const geometry = createWardrobeGeometry(studioCtx, () => design), stock = wardrobePanelThickness(studioCtx, design);
  const out: (Rect & { bay: number; index: number })[] = [];
  let bayL = stock;
  (geometry.widths() as number[]).forEach((sw, bay) => {
    for (const [index, pos] of (geometry.computeLayout(bay) as Laid[]).entries()) out.push({ ...kitchenItemFrontRect(studioCtx, design, bayL, pos, design.secs[bay]![index]!.h), bay, index });
    bayL += sw + stock;
  });
  return out;
}

/** The front rectangles of the fittings that show one of their own over the carcass (fittings.ts ownsFront). */
export const ownedFrontRects = (studioCtx: StudioContext, design: EditorDesign) =>
  kitchenItemFrontRects(studioCtx, design).filter(r => ownsFront(design.secs[r.bay]?.[r.index]?.k));

/**
 * The fixed fronts at the top of a kitchen unit's bays (`DesignFronts.fixedTop`: a sink's, over its bowl), each set out as a
 * fitting's front there is, over the whole bay. One stops at its own seam, or goes on down to the fittings' fronts below it
 * where a door between them would have no room for its two hinges (HINGE_LEAST_EDGE); none where they fill the bay.
 */
export function fixedTopFronts(studioCtx: StudioContext, design: EditorDesign): (Rect & { readonly bay: number })[] {
  const downs = design.fronts?.fixedTop;
  if (!downs || !fittingsShowFronts(design)) return [];
  const stock = wardrobePanelThickness(studioCtx, design), top = design.h - stock, least = HINGE_LEAST_EDGE + doorFit(studioCtx, design).reveal;
  const owned = ownedFrontRects(studioCtx, design), out: (Rect & { bay: number })[] = [];
  let bayL = stock;
  sectionWidths(studioCtx, design).forEach((w, bay) => {
    const down = downs[bay], seam = Math.max(interiorFloorOf(studioCtx, design), design.h - (down ?? 0)), under = Math.max(0, ...owned.filter(r => r.bay === bay).map(r => r.y1));
    const y0 = under > 0 && seam - under < least ? under : seam;
    if (down !== undefined && y0 < top - .01) out.push({ ...kitchenItemFrontRect(studioCtx, design, bayL, { off: 0, w, y0 }, top - y0), bay });
    bayL += w + stock;
  });
  return out;
}

/** A front as the corner clips it: its span across the face, and what it is when a return covers it. */
interface Clippable { readonly x0: number; readonly x1: number; readonly installation?: boolean | undefined }

/**
 * Fronts as a unit stands in a corner (corner-widths.ts): each cut at the widths along its face, the part a
 * perpendicular return covers a fixed "Corner return panel", an installation strip's own front left out (the strip is
 * drawn by itself). Unchanged when no return or strip touches the unit. Beside the strip a front keeps its half of the
 * `joint` between two fronts (doorFit's reveal), as at its other edges: cut to the strip itself it could not open.
 */
export function clipToFaceWidths<F extends Clippable>(fronts: readonly F[], faceWidths: readonly FaceWidth[], joint: number): F[] {
  if (!faceWidths.some(s => s.strip || s.covered)) return [...fronts];
  return fronts.flatMap(f => {
    if (f.installation) return [];
    return faceWidths.filter(s => !s.strip).flatMap(s => {
      const own = s.covered ? 0 : joint / 2, x0 = f.x0 < s.from ? s.from + own : f.x0, x1 = f.x1 > s.to ? s.to - own : f.x1;
      return x1 - x0 > 1e-7 ? [{ ...f, x0, x1, ...(s.covered ? { opens: 'fixed' as const, type: 'fixed' as const, name: 'Corner return panel', covered: true as const } : {}) }] : [];
    });
  });
}
