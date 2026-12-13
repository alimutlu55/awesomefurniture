import { fitting } from '../wardrobe/fittings';
import { NATURES, type Nature } from '../wardrobe/part-natures';

/**
 * What can be the thing chosen inside a piece, by what it is (part-natures.ts), on every route that chooses: a tap, the
 * keyboard, a list, a command that leaves its result chosen, undo. A part, an assembly and a room with a use are chosen as
 * themselves; a space is not a thing, so it is never the selection: only a board standing in it is (a shelf, chosen as the
 * board it is), and with none chosen the selection is its bay, where Add item adds.
 */
export const natureOf = (kind: string | undefined): Nature | undefined => fitting(kind)?.nature;

/** Whether a fitting of this kind can be the thing chosen by itself. */
export const standsAlone = (kind: string | undefined): boolean => {
  const nature = natureOf(kind);
  return !!nature && NATURES[nature].chosen;
};

/** The fitting left chosen in a bay holding `items`: `item` while it is there and is a thing, or one of its boards is the
 * thing chosen (`boardChosen`); else none (-1), which leaves the bay chosen. */
export const settledItem = (items: readonly { readonly k: string }[], item: number, boardChosen: boolean): number =>
  item >= 0 && item < items.length && (boardChosen || standsAlone(items[item]!.k)) ? item : -1;

/** The next fitting up (`step` 1) or down the bay from `from` (-1: none chosen) that can be chosen by itself; `from` when
 * there is none that way. */
export function nextStanding(items: readonly { readonly k: string }[], from: number, step: 1 | -1): number {
  for (let j = from < 0 ? (step > 0 ? 0 : items.length - 1) : from + step; j >= 0 && j < items.length; j += step) if (standsAlone(items[j]!.k)) return j;
  return from;
}
