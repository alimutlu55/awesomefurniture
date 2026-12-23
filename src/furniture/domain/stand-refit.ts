import type { EditorDesign, EditorItem } from '../../design/domain/wardrobe/editor-design';
import { fittingHeightsOf } from './wardrobe/fitting-size-values';
import { hasTrait } from '../../design/domain/wardrobe/fittings';
import { shareMillimetres } from '../../basics/domain/geometry/millimetres';
import { horizontalDividerUnderside, wardrobeDividerThickness } from '../../catalogue/domain/make/board-values';

import type { StudioContext } from '../../catalogue/domain/studio-context';
const NEAR = .05;

/** Where the column starting at `bottom` in bay `bay` could go down to: the top of the fitting or board under it, else the
 * floor (cm up from the interior's floor). */
function floorUnder(studioCtx: StudioContext, design: EditorDesign, bay: number, items: readonly EditorItem[], bottom: number): number {
  const fittings = items.filter(it => it.y !== undefined && it.y + it.h <= bottom + NEAR).map(it => it.y! + it.h);
  const boards = design.dividers.filter(d => d.i === bay && d.orientation === 'horizontal' && d.y !== undefined)
    .map(d => horizontalDividerUnderside(d.y!) + wardrobeDividerThickness(studioCtx, design, d)).filter(top => top <= bottom + NEAR);
  return Math.max(0, ...fittings, ...boards);
}

/**
 * A piece's fittings refitted to an inside `change` cm taller (or shorter, when negative) at the top: a plinth that went
 * from under a carcass or came back while the piece kept its outer height (piece-stand-commands.ts). In each bay the column
 * of like fittings reaching the old top (a column of drawers, a shelf's room, a rail) follows the top, so no gap opens over
 * it and nothing runs past it:
 * - a rail hangs from the board over it: it moves up whole, or down where there is room under it;
 * - any other column shares the change in whole millimetres, each within its kind's heights for the piece
 *   (`fittingHeightsOf`); one that cannot grow so much moves up whole, a gap opening under it.
 * So the same change back undoes it exactly. A bay with nothing reaching its top (an open space, a rail under a fixed
 * shelf) needs nothing. Null when a column reaching the top can neither move down nor shrink.
 */
export function refitToInterior(studioCtx: StudioContext, design: EditorDesign, oldTop: number, change: number): EditorItem[][] | null {
  const secs = design.secs.map(items => items.map(it => ({ ...it })));
  const mm = Math.round(change * 10);
  if (!mm) return secs;
  for (const [bay, items] of secs.slice(0, design.n).entries()) {
    const order = items.filter(it => it.y !== undefined).sort((a, b) => a.y! - b.y!);
    const top = order.at(-1);
    if (!top || Math.abs(top.y! + top.h - oldTop) > NEAR) continue;
    // The column of like fittings under it, each standing on the one below.
    const stack = [top];
    for (let n = order.length - 2; n >= 0; n--) {
      const it = order[n]!;
      if (it.k !== top.k || Math.abs(it.y! + it.h - stack[0]!.y!) > NEAR) break;
      stack.unshift(it);
    }
    const move = () => stack.forEach(it => { it.y = Math.round((it.y! + mm / 10) * 100) / 100; });
    const room = stack[0]!.y! - floorUnder(studioCtx, design, bay, items.filter(it => !stack.includes(it)), stack[0]!.y!);
    // A rail hangs from the board over it: it moves with the top, up, or down where there is room under it.
    if (hasTrait(top.k, 'hanging') && (mm > 0 || room >= -mm / 10 - 1e-6)) { move(); continue; }
    const shares = shareMillimetres(Math.abs(mm), stack.map(() => 1)).map(s => Math.sign(mm) * s / 10), { min, max } = fittingHeightsOf(design, top.k);
    if (stack.some((it, k) => it.h + shares[k]! < min - 1e-6 || it.h + shares[k]! > max + 1e-6)) {
      if (mm < 0) return null;
      move();
      continue;
    }
    let rise = 0;
    stack.forEach((it, k) => {
      it.y = Math.round((it.y! + rise) * 100) / 100;
      it.h = Math.round((it.h + shares[k]!) * 100) / 100;
      rise += shares[k]!;
    });
  }
  return secs;
}
