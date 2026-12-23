/** The small bar over a chosen fitting, divider or shelf board (item-actions.js): what it says and where it stands. */
import { capWord } from '../../kit/presentation/editor-format.js';

/** What the bar is over: its name, whether it is a divider or loose shelf of its own (`divider`) or the shelf board an
 * opening brought (`shelf`), and whether another one goes in the piece. */
export interface BarSubject { readonly word: string; readonly divider: boolean; readonly shelf: boolean; readonly canDup: boolean }

/** The bar's name, and what its buttons for another one and for taking it out say. */
export function barWords({ word, divider, shelf, canDup }: BarSubject) {
  return {
    name: capWord(word) + ' actions',
    again: canDup || !divider ? 'Duplicate' + (divider ? ' this ' + word : '') + ' (Ctrl/Cmd+D)' : 'No room for another ' + word + ' in this piece',
    out: 'Remove' + (divider || shelf ? ' this ' + word : ' (Delete)'),
  };
}

/** A place on the picture, in pixels. */
interface Place { readonly x: number; readonly y: number }
interface Size { readonly width: number; readonly height: number }

/** Where the middle of the bar stands on the picture: over the part whose three corners (top left, top right, bottom left)
 * are given, at the right end of a wide one and over the middle of a narrow one; under it where there is no room over it, and
 * at the top of the picture where there is none under it either. */
export function barPlace({ tl, tr, bl }: Readonly<Record<'tl' | 'tr' | 'bl', Place>>, bar: Size, picture: Size): Place {
  const left = Math.min(tl.x, tr.x), right = Math.max(tl.x, tr.x), over = tl.y - 26 - bar.height / 2, under = bl.y + 26 + bar.height / 2;
  const x = right - left > bar.width + 60 ? right - bar.width / 2 - 14 : (left + right) / 2;
  return {
    x: Math.max(6 + bar.width / 2, Math.min(picture.width - 6 - bar.width / 2, x)),
    y: over - bar.height / 2 < 6 ? under + bar.height / 2 > picture.height - 56 ? 6 + bar.height / 2 : under : over,
  };
}
