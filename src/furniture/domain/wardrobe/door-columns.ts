import type { EditorDesign, EditorDivider } from '../../../design/domain/wardrobe/editor-design';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import type { DoorArea } from './door-leaf';
import type { FrontEdge } from './front-rect';
import { dividerBoardRect, interiorFloorOf, wardrobeShelfThickness } from './carcass';
import { overlaysDrawers } from './drawer-fronts';
import { fitting } from '../../../design/domain/wardrobe/fittings';
import { WardrobePlanner } from '../planner/wardrobe-planner.js';

/**
 * The columns an upright inside a bay makes of the doors: from the board or front under it to the board or front over it,
 * the floor and the top where there is none (the owner, 2026-12-22: "a divider doesn't have to be from ground"). How tall
 * the upright is changes nothing, so doors stay the same doors when it, or the piece, is made taller or lower. Whether a
 * door can hang there is asked of the piece as built (door-build.ts), never here. Read by the door openings
 * (door-layout.ts); measured in the bay: x from its left inside face, y from the interior's floor. Centimetres.
 */

/** Which uprights part the doors: every one, or only one from the floor to the top, as designs were read before
 * (fronts-kept.ts columnsKept carries the doors of a design saved then over). */
export type DoorColumns = 'every upright' | 'full height';
export interface Clear { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
interface Reach { readonly y0: number; readonly y1: number }
/** A height across the bay where an upright's columns start or end: the doors' edge there, and where what stands under it
 * ends and what stands over it starts (the two faces of a board, the one edge of a front). */
export interface Level { readonly edge: FrontEdge; readonly under: number; readonly over: number }

const EPS = .02;
/** Boards and fittings this near each other meet, cm: they are placed to the millimetre. */
const MEETS = .06;
/** The height of a stretch for comparing, an open top standing over any other. */
const tall = (at: Reach) => Math.min(at.y1, 1e4) - at.y0;

/** The uprights of bay `section`, read for its doors. `origin`: the bay's left inside face from the piece's left; `roof`: the
 * lowest underside of the top over a stretch of the bay; `owned`: the fronts fittings show over the carcass (a kitchen's). */
export function uprightsOf(studioCtx: StudioContext, design: EditorDesign, section: number, width: number, origin: number, roof: (r: { x0: number; x1: number }) => number,
  owned: readonly DoorArea[], columns: DoorColumns) {
  const shelf = wardrobeShelfThickness(studioCtx, design), floor = interiorFloorOf(studioCtx, design), items = design.secs[section] ?? [];
  // The fronts of the bay's own fittings, over the carcass (a kitchen's) or, a drawer's, inside it.
  const drawers = WardrobePlanner.layoutSection(items, width).filter((_, j) => fitting(items[j]?.k)?.innerFront);
  const fronts = [...drawers, ...owned.map(f => ({ x0: f.x0 - origin, x1: f.x1 - origin, y0: f.y0 - floor, y1: f.y1 - floor }))];
  const shelves = design.dividers.filter(d => d.i === section && d.orientation === 'horizontal').map(d => dividerBoardRect(studioCtx, design, d));

  /** How far the line of an upright strictly inside `clear` runs in it, or nothing where it stands beside, over or under it. */
  function reach(d: EditorDivider, clear: Clear): Reach | undefined {
    if (d.orientation === 'horizontal') return undefined;
    const r = dividerBoardRect(studioCtx, design, d), top = Math.min(clear.y1, roof(r));
    if (!(r.x0 > clear.x0 + EPS && r.x1 < clear.x1 - EPS) || !(Math.min(top, r.y1) - Math.max(clear.y0, r.y0) > EPS)) return undefined;
    const crossing = [...fronts, ...shelves].filter(q => q.x0 < r.x0 + EPS && q.x1 > r.x1 - EPS);
    const y0 = Math.max(clear.y0, ...crossing.filter(q => q.y1 <= r.y0 + MEETS).map(q => q.y1)), over = Math.min(top, ...crossing.filter(q => q.y0 >= r.y1 - MEETS).map(q => q.y0));
    return { y0, y1: over >= top - EPS ? clear.y1 : over };
  }
  /** Whether an upright parts the whole height of `clear`. */
  function parts(d: EditorDivider, clear: Clear): boolean {
    if (columns === 'full height') {
      const r = dividerBoardRect(studioCtx, design, d);
      return d.orientation !== 'horizontal' && r.x0 > clear.x0 + EPS && r.x1 < clear.x1 - EPS && r.y0 <= clear.y0 + EPS && (d.want ?? d.y1!) >= Math.min(clear.y1, roof(r)) - EPS;
    }
    const at = reach(d, clear);
    return !!at && at.y0 <= clear.y0 + EPS && at.y1 >= clear.y1 - EPS;
  }
  /** Where the doors meet over (`foot`) or under what crosses an upright's line at height `y`: at the edge of a front inside
   * the carcass, which doors stand clear of, else at the middle of the board there, whose own thickness is no space's. */
  function meeting(y: number, foot: boolean): Level {
    if (!overlaysDrawers(design) && fronts.some(q => Math.abs((foot ? q.y1 : q.y0) - y) < MEETS)) return { edge: { seam: floor + y }, under: y, over: y };
    const under = foot ? y - shelf : y;
    return { edge: { board: floor + under + shelf / 2, thickness: shelf }, under, over: under + shelf };
  }
  /** The height across `clear` where an upright's columns start or end. The one that runs furthest first: it parts the most,
   * and the order they were put in changes nothing. */
  function level(clear: Clear, boards: readonly EditorDivider[]): Level | undefined {
    if (columns === 'full height') return undefined;
    const [longest] = boards.flatMap(d => { const at = reach(d, clear); return at ? [{ x: d.x!, at }] : []; }).sort((p, q) => tall(q.at) - tall(p.at) || p.x - q.x);
    if (!longest) return undefined;
    const foot = longest.at.y0 > clear.y0 + EPS;
    return meeting(foot ? longest.at.y0 : longest.at.y1, foot);
  }
  return { parts, level };
}
