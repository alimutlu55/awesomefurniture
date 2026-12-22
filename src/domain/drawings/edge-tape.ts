import type { StudioContext } from '../catalog/studio-context';
import type { EdgeSide } from '../factory/part-edges';
import { carriesWorktop, hangsOnWall } from '../furniture/piece-stand';
import { edgeTapeOf } from '../make/stock-sheet';
import { resolveMaterials } from '../materials/configured-materials';
import { findDecor } from '../materials/decor-catalog';
import type { EditorDesign } from '../wardrobe/editor-design';
import { frontManufacturingSpec } from '../wardrobe/made-fronts';
import { DEFAULT_REACH } from '../wardrobe/max-reach';
import { CORNER_STEPS } from '../wardrobe/shape/corners';
import type { MountedBoard } from './cabinet-boards';

/**
 * The thicker tape on the edges of a piece that hands reach (`edgeTape`, make/stock-parameters.ts), one rule read from its finished boards: every
 * edge of a door and a drawer front that stands outside, and the edges of a top within reach that no front covers. A tape
 * maker puts 1 mm on a carcass and its fronts and 2 mm on tables and on edges that take knocks (ostermann.eu, "For each
 * project the right edging"). Shelves, sides and what stands
 * behind a door keep their material's own.
 *
 * An edge that cannot take it keeps its own too: a board with no plastic tape (glass, a plywood whose layers show, real wood
 * veneer), a front framed or cut on its face, and any edge rounded or shaped, which a thick tape does not follow. To confirm
 * with a workshop: which edges, and a thick tape on a rounded corner.
 */

/** This much of a top's front edge with no front over it is an edge to lean on; less is the gaps between the fronts. Cm. */
const FREE_EDGE = 5;

const isFront = (b: MountedBoard) => b.stock === 'front' || b.stock === 'door';
/** The plastic tape a front's or a top's material comes with, mm; 0 where it has none. */
function plasticTapeMm(studioCtx: StudioContext, design: EditorDesign, b: MountedBoard): number {
  const materials = resolveMaterials(design), decor = findDecor(studioCtx, b.decorId ?? (isFront(b) ? materials.frontDecorId : materials.carcassDecorId));
  return !decor || decor.construction === 'veneered_mdf' ? 0 : decor.edgeBand.thicknessMm;
}
/** Its edges run straight and are left as the saw cuts them: a curve is drawn in CORNER_STEPS pieces. */
const straightEdged = (b: MountedBoard) => !b.contour && !b.form && !b.profile && (b.outline?.length ?? 0) <= CORNER_STEPS;

/** The banded edges of `b` that hands reach. */
function reached(studioCtx: StudioContext, design: EditorDesign, b: MountedBoard, boards: readonly MountedBoard[]): readonly EdgeSide[] {
  const banded = (['u0', 'u1', 'v0', 'v1'] as const).filter(side => b.banding?.[side]);
  if (!banded.length || !straightEdged(b)) return [];
  if (isFront(b)) {
    // A front with a style of its own takes it where that is still a plain board.
    const plain = !b.styleKey || frontManufacturingSpec(studioCtx, design, b, b.cut.thickness).spec.buildMode === 'slab';
    return !b.behindDoor && plain ? banded : [];
  }
  if (b.role !== 'top' || carriesWorktop(design) || hangsOnWall(design) || b.y1 > DEFAULT_REACH) return [];
  const over = boards.filter(f => isFront(f) && f.z1 > b.z1 && f.y1 > b.y0 && f.y0 < b.y1).reduce((s, f) => s + Math.max(0, Math.min(f.x1, b.x1) - Math.max(f.x0, b.x0)), 0);
  return banded.filter(side => side !== 'v1' || b.x1 - b.x0 - over > FREE_EDGE);
}

/** The piece's boards with the tape it has set on the edges hands reach; the boards as they are where it has set none. */
export function withEdgeTape(studioCtx: StudioContext, design: EditorDesign, boards: MountedBoard[]): MountedBoard[] {
  const thicknessMm = edgeTapeOf(design);
  if (thicknessMm === undefined) return boards;
  return boards.map(b => {
    const own = plasticTapeMm(studioCtx, design, b), sides = own > 0 && own < thicknessMm ? reached(studioCtx, design, b, boards) : [];
    return sides.length ? { ...b, banding: { ...b.banding, ...Object.fromEntries(sides.map(side => [side, { ...b.banding![side]!, thicknessMm }])) } } : b;
  });
}
