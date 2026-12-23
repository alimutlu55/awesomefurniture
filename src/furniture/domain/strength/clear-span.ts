import type { Board } from '../boards/cabinet-boards';

/** Less than this is a touch: a board standing on another. Centimetres. */
export const TOUCH = .05;

/** The longest clear run of a shelf between the dividers that reach up to its underside. */
export function clearSpan(shelf: Board, boards: readonly Board[]): number {
  const under = boards.filter(b => b.name === 'Divider' && b.y0 < shelf.y0 + TOUCH && b.y1 > shelf.y0 - TOUCH && b.x0 > shelf.x0 + TOUCH && b.x1 < shelf.x1 - TOUCH)
    .sort((a, b) => a.x0 - b.x0);
  let from = shelf.x0, longest = 0;
  for (const b of under) { longest = Math.max(longest, b.x0 - from); from = Math.max(from, b.x1); }
  return Math.max(longest, shelf.x1 - from);
}
