import { cornerCurve } from '../../basics/domain/geometry/corners';
import type { Board } from '../../furniture/domain/boards/cabinet-boards';
import { type Item, type P, type View, mm, note } from '../../basics/domain/drawings/drawing';

/**
 * Rounded corners on paper: a call-out at each rounded corner (its curve and its leg), and
 * a section through each formed corner board (its band hatched, its legs and its developed length). The drawing's line is
 * a polyline: a curve is drawn as its sampled line, the DXF carries the true arc. Millimetres on paper, from centimetres.
 */

const at = (x: number, y: number): P => ({ x: mm(x), y: mm(y) });
/** A corner's call-out text: `R 150 round` or `P 150 parabola`. */
export const cornerCallout = (curve: string, r: number) => {
  const def = cornerCurve(curve);
  return `${def.label.charAt(0)} ${mm(r)} ${def.label.toLowerCase()}`;
};

/** A call-out beside each rounded corner of the boards: a formed board's at its bend, a contour's at each corner. */
export function cornerCallouts(boards: readonly Board[]): Item[] {
  return boards.flatMap((b): Item[] => {
    if (b.form) {
      const mid = b.form.line[Math.floor(b.form.line.length / 2)]!, inward = b.form.corner.endsWith('Left') ? 1 : -1, up = b.form.corner.startsWith('top') ? -1 : 1;
      return [{ ...note(at(mid.x + inward * b.form.r * .6, mid.y + up * b.form.r * .6), cornerCallout(b.form.curve, b.form.r), inward > 0 ? 'start' : 'end'), small: true }];
    }
    if (!b.contour || !b.outline) return [];
    return b.contour.corners.map(c => {
      const x = c.at[0] === '0' ? b.x0 + c.r : b.x1 - c.r, y = c.at[1] === '0' ? b.y0 + c.r : b.y1 - c.r;
      return { ...note(at(x, y), cornerCallout(c.curve, c.r), c.at[0] === '0' ? 'start' : 'end'), small: true };
    });
  });
}

/** A section through each formed corner board: its band as cut, hatched, with its legs and its developed length. */
export function cornerSections(boards: readonly Board[], mark: (b: Board) => string): View[] {
  return boards.filter(b => b.form && b.outline).map(b => {
    const form = b.form!, x0 = Math.min(...b.outline!.map(q => q.x)), y0 = Math.min(...b.outline!.map(q => q.y));
    const local = (q: { x: number; y: number }) => at(q.x - x0, q.y - y0);
    return { title: `Corner ${mark(b)}`, items: [
      { kind: 'line', stroke: 'cut', fill: 'hatch', closed: true, points: b.outline!.map(local) },
      { kind: 'dims', origin: at(0, 0), dir: { x: 1, y: 0 }, stops: [0, mm(form.r)], side: -1, clear: 0, row: 0 },
      { kind: 'dims', origin: at(0, 0), dir: { x: 0, y: 1 }, stops: [0, mm(form.r)], side: 1, clear: 0, row: 0 },
      note(at(form.r / 2, -form.r * .45), [cornerCallout(form.curve, form.r), `developed ${mm(form.developed)}`, `${b.note ?? ''}`]),
    ] } satisfies View;
  });
}
