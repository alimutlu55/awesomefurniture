/**
 * Hinge-side drawer spacers (26 mm vertical packer strips).
 *
 * Even with a 155° zero-protrusion hinge, the steel mounting plate and clipped arm still protrude
 * ~20–24 mm into the cabinet at each hinge's Y-height. Where the door's hinges find a height above, below or between the
 * drawers behind it (e.g. a full-height 240 cm door with 1–2 bottom drawers), no spacer is needed. When drawers fill too
 * much of the door's height for that (e.g. a 50 cm lower door over two 25 cm drawers), real cabinetmakers fit a 26 mm
 * vertical packer strip on each clashing hinged side, mount the drawer runner onto the spacer, and narrow the drawer
 * front & box by 26 mm so the drawer clears every hinge plate and arm.
 *
 * Two more doors need it. A door on a hinge that is not zero-protrusion (a glass door's clamp hinge) stands in the opening
 * itself when it is open, over its whole height, so what pulls out behind it must clear the door, not only its hinges. And
 * an inset door's hinges reach further into the piece than the strip is wide: its strip is as wide as they reach.
 *
 * Which doors need one is read from where their hinges are hung (make/piece-hinges.ts) on the piece as cut without any, so
 * the strips, Make and the 3D view cannot differ about a hinge.
 */
import type { Board } from './cabinet-boards';
import type { Front } from '../drawings/fronts';
import { HINGE_ENTRY } from '../../../catalogue/domain/hardware/hinges-hardware';
import { pieceHinges } from './piece-hinges';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import { hingeBehind } from '../wardrobe/hinge-kinematics';
import { hingeClashes } from '../wardrobe/hinges';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/** Width of a hinge-side drawer packer strip: derived from HINGE_ENTRY (default 26 mm); wider where the hinges or the open
 * door reach further (`HingesInTheWay.wide`). Cm. */
export const HINGE_SPACER_CM = (HINGE_ENTRY.rules.clearanceMm.spacer ?? 26) / 10;

/** Room between a strip and the back of the hinge plate in front of it, cm. */
const BEHIND_PLATE = .2;
/** How much short of the boards over and under it a strip is cut, cm: it is packing on the upright, not jointed to them. */
const SHORT = .1;
interface Span { readonly y0: number; readonly y1: number }

/** A door whose hinges stand in the way of what pulls out behind it: the upright's face they hang on, the door's height,
 * how far forward a strip on that upright reaches, behind their plates, and how wide it is. */
export interface HingesInTheWay extends Span {
  readonly side: 'left' | 'right';
  readonly faceX: number;
  readonly z1: number;
  readonly wide: number;
}

/** The doors of a piece, as cut without strips, whose hinges something behind them would meet. */
export function hingesInTheWay(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[], fronts: readonly Front[]): HingesInTheWay[] {
  if (!boards.some(b => b.kind)) return [];
  return [...pieceHinges(studioCtx, design, boards, fronts)].flatMap(([door, { post, pullouts, stations, hinge, faceX, foot, plateZ, past, standsIn }]): HingesInTheWay[] =>
    post && (standsIn > 0 && pullouts.length || hingeClashes(stations.map(y => y - foot), pullouts.map(([a, b]): [number, number] => [a + door.y0 - foot, b + door.y0 - foot])).length)
      ? [{ side: hinge, faceX, y0: door.y0, y1: door.y1, z1: post.b.z1 - hingeBehind((post.b.z1 - plateZ) * 10) - BEHIND_PLATE, wide: Math.max(HINGE_SPACER_CM, past, standsIn) }] : []);
}

export interface DrawerSpacers {
  readonly left: number;
  readonly right: number;
}

/** What a drawer between `at.x0` and `at.x1` needs beside it: every drawer behind a door whose hinges are in the way of one
 * of them stands clear alike, so a stack keeps one width and aligns flush. With the strips themselves, each between the
 * boards under and over the drawer (`lying`) and behind the hinge plates, which are screwed to the upright in front of it. */
export function drawerSpacers(doors: readonly HingesInTheWay[], at: Span & { readonly x0: number; readonly x1: number }, z0: number, lying: readonly Span[]):
  DrawerSpacers & { readonly strips: readonly { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }[] } {
  const mid = (at.y0 + at.y1) / 2, y0 = Math.max(at.y0, ...lying.filter(s => s.y1 < mid).map(s => s.y1 + SHORT)), y1 = Math.min(at.y1, ...lying.filter(s => s.y0 > mid).map(s => s.y0 - SHORT));
  const met = (side: 'left' | 'right') => doors.filter(d => d.side === side && Math.abs(d.faceX - (side === 'left' ? at.x0 : at.x1)) < 1 && d.y0 < at.y1 - .05 && d.y1 > at.y0 + .05);
  const l = met('left'), r = met('right'), wide = (of: readonly HingesInTheWay[]) => Math.max(0, ...of.map(d => d.wide)), z1 = (of: readonly HingesInTheWay[]) => Math.min(...of.map(d => d.z1));
  const left = wide(l), right = wide(r);
  return { left, right, strips: [...left ? [{ x0: at.x0, x1: at.x0 + left, y0, y1, z0, z1: z1(l) }] : [], ...right ? [{ x0: at.x1 - right, x1: at.x1, y0, y1, z0, z1: z1(r) }] : []] };
}
