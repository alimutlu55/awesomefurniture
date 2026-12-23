import { decorOf } from '../../furniture/domain/boards/board-decor';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { pieceGrain } from '../../build/domain/running-grain';
import { findDecor } from '../../catalogue/domain/materials/decor-catalog';
import type { EditorDesign } from '../../design/domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../catalogue/domain/studio-context';
import { boardSeed, scanMapping, type ScanPlace } from './board-geometry';

/**
 * Running grain in 3D: fronts cut from one panel (build/domain/running-grain.ts, the rule the workshop files cut by) take
 * their figure from their place in it, so it runs on over the gaps as if the face were one board.
 *
 * The panel lies on its decor's scan as one board does: at its own place, and wholly inside the scan where it fits. A panel
 * wider across the grain than the scan (a real sheet is wider than its photograph) goes on at a gap between two fronts from
 * another place of the scan, as if a second sheet began there: turned back instead, two doors would show each other's mirror
 * image, which no printed sheet does. Along the grain it runs over the scan's edge, where its lines run on unbroken, and so
 * does a front that is itself larger than the scan.
 */

/** A front's box from the piece's left face and the floor, centimetres. */
interface FrontBox { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** Where a front lies on its decor's scan when its figure runs on from its neighbour's; undefined: it is cut on its own. */
export type RunningFigure = (front: FrontBox) => ScanPlace | undefined;

/** How near a drawn front's edges are to its board's: an infill shows a little less of it than runs in its frame. */
const SAME_FRONT = 1.5;

/** How far on, as a share of the room left on the scan, each next sheet's figure starts: the golden section, so none starts
 * where one before it did. */
const NEXT_SHEET = .618;

/** Where the scan (`tile` long, centimetres) stands at the start of each stretch (`from` to `to` in the panel) of a panel
 * along one of its axes, the grain's (`along`) or across it; `share` of the room it leaves is before it. */
export function onScan(stretches: readonly (readonly [number, number])[], tile: number, share: number, along = false): number[] {
  // The stretches no gap divides: fronts one over another across the face stay together.
  const solid: { from: number; to: number }[] = [];
  for (const [from, to] of [...stretches].sort((a, b) => a[0] - b[0])) {
    const last = solid[solid.length - 1];
    if (last && from < last.to) last.to = Math.max(last.to, to); else solid.push({ from, to });
  }
  const larger = (list: typeof solid) => list[list.length - 1]!.to - list[0]!.from > tile;
  if (along ? larger(solid) : solid.some(s => larger([s]))) return stretches.map(([from]) => share * tile + from);
  const sheets: { from: number; to: number }[] = [];
  for (const s of solid) {
    const last = sheets[sheets.length - 1];
    if (last && s.to - last.from <= tile) last.to = s.to; else sheets.push({ ...s });
  }
  return stretches.map(([from]) => {
    const k = sheets.filter(sheet => sheet.from <= from).length - 1, sheet = sheets[k]!;
    return (share + k * NEXT_SHEET) % 1 * (tile - (sheet.to - sheet.from)) + from - sheet.from;
  });
}

/** The figure of a piece's fronts, under the studio's items: `runningFigure` reads it from the piece's boards as cut. */
export function createRunningFigure({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createRunningFigure');
  const near = (a: number, b: number) => Math.abs(a - b) < SAME_FRONT;

  function runningFigure(design: EditorDesign, boards: readonly Board[]): RunningFigure {
    const places = pieceGrain(studioCtx, design, boards).flatMap(({ fronts }) => {
      const cut = fronts.map(f => ({ ...f, board: boards[f.face]! })), first = cut[0]!.board;
      const sku = findDecor(studioCtx, decorOf(studioCtx, first, design));
      if (!sku) return [];
      const { sizeCm: [u, v], grainAxis } = scanMapping(sku);
      // The scan's size along the face's x and y, its grain turned the way the decor's runs.
      const upright = sku.grainDirection === 'vertical', [wide, high] = upright === (grainAxis === 'v') ? [u, v] : [v, u];
      const seed = boardSeed(first.x0, first.y0, 0), share = (n: number) => (seed * n) % 1;
      const xs = onScan(cut.map(f => [f.x, f.x + f.board.x1 - f.board.x0]), wide, share(12.9898), !upright);
      const ys = onScan(cut.map(f => [f.y, f.y + f.board.y1 - f.board.y0]), high, share(78.233), upright);
      return cut.map(({ board }, i) => ({ board, x: xs[i]!, y: ys[i]! }));
    });
    return front => {
      const at = places.find(({ board: b }) => near(b.x0, front.x0) && near(b.x1, front.x1) && near(b.y0, front.y0) && near(b.y1, front.y1));
      return at && { start: [at.x + front.x0 - at.board.x0, at.y + front.y0 - at.board.y0] };
    };
  }
  return { runningFigure };
}
