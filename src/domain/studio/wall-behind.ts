import { wallAgainst, type PlacedBox } from './scene-gaps';
import { gapBeside } from './strip-gap';
import type { Studio, StudioWall } from './studio';
import { wallWidthsOf, type WallWidths } from './wall-widths';

/** The wall a piece stands against, and at which of its sides a side wall stands that meets it there; with the widths the
 * wall was measured at, where it was (wall-widths.ts). */
export interface WallBehind { readonly wall: StudioWall; readonly sides: readonly ('left' | 'right')[]; readonly widths?: WallWidths | undefined }

/** The wall behind a piece (`box`: its carcass) and the side walls beside it, `others` being what else stands there. What is
 * measured along the wall is measured between those: a partition that stops short of it, or another piece in between, is not
 * its end. */
export function wallBehind(box: PlacedBox, others: readonly PlacedBox[], studio: Studio | undefined): WallBehind | null {
  const behind = wallAgainst(box, studio), wall = studio?.walls.find(w => w.id === behind?.id);
  if (!studio || !wall) return null;
  // Seen from the room the wall runs from its corner a on the left to b on the right (`wallLine`), as the piece does.
  const ends = { left: wall.a, right: wall.b };
  const sides = (['left', 'right'] as const).filter(side => {
    const beside = gapBeside(box, others, studio, side)?.wall, met = beside !== wall.id && studio.walls.find(w => w.id === beside);
    return !!met && (met.a === ends[side] || met.b === ends[side]);
  });
  return { wall, sides, widths: wallWidthsOf(studio, wall) };
}
