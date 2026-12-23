import { sharesRunPlinth } from './plinth-setback';
import { hangsOnWall } from '../../../design/domain/furniture/piece-stand';
import { setOnLegs } from '../stand-choice';
import { pieceSidesFrom } from '../make/method-parts';
import { WardrobePlanner } from '../planner/wardrobe-planner.js';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { interiorFloorOf } from './carcass';
import { cabinetDoors } from './door-layout';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { needsFloorBoard, openFloorsOf, withOpenFloors } from './open-floor';
import { bottomCorners } from './shape/bottom-profile';
import { sectionWidths } from './shape/wardrobe-shape';
import { slides } from './sliding-doors';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * Whether a bay may be open to the floor (open-floor.ts), as a workshop would build it. Two kinds of reason:
 *   - the piece is not built that way (`builtProblem`): it hangs on a wall, shares a kitchen run's plinth, stands on
 *     legs in sight (screwed up into it), has sliding doors (their track lies on the floor board) or a rounded bottom corner there (it is that floor board bent up); no
 *     bay would keep a floor board, which holds the uprights' feet apart; or on legs an upright would hang in the air, with
 *     a floor board and its legs on neither side. Then the choice is not offered;
 *   - something in the bay needs the board (`contentProblem`): a fitting or an upright standing on it, a door closing on it.
 *     The choice is offered and refused with the reason, so the person moves the thing first.
 * A bay at the end of a piece may be open on a plinth or on the floor: the piece's side stands there as a panel leg.
 *
 * Asked by the choice in Size and its command (bay-floor-commands.ts), by the gate every edit passes (misfit.ts), by an
 * agent's step and by Sketch: one answer on every route. A reason is a clause that follows a colon.
 */

const FOOT = .05;

/** Why the piece cannot be built with these bays open, or nothing. */
function builtProblem(studioCtx: StudioContext, design: EditorDesign, open: ReadonlySet<number>): string | undefined {
  if (hangsOnWall(design)) return 'a piece on the wall needs its floor board';
  if (sharesRunPlinth(design)) return 'the kitchen’s plinth runs on under it';
  if (slides(design)) return 'sliding doors run on the floor board';
  if (setOnLegs(design)) return 'its legs are screwed up into the floor board: stand it on a plinth first';
  if (open.size >= design.n) return 'one section has to keep its floor board, which holds the uprights apart';
  // On legs an upright ends at the underside of the floor board beside it, over that board's legs.
  if (pieceSidesFrom(design) > 0) for (let line = 0; line <= design.n; line++) {
    const left = line === 0 || open.has(line - 1), right = line === design.n || open.has(line);
    if (left && right) return 'on legs every upright needs a floor board beside it to stand on';
  }
  const corners = bottomCorners(studioCtx, design, pieceSidesFrom(design));
  if (corners.left && open.has(0) || corners.right && open.has(design.n - 1)) return 'the rounded corner there is its floor board, bent up';
  return undefined;
}

/** What in the bay needs its floor board, or nothing. */
function contentProblem(studioCtx: StudioContext, design: EditorDesign, bay: number): string | undefined {
  const widths = sectionWidths(studioCtx, design), items = design.secs[bay] ?? [];
  const standing = WardrobePlanner.layoutSection(items, widths[bay]!).findIndex((at: { y0: number }, j: number) =>
    at.y0 < FOOT && needsFloorBoard(items[j]!.k));
  if (standing >= 0) return `its ${fitting(items[standing]!.k)!.name.toLowerCase()} needs a floor board to stand on`;
  if (design.dividers.some(d => d.i === bay && d.orientation === 'vertical' && (d.y0 ?? 0) < FOOT)) return 'its divider needs a floor board to stand on';
  const foot = interiorFloorOf(studioCtx, design) + FOOT;
  if (cabinetDoors(studioCtx, design, widths).some(door => door.of > 0 && door.openings.some(o => o.bay === bay && o.y0 < foot))) return 'its door needs a floor board to close on';
  return undefined;
}

/** Why bay `bay` cannot be open to the floor beside those that are, or nothing. */
export function openFloorProblem(studioCtx: StudioContext, design: EditorDesign, bay: number): string | undefined {
  const next = withOpenFloors(design, [...openFloorsOf(design), bay]);
  return builtProblem(studioCtx, next, openFloorsOf(next)) ?? contentProblem(studioCtx, next, bay);
}

/** Whether the piece could be built with bay `bay` open to the floor, whatever stands in it now: the choice is offered. */
export const offersOpenFloor = (studioCtx: StudioContext, design: EditorDesign, bay: number): boolean =>
  openFloorsOf(design).has(bay) || !builtProblem(studioCtx, design, new Set([...openFloorsOf(design), bay]));

/** The first bay open to the floor that cannot be, with why; nothing when each is right as the piece stands. */
export function openFloorsProblem(studioCtx: StudioContext, design: EditorDesign): { readonly bay: number; readonly reason: string } | undefined {
  const open = openFloorsOf(design);
  if (!open.size) return undefined;
  const built = builtProblem(studioCtx, design, open);
  if (built) return { bay: Math.min(...open), reason: built };
  for (const bay of [...open].sort((a, b) => a - b)) {
    const reason = contentProblem(studioCtx, design, bay);
    if (reason) return { bay, reason };
  }
  return undefined;
}
/** The design with a floor board back in each open bay that needs one as the piece now stands: what a whole new layout
 * (Auto design's) leaves of its open bays. */
export function withFloorsSettled(studioCtx: StudioContext, design: EditorDesign): EditorDesign {
  const open = openFloorsOf(design);
  return !open.size ? design : withOpenFloors(design, builtProblem(studioCtx, design, open) ? [] : [...open].filter(bay => !contentProblem(studioCtx, design, bay)));
}
/** `openFloorsProblem` in one clause naming the section, as the edit gate and an agent's answer say it. */
export const openFloorRefusal = ({ bay, reason }: { readonly bay: number; readonly reason: string }): string => `section ${bay + 1} is open to the floor, and ${reason}`;
