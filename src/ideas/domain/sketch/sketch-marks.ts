// What the marks in a space of a drawing say: what it holds, and how it closes.
import { EMPTY_CELL, type SketchCell, type SketchRect } from '../../../design/domain/sketch/sketch';
import type { SketchMark } from './sketch-panels';
import { fillRange } from '../../../furniture/domain/sketch/sketch-rules';

/** How a space closes. */
export function frontOf(marks: readonly SketchMark[], r: SketchRect): Pick<SketchCell, 'front' | 'hinge' | 'glass' | 'shared' | 'hung'> {
  let front: SketchCell['front'] = 'open', hinge: SketchCell['hinge'], glass: SketchCell['glass'], shared: SketchCell['shared'], hung: SketchCell['hung'];
  for (const m of marks) {
    if (m.x <= r.x0 || m.x >= r.x1 || m.y <= r.y0 || m.y >= r.y1) continue;
    if (m.front !== undefined) {
      front = m.front;
      shared = m.front === 'open' ? undefined : m.shared;
      hung = m.front === 'open' ? undefined : m.hung;
      hinge = m.front === 'door' ? m.hinge : undefined;
      if (m.front === 'open') glass = undefined;
    }
    if (m.hinge !== undefined && front === 'door') hinge = m.hinge;
    if (m.glass !== undefined && front !== 'open') glass = m.glass;
  }
  return { front, ...(front === 'door' && hinge ? { hinge } : {}), ...(front !== 'open' && glass ? { glass } : {}), ...(shared ? { shared } : {}), ...(hung ? { hung } : {}) };
}

/** What a space holds and how it closes. */
export function cellOf(marks: readonly SketchMark[], r: SketchRect): SketchCell {
  let cell: SketchCell = EMPTY_CELL;
  for (const { x, y, ...set } of marks) {
    if (x > r.x0 && x < r.x1 && y > r.y0 && y < r.y1) cell = { ...cell, ...Object.fromEntries(Object.entries(set).filter(([, v]) => v !== undefined)) };
  }
  // Only fields a space keeps: a count belongs to shelves and drawers, fittings and boards to a space that keeps them, a
  // hinge to one leaf, glass to a door.
  const { fill, count, purpose, front, hinge, glass, shared, hung, items, boards } = cell;
  const kept = fill === 'fittings' ? { items: items ?? [], ...(boards?.length ? { boards } : {}) } : {};
  return { fill, front, ...((fill === 'shelves' || fill === 'drawers') && count ? { count } : {}), ...(fill === 'shelves' && purpose ? { purpose } : {}), ...kept,
    ...(front === 'door' && hinge ? { hinge } : {}), ...(front !== 'open' && glass ? { glass } : {}), ...(front !== 'open' && shared ? { shared } : {}),
    ...(front !== 'open' && hung ? { hung } : {}) };
}

/** What a space holds in a room `h` high under a curve: as many shelves or drawers as fit it, none when none do. */
export function roomFor(cell: SketchCell, h: number, t: number): SketchCell {
  if (cell.fill !== 'shelves' && cell.fill !== 'drawers') return cell;
  const range = fillRange(cell.fill, h, t);
  if (!range) return { ...cell, fill: 'empty', count: undefined };
  return { ...cell, count: Math.min(range[1], Math.max(range[0], cell.count ?? range[0])) };
}
