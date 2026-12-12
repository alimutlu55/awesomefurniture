import type { EditorDesign, EditorItem } from '../wardrobe/editor-design';
import { fittingHeightsOf } from '../wardrobe/fitting-size-values';

const NEAR = .05;

/**
 * A piece's fittings refitted to an inside `change` cm taller (or shorter, when negative) at the top, where its outer
 * height could not take up a plinth that went or came (piece-stand-commands.ts: a 50 cm TV unit hung keeps its 50 cm).
 * In each bay the stack of like fittings that reaches the old top (a column of drawers) shares the change, each within its
 * kind's heights for the piece (`fittingHeightsOf`), so no gap opens over it and nothing runs past the top. A bay with
 * nothing reaching its top (an open space) needs nothing. Null when a stack cannot be shortened within its heights.
 */
export function refitToInterior(design: EditorDesign, oldTop: number, change: number): EditorItem[][] | null {
  const secs = design.secs.map(items => items.map(it => ({ ...it })));
  for (const items of secs.slice(0, design.n)) {
    const order = [...items].filter(it => it.y !== undefined).sort((a, b) => a.y! - b.y!);
    const top = order.at(-1);
    if (!top || Math.abs(top.y! + top.h - oldTop) > NEAR) continue;
    // The column of like fittings under it, each standing on the one below.
    const stack = [top];
    for (let n = order.length - 2; n >= 0; n--) {
      const it = order[n]!, above = stack[0]!;
      if (it.k !== top.k || Math.abs(it.y! + it.h - above.y!) > NEAR) break;
      stack.unshift(it);
    }
    const share = change / stack.length, { min, max } = fittingHeightsOf(design, top.k);
    // Taller than its kind is made, it keeps its height (the inside's top stays open over it); shorter, it cannot be.
    if (stack.some(it => it.h + share < min - 1e-6 || it.h + share > max + 1e-6)) { if (change < 0) return null; continue; }
    stack.forEach((it, k) => { it.y = Math.round((it.y! + k * share) * 100) / 100; it.h = Math.round((it.h + share) * 100) / 100; });
  }
  return secs;
}
