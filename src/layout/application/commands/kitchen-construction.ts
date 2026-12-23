import type { EditorScene } from '../../../editing/application/projects/editor-scene';
import type { KitchenConstructionKey } from '../../../furniture/domain/construction/kitchen-parameters';
import type { StudioContext } from '../../../catalogue/domain/studio-context';
import { createConstructionChange, isPanelKey } from './kitchen-construction-change';
import { createConstructionFit } from './kitchen-construction-fit';

export function createKitchenConstructionCommands(studioCtx: StudioContext, getScene: () => EditorScene, checkpoint: () => void,
  report: (message: string) => void) {
  const { changedConstruction, cornerRefusal, syncSharedPanels, fixturesOnTop, commitConstruction } = createConstructionChange({ studioCtx });
  const { constructionFits } = createConstructionFit({ studioCtx });
  return {
    /** Changes one construction setting of the selected kitchen unit, or says why not: only of a change that is recorded. */
    setKitchenConstruction(key: KitchenConstructionKey, value: number, recordHistory = true) {
      const refuse = (message: string | undefined) => { if (recordHistory && message !== undefined) report(message); return false; };
      const scene = getScene(), cabinet = scene.wardrobes.find(p => p.id === scene.activeWardrobe);
      if (!cabinet || cabinet.state.product !== 'kitchen' || !Number.isFinite(value)) return false;
      const change = changedConstruction(key, Math.round(value * 10) / 10, scene, cabinet);
      if ('refused' in change) return refuse(change.refused);
      const corner = cornerRefusal(change);
      if (corner) return refuse(corner);
      const partners = isPanelKey(key) ? syncSharedPanels(change) : [];
      if (!constructionFits(change)) return refuse('That construction change does not fit the room or the existing fittings.');
      const onTop = fixturesOnTop(change);
      if (recordHistory) checkpoint();
      commitConstruction(change, partners, onTop);
      return true;
    },
  };
}
