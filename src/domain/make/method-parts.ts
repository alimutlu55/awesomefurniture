import type { BoardMaker, MountedBoard } from '../drawings/cabinet-boards';
import type { Board } from '../drawings/cabinet-boards';
import { builtMethods } from '../construction/piece-methods';
import { LEG_ENTRY, PLINTH_CLIP_ENTRY } from '../hardware/legs-brackets-hardware';
import { FURNITURE_LEG_ENTRY } from '../hardware/furniture-legs-hardware';
import { pieceVariant } from '../hardware/piece-variants';
import { plinthSetbackOf, sharesRunPlinth } from '../wardrobe/plinth-setback';
import { plinthBoardThickness } from './board-values';
import type { EditorDesign } from '../wardrobe/editor-design';
import { plinthOf } from '../wardrobe/plinth-values';
import { skirtingNotchOf } from '../wardrobe/skirting-cut';
import { slides } from '../wardrobe/sliding-doors';
import type { Fitting } from './make-joints';
import { legPlaces, legsIn } from './leg-places';
import { flatBottom } from '../wardrobe/shape/bottom-profile';
import { topRailDepthCm } from './carcass-values';

import type { StudioContext } from '../catalog/studio-context';
/**
 * What a construction method builds into a piece (B28), the domain twin of `METHOD_MODELS`: a method names its builder
 * by `parts` (method-registry.ts). The board code (`cabinetBoards`) and Make (`make-hardware.ts`) call the piece's
 * builders once, in family order, and never branch on a method.
 */

/** What a method's boards are built from: the piece, its carcass stock and the board makers `cabinetBoards` uses. */
export interface BaseBoardContext {
  readonly design: EditorDesign;
  /** The studio's items. */
  readonly studioCtx: StudioContext;
  /** The carcass board's thickness, cm. */
  readonly stock: number;
  /** How far the fronts sit inside the carcass (`frontInside`), cm. */
  readonly inside: number;
  /** One board, its cutting size from its extent (cabinet-boards.ts `board`). */
  readonly board: BoardMaker;
  /** Where the piece has a floor board, between the uprights that end each stretch: the whole inside, or either side of a
   * bay open to the floor (open-floor.ts). What stands under the base stands only there. */
  readonly floors: readonly { readonly x0: number; readonly x1: number }[];
  /** A board across the piece from `x0` to `x1`, split over partitions to fit the stock sheet (`overPartitions`). */
  readonly across: (x0: number, x1: number, make: (x0: number, x1: number) => MountedBoard) => MountedBoard[];
}

/** What a method's Make fittings are set out on: the piece and its boards as `cabinetBoards` gave them. */
export interface BaseFittingContext {
  readonly design: EditorDesign;
  /** The studio's items. */
  readonly studioCtx: StudioContext;
  readonly boards: readonly Board[];
}

export interface MethodParts {
  /** Where the sides start: the floor (a frame stands between them) or the plinth (legs stand under the base). */
  sidesFrom(design: EditorDesign): number;
  /** How far in from the piece's back and ends what it stands on starts, where that is not the sides (legs). Absent: at
   * its outer faces. */
  feetIn?(studioCtx: StudioContext, design: EditorDesign): number;
  /** Boards added to the piece (`cabinetBoards`): the frame's rails and bearers, the legs' own plinth board. */
  boards(context: BaseBoardContext): MountedBoard[];
  /** Fittings set out by Make (`make-hardware.ts`): legs and their clips. */
  fittings(context: BaseFittingContext): Fitting[];
  /** The carcass's top and sides reshaped (a carcass method): given them as the top over the sides sets them out, the
   * boards that stand in their place. Absent: they stay as they are. */
  carcass?(boards: readonly MountedBoard[], context: BaseBoardContext): MountedBoard[];
}

