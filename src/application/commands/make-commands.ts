import { isKitchen } from '../../domain/furniture/furniture';
import { pieceBoards } from '../../domain/drawings/unit-detail';
import { placePieces } from '../../domain/drawings/room-pieces';
import { shelfContact } from '../../domain/geometry/wardrobe-rules/board-contact.js';
import { createWardrobeGeometry } from '../../domain/geometry/wardrobe-geometry.js';
import { drawerBoxes } from '../../domain/make/drawer-box';
import { type Construction, constructionOf, DEFAULT_CONSTRUCTION, validShelfThickness } from '../../domain/make/make-construction';
import { wardrobeShelfThickness } from '../../domain/wardrobe/carcass';
import { fitting } from '../../domain/wardrobe/fittings';
import type { EditorScene, EditorState } from '../projects/editor-scene';

/** Keep parts resting on an explicit shelf in contact with its new top face. The underside stays in place. */
function resizeShelves(state: EditorState, construction: Construction): EditorState | null {
  const candidate = { ...state, construction };
  const rise = wardrobeShelfThickness(candidate) - wardrobeShelfThickness(state);
  const before = createWardrobeGeometry(() => state), after = createWardrobeGeometry(() => candidate);
  const shelves = state.dividers.filter(d => d.orientation === 'horizontal').map(d => ({ i: d.i, rect: before.visibleRect(d) }));
  const shift = (y: number) => Math.round((y + rise) * 1000) / 1000;
  const onShelf = (i: number, part: Parameters<typeof shelfContact>[0]) =>
    shelves.some(s => s.i === i && shelfContact(part, s.rect) === 'top');

  candidate.dividers = state.dividers.map(d => d.orientation === 'vertical' && d.y0 !== undefined && onShelf(d.i, before.dividerRect(d))
    ? { ...d, y0: shift(d.y0), ...(d.area ? { area: { ...d.area, y0: shift(d.area.y0) } } : {}) } : d);
  candidate.secs = state.secs.map((items, i) => {
    if (!shelves.some(s => s.i === i)) return items;
    const layout = before.computeLayout(i);
    return items.map((item, j) => {
      const { x0, x1, relY0: y0, relY1: y1 } = layout[j]!;
      return item.y !== undefined && onShelf(i, { x0, x1, y0, y1 }) ? { ...item, y: shift(item.y) } : item;
    });
  });
  const blocked = shelves.some(({ i }) => before.sectionLayoutValid(i) && !after.sectionLayoutValid(i))
    || candidate.dividers.some((d, j) => before.dividerValid(state.dividers[j]!, j) && !after.dividerValid(d, j));
  if (blocked) return null;

  // A thicker deck can leave too little room for a drawer box even when its front still fits.
  if (rise > 0 && state.secs.some(items => items.some(item => fitting(item.k)?.innerFront))) {
    const boxCount = (design: EditorState) => {
      const placed = placePieces({ pieces: [{ id: 1, name: '', x: 0, y: 0, z: 0, angle: 0, design }] });
      return drawerBoxes(placed[0]!, pieceBoards(placed[0]!, placed)).filter(b => b.name === 'Box bottom').length;
    };
    if (boxCount(candidate) < boxCount(state)) return null;
  }
  return candidate;
}

/** Save a piece's construction in one undo step. Defaults need no saved override. */
export function createMakeCommands(getScene: () => EditorScene, checkpoint: () => void) {
  return {
    setConstruction(id: number, change: Partial<Construction>): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet || change.shelfThicknessMm !== undefined
        && (isKitchen(cabinet.state) || !validShelfThickness(change.shelfThicknessMm))) return false;
      const now = constructionOf(cabinet.state), next = constructionOf({ construction: { ...now, ...change } });
      const resize = next.shelfThicknessMm !== now.shelfThicknessMm;
      if (!resize && next.joints === now.joints && next.back === now.back) return false;
      const candidate = resize ? resizeShelves(cabinet.state, next) : cabinet.state;
      if (!candidate) return false;
      checkpoint();
      if (resize) Object.assign(cabinet.state, { dividers: candidate.dividers, secs: candidate.secs });
      if (next.joints === DEFAULT_CONSTRUCTION.joints && next.back === DEFAULT_CONSTRUCTION.back && next.shelfThicknessMm === undefined) delete cabinet.state.construction;
      else cabinet.state.construction = next;
      return true;
    },
  };
}
