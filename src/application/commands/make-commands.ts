import { isKitchen } from '../../domain/furniture/furniture';
import { type Construction, constructionOf, DEFAULT_CONSTRUCTION, validShelfThickness } from '../../domain/make/make-construction';
import { parameterRange } from '../../domain/construction/parameters';
import { supportsNailedBack } from '../../domain/wardrobe/carcass';
import type { EditorScene, EditorState } from '../projects/editor-scene';
import { fitPanelThickness, type ThicknessTarget } from '../../domain/make/panel-thickness';

/** Save a piece's construction in one undo step. Defaults need no saved override. */
export function createMakeCommands(getScene: () => EditorScene, checkpoint: () => void) {
  const save = (state: EditorState, candidate: EditorState | null) => {
    if (!candidate) return false;
    checkpoint();
    Object.assign(state, candidate);
    const next = constructionOf(candidate);
    if (next.joints === DEFAULT_CONSTRUCTION.joints && next.back === DEFAULT_CONSTRUCTION.back
      && next.shelfThicknessMm === undefined && next.panelThicknessMm === undefined) delete state.construction;
    else state.construction = next;
    return true;
  };
  return {
    setPanelThickness(id: number, target: ThicknessTarget, mm: number): boolean {
      const cabinet = getScene().wardrobes.find(c => c.id === id);
      if (!cabinet || isKitchen(cabinet.state) || !validShelfThickness(mm)) return false;
      const state = cabinet.state, candidate = structuredClone(state);
      if (target.kind === 'wardrobe') {
        if (mm > parameterRange(state, 'carcassThickness').max) return false;
        const { joints, back } = constructionOf(state);
        candidate.construction = { joints, back, panelThicknessMm: mm };
        if (!supportsNailedBack(candidate)) candidate.construction = { ...candidate.construction, back: 'grooved' };
        for (const board of [...candidate.dividers, ...candidate.secs.flat()]) delete board.thicknessMm;
      } else {
        const part = target.kind === 'item' ? candidate.secs[target.bay]?.[target.index] : candidate.dividers[target.index];
        if (!part || part.thicknessMm === mm) return false;
        part.thicknessMm = mm;
      }
      if (JSON.stringify(candidate) === JSON.stringify(state)) return false;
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
      const proposed = { ...cabinet.state, construction: next };
      return save(cabinet.state, resize ? fitPanelThickness(cabinet.state, proposed) : proposed);
    },
  };
}
