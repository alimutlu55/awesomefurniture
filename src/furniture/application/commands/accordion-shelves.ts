import { chooseInside, type WorkedPiece } from '../../../editing/application/projects/editor-scene';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry';
import { createKeepFronts } from './keep-fronts';
import { horizontalDividerCenterOffset, interiorFloorOf, wardrobeShelfThickness } from '../../domain/wardrobe/carcass';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { requireStudioCtx } from '../../../catalogue/domain/studio-context';

/** Accordion shelves changed under the studio's items. */
export function createAccordionShelves({ studioCtx }: { readonly studioCtx: StudioContext }) {
  requireStudioCtx(studioCtx, 'createAccordionShelves');

  /** Add an independent shelf in open space, or remove the nearest shelf board.
   * Existing fittings and their positions must survive unchanged. */
  function changeAccordionShelf(piece: WorkedPiece, section: number, x: number, y: number, direction: number): boolean {
      const state = piece.state, geometry = createWardrobeGeometry(studioCtx, () => state), before = state.dividers;
      const selected = () => { chooseInside(piece, { bay: section, item: -1, divider: -1, space: null }); state.proposal = null; };
      const layouts = () => JSON.stringify(geometry.computeLayout(section).map(q => [q.x0, q.x1, q.relY0, q.relY1]));
      const originalLayout = layouts(), thickness = wardrobeShelfThickness(studioCtx, state), centerOffset = horizontalDividerCenterOffset(thickness);
      if (direction > 0) {
          const spaces = geometry.sectionSpaces(section).filter(q => q.x0 !== undefined && q.x1 !== undefined
              && q.x0 <= x && q.x1 >= x && q.w >= 25 && q.hMin >= 32 + thickness)
              .sort((a, b) => Math.abs((a.y0 + a.y1) / 2 - y) - Math.abs((b.y0 + b.y1) / 2 - y) || b.hMin - a.hMin);
          for (const space of spaces) {
              const base = interiorFloorOf(studioCtx, state), low = space.y0 - base, high = low + space.hMin;
              const shelf = { i: section, orientation: 'horizontal' as const, x0: space.x0!, x1: space.x1!, y: (low + high) / 2 - centerOffset,
                  area: { x0: space.x0!, x1: space.x1!, y0: low, y1: high } };
              state.dividers = [...before, shelf];
              if (geometry.dividerValid(shelf, before.length) && layouts() === originalLayout) {
                  selected(); return true;
              }
              state.dividers = before;
          }
      } else {
          const anchor = y - interiorFloorOf(studioCtx, state) - centerOffset;
          const candidates = before.map((board, index) => ({ board, index }))
              .filter(({ board }) => board.i === section && board.orientation === 'horizontal' && board.x0! <= x && board.x1! >= x)
              .sort((a, b) => Math.abs(a.board.y! - anchor) - Math.abs(b.board.y! - anchor));
          for (const { index } of candidates) {
              state.dividers = before.filter((_, k) => k !== index);
              if (layouts() === originalLayout && state.dividers.every((d, k) => geometry.dividerValid(d, k))) {
                  selected(); return true;
              }
              state.dividers = before;
          }
      }
      return false;
  }
  return { changeAccordionShelf: (piece: WorkedPiece, section: number, x: number, y: number, direction: number): boolean =>
      createKeepFronts({ studioCtx, getDesign: () => piece.state })(() => changeAccordionShelf(piece, section, x, y, direction)) };
}
