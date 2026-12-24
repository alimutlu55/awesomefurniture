import type { CatalogPage, CatalogPiece } from './catalog-pieces';

/** The room there is for a piece, cm; a side that is not said has no limit. */
export interface Space { readonly w?: number; readonly h?: number; readonly d?: number }
/** Whether a piece goes in there as a new one starts; a shape is made to any size. */
export const fitsIn = ({ size }: CatalogPiece, space: Space): boolean => !size || (['w', 'h', 'd'] as const).every(side => size[side] <= (space[side] ?? Infinity) + 1e-6);

/** The pages with only the pieces `keep` keeps: a page and a group with none left is gone. */
export const pagesOf = (pages: readonly CatalogPage[], keep: (piece: CatalogPiece) => boolean): CatalogPage[] => pages.flatMap(page => {
  const pieces = page.pieces.filter(keep), [first] = pieces;
  return first ? [{ ...page, pieces, groups: pagesOf(page.groups, keep), face: keep(page.face) ? page.face : first }] : [];
});
