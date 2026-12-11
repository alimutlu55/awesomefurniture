import type { BoardMaker, MountedBoard } from '../drawings/cabinet-boards';
import type { Board } from '../drawings/cabinet-boards';
import { isKitchen } from '../furniture/furniture-module';
import { LEG_ENTRY } from '../hardware/legs-brackets-hardware';
import { kitchenUnit } from '../kitchen/kitchen-units';
import type { EditorDesign } from '../wardrobe/editor-design';
import { plinthOf } from '../wardrobe/plinth-values';
import { slides } from '../wardrobe/sliding-doors';
import type { Fitting } from './make-joints';

/**
 * What a construction method builds into a piece (B28), the domain twin of `METHOD_MODELS`: a method names its builder
 * by `parts` (method-registry.ts). The board code (`cabinetBoards`) and Make (`make-hardware.ts`) call the piece's
 * builders once, in family order, and never branch on a method. See docs/adding-a-construction-method.md.
 */

/** What a method's boards are built from: the piece, its carcass stock and the board makers `cabinetBoards` uses. */
export interface BaseBoardContext {
  readonly design: EditorDesign;
  /** The carcass board's thickness, cm. */
  readonly stock: number;
  /** How far the fronts sit inside the carcass (`frontInside`), cm. */
  readonly inside: number;
  /** One board, its cutting size from its extent (cabinet-boards.ts `board`). */
  readonly board: BoardMaker;
  /** A board across the piece from `x0` to `x1`, split over partitions to fit the stock sheet (`overPartitions`). */
  readonly across: (x0: number, x1: number, make: (x0: number, x1: number) => MountedBoard) => MountedBoard[];
}

/** What a method's Make fittings are set out on: the piece and its boards as `cabinetBoards` gave them. */
export interface BaseFittingContext {
  readonly design: EditorDesign;
  readonly boards: readonly Board[];
}

export interface MethodParts {
  /** Where the sides start: the floor (a frame stands between them) or the plinth (legs stand under the base). */
  sidesFrom(design: EditorDesign): number;
  /** Boards added to the piece (`cabinetBoards`): the frame's rails and bearers, the legs' own plinth board. */
  boards(context: BaseBoardContext): MountedBoard[];
  /** Fittings set out by Make (`make-hardware.ts`): legs and their clips. */
  fittings(context: BaseFittingContext): Fitting[];
}

/** A plinth frame: a front and a rear rail with a bearer between them at each end, and one under each rail end where
 * rails are split to fit the sheet. Joined by the piece's own joints: no fittings of its own. */
const PLINTH_FRAME: MethodParts = {
  sidesFrom: () => 0,
  boards({ design, stock, inside, board, across }) {
    const { w, d } = design, lift = plinthOf(design);
    // The plinth: a frame of a front and a back rail with a bearer between them at each end and one under each rail end
    // where rails are split to fit the sheet, set back as the 3D plinth.
    // Keep the plinth screws behind the routed track grooves with custom stock.
    const setback = slides(design) && design.construction?.panelThicknessMm !== undefined ? Math.max(4, inside) : 4;
    const z0 = 2, z1 = d - setback, inner = { y0: 0, y1: lift };
    const front = across(stock, w - stock, (x0, x1) => board('Plinth rail', 'plinth', 'plinth', { x0, x1, ...inner, z0: z1 - stock, z1 }, 'L1', 'x'));
    const rear = across(stock, w - stock, (x0, x1) => board('Plinth rail', 'plinth', 'plinth', { x0, x1, ...inner, z0, z1: z0 + stock }, '—', 'x'));
    const bearer = (x0: number) => board('Plinth bearer', 'plinth', 'plinth', { x0, x1: x0 + stock, ...inner, z0: z0 + stock, z1: z1 - stock }, '—', 'z');
    // Where the rails are split, a bearer stands under each end of the base beside the partition that runs through it,
    // so the base, the rails and the bearers are all screwed through the middle of a board.
    return [...front, ...rear, bearer(stock), ...front.slice(1).flatMap(r => [bearer(r.x0 - stock * 1.5), bearer(r.x0 + stock / 2)]), bearer(w - 2 * stock)];
  },
  fittings: () => [],
};

/** Adjustable legs: the sides stand on the plinth, the legs under the base. */
const LEGS: MethodParts = {
  sidesFrom: plinthOf,
  boards: () => [],
  fittings({ design, boards }) {
    const base = boards.findIndex(b => b.name === 'Base'), inset = (LEG_ENTRY.rules.edgeInsetMm ?? 50) / 10;
    // Legs are screwed under a base: a filler strip or an end panel, one board with no base, stands on none.
    if (base < 0) return [];
    return ([[inset, inset], [design.w - inset, inset], [inset, design.d - inset], [design.w - inset, design.d - inset]] as const)
      .map(([x, z]): Fitting => ({ kind: 'leg', at: [x, 0, z], axis: 1, boards: [base], size: String(Math.round(plinthOf(design) * 10)) }));
  },
};

/** Every method's parts builder by its `parts` key: one entry per key, so a new method adds an entry, never a branch. */
export const METHOD_PARTS: Readonly<Record<string, MethodParts>> = Object.freeze({ 'plinth-frame': PLINTH_FRAME, legs: LEGS });

/** The builders of the piece's methods, in family order. Until the base family is registered: today's kind rule. */
function pieceParts(design: EditorDesign): readonly MethodParts[] {
  if (isKitchen(design)) return kitchenUnit(design.unit).plinth && plinthOf(design) > 0 ? [LEGS] : [];
  return plinthOf(design) > 0 ? [PLINTH_FRAME] : [];
}

/** The piece's sides start: the most any built method asks (the floor when none asks). */
export function pieceSidesFrom(design: EditorDesign): number {
  return Math.max(0, ...pieceParts(design).map(parts => parts.sidesFrom(design)));
}

/** The boards the piece's methods add, in family order. */
export function pieceMethodBoards(context: BaseBoardContext): MountedBoard[] {
  return pieceParts(context.design).flatMap(parts => parts.boards(context));
}

/** The Make fittings the piece's methods set out, in family order. */
export function pieceMethodFittings(context: BaseFittingContext): Fitting[] {
  return pieceParts(context.design).flatMap(parts => parts.fittings(context));
}
