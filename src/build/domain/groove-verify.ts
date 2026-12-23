import { thinAxis } from '../../furniture/domain/boards/board-measures';
import type { Groove } from '../../furniture/domain/boards/joinery';
import { MIN_WALL } from '../../catalogue/domain/make/board-values';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { boardPolygon } from '../../furniture/domain/boards/back-construction';
import type { MakePiece } from './make-parts';
import type { BuildDefect } from './make-verify';

/**
 * Whether the grooves cut in a piece's boards leave them in one piece, for verifyPiece (make-verify.ts): beside one groove,
 * or between two that face each other, board is left standing. A rebate along an edge takes that edge and no more, however
 * deep it goes, and a cut no longer than the board is thick is a notch at its end (a riser's foot, over the lower top):
 * neither parts it. From the boards and their grooves alone.
 */
const EPS = 1e-6, STEPS = 8;
type Span = readonly [number, number];
type Outline = readonly { readonly x: number; readonly y: number }[];

/** What a line across an outline runs through of it: `across` the line's own direction, at `at` along the other. */
function through(outline: Outline, across: 'x' | 'y', at: number): Span | null {
  const along = across === 'x' ? 'y' : 'x', met: number[] = [];
  outline.forEach((p, i) => {
    const q = outline[(i + 1) % outline.length]!;
    if (Math.abs(p[along] - q[along]) < EPS || at < Math.min(p[along], q[along]) - EPS || at > Math.max(p[along], q[along]) + EPS) return;
    met.push(p[across] + (q[across] - p[across]) * (at - p[along]) / (q[along] - p[along]));
  });
  return met.length > 1 ? [Math.min(...met), Math.max(...met)] : null;
}
const outlineOf = (g: Groove): Outline => g.outline
  ?? [{ x: g.lo[0], y: g.lo[1] }, { x: g.hi[0], y: g.lo[1] }, { x: g.hi[0], y: g.hi[1] }, { x: g.lo[0], y: g.hi[1] }];

/** The least board left beside and between the grooves of an upright or a board lying flat, mm, square to its faces. */
function leastLeft(b: Board, grooves: readonly Groove[]): number {
  const across = thinAxis(b) === 'x' ? 'x' : 'y', along = across === 'x' ? 'y' : 'x', whole = boardPolygon(b);
  // A board that slopes front to back is as high as it is where the groove runs, not from its lowest to its highest.
  const { sideOutline } = b;
  const at = (g: Groove, place: number): Span | null => across === 'x' || !sideOutline ? through(whole, across, place)
    : [g.lo[2], g.hi[2]].map(z => through(sideOutline, 'y', z)).reduce((p, q) => p && q && [Math.max(p[0], q[0]), Math.min(p[1], q[1])]);
  let least = Infinity;
  for (const g of grooves) {
    const beside = grooves.filter(o => Math.min(o.hi[2], g.hi[2]) - Math.max(o.lo[2], g.lo[2]) > EPS), ends = outlineOf(g).map(p => p[along]);
    const low = Math.min(...ends), high = Math.max(...ends);
    if (high - low <= b.cut.thickness + EPS) continue;
    for (let k = 0; k < STEPS; k++) {
      const place = low + (high - low) * (k + .5) / STEPS, board = at(g, place);
      if (!board || board[1] - board[0] < EPS) continue;
      const cut = beside.flatMap(o => { const span = through(outlineOf(o), across, place); return span ? [span] : []; }).sort((p, q) => p[0] - q[0]);
      let left = 0, to = board[0];
      for (const [from, end] of cut) { left = Math.max(left, from - to); to = Math.max(to, end); }
      left = Math.max(left, board[1] - to);
      least = Math.min(least, left / (board[1] - board[0]) * b.cut.thickness * 10);
    }
  }
  return least;
}

/** Every board the grooves in it cut through, or leave too thin to hold. */
export function grooveDefects(mp: MakePiece): BuildDefect[] {
  const out: BuildDefect[] = [];
  mp.boards.forEach((b, board) => {
    // A formed corner is grooved as it bends: its band has no one way across. A front's own grooves are its style's.
    if (b.stock !== 'carcass' || b.form || thinAxis(b) === 'z') return;
    const own = mp.grooves.filter(g => g.board === board && g.lo[2] > b.z0 + EPS && g.hi[2] < b.z1 - EPS);
    if (!own.length) return;
    const left = Math.round(leastLeft(b, own) * 10) / 10;
    if (left < MIN_WALL) out.push({ kind: 'groove', board, measured: left, limit: MIN_WALL, what: b.name + ' is cut through by the grooves in it',
      why: 'Beside a groove, and between two that face each other, at least ' + MIN_WALL + ' mm of board stands.' });
  });
  return out;
}
