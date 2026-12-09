import { stampNewPiece } from '../../domain/catalog/stamp';
import { isCoverUnit } from '../../domain/kitchen/kitchen-design';
import { installationKind } from '../../domain/kitchen/kitchen-units';
import { isStockBacked } from '../../domain/make/board-values';
import { createInitialDesign } from '../../domain/wardrobe/default-design';
import type { EditorState } from './editor-scene';
import { defaultMaterials } from '../../domain/materials/configured-materials';
import { furnitureModule } from '../../domain/furniture/furniture';
import { piecePreset, presetProfile } from '../../domain/furniture/piece-presets';

const initialSelection = { sel: 0, item: -1, divider: -1, space: null, open: false };

export function createEditorState(): EditorState {
  const fresh = { ...createInitialDesign(), materials: defaultMaterials() };
  return { ...stampNewPiece(fresh).design, ...initialSelection };
}

/** Reset design defaults inside the original cabinet envelope. */
export function resetCabinetState(current: EditorState, initialDesign: () => EditorState): EditorState {
  const fresh = furnitureModule(current).reset?.(current);
  const inherits = installationKind(current) || isCoverUnit(current);
  const design = fresh && (inherits ? { ...fresh, fin: current.fin, materials: current.materials } : stampNewPiece(fresh).design);
  const defaults = design ? { ...design, ...initialSelection } : initialDesign();
  const { w, h, d, shape } = current;
  // Steps in a fitted top can follow the partitions between sections.
  const fittedSections = shape ? { n: current.n, wt: current.wt } : {};
  const state = { ...current, ...defaults, w, h, d, shape, ...fittedSections, open: false };
  // The reset finish and its stock-backed construction are one choice, including an unset construction.
  if (!inherits && isStockBacked(current)) state.construction = defaults.construction;
  const preset = piecePreset(current.piecePreset);
  if (preset) state.profile = presetProfile(state.profile, preset);
  return state;
}
