/**
 * Hinge-side drawer spacers (26 mm vertical packer strips).
 *
 * Even with a 155° zero-protrusion hinge, the steel mounting plate and clipped arm still protrude
 * ~20–24 mm into the cabinet at each hinge's Y-height. When `hingeStationsClear` can shift the
 * hinges above or below the drawers (e.g. a full-height 240 cm door with 1–2 bottom drawers),
 * no spacer is needed. When drawers fill too much of the door's height for vertical dodging
 * (e.g. a 50 cm lower door over two 25 cm drawers), real cabinetmakers fit a 26 mm vertical
 * packer strip on each clashing hinged side, mount the drawer runner onto the spacer, and
 * narrow the drawer front & box by 26 mm so the drawer clears every hinge plate and arm.
 */
import type { EditorDesign } from './editor-design';
import { wardrobePanelThickness } from './carcass';
import { cabinetDoorLeaves, doorTop, hingeEdge, leafClamped, leafHingeCount } from './door-layout';
import { HINGE_ENTRY } from '../hardware/hinges-hardware';
import { hingeClashes, hingeStationsClear, resolveHinge } from './hinges';
import { slides } from './sliding-doors';

/** Width of a hinge-side drawer packer strip: derived from HINGE_ENTRY (default 26 mm). Cm. */
export const HINGE_SPACER_CM = (HINGE_ENTRY.rules.clearanceMm.spacer ?? 26) / 10;

export interface DrawerSpacers {
  readonly left: number;
  readonly right: number;
}

/**
 * Hinge-side spacer width (cm, 0 or HINGE_SPACER_CM) required on the left and right sides of an
 * internal drawer spanning `[x0, x1]` (from left outer face) and `[y0, y1]` (from floor) in `bay`.
 */
export function drawerHingeSpacers(
  design: EditorDesign,
  widths: readonly number[],
  bay: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  bayPulloutSpans: readonly (readonly [number, number])[],
  spacerCm: number = HINGE_SPACER_CM,
): DrawerSpacers {
  if (design.doors === 'none' || slides(design)) return { left: 0, right: 0 };
  const stock = wardrobePanelThickness(design);
  const leaves = cabinetDoorLeaves(design, widths).filter(
    l => l.bay === bay && l.y0 < y1 - 0.05 && l.y1 > y0 + 0.05,
  );
  let left = 0, right = 0;
  for (const leaf of leaves) {
    const onLeft = leaf.hinge === 'left' && Math.abs(leaf.x0 - x0) <= stock + 1;
    const onRight = leaf.hinge === 'right' && Math.abs(leaf.x1 - x1) <= stock + 1;
    if (!onLeft && !onRight) continue;
    const roof = Math.max(...doorTop(design, leaf.x0, leaf.x1).map(p => p.y)), run = hingeEdge(design, leaf);
    const edgeTop = Math.min(leaf.y1, roof, run.y1), foot = run.y0;
    const len = edgeTop - foot;
    if (len <= 0) continue;
    const blocked: [number, number][] = bayPulloutSpans
      .filter(([a, b]) => b > foot && a < edgeTop)
      .map(([a, b]) => [a - foot, b - foot]);
    const stations = hingeStationsClear(len, blocked, leafHingeCount(design, leaf, resolveHinge(leaf, design, leafClamped(design, leaf)), len));
    // Apply the spacer consistently to every drawer behind this leaf whenever ANY drawer in the
    // stack shares height with a hinge, so stacked drawers always keep identical widths and align flush.
    if (hingeClashes(stations, blocked).length > 0) {
      if (onLeft) left = spacerCm;
      if (onRight) right = spacerCm;
    }
  }
  return { left, right };
}