/** A board with one extent moved: its box and its cutting size along that axis (the cut side that was its extent). */
function stretched(b: MountedBoard, axis: 'x' | 'y' | 'z', lo: number, hi: number): MountedBoard {
  const was = b[`${axis}1`] - b[`${axis}0`], now = hi - lo, cut = { ...b.cut };
  if (Math.abs(cut.length - was) < 1e-9) cut.length = now;
  else if (Math.abs(cut.width - was) < 1e-9) cut.width = now;
  return { ...b, [`${axis}0`]: lo, [`${axis}1`]: hi, cut };
}
/** The top's level (its upper face) over the carcass, from the top boards set out. */
const topLevel = (boards: readonly MountedBoard[]) => Math.max(...boards.filter(b => b.role === 'top').map(b => b.y1));
/** The sides run up to the top's upper face; a top board stops at their inner faces. */
function sidesThrough(boards: readonly MountedBoard[], { design, stock }: BaseBoardContext): MountedBoard[] {
  const level = topLevel(boards), inner = { x0: stock, x1: design.w - stock };
  return boards.map(b => {
    if (b.role === 'side') return stretched(b, 'y', b.y0, level);
    if (b.role !== 'top') return b;
    const x0 = Math.max(b.x0, inner.x0), x1 = Math.min(b.x1, inner.x1);
    return x0 === b.x0 && x1 === b.x1 ? b : stretched(b, 'x', x0, x1);
  });
}

/** Sides through, the top between them: the top's ends are joined to the sides' faces. */
const SIDES_THROUGH: MethodParts = { sidesFrom: () => 0, boards: () => [], fittings: () => [], carcass: sidesThrough };

/** Rails under a worktop: the sides run up to the worktop, and each top board between them is a front and a rear rail,
 * as deep as the piece's top rail (`topRailDepth`), the open top between them covered by the worktop. */
const RAIL_TOP: MethodParts = {
  sidesFrom: () => 0, boards: () => [], fittings: () => [],
  carcass(boards, context) {
    const { design, board } = context, depth = topRailDepthCm(design);
    return sidesThrough(boards, context).flatMap(b => {
      if (b.role !== 'top') return [b];
      const box = { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1 };
      return [board('Top rail', 'carcass', 'top', { ...box, z0: design.d - depth, z1: design.d }, 'L1', 'x'),
        board('Top rail', 'carcass', 'top', { ...box, z0: b.z0, z1: b.z0 + depth }, '—', 'x')];
    });
  },
};

/** A plinth frame: a front and a rear rail with a bearer between them at each end, and one under each rail end where
 * rails are split to fit the sheet. Joined by the piece's own joints: no fittings of its own. */
const PLINTH_FRAME: MethodParts = {
  sidesFrom: () => 0,
  boards({ design, stock, inside, board, across, floors }) {
    const { w, d } = design, lift = plinthOf(design);
    // The plinth: a frame of a front and a back rail with a bearer between them at each end and one under each rail end
    // where rails are split to fit the sheet, set back as the 3D plinth.
    // Keep the plinth screws behind the routed track grooves with custom stock.
    const setback = slides(design) && design.construction?.panelThicknessMm !== undefined ? Math.max(4, inside) : 4;
    // Its rear rail stands as far in from the notch the sides are cut with round the skirting (skirting-cut.ts) as from the
    // back of whole sides, so the screws through the sides into it keep the same wood behind them.
    const z0 = 2 + (skirtingNotchOf(design)?.depth ?? 0), z1 = d - setback, inner = { y0: 0, y1: lift };
    const bearer = (x0: number) => board('Plinth bearer', 'plinth', 'plinth', { x0, x1: x0 + stock, ...inner, z0: z0 + stock, z1: z1 - stock }, '—', 'z');
    // One frame under each stretch of floor board: it stops at the uprights beside a bay open to the floor.
    return floors.flatMap(run => {
      const front = across(run.x0, run.x1, (x0, x1) => board('Plinth rail', 'plinth', 'plinth', { x0, x1, ...inner, z0: z1 - stock, z1 }, 'L1', 'x'));
      const rear = across(run.x0, run.x1, (x0, x1) => board('Plinth rail', 'plinth', 'plinth', { x0, x1, ...inner, z0, z1: z0 + stock }, '—', 'x'));
      // Where the rails are split, a bearer stands under each end of the base beside the partition that runs through it,
      // so the base, the rails and the bearers are all screwed through the middle of a board.
      return [...front, ...rear, bearer(run.x0), ...front.slice(1).flatMap(r => [bearer(r.x0 - stock * 1.5), bearer(r.x0 + stock / 2)]), bearer(run.x1 < w - stock ? run.x1 - stock : w - 2 * stock)];
    });
  },
  fittings: () => [],
};

