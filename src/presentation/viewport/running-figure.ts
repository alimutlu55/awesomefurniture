import type { Board } from '../../domain/drawings/cabinet-boards';
import { decorOf } from '../../domain/make/make-parts';
import { pieceGrain } from '../../domain/make/running-grain';
import { findDecor } from '../../domain/materials/decor-catalog';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { requireStudioCtx, type StudioContext } from '../../domain/catalog/studio-context';
import { boardSeed, scanMapping, type ScanPlace } from './board-geometry';

/**
 * Running grain in 3D: fronts cut from one panel (domain/make/running-grain.ts, the rule the workshop files cut by) take
 * their figure from their place in it, so it runs on over the gaps as if the face were one board.
 *
 * The panel lies on its decor's scan as one board does: at its own place, and wholly inside the scan where it fits. A panel
 * larger than the scan turns back at a gap between two fronts, as a book-matched veneer does, so that no front shows a knot
 * and its mirror image; only a front that is itself larger than the scan runs over the scan's edge.
 */

/** A front's box from the piece's left face and the floor, centimetres. */
interface FrontBox { readonly x0: number; readonly x1: number; readonly y0: number; readonly y1: number }
/** Where a front lies on its decor's scan when its figure runs on from its neighbour's; undefined: it is cut on its own. */
export type RunningFigure = (front: FrontBox) => ScanPlace | undefined;

/** How near a drawn front's edges are to its board's: an infill shows a little less of it than runs in its frame. */
const SAME_FRONT = 1.5;

/** The panel along one axis of the scan (`tile` long, centimetres), `share` of the room it leaves before it: where the scan
 * stands at the start of each stretch (`from` to `to` in the panel) and which way it runs from there. */
export function onScan(stretches: readonly (readonly [number, number])[], tile: number, share: number): { start: number; run: 1 | -1 }[] {
  // The stretches no gap divides: fronts one behind another across the face turn together.
  const solid: { from: number; to: number; at: number; run: 1 | -1 }[] = [];
  for (const [from, to] of [...stretches].sort((a, b) => a[0] - b[0])) {
    const last = solid[solid.length - 1];
    if (last && from < last.to) last.to = Math.max(last.to, to); else solid.push({ from, to, at: 0, run: 1 });
  }
  let low = 0, high = 0;
  solid.forEach((s, i) => {
    const last = solid[i - 1], length = s.to - s.from;
    if (last) {
      s.at = last.at + last.run * (s.from - last.from);
      const end = s.at + last.run * length, on = Math.max(high, end) - Math.min(low, end) <= tile;
      s.run = on ? last.run : last.run === 1 ? -1 : 1;
    }
    low = Math.min(low, s.at, s.at + s.run * length); high = Math.max(high, s.at, s.at + s.run * length);
  });
  // Too large to turn anywhere: over the scan's edge, as one board of that size is.
  if (high - low > tile) return stretches.map(([from]) => ({ start: share * tile + from, run: 1 }));
  const start = share * (tile - (high - low)) - low;
  return stretches.map(([from]) => { const s = [...solid].reverse().find(q => q.from <= from)!; return { start: start + s.at + s.run * (from - s.from), run: s.run }; });
}

/** The figure of a piece's fronts, under the studio's items: `runningFigure` reads it from the piece's boards as cut. */
export function createRunningFigure({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createRunningFigure');
  const near = (a: number, b: number) => Math.abs(a - b) < SAME_FRONT;

  function runningFigure(design: EditorDesign, boards: readonly Board[]): RunningFigure {
    const places = pieceGrain(studioCtx, design, boards).flatMap(({ fronts }) => {
      const cut = fronts.map(f => ({ ...f, board: boards[f.face]! })), first = cut[0]!.board;
      const sku = findDecor(studioCtx, decorOf(first, design));
      if (!sku) return [];
      const { sizeCm: [u, v], grainAxis } = scanMapping(sku);
      // The scan's size along the face's x and y, its grain turned the way the decor's runs.
      const [wide, high] = (sku.grainDirection === 'vertical') === (grainAxis === 'v') ? [u, v] : [v, u];
      const seed = boardSeed(first.x0, first.y0, 0), share = (n: number) => (seed * n) % 1;
      const xs = onScan(cut.map(f => [f.x, f.x + f.board.x1 - f.board.x0]), wide, share(12.9898));
      const ys = onScan(cut.map(f => [f.y, f.y + f.board.y1 - f.board.y0]), high, share(78.233));
      return cut.map(({ board }, i) => ({ board, x: xs[i]!, y: ys[i]! }));
    });
    return front => {
      const at = places.find(({ board: b }) => near(b.x0, front.x0) && near(b.x1, front.x1) && near(b.y0, front.y0) && near(b.y1, front.y1));
      return at && { start: [at.x.start + at.x.run * (front.x0 - at.board.x0), at.y.start + at.y.run * (front.y0 - at.board.y0)], run: [at.x.run, at.y.run] };
    };
  }
  return { runningFigure };
}
