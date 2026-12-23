import { furnitureTraits } from '../../../design/domain/furniture/furniture-traits';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { doorFit } from './door-fit';
import { leafRect, type FrontEdge, type FrontEdges } from './front-rect';
import { doorStandoff } from './front-values';
import { wardrobePanelThickness } from '../../../catalogue/domain/make/board-values';
import { topThickness } from './top-values';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * How a drawer's front follows its opening (C5). Behind a door it is an inner front, set inside the carcass with a finger
 * grip (carcass.ts innerFront). With no door over it, it is an inner front with its handle, or, on a piece set to overlay
 * (`drawerFronts: 'overlay'`), an overlay front over the carcass edges round it, in the piece's overlay and reveal (the
 * one front geometry, front-rect.ts), with its handle. The setting is saved on the piece; a design saved before it keeps
 * inner fronts. A kitchen unit's fittings show their own fronts over its carcass whatever this says
 * (FurnitureModule.fittingFronts), so the choice is a piece's whose fittings' fronts are set inside it.
 */
export type DrawerFrontForm = 'inner' | 'overlay';
/** What each looks like, in words. */
export const DRAWER_FRONT_MEANS: Readonly<Record<DrawerFrontForm, string>> = {
  inner: 'Each front is set inside the carcass, its edges seen round it.', overlay: 'Each front lies over the carcass\'s edges, as a door does.' };
export const DRAWER_FRONT_LABELS: Readonly<Record<DrawerFrontForm, string>> = { inner: 'Inside the frame', overlay: 'Over the frame' };

/** The drawer front forms the piece offers: both on a piece whose drawers' fronts are its own to set, none on a kitchen unit. */
export const drawerFrontChoices = (design: Pick<EditorDesign, 'product'>): readonly DrawerFrontForm[] =>
  furnitureTraits(design).fittingFronts === 'inner' ? ['inner', 'overlay'] : [];

/** Whether the piece shows a drawer's front over its carcass where no door covers it. */
export const overlaysDrawers = (design: Pick<EditorDesign, 'product' | 'drawerFronts'>): boolean =>
  design.drawerFronts === 'overlay' && drawerFrontChoices(design).includes('overlay');

/** How the drawer `index` of bay `bay` shows its front: `behind` is whether a door covers it (door-contents.ts
 * frontsBehindDoors); null for a fitting with no front of its own inside the carcass. */
export function drawerFrontForm(design: EditorDesign, bay: number, index: number, behind: Pick<ReadonlySet<string>, 'has'>): DrawerFrontForm | null {
  if (!fitting(design.secs[bay]?.[index]?.k)?.innerFront) return null;
  return overlaysDrawers(design) && !behind.has(bay + '.' + index) ? 'overlay' : 'inner';
}

/** What is round a drawer's front: the board or seam at each edge, from the piece's left outer face and the floor. `left`
 * and `right` are the drawer's sides, true where it meets the carcass's side; `under` and `over` a board of its own under
 * or over it (its stack's), its thickness; `floor` and `ceiling` where the clear interior starts and ends. */
export interface DrawerSurround {
  readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number;
  readonly atLeft: boolean; readonly atRight: boolean; readonly floor: number; readonly ceiling: number;
  readonly under: boolean; readonly over: boolean; readonly stock: number;
}

/** A drawer's overlay front, as a door over its space would hang (front-rect.ts leafRect): over the carcass side at the
 * piece's edge as far as the piece's overlay covers it, to a partition's or a stack side's centre line, over the base and
 * the top board as a door is, or under a top that stands out, to the centre of a board of its own under or over it, and to the seam with the next drawer of
 * its stack; each edge its share of the piece's reveal. `thickness` thick, it stands off the carcass as far as a door that
 * thick does on its hinges (front-values.ts doorStandoff), on bumpers, so doors and drawers show one flat face (in the
 * carcass, flush with it, on an inset piece). */
export function overlayDrawerFront(studioCtx: StudioContext, design: EditorDesign, s: DrawerSurround, thickness: number) {
  const fit = doorFit(studioCtx, design), board = (at: number): FrontEdge => ({ board: at, thickness: s.stock });
  const edges: FrontEdges = {
    left: s.atLeft ? { outer: true } : board(s.x0 - s.stock / 2),
    right: s.atRight ? { outer: true } : board(s.x1 + s.stock / 2),
    bottom: Math.abs(s.y0 - s.floor) < .05 ? { outer: true } : s.under ? board(s.y0 + s.stock / 2) : { seam: s.y0 },
    top: Math.abs(s.y1 - s.ceiling) < .05 ? fit.underTop ? { beneath: s.ceiling }
      : { outer: true, face: s.ceiling + (fit.inset ? wardrobePanelThickness(studioCtx, design) : topThickness(studioCtx, design)) } : s.over ? board(s.y1 - s.stock / 2) : { seam: s.y1 },
  };
  const z = design.d + doorStandoff(thickness, fit.inset);
  return { ...leafRect(design, fit, edges), z0: z - thickness / 2, z1: z + thickness / 2 };
}