/** The leg's foot, half across (cm): a front leg stands this far behind the back of the plinth board it is clipped to. */
const legRadius = () => (LEG_ENTRY.rules.footprintMm ?? 0) / 20;
/** A plinth clip, half across (cm). */
const clipHalf = () => (PLINTH_CLIP_ENTRY.rules.footprintMm ?? 0) / 20;
/** How far in from the front the front row of legs stands (cm): the leg's own inset, or behind the plinth board (its
 * setback, its thickness and the leg's foot), whichever is further, so a leg never stands in the board. */
const frontRowInset = (studioCtx: StudioContext, design: EditorDesign) =>
  Math.max((LEG_ENTRY.rules.edgeInsetMm ?? 50) / 10, plinthSetbackOf(design) + plinthBoardThickness(studioCtx, design) + legRadius());

/** Adjustable legs: the sides stand on the plinth, the legs under the base, in a front and a rear row. Each base board
 * stands on its own legs: at the piece's ends, under each partition that runs over it, and beside the partition at
 * each end of a base split to fit the sheet (where a frame puts a bearer). A piece whose kind does not share its plinth
 * along a run has its own plinth board, split over partitions to fit the sheet as a frame's rails are, clipped to the
 * front legs; a kitchen unit's board is its run's (kitchen-runs.ts), drawn and listed by the run. */
const LEGS: MethodParts = {
  sidesFrom: plinthOf,
  feetIn: () => (LEG_ENTRY.rules.edgeInsetMm ?? 50) / 10 - legRadius(),
  boards({ design, stock, board, across, studioCtx, floors }) {
    if (sharesRunPlinth(design)) return [];
    // Under a rounded bottom corner the plinth board stops where the underside curves up (bottom-profile.ts).
    const front = design.d - plinthSetbackOf(design), t = plinthBoardThickness(studioCtx, design), flat = flatBottom(studioCtx, design, plinthOf(design));
    // One board under each stretch of floor board, out to the outer faces of the uprights it ends at.
    return floors.flatMap(run => across(Math.max(flat.x0, run.x0 - stock), Math.min(flat.x1, run.x1 + stock), (x0, x1) => board('Plinth board', 'plinth', 'plinth', { x0, x1, y0: 0, y1: plinthOf(design), z0: front - t, z1: front },
      'L1', 'x', { clipped: PLINTH_CLIP_ENTRY.assembly.stage })));
  },
  fittings({ design, boards, studioCtx }) {
    const inset = (LEG_ENTRY.rules.edgeInsetMm ?? 50) / 10, r = legRadius(), near = .01, flat = flatBottom(studioCtx, design, plinthOf(design));
    const partitions = [...new Set(boards.filter(b => b.name === 'Partition').map(b => Math.round((b.x0 + b.x1) / 2 * 100) / 100))];
    // Legs are screwed under a base: a filler strip or an end panel, one board with no base, stands on none.
    const stations = boards.flatMap((b, i) => {
      if (b.name !== 'Base') return [];
      const thick = b.y1 - b.y0, split = (end: number) => partitions.some(x => Math.abs(x - end) < thick);
      // An end leg stands its edge inset in, and under the flat underside where a bottom corner rounds (bottom-profile.ts).
      const left = split(b.x0) ? b.x0 + r : Math.max(inset, flat.x0 + r), right = split(b.x1) ? b.x1 - r : Math.min(design.w - inset, flat.x1 - r);
      const under = partitions.filter(x => x > b.x0 + near && x < b.x1 - near);
      return [left, ...under, right].map(x => ({ x: Math.round(x * 100) / 100, base: i }));
    }).sort((a, b) => a.x - b.x);
    const size = String(Math.round(plinthOf(design) * 10));
    // The rear row first, then the front (a kitchen unit, one bay, keeps its four legs in this order).
    const legs = [inset, design.d - frontRowInset(studioCtx, design)].flatMap(z => stations.map(({ x, base }): Fitting =>
      ({ kind: 'leg', at: [x, 0, z], axis: 1, boards: [base], size })));
    // One clip per front leg, screwed to the back of the plinth board part in front of it and snapped onto the leg. Where
    // two parts of a split board meet over a leg, each part takes its own clip on that leg, wholly on its own side of the
    // joint (its centre half a clip in from it), so every part is held at its ends and no clip reaches over the joint.
    const clips = stations.flatMap(({ x }): Fitting[] => {
      const parts = boards.flatMap((b, i) => b.name === 'Plinth board' && b.x0 - near <= x && x <= b.x1 + near ? [i] : []);
      return parts.map(part => {
        const board = boards[part]!, at = parts.length < 2 ? x : x + (board.x0 + board.x1 < 2 * x ? -clipHalf() : clipHalf());
        return { kind: 'plinthClip', at: [Math.round(at * 100) / 100, (board.y0 + board.y1) / 2, board.z0], axis: 2, boards: [part],
          size: PLINTH_CLIP_ENTRY.display.listLine.defaultSpec };
      });
    });
    return [...legs, ...clips];
  },
};

