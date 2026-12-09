import { isKitchen } from '../../domain/furniture/furniture';
import { type Construction, constructionOf, DEFAULT_CONSTRUCTION, validShelfThickness } from '../../domain/make/make-construction';
import { parameterRange } from '../../domain/construction/parameters';
import { CARCASS_THICKNESS, SHELF_THICKNESS } from '../../domain/make/board-parameters';
import type { EditorDesign } from '../../domain/wardrobe/editor-design';
import { supportsNailedBack } from '../../domain/wardrobe/carcass';
import type { EditorScene, EditorState } from '../projects/editor-scene';
import { fitPanelThickness, type ThicknessTarget } from '../../domain/make/panel-thickness';

/** Save a piece's construction in one undo step. Defaults need no saved override. */
export function createMakeCommands(getScene: () => EditorScene, checkpoint: () => void) {
  const save = (state: EditorState, candidate: EditorDesign | null) => {
    if (!candidate) return false;
    checkpoint();
    Object.assign(state, candidate);
    const next = constructionOf(candidate);
    if (next.joints === DEFAULT_CONSTRUCTION.joints && next.back === DEFAULT_CONSTRUCTION.back
      && next.shelfThicknessMm === undefined && next.panelThicknessMm === undefined
      && next.drawerThicknessMm === undefined && !next.stockBacked) delete state.construction;
    else state.construction = next;
    return true;
  };
  return {
    setPanelThickness(id: number, target: ThicknessTarget, mm: number): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet || isKitchen(cabinet.state) || !validShelfThickness(mm)) return false;
      const state = cabinet.state;
      if (target.kind === 'wardrobe') {
        const candidate = CARCASS_THICKNESS.assign!(state, mm);
        return candidate !== null && JSON.stringify(candidate) !== JSON.stringify(state) && save(state, candidate);
      }
      const { min, max } = parameterRange(state, 'shelfThickness');
      if (mm < min || mm > max) return false;
      const candidate = structuredClone(state);
      const part = target.kind === 'item' ? candidate.secs[target.bay]?.[target.index] : candidate.dividers[target.index];
      if (!part || part.thicknessMm === mm) return false;
      part.thicknessMm = mm;
      return save(state, fitPanelThickness(state, candidate));
    },
    setConstruction(id: number, change: Partial<Construction>): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet || change.shelfThicknessMm !== undefined
        && (isKitchen(cabinet.state) || !validShelfThickness(change.shelfThicknessMm))) return false;
      if (change.back === 'nailed' && !supportsNailedBack(cabinet.state)) return false;
      const now = constructionOf(cabinet.state), next = constructionOf({ construction: { ...now, ...change } });
      const resize = next.shelfThicknessMm !== now.shelfThicknessMm;
      if (!resize && next.joints === now.joints && next.back === now.back) return false;
      const state = cabinet.state, proposed = { ...state, construction: next };
      if (!resize) return save(state, proposed);
      if (change.shelfThicknessMm !== undefined && next.panelThicknessMm === now.panelThicknessMm
        && next.joints === now.joints && next.back === now.back) {
        return save(state, SHELF_THICKNESS.assign!(state, change.shelfThicknessMm));
      }
      // A compound construction edit refits all changes together, including removal of an override.
      if (change.shelfThicknessMm !== undefined) {
        const { min, max } = parameterRange(proposed, 'shelfThickness');
        if (change.shelfThicknessMm < min || change.shelfThicknessMm > max) return false;
      }
      return save(state, fitPanelThickness(state, proposed));
    },
  };
}
