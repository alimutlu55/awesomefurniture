import type { Board } from '../boards/cabinet-boards';
import { clearSpan } from '../../../checks/domain/drawings/manufacturing-rules/shelf-span';
import { seenThrough } from '../boards/front-weight';
import { decorOf } from '../../../build/domain/make-parts';
import type { EditorDesign } from '../../../design/domain/wardrobe/editor-design';
import type { Content } from './contents';
import { SAG_LIMIT, shelfSag } from './shelf-sag';

import type { StudioContext } from '../../../catalogue/domain/studio-context';
/**
 * How far each shelf of a piece bends under what stands on it, against how far it may: read by the load checks
 * (structure.ts) and by the thicker boards a shelf over its limit takes (thicker-shelves.ts), so they cannot disagree.
 */
export interface ShelfLoad {
  /** The shelf in the piece's board list. */
  readonly board: number;
  /** Its clear run between what carries it, centimetres. */
  readonly span: number;
  /** How far it bends after years and how far it may, millimetres. */
  readonly sag: number;
  readonly limit: number;
  /** What stands on it, kilograms: kept there, and there for good (an appliance). */
  readonly kept: number;
  readonly fixed: number;
  /** It is seen with the piece shut, so it may bend half as far (shelf-sag.ts SAG_LIMIT). */
  readonly onShow: boolean;
}

/** What stands on each board: things kept there, and what is there for good (an appliance). Kilograms. */
function kgByBoard(contents: readonly Content[]): Map<number, { kept: number; fixed: number }> {
  const byBoard = new Map<number, { kept: number; fixed: number }>();
  for (const c of contents) if (c.carried.kind === 'boards') for (const s of c.carried.shares) {
    const on = byBoard.get(s.board) ?? { kept: 0, fixed: 0 };
    byBoard.set(s.board, s.fixed ? { ...on, fixed: on.fixed + s.kg } : { ...on, kept: on.kept + s.kg });
  }
  return byBoard;
}

/** How far over and under a shelf it is looked at, centimetres: clear of the board, well inside the space beside it. */
const BESIDE = 1;

/**
 * Whether a shelf is seen with everything shut: the space over it or the space under it is open at some place along it,
 * or closed by glass only. Read from the fronts as they are cut (a door over several spaces, a sliding leaf, a drawer's
 * front, a kitchen fitting's), so one rule holds for every kind of piece; an appliance closes its opening with its own
 * face, for which nothing is cut.
 */
function shelfOnShow(studioCtx: StudioContext, design: EditorDesign, shelf: Board, boards: readonly Board[], contents: readonly Content[]): boolean {
  const closed = [
    ...boards.filter(b => (b.stock === 'door' || b.stock === 'front') && !seenThrough(studioCtx, design, b)),
    ...contents.filter(c => c.fixed).map(c => c.box),
  ];
  const hidden = (x: number, y: number) => closed.some(f => x > f.x0 && x < f.x1 && y > f.y0 && y < f.y1);
  return [.25, .75].some(share => {
    const x = shelf.x0 + (shelf.x1 - shelf.x0) * share;
    return !hidden(x, shelf.y1 + BESIDE) || !hidden(x, shelf.y0 - BESIDE);
  });
}

/** Every shelf of `design` something stands on. `boards` is its board list and `contents` what is kept in it. */
export function shelfLoads(studioCtx: StudioContext, design: EditorDesign, boards: readonly Board[], contents: readonly Content[]): ShelfLoad[] {
  return [...kgByBoard(contents)].flatMap(([board, { kept, fixed }]) => {
    const b = boards[board];
    if (!b || b.name !== 'Shelf' || kept + fixed <= 0) return [];
    const span = clearSpan(b, boards), onShow = shelfOnShow(studioCtx, design, b, boards, contents);
    return [{ board, span, sag: shelfSag(studioCtx, b, span, kept, decorOf(studioCtx, b, design), fixed), limit: span * 10 * SAG_LIMIT[onShow ? 'onShow' : 'hidden'], kept, fixed, onShow }];
  });
}