/** Legs in sight (leg-places.ts): the carcass stands on them and the floor under it stays open. */
const FURNITURE_LEGS: MethodParts = {
  sidesFrom: plinthOf,
  feetIn: legsIn,
  boards: () => [],
  fittings({ design, boards, studioCtx }) {
    const size = String(Math.round(plinthOf(design) * 10));
    return legPlaces(studioCtx, design, boards).map(({ x, z, base, leg }): Fitting => ({ kind: 'furnitureLeg', at: [x, 0, z], axis: 1, boards: [base],
      size: leg.frame ? `${Math.round(leg.frame.w * 10)} × ${Math.round(leg.frame.d * 10)} × ${size}` : size, item: pieceVariant(studioCtx, design, FURNITURE_LEG_ENTRY).key, leg }));
  },
};

/** Every method's parts builder by its `parts` key: one entry per key, so a new method adds an entry, never a branch. */
/** A formed corner (corner-methods.ts): its board is the top profile's (corner-boards.ts) and its joint Make's own
 * (corner-joints.ts), so the method adds no board or fitting here. What it gives the workshop is formed-parts.ts. */
const FORMED_CORNER: MethodParts = { sidesFrom: () => 0, boards: () => [], fittings: () => [] };
export const METHOD_PARTS: Readonly<Record<string, MethodParts>> = Object.freeze({
  'plinth-frame': PLINTH_FRAME, legs: LEGS, 'furniture-legs': FURNITURE_LEGS, kerfed: FORMED_CORNER, laminated: FORMED_CORNER,
  'rail-top': RAIL_TOP, 'sides-through': SIDES_THROUGH,
});

/** The builders of the piece's methods in the families whose part it builds (`builtMethods`), in family order. */
function pieceParts(design: EditorDesign): readonly MethodParts[] {
  return builtMethods(design).flatMap(method => method.parts && Object.hasOwn(METHOD_PARTS, method.parts) ? [METHOD_PARTS[method.parts]!] : []);
}

/** The piece's sides start: the most any built method asks (the floor when none asks). */
export function pieceSidesFrom(design: EditorDesign): number {
  return Math.max(0, ...pieceParts(design).map(parts => parts.sidesFrom(design)));
}

/** How far in from its back and ends what the piece stands on starts: the most any built method asks. */
export function pieceFeetIn(studioCtx: StudioContext, design: EditorDesign): number {
  return Math.max(0, ...pieceParts(design).map(parts => parts.feetIn?.(studioCtx, design) ?? 0));
}

/** The boards the piece's methods add, in family order. */
export function pieceMethodBoards(context: BaseBoardContext): MountedBoard[] {
  return pieceParts(context.design).flatMap(parts => parts.boards(context));
}

/** The carcass's top and sides as the piece's methods reshape them, in family order (as they are where none does). */
export function pieceMethodCarcass(boards: readonly MountedBoard[], context: BaseBoardContext): MountedBoard[] {
  return pieceParts(context.design).reduce<MountedBoard[]>((out, parts) => parts.carcass ? parts.carcass(out, context) : out, [...boards]);
}

/** The Make fittings the piece's methods set out, in family order. */
export function pieceMethodFittings(context: BaseFittingContext): Fitting[] {
  return pieceParts(context.design).flatMap(parts => parts.fittings(context));
}
